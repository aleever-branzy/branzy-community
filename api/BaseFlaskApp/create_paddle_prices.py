"""Создаёт в Paddle (live) цены для позиций каталога без paddle_price_id.

    python create_paddle_prices.py                 # показать, что будет создано (ничего не меняет)
    python create_paddle_prices.py --apply         # создать цены в Paddle и записать id в каталог
    python create_paddle_prices.py --apply --product-id pro_...

Сначала выполните support_scripts/2026_10_20_license_catalog_small_teams.sql —
скрипт берёт позиции из license_catalog_db_table. Продукт берётся из
--product-id, из PADDLE_PRODUCT_ID или из уже заведённой цены каталога.
Повторный запуск безопасен: позиции с paddle_price_id пропускаются, а id
сохраняется в базе сразу после создания каждой цены.

Запускать в том же окружении, что и BaseFlaskApp (нужен PADDLE_API_KEY, live).
"""
import argparse
import os
import sys
from decimal import Decimal

from routes import app
from db_config.config import LicenseCatalogDbTable, db
from services import paddle

PERIOD_INTERVAL = {"month": "month", "year": "year"}


def _product_id(explicit):
    if explicit:
        return explicit
    env = (os.environ.get("PADDLE_PRODUCT_ID") or "").strip()
    if env:
        return env
    existing = (
        LicenseCatalogDbTable.query.filter(LicenseCatalogDbTable.paddle_price_id.isnot(None))
        .order_by(LicenseCatalogDbTable.id)
        .first()
    )
    if existing is None:
        return None
    return paddle.api_request("GET", f"/prices/{existing.paddle_price_id}").get("product_id")


def _minor_units(amount):
    return str((Decimal(amount) * 100).quantize(Decimal("1")))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="реально создать цены (без флага — только показать)")
    parser.add_argument("--product-id", help="id продукта Paddle (pro_...)")
    args = parser.parse_args(sys.argv[1:] if argv is None else argv)

    with app.app_context():
        rows = (
            LicenseCatalogDbTable.query.filter(
                LicenseCatalogDbTable.paddle_price_id.is_(None),
                LicenseCatalogDbTable.is_active.is_(True),
            )
            .order_by(LicenseCatalogDbTable.sort_order, LicenseCatalogDbTable.id)
            .all()
        )
        if not rows:
            print("Nothing to do: every active catalog row already has a Paddle price")
            return 0

        if args.apply and not paddle.api_key():
            print("PADDLE_API_KEY is not set (or is a sandbox key)")
            return 1
        product_id = _product_id(args.product_id) if (args.apply or args.product_id) else None
        if args.apply and not product_id:
            print("Could not determine the Paddle product: pass --product-id or set PADDLE_PRODUCT_ID")
            return 1

        print(f"Product: {product_id or '(resolved on --apply)'}")
        for row in rows:
            print(
                f"  {row.code:<16} {row.seats_count:>3} seats / {row.billing_period:<5} "
                f"{row.price_amount} {row.currency}"
            )
        if not args.apply:
            print("\nDry run. Re-run with --apply to create these prices in Paddle (LIVE).")
            return 0

        for row in rows:
            payload = {
                "description": f"{row.name} ({row.seats_count} seats, {row.billing_period})",
                "product_id": product_id,
                "unit_price": {
                    "amount": _minor_units(row.price_amount),
                    "currency_code": row.currency,
                },
                "billing_cycle": {"interval": PERIOD_INTERVAL[row.billing_period], "frequency": 1},
                "quantity": {"minimum": 1, "maximum": 1},
                "custom_data": {"catalog_code": row.code},
            }
            try:
                created = paddle.api_request("POST", "/prices", payload)
            except paddle.PaddleAPIError as error:
                db.session.rollback()
                print(f"FAILED {row.code}: {error} (status {error.status_code}); stopping")
                return 1
            row.paddle_price_id = created["id"]
            db.session.commit()
            print(f"created {row.code} -> {row.paddle_price_id}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

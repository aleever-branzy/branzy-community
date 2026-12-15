"""Переводит весь каталог на базу $7/место (месяц) и $5/место в месяц (год) — и в БД, и в Paddle.

    python reprice_paddle_prices.py                 # показать, что изменится (ничего не меняет)
    python reprice_paddle_prices.py --apply         # создать новые цены в Paddle (LIVE), обновить каталог, заархивировать старые
    python reprice_paddle_prices.py --apply --product-id pro_...

Для каждой активной позиции каталога: считает новую цену (скидка discount_percent
сохраняется), создаёт её в Paddle, записывает в каталог новые суммы и paddle_price_id и
только потом архивирует прежнюю цену в Paddle. Лицензии хранят свою цену отдельно и не
меняются.

Запускать в окружении BaseFlaskApp (PADDLE_API_KEY live, доступ к БД). Повторный запуск
безопасен: позиции, у которых цена уже новая и есть paddle_price_id, пропускаются.
Если старый SQL (support_scripts/2026_11_03_license_catalog_reprice_15_10.sql (старая сетка)) уже сбросил
paddle_price_id, скрипт создаст новые цены, а старые придётся архивировать вручную.
"""
import argparse
import os
import sys
from decimal import ROUND_HALF_UP, Decimal

from routes import app
from db_config.config import LicenseCatalogDbTable, db
from services import paddle

BASE_PRICE_PER_SEAT = {"month": Decimal("7.00"), "year": Decimal("5.00")}
CENT = Decimal("0.01")


def _money(value):
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def _target(row):
    base = BASE_PRICE_PER_SEAT[row.billing_period]
    gross = _money(base * row.seats_count * row.billing_months)
    discount = _money(gross * Decimal(row.discount_percent or 0) / 100)
    return {"base": base, "gross": gross, "discount": discount, "price": gross - discount}


def _minor_units(amount):
    return str((Decimal(amount) * 100).quantize(Decimal("1")))


def _product_id(explicit, rows):
    if explicit:
        return explicit
    env = (os.environ.get("PADDLE_PRODUCT_ID") or "").strip()
    if env:
        return env
    for row in rows:
        if row.paddle_price_id:
            return paddle.api_request("GET", f"/prices/{row.paddle_price_id}").get("product_id")
    return None


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="реально изменить Paddle и каталог (без флага — только показать)")
    parser.add_argument("--product-id", help="id продукта Paddle (pro_...)")
    args = parser.parse_args(sys.argv[1:] if argv is None else argv)

    with app.app_context():
        rows = (
            LicenseCatalogDbTable.query.filter(LicenseCatalogDbTable.is_active.is_(True))
            .order_by(LicenseCatalogDbTable.sort_order, LicenseCatalogDbTable.id)
            .all()
        )
        todo = []
        for row in rows:
            target = _target(row)
            if row.paddle_price_id and _money(row.price_amount) == target["price"]:
                continue
            todo.append((row, target))
        if not todo:
            print("Nothing to do: every active catalog row is already on the new price")
            return 0

        print(f"{'code':<16}{'seats':>6} {'period':<6} {'old':>10} -> {'new':>10}   old paddle price")
        for row, target in todo:
            print(
                f"{row.code:<16}{row.seats_count:>6} {row.billing_period:<6} "
                f"{row.price_amount:>10} -> {target['price']:>10}   {row.paddle_price_id or '(none)'}"
            )
        if not args.apply:
            print(f"\nDry run: {len(todo)} rows. Re-run with --apply to create the prices in Paddle (LIVE).")
            return 0

        if not paddle.api_key():
            print("PADDLE_API_KEY is not set (or is a sandbox key)")
            return 1
        product_id = _product_id(args.product_id, rows)
        if not product_id:
            print("Could not determine the Paddle product: pass --product-id or set PADDLE_PRODUCT_ID")
            return 1
        print(f"\nProduct: {product_id}")

        for row, target in todo:
            old_price_id = row.paddle_price_id
            payload = {
                "description": f"{row.name} ({row.seats_count} seats, {row.billing_period})",
                "product_id": product_id,
                "unit_price": {
                    "amount": _minor_units(target["price"]),
                    "currency_code": row.currency,
                },
                "billing_cycle": {"interval": row.billing_period, "frequency": 1},
                "quantity": {"minimum": 1, "maximum": 1},
                "custom_data": {"catalog_code": row.code},
            }
            try:
                created = paddle.api_request("POST", "/prices", payload)
            except paddle.PaddleAPIError as error:
                db.session.rollback()
                print(f"FAILED {row.code}: {error} (status {error.status_code}); stopping")
                return 1
            row.base_price_per_seat = target["base"]
            row.gross_amount = target["gross"]
            row.discount_amount = target["discount"]
            row.price_amount = target["price"]
            row.paddle_price_id = created["id"]
            db.session.commit()
            print(f"created {row.code}: {target['price']} -> {row.paddle_price_id}")

            if not old_price_id:
                print(f"  old price unknown for {row.code}: archive it in Paddle by hand")
            else:
                try:
                    paddle.api_request("PATCH", f"/prices/{old_price_id}", {"status": "archived"})
                    print(f"  archived {old_price_id}")
                except paddle.PaddleAPIError as error:
                    print(f"  could not archive {old_price_id}: {error} (archive it by hand)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

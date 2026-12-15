"""Выпуск и отзыв SCIM-токена компании.

    python issue_scim_token.py --company 2            # выпустить (или перевыпустить) токен
    python issue_scim_token.py --company 2 --revoke   # отозвать

Токен печатается один раз и в базе не хранится (только хеш): передайте его
администратору компании для поля «Secret Token» в Entra ID / Okta.
Перевыпуск сразу отключает прежний токен.

SCIM Base URL для IdP: https://branzy.app/api/scim/v2

Запускать в том же окружении, что и BaseFlaskApp.
"""
import argparse
import sys

from routes import app
from db_config.config import CompanyDbTable, db
from services.companies import active_admin_count
from services.scim import company_license, issue_scim_token, revoke_scim_token


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--company", type=int, required=True, help="id компании")
    parser.add_argument("--revoke", action="store_true", help="отозвать токен вместо выпуска")
    args = parser.parse_args(sys.argv[1:] if argv is None else argv)

    with app.app_context():
        company = CompanyDbTable.query.filter_by(id=args.company).first()
        if not company:
            print(f"Company {args.company} was not found")
            return 1

        if args.revoke:
            changed = revoke_scim_token(company.id)
            db.session.commit()
            print("Token revoked" if changed else "There was no active token")
            return 0

        if active_admin_count(company.id) == 0:
            print("The company has no active administrator; the token was not issued")
            return 1
        if company_license(company.id) is None:
            print("Warning: the company has no active team subscription; SCIM requests will return 403")

        token = issue_scim_token(company.id)
        db.session.commit()
        print(f"Company: {company.name} (id {company.id})")
        print("SCIM Base URL: https://branzy.app/api/scim/v2")
        print(f"Secret token (shown only once): {token}")
        return 0


if __name__ == "__main__":
    sys.exit(main())

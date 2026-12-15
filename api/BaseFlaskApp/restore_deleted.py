"""Откат мягких удалений пользователя за период.

    python restore_deleted.py --user 123 --from 2026-09-01 --to 2026-09-19 --dry-run
    python restore_deleted.py --user 123 --from 2026-09-01 --to 2026-09-19 --yes

Сначала всегда гоняйте с --dry-run: он выполняет откат целиком, но в конце
отменяет транзакцию, и в отчёте видно, что вернётся, а что будет пропущено и
почему (project_deleted, root_deleted, chat_deleted, not_found и т. д.).
Что шедулер уже стёр физически, из журнала удалено — такое просто не найдётся.

Запускать в том же окружении, что и BaseFlaskApp (те же env-переменные:
BASE_FLASK_APP_SECRET, SQLALCHEMY_DATABASE_URI, доступ к Kafka).

--from и --to — календарные даты в UTC, --to включительно.
--types  — через запятую: task,message,record,project,column
--notify — разослать участникам восстановленных встреч письма-приглашения
           (по умолчанию восстановление тихое).
"""
import argparse
import sys
from datetime import datetime

from routes import app
from services.deletion_restore import find_batches, restore_user_deletions

VALID_TYPES = {"task", "message", "record", "project", "column"}


def _parse_date(value):
    return datetime.strptime(value, "%Y-%m-%d").date()


def _parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--user", type=int, required=True, help="id пользователя, чьи удаления откатываем")
    parser.add_argument("--from", dest="date_from", type=_parse_date, required=True)
    parser.add_argument("--to", dest="date_to", type=_parse_date, required=True)
    parser.add_argument("--types", default="", help="ограничить типами, через запятую")
    parser.add_argument("--dry-run", action="store_true", help="показать результат и откатить транзакцию")
    parser.add_argument("--notify", action="store_true", help="слать письма по восстановленным встречам")
    parser.add_argument("--yes", action="store_true", help="не спрашивать подтверждение")
    parser.add_argument("--restored-by", type=int, default=None, help="id администратора для журнала")
    args = parser.parse_args(argv)

    if args.date_to < args.date_from:
        parser.error("--to must be on or after --from")
    args.types = [t.strip() for t in args.types.split(",") if t.strip()]
    unknown = set(args.types) - VALID_TYPES
    if unknown:
        parser.error(f"unknown types: {', '.join(sorted(unknown))}")
    return args


def main(argv=None):
    args = _parse_args(sys.argv[1:] if argv is None else argv)

    with app.app_context():
        batches = find_batches(args.user, args.date_from, args.date_to, args.types or None)
        print(f"User {args.user}, {args.date_from}..{args.date_to}: found actions (batches): {len(batches)}")
        if not batches:
            return 0

        if not args.dry_run and not args.yes:
            answer = input("Восстановить? [y/N] ").strip().lower()
            if answer not in {"y", "yes", "д", "да"}:
                print("Cancelled.")
                return 1

        result = restore_user_deletions(
            args.user,
            args.date_from,
            args.date_to,
            entity_types=args.types or None,
            restored_by=args.restored_by,
            dry_run=args.dry_run,
            notify=args.notify,
        )

        for report in result["reports"]:
            if report["error"]:
                print(f"[{report['batchId']}] ERROR, batch was not changed: {report['error']}")
                continue
            for entry in report["entries"]:
                mark = "+" if entry["status"] == "restored" else "-"
                reason = f" ({entry['reason']})" if entry["reason"] else ""
                print(f"  {mark} {entry['entityType']} #{entry['entityId']}{reason}")

        mode = "DRY-RUN, no changes made" if args.dry_run else "completed"
        print(
            f"Summary ({mode}): batches {result['batches']}, "
            f"restored {result['restored']}, skipped {result['skipped']}, "
            f"batches with errors {len(result['failed_batches'])}"
        )
        return 1 if result["failed_batches"] else 0


if __name__ == "__main__":
    sys.exit(main())

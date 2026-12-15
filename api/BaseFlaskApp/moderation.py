"""Ручные действия модератора над очередью подозрительных.

    python moderation.py list
    python moderation.py clear --user 123     # вычеркнуть из подозрительных (+ снять автобан)
    python moderation.py ban --user 123       # аварийный бан аккаунта

Запускать в окружении BaseFlaskApp (те же env-переменные, что у restore_deleted.py).
Расписание автопроверки — SchedulerFlaskApp/tasks.py (moderation_check.py).
"""
import argparse
import sys

from routes import app
from db_config.config import SuspiciousUserDbTable, UserDbTable, db
from services.account_blocking import BlockingError, block_user, disconnect_blocked_user
from services.suspicious_users import clear_suspicion


def _list():
    rows = SuspiciousUserDbTable.query.order_by(SuspiciousUserDbTable.score.desc()).all()
    for row in rows:
        print(
            f"user={row.user_id} score={row.score:.2f} status={row.status} "
            f"next_check={row.next_check_at} summary={row.last_check_summary}"
        )
    print(f"total: {len(rows)}")
    return 0


def _clear(user_id):
    changed = clear_suspicion(user_id)
    print("cleared" if changed else "nothing to clear")
    return 0


def _ban(user_id):
    user = db.session.get(UserDbTable, user_id)
    if user is None:
        print("user not found")
        return 1
    try:
        block_user(user, "moderation")
    except BlockingError as exc:
        db.session.rollback()
        print(f"refused: {exc}")
        return 1
    db.session.commit()
    disconnect_blocked_user(user_id)
    print("banned")
    return 0


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("command", choices=["list", "clear", "ban"])
    parser.add_argument("--user", type=int)
    args = parser.parse_args(argv)
    if args.command != "list" and not args.user:
        parser.error("--user is required")
    with app.app_context():
        if args.command == "list":
            return _list()
        if args.command == "clear":
            return _clear(args.user)
        return _ban(args.user)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

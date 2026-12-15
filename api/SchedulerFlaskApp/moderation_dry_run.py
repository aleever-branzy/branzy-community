"""Калибровка порогов автомодерации на реальных сообщениях. Ничего не меняет в БД.

    SQLALCHEMY_DATABASE_URI=postgresql://... python moderation_dry_run.py --days 30 --limit 1000

Берёт последние сообщения за период, прогоняет их через OpenAI moderation и
печатает: сколько сообщений пробивает каждую категорию при разных порогах, и
примеры у границы текущих порогов (CATEGORY_THRESHOLDS в moderation_check.py).
Тексты выводятся в терминал целиком — не сохраняйте вывод в общие места.

Шедулер здесь не стартует (run.py запускает его при импорте), поэтому скрипт
собирает собственное минимальное Flask-приложение.
"""
import argparse
import os
import sys
from collections import defaultdict
from datetime import datetime, timedelta

from flask import Flask
from sqlalchemy import text

from db_config.config import db
from moderation_check import (
    CATEGORY_THRESHOLDS,
    _as_dict,
    _category_key,
    _moderate,
    _plain_text,
)

CHUNK = 25
LEVELS = (0.5, 0.7, 0.85, 0.95)
EXAMPLES = 15


def _load_messages(days, limit):
    since = datetime.utcnow() - timedelta(days=days)
    rows = db.session.execute(
        text(
            "SELECT id, user_id, message FROM messages_db_table "
            "WHERE registration_datetime >= :since AND COALESCE(deleted, false) = false "
            "AND kind = 'message' AND user_id IS NOT NULL "
            "ORDER BY id DESC LIMIT :limit"
        ),
        {"since": since, "limit": limit},
    ).all()
    items = [(row[0], row[1], _plain_text(row[2])) for row in rows]
    return [item for item in items if item[2]]


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--limit", type=int, default=1000)
    args = parser.parse_args(argv)

    uri = (os.environ.get("SQLALCHEMY_DATABASE_URI") or "").strip()
    if not uri:
        print("SQLALCHEMY_DATABASE_URI is required")
        return 1
    app = Flask(__name__)
    app.config["SQLALCHEMY_DATABASE_URI"] = uri
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    db.init_app(app)

    with app.app_context():
        items = _load_messages(args.days, args.limit)

    counts = {name: defaultdict(int) for name in CATEGORY_THRESHOLDS}
    near = []
    for start in range(0, len(items), CHUNK):
        chunk = items[start:start + CHUNK]
        results = _moderate([text_ for _, _, text_ in chunk])
        for (message_id, user_id, body), result in zip(chunk, results):
            scores = {_category_key(k): float(v or 0.0) for k, v in _as_dict(result.category_scores).items()}
            for name, threshold in CATEGORY_THRESHOLDS.items():
                score = scores.get(name, 0.0)
                for level in LEVELS:
                    if score >= level:
                        counts[name][level] += 1
                if score >= threshold * 0.8:
                    near.append((score, name, threshold, message_id, user_id, body))

    print(f"messages checked: {len(items)}")
    print("category".ljust(26) + "".join(f">={level}".rjust(8) for level in LEVELS) + "   current threshold")
    for name, threshold in CATEGORY_THRESHOLDS.items():
        print(name.ljust(26) + "".join(str(counts[name][level]).rjust(8) for level in LEVELS) + f"   {threshold}")
    print()
    print(f"closest to the threshold (top {EXAMPLES}):")
    for score, name, threshold, message_id, user_id, body in sorted(near, reverse=True)[:EXAMPLES]:
        flag = "HIT " if score >= threshold else "near"
        print(f"[{flag}] {name} {score:.2f}/{threshold} msg={message_id} user={user_id}: {body[:200]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

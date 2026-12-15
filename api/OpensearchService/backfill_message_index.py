"""Backfill ``branzy_messages_v1`` from the PostgreSQL source table."""

from __future__ import annotations

import os

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from db_config.config import MessagesDbTable
from message_updater import _upsert


def main():
    database_url = os.environ.get("SQLALCHEMY_DATABASE_URI", "")
    if not database_url:
        raise RuntimeError("SQLALCHEMY_DATABASE_URI is required for message backfill")

    engine = create_engine(database_url, pool_pre_ping=True)
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = session_factory()
    try:
        query = (
            session.query(MessagesDbTable)
            .filter(MessagesDbTable.deleted.isnot(True))
            .order_by(MessagesDbTable.id.asc())
        )
        count = 0
        for message in query.yield_per(100):
            _upsert(
                {
                    "message_id": message.id,
                    "chat_id": message.chat_id,
                    "project_id": getattr(message.chat_info, "project_id", None),
                    "task_id": message.task_id,
                    "user_id": message.user_id,
                    "answer_id": message.answer_id,
                    "kind": getattr(message, "kind", None) or "message",
                    "chat_kind": getattr(message.chat_info, "chat_kind", None),
                    "channel_type": getattr(message.chat_info, "channel_type", None),
                    "message": message.message or "",
                    "created_at": message.registration_datetime.isoformat()
                    if message.registration_datetime
                    else None,
                    "updated_at": message.update_datetime.isoformat()
                    if message.update_datetime
                    else None,
                }
            )
            count += 1
            if count % 100 == 0:
                print(f"Messages indexed: {count}")
        print(f"Messages indexed: {count}")
    finally:
        session.close()
        engine.dispose()


if __name__ == "__main__":
    main()

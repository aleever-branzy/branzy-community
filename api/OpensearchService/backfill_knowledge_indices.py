"""Backfill task chunk index from PostgreSQL."""

from db_config.config import TaskDbTable
from knowledge_updater import upsert_task, SessionLocal


def main():
    db = SessionLocal()
    try:
        task_ids = [row[0] for row in db.query(TaskDbTable.id).filter(TaskDbTable.deleted.is_(False)).order_by(TaskDbTable.id).all()]
    finally:
        db.close()

    print(f"Tasks: {len(task_ids)}")
    for index, task_id in enumerate(task_ids, start=1):
        upsert_task(task_id)
        if index % 100 == 0:
            print(f"Tasks indexed: {index}")


if __name__ == "__main__":
    main()

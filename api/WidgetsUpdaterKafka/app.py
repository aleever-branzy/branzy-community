"""
WidgetsUpdater — держит карточки задач (task_card) в сообщениях чата в
актуальном состоянии.

Карточка — снимок в messages.files_meta. API после изменения задачи шлёт
событие в Kafka; по любому из них снимок задачи собирается из базы заново,
записывается во все сообщения с этой карточкой и уходит открытым чатам
сокет-событием update_message_files_meta. Поэтому опоздавшие и повторные
события безопасны.
"""

import json
import logging
import os
import re
import sys
import time

from flask_socketio import SocketIO
from kafka import KafkaConsumer
from sqlalchemy import create_engine, text

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "BaseFlaskApp", "services"))
from task_priority import PRIORITY_INT_TO_TEXT, normalize_task_priority  # noqa: E402

log = logging.getLogger("widgets_updater")
log.setLevel(logging.INFO)
log.addHandler(logging.FileHandler("basic_logging.log"))
log.addHandler(logging.StreamHandler())  # в journalctl

BOOTSTRAP_SERVERS = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(",")
GROUP_ID = "widgets-updater-group"
TOPICS = (
    "update-task-card-people",
    "update-task-card-description",
    "update-task-name",
    "update-task-date-to",
    "update-task-priority",
    "update-task-column",
)
RECONNECT_DELAY_SEC = 5

# Правила совпадают с htmlToSnippet в клиентах, создающих карточку.
SNIPPET_LINES = 4
SNIPPET_CHARS = 240

engine = create_engine(
    os.environ.get("SQLALCHEMY_DATABASE_URI", ""),
    pool_pre_ping=True,
    pool_recycle=1800,
    connect_args={
        "application_name": os.environ.get("PGAPPNAME", "branzy_widgets_updater"),
    },
)

# Emit через Redis — тот же паттерн, что в MessageNotificationKafka.
socketio = SocketIO(message_queue=os.environ.get("SOCKETIO_REDIS_URL", "redis://127.0.0.1:6379/0"), async_mode="threading")


def build_snippet(html):
    value = re.sub(r"<br\s*/?>", "\n", html or "", flags=re.I)
    value = re.sub(r"</(p|div|li|h[1-6]|blockquote|pre|tr)>", r"\g<0>\n", value, flags=re.I)
    value = re.sub(r"<[^>]*>", "", value)
    value = (
        value.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
        .replace("&#39;", "'")
    )
    lines = [line.strip() for line in value.split("\n") if line.strip()]
    return "\n".join(lines[:SNIPPET_LINES])[:SNIPPET_CHARS] or None


def build_task_patch(connection, task_id):
    """Актуальные поля карточки; None — задачи нет или она удалена."""
    task = connection.execute(
        text(
            """
            SELECT t.name, t.project_id, t.date_to, t.priority,
                   c.name AS column_name, d.description
            FROM task_db_table t
            LEFT JOIN column_db_table c ON c.id = t.column_id
            LEFT JOIN description_db_table d ON d.task_id = t.id AND d.is_main
            WHERE t.id = :id AND t.deleted IS NOT TRUE
            """
        ),
        {"id": task_id},
    ).first()
    if task is None:
        return None

    # Участник «активен», пока состоит в проекте задачи (как в load_task).
    people = connection.execute(
        text(
            """
            SELECT l.user_id, l.is_responsible, u.first_name, u.user_pic
            FROM user_task_link_db_table l
            JOIN user_db_table u ON u.id = l.user_id
            WHERE l.task_id = :id
              AND EXISTS (
                SELECT 1 FROM user_project_link_db_table p
                WHERE p.project_id = :project_id AND p.user_id = l.user_id
              )
            ORDER BY l.id
            """
        ),
        {"id": task_id, "project_id": task.project_id},
    ).fetchall()

    def person(row):
        return {
            "userId": row.user_id,
            "userName": row.first_name or "",
            "userPic": row.user_pic or "",
        }

    responsible = next((row for row in people if row.is_responsible), None)
    return {
        "title": task.name or "",
        "projectId": task.project_id,
        "columnName": task.column_name,
        "dateTo": task.date_to.isoformat() if task.date_to else None,
        # Строкой: так приоритет читают все версии клиентов.
        "priority": PRIORITY_INT_TO_TEXT[normalize_task_priority(task.priority)],
        "description": build_snippet(task.description),
        "members": [person(row) for row in people],
        "assignee": person(responsible) if responsible else None,
    }


def refresh_task(task_id):
    """Обновляет все карточки задачи и оповещает чаты."""
    needle = json.dumps([{"kind": "task_card", "taskId": task_id}])
    updates = []
    with engine.begin() as connection:
        rows = connection.execute(
            text(
                """
                SELECT id, chat_id, files_meta
                FROM messages_db_table
                WHERE deleted = false AND files_meta @> CAST(:needle AS jsonb)
                FOR UPDATE
                """
            ),
            {"needle": needle},
        ).fetchall()
        if not rows:
            return
        patch = build_task_patch(connection, task_id)
        if patch is None:
            return

        for row in rows:
            files_meta = [
                {**item, **patch}
                if item.get("kind") == "task_card" and item.get("taskId") == task_id
                else item
                for item in row.files_meta
            ]
            if files_meta == row.files_meta:
                continue
            connection.execute(
                text("UPDATE messages_db_table SET files_meta = CAST(:meta AS jsonb) WHERE id = :id"),
                {"meta": json.dumps(files_meta), "id": row.id},
            )
            updates.append({
                "messageId": row.id,
                "chatId": row.chat_id,
                # patch — значения для карточки вида kind; filesMeta — полный
                # снимок на случай, если клиент не нашёл у себя карточку.
                "kind": "task_card",
                "entityId": task_id,
                "patch": patch,
                "filesMeta": files_meta,
            })

    # После коммита: клиент не должен увидеть то, чего ещё нет в базе.
    for update in updates:
        try:
            socketio.emit("update_message_files_meta", update, room=f"chat_{update['chatId']}")
        except Exception:
            log.exception("Socket emit failed for message %s", update["messageId"])


def refresh_all_cards():
    """При старте: догоняет всё, что изменилось, пока сервис не работал."""
    try:
        with engine.connect() as connection:
            task_ids = [
                row.task_id
                for row in connection.execute(
                    text(
                        """
                        SELECT DISTINCT (item->>'taskId')::int AS task_id
                        FROM messages_db_table m,
                             jsonb_array_elements(
                                 CASE WHEN jsonb_typeof(m.files_meta) = 'array'
                                      THEN m.files_meta ELSE '[]'::jsonb END
                             ) AS item
                        WHERE m.deleted = false
                          AND item->>'kind' = 'task_card'
                          AND item->>'taskId' IS NOT NULL
                        """
                    )
                )
            ]
        log.info("Refreshing cards of %s tasks", len(task_ids))
        for task_id in task_ids:
            try:
                refresh_task(task_id)
            except Exception:
                log.exception("Refresh failed for task %s", task_id)
    except Exception:
        log.exception("refresh_all_cards failed")


def consume():
    consumer = KafkaConsumer(
        *TOPICS,
        bootstrap_servers=BOOTSTRAP_SERVERS,
        auto_offset_reset="earliest",
        enable_auto_commit=True,
        group_id=GROUP_ID,
    )
    try:
        for message in consumer:
            try:
                refresh_task(int(json.loads(message.value)["task_id"]))
            except Exception:
                log.exception("Failed to handle %s", message.topic)
    finally:
        consumer.close()


def main():
    refresh_all_cards()
    # Kafka может подняться позже сервиса или перезапуститься на ходу.
    while True:
        try:
            consume()
        except Exception:
            log.exception("Consumer stopped, retrying in %ss", RECONNECT_DELAY_SEC)
        time.sleep(RECONNECT_DELAY_SEC)


if __name__ == "__main__":
    main()

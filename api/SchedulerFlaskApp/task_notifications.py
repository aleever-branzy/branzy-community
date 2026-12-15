import logging
from datetime import datetime, time, timedelta

from sqlalchemy import update

from db_config.config import (
    ColumnDbTable,
    ProjectDbTable,
    TaskDbTable,
    UserDbTable,
    UserTaskLinkDbTable,
    db,
)
from kafka_producer import _get_producer

log = logging.getLogger("main_server")

# Пуш уходит тем же топиком и тем же консьюмером, что и дедлайн-напоминания
# (MessageNotificationKafka/handlers/task_deadline_handler.py).
PUSH_TOPIC = "task-deadline-reminders"
PUSH_TYPE = "task_notify"
DEFAULT_DUE_TIME = time(12, 0)
# Максимальное «за сколько» — сутки; шире окна выборки задач по дате не нужно.
LOOKAHEAD = timedelta(days=2)
# Сервис лежал дольше этого — старые напоминания не досылаем, чтобы не слать пуш о прошлом.
LATE_GRACE = timedelta(minutes=30)


def _due_at(task):
    return datetime.combine(task.date_to, task.due_time or DEFAULT_DUE_TIME)


def process_task_notifications(now=None):
    """Находит задачи, у которых наступило время напоминания, и публикует пуш каждому активному
    подписчику. Задача «занимается» атомарным UPDATE notify_sent_at, поэтому параллельные запуски
    и повторы не дублируют пуш."""
    now = now or datetime.now()

    candidates = (
        db.session.query(TaskDbTable, ProjectDbTable)
        .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .filter(
            TaskDbTable.deleted.is_(False),
            TaskDbTable.notify_before_minutes.isnot(None),
            TaskDbTable.notify_sent_at.is_(None),
            TaskDbTable.date_to.isnot(None),
            TaskDbTable.date_to <= (now + LOOKAHEAD).date(),
            ColumnDbTable.column_type.is_(None),  # без finish / decline
        )
        .all()
    )

    producer = None
    claimed = 0
    published = 0
    for task, project in candidates:
        fire_at = _due_at(task) - timedelta(minutes=task.notify_before_minutes)
        if fire_at > now:
            continue

        # Занимаем напоминание: выигрывает тот, кто первым выставил notify_sent_at.
        result = db.session.execute(
            update(TaskDbTable)
            .where(TaskDbTable.id == task.id, TaskDbTable.notify_sent_at.is_(None))
            .values(notify_sent_at=now)
        )
        db.session.commit()
        if result.rowcount != 1:
            continue
        claimed += 1

        if now - fire_at > LATE_GRACE:
            log.info("Task notify skipped as stale: task_id=%s fire_at=%s", task.id, fire_at)
            continue

        users = (
            db.session.query(UserDbTable)
            .join(UserTaskLinkDbTable, UserTaskLinkDbTable.user_id == UserDbTable.id)
            .filter(
                UserTaskLinkDbTable.task_id == task.id,
                UserTaskLinkDbTable.active == True,  # noqa: E712
                UserDbTable.push_notifications == True,  # noqa: E712
            )
            .all()
        )
        if producer is None:
            producer = _get_producer()
        for user in users:
            event = {
                "type": PUSH_TYPE,
                "task_id": task.id,
                "project_id": task.project_id,
                "user_id": user.id,
                "task_name": task.name,
                "project_name": project.name,
                "minutes": task.notify_before_minutes,
            }
            try:
                producer.send(
                    PUSH_TOPIC,
                    key="{}:{}:notify".format(task.id, user.id).encode("utf-8"),
                    value=event,
                ).get(timeout=5)
                published += 1
            except Exception:
                log.exception("Task notify publish failed: task_id=%s user_id=%s", task.id, user.id)

    if claimed:
        log.info("Task notifications processed: claimed=%s push=%s", claimed, published)
    return {"claimed": claimed, "push": published}

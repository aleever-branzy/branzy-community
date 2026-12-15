import logging
from datetime import date, timedelta

from sqlalchemy import and_, or_

from db_config.config import (
    ColumnDbTable,
    ProjectDbTable,
    TaskDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from kafka_producer import _get_producer

log = logging.getLogger("main_server")

PUSH_TOPIC = "task-deadline-reminders"
MAIL_TOPIC = "task-deadline-mail-reminders"

# One job per trigger: it loads the tasks due for that trigger, then decides
# per user (from their own mail/push toggles) how to inform them. Delivery
# itself (SMTP, FCM/APNs) happens downstream in MessageNotificationKafka.
TRIGGERS = {
    "tomorrow": {
        "date_filter": lambda today: TaskDbTable.date_to == today + timedelta(days=1),
        "project_flag": UserProjectLinkDbTable.inform_about_upcoming_tasks,
        "push_type": "task_deadline_tomorrow",
        "mail_title": "Успейте завершить задачи до завтра",
    },
    "today": {
        "date_filter": lambda today: TaskDbTable.date_to == today,
        "project_flag": UserProjectLinkDbTable.inform_about_todays_tasks,
        "push_type": "task_deadline_today",
        "mail_title": "Сегодня истекает срок по задачам",
    },
    "expired": {
        "date_filter": lambda today: TaskDbTable.date_to < today,
        "project_flag": UserProjectLinkDbTable.inform_about_expired_tasks,
        "mail_title": "Список просроченных задач",
    },
}


def _rows_for_trigger(trigger):
    cfg = TRIGGERS[trigger]
    today = date.today()
    return (
        db.session.query(TaskDbTable, ProjectDbTable, UserDbTable)
        .join(UserTaskLinkDbTable, UserTaskLinkDbTable.task_id == TaskDbTable.id)
        .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .join(UserDbTable, UserDbTable.id == UserTaskLinkDbTable.user_id)
        .join(
            UserProjectLinkDbTable,
            and_(
                UserProjectLinkDbTable.project_id == TaskDbTable.project_id,
                UserProjectLinkDbTable.user_id == UserTaskLinkDbTable.user_id,
            ),
        )
        .filter(
            cfg["date_filter"](today),
            TaskDbTable.deleted.is_(False),
            ColumnDbTable.column_type.is_(None),  # Исключаю finish и decline
            UserTaskLinkDbTable.active == True,
            cfg["project_flag"] == True,
            or_(UserDbTable.mail_notification == True, UserDbTable.push_notifications == True),
        )
        .all()
    )


def process_task_trigger(trigger):
    """Load tasks due for `trigger`, then fan out push/mail Kafka events per user
    based on that user's own notification toggles."""
    cfg = TRIGGERS[trigger]
    rows = _rows_for_trigger(trigger)
    if not rows:
        return {"push": 0, "mail": 0}

    producer = _get_producer()
    push_published = 0
    mail_bucket = {}  # user_id -> {"projects": {project_id: {"project_name", "tasks": [...]}}}

    for task, project, user in rows:
        # Просроченные задачи напоминаем только по email. Пуши остаются
        # исключительно для ближайших дедлайнов: today и tomorrow.
        if user.push_notifications and trigger in ("tomorrow", "today"):
            event = {
                "type": cfg["push_type"],
                "task_id": task.id,
                "project_id": task.project_id,
                "user_id": user.id,
                "task_name": task.name,
                "project_name": project.name,
            }
            try:
                producer.send(
                    PUSH_TOPIC,
                    key="{}:{}".format(task.id, user.id).encode("utf-8"),
                    value=event,
                ).get(timeout=5)
                push_published += 1
            except Exception:
                log.exception(
                    "Task %s push publish failed: task_id=%s user_id=%s", trigger, task.id, user.id
                )

        if user.mail_notification:
            projects = mail_bucket.setdefault(user.id, {})
            bucket = projects.setdefault(
                task.project_id, {"project_name": project.name, "tasks": []}
            )
            bucket["tasks"].append({"id": task.id, "name": task.name})

    mail_published = 0
    for user_id, projects in mail_bucket.items():
        event = {
            "type": "task_reminder_mail",
            "trigger": trigger,
            "user_id": user_id,
            "mail_title": cfg["mail_title"],
            "expired": trigger == "expired",
            "projects": [
                {"project_id": project_id, **data} for project_id, data in projects.items()
            ],
        }
        try:
            producer.send(
                MAIL_TOPIC,
                key="{}:{}".format(trigger, user_id).encode("utf-8"),
                value=event,
            ).get(timeout=5)
            mail_published += 1
        except Exception:
            log.exception("Task %s mail publish failed: user_id=%s", trigger, user_id)

    log.info(
        "Task trigger '%s' processed: rows=%s push=%s mail=%s",
        trigger, len(rows), push_published, mail_published,
    )
    return {"push": push_published, "mail": mail_published}

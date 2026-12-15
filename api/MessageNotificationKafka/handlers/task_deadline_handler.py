import logging
import traceback

from db import Session
from receivers import get_user_channels
from i18n_setup import t
from push_i18n import send_localized_push
from utils import _safe_int

log = logging.getLogger("notifier")

_KEY_BY_TYPE = {
    "task_deadline_tomorrow": "tomorrow",
    "task_deadline_today": "today",
}

# Напоминание «за N минут» из поля Notify задачи: тот же топик, свой текст.
NOTIFY_TYPE = "task_notify"
_NOTIFY_KEYS = {0: "at_time", 5: "in_5m", 15: "in_15m", 30: "in_30m", 60: "in_1h", 120: "in_2h", 1440: "in_1d"}


def handle_task_deadline_reminders(consumer):
    """Deliver deadline pushes only for tomorrow and today triggers."""
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            push_type = str(event.get("type") or "task_deadline_today")

            # Do not deliver legacy overdue events that may still be waiting
            # in Kafka from before overdue pushes were disabled.
            if push_type not in _KEY_BY_TYPE and push_type != NOTIFY_TYPE:
                log.info("Skip unsupported task deadline push event: type=%s", push_type)
                continue

            task_id = _safe_int(event.get("task_id"))
            project_id = _safe_int(event.get("project_id"))
            user_id = _safe_int(event.get("user_id"))
            task_name = str(event.get("task_name") or "").strip() or "Branzy"
            project_name = str(event.get("project_name") or "").strip()

            if not task_id or not user_id:
                log.error("Bad task deadline event, skip: %s", event)
                continue

            session = Session()
            _, push_targets = get_user_channels(user_id, session)
            if not push_targets:
                continue

            if push_type == NOTIFY_TYPE:
                notify_key = _NOTIFY_KEYS.get(_safe_int(event.get("minutes")), "generic")
                build = lambda locale: (  # noqa: E731
                    task_name,
                    t(f"task_notify.{notify_key}", locale),
                    t("task_notify.subtitle", locale),
                )
            else:
                when = _KEY_BY_TYPE[push_type]
                build = lambda locale: (  # noqa: E731
                    task_name,
                    t(f"task_deadline.{when}_body", locale),
                    t(f"task_deadline.{when}_subtitle", locale),
                )
            send_localized_push(
                session,
                push_targets,
                build,
                {
                    "payloadVersion": 1,
                    "type": push_type,
                    "targetType": "task",
                    "targetId": task_id,
                    "projectId": project_id,
                    "taskId": task_id,
                    "projectName": project_name,
                    "channelId": "task_deadlines",
                },
            )
        except Exception as exc:
            if session:
                session.rollback()
            log.error("Error in task deadline reminder handler: %s\n%s", exc, traceback.format_exc())
        finally:
            if session:
                session.close()

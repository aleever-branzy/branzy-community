"""Уведомления о согласованиях: пуш и письмо одному адресату (топик approval-events).

События публикуют BaseFlaskApp и SchedulerFlaskApp (approval_flow.kafka_events).
"""
import html
import logging
import traceback

from app_settings import BRANZY_WEB_BASE_URL
from db import Session
from i18n_setup import t
from push_i18n import send_localized_push
from receivers import get_user_channels
from senders.mail_sender import send_mail_from_template
from utils import _safe_int

log = logging.getLogger("notifier")

# assigned — прислали на согласование, reminder — скоро срок, auto — срок вышел и
# засчитано согласие, approved / rejected — итог для автора, assignment — исполнителю
# отправили согласованное поручение, assignment_returned — исполнитель вернул его автору.
# request_* — про заявку: request_assigned исполнителям, request_task_created заявителю,
# request_no_executors и request_form_broken администраторам компании.
TYPES = (
    "assigned", "reminder", "auto", "approved", "rejected", "assignment", "assignment_returned",
    "request_assigned", "request_task_created", "request_no_executors",
    "request_form_broken",
)


def handle_approval_event(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            kind = str(event.get("type") or "")
            task_id = _safe_int(event.get("task_id"))
            project_id = _safe_int(event.get("project_id"))
            user_id = _safe_int(event.get("user_id"))
            request_id = _safe_int(event.get("request_id"))
            if kind not in TYPES or not (task_id or request_id) or not user_id:
                log.error("Bad approval event, skip: %s", event)
                continue
            task_name = str(event.get("task_name") or "").strip() or "Branzy"
            actor_name = str(event.get("actor_name") or "").strip()
            # Заявителю задача на чужой доске недоступна — ведём его в заявку.
            if kind == "request_task_created":
                task_id = None
            # Пока задачи нет, открывать нечего, кроме самой заявки.
            target_type, target_id = ("task", task_id) if task_id else ("request", request_id)
            # «Задача согласована» заявке не подходит: у неё свои тексты.
            text_key = kind
            if request_id and kind in ("assigned", "approved", "rejected"):
                # request_assigned занят исполнителями, согласующим — request_waiting.
                text_key = "request_waiting" if kind == "assigned" else f"request_{kind}"
            subtitle_key = "requestSubtitle" if request_id else None

            session = Session()
            mail_targets, push_targets = get_user_channels(user_id, session)

            if push_targets:
                def build(locale):
                    body = t(f"approval.{text_key}", locale)
                    if kind in ("assigned", "assignment", "assignment_returned") and actor_name:
                        body = f"{actor_name}: {body}"
                    comment = str(event.get("comment") or "").strip()
                    if comment:
                        body = f"{body} — {comment[:200]}"
                    subtitle = "assignmentSubtitle" if kind.startswith("assignment") else "subtitle"
                    return task_name, body, t(f"approval.{subtitle_key or subtitle}", locale)

                send_localized_push(
                    session,
                    push_targets,
                    build,
                    {
                        "payloadVersion": 1,
                        "type": f"approval_{kind}",
                        "targetType": target_type,
                        "targetId": target_id,
                        "requestId": request_id,
                        "projectId": project_id,
                        "taskId": task_id,
                        "approvalId": _safe_int(event.get("approval_id")),
                        "channelId": "task_deadlines",
                    },
                )

            if mail_targets:
                # Без project=: согласующий часто не участник проекта, а задача открывается и так.
                url = (
                    f"{BRANZY_WEB_BASE_URL}/web_app/tasks?task={task_id}"
                    if task_id
                    else f"{BRANZY_WEB_BASE_URL}/web_app/requests?request={request_id}"
                )
                send_mail_from_template(
                    mail_targets,
                    "approval_mail",
                    lambda locale: {
                        "headline": t(f"approval.{text_key}", locale),
                        "task_name": html.escape(task_name),
                        # тема письма — не HTML, имя идёт без экранирования
                        "title_name": task_name,
                        "button": t("approval.open" if task_id else "approval.openRequest", locale),
                        "url": html.escape(url, quote=True),
                    },
                )
        except Exception as exc:
            if session:
                session.rollback()
            log.error("Error in approval handler: %s\n%s", exc, traceback.format_exc())
        finally:
            if session:
                session.close()

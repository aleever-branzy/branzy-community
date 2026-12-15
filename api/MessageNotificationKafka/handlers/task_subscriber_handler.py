import logging
import traceback

from config import TaskDbTable, UserDbTable
from db import Session
from receivers import get_user_channels
from counters import increment_changes_counters, safe_add_change, task_exists
from senders.mail_sender import send_mail_async
from push_i18n import send_localized_push
from i18n_setup import render_mail, t
from utils import _safe_int
from app_settings import APP_MODE

log = logging.getLogger("notifier")


def _notify_addressee(session, event, template_key, change_text, change_params):
    """change_text: callable(locale) -> short text for the change counter."""
    """
    Records a change entry and (if addressee != initiator) sends notifications
    to the addressee via all channels they have enabled.
    """
    addressee_id = _safe_int(event.get("user_addresser_id"))
    initiator_id = _safe_int(event.get("user_initiator_id"))
    task_id = _safe_int(event.get("task_id"))
    project_id = _safe_int(event.get("project_id"))

    if not addressee_id or not task_id:
        return

    safe_add_change(
        session, user_id=initiator_id, task_id=task_id,
        change_key=template_key, change_params=change_params,
    )

    if addressee_id == initiator_id:
        return

    if not task_exists(session, task_id):
        return

    task = session.query(TaskDbTable.name).filter(TaskDbTable.id == task_id).first()
    task_name = task[0] if task else ""

    mail_targets, app_push_targets = get_user_channels(addressee_id, session)

    if mail_targets or app_push_targets:
        increment_changes_counters(
            project_id=project_id,
            task_id=task_id,
            receiver_ids=[addressee_id],
            session=session,
            change_action=change_text,
            sender_id=initiator_id,
        )

    template_data = {
        "project_id": project_id,
        "task_id": task_id,
        "task_name": task_name,
        "user_initiator_name": event.get("user_initiator_name") or "",
        "role": event.get("role") or "",
    }

    send_mail_async(mail_targets, template_key, template_data)

    push_payload = {
        "payloadVersion": 1,
        "type": "task_subscriber",
        "targetType": "task",
        "targetId": task_id,
        "projectId": project_id,
        "taskId": task_id,
    }
    push_title = task_name or "Branzy"

    def _texts(locale):
        # The mail "title" doubles as the push body, rendered per recipient.
        push_body, _unused_body = render_mail(template_key, locale, template_data)
        return push_title, push_body

    send_localized_push(session, app_push_targets, _texts, push_payload)


def handle_add_subscriber(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] add-subscriber-to-task received: task_id=%s addressee_id=%s",
                     event.get("task_id"), event.get("user_addresser_id"))
            if APP_MODE != "production":
                print("[KAFKA] add-subscriber-to-task received:", event, flush=True)
            addressee_id = _safe_int(event.get("user_addresser_id"))
            if not addressee_id:
                continue

            session = Session()
            user = session.query(UserDbTable).filter_by(id=addressee_id).first()
            if not user:
                continue

            _notify_addressee(
                session=session,
                event=event,
                template_key="add_subscriber",
                change_text=lambda locale, _n=user.first_name: t(
                    "change_action.add_subscriber", locale, user=_n),
                change_params={"user_name": user.first_name},
            )
        except Exception as e:
            log.error("Error in add-subscriber handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass


def handle_remove_subscriber(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] remove-subscriber-from-task received: task_id=%s addressee_id=%s",
                     event.get("task_id"), event.get("user_addresser_id"))
            if APP_MODE != "production":
                print("[KAFKA] remove-subscriber-from-task received:", event, flush=True)
            addressee_id = _safe_int(event.get("user_addresser_id"))
            if not addressee_id:
                continue

            session = Session()
            user = session.query(UserDbTable).filter_by(id=addressee_id).first()
            if not user:
                continue

            _notify_addressee(
                session=session,
                event=event,
                template_key="remove_subscriber",
                change_text=lambda locale, _n=user.first_name: t(
                    "change_action.remove_subscriber", locale, user=_n),
                change_params={"user_name": user.first_name},
            )
        except Exception as e:
            log.error("Error in remove-subscriber handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass


def handle_update_subscriber_role(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] update-susbscriber-role received: task_id=%s addressee_id=%s",
                     event.get("task_id"), event.get("user_addresser_id"))
            if APP_MODE != "production":
                print("[KAFKA] update-susbscriber-role received:", event, flush=True)
            addressee_id = _safe_int(event.get("user_addresser_id"))
            if not addressee_id:
                continue

            session = Session()
            user = session.query(UserDbTable).filter_by(id=addressee_id).first()
            if not user:
                continue

            _notify_addressee(
                session=session,
                event=event,
                template_key="add_role",
                change_text=lambda locale, _n=user.first_name, _r=event.get("role") or "": t(
                    "change_action.add_role", locale, user=_n, role=_r),
                change_params={"user_name": user.first_name, "role": event.get("role") or ""},
            )
        except Exception as e:
            log.error("Error in update-role handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass

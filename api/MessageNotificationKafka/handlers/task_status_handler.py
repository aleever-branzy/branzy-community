import logging
import traceback

from config import TaskDbTable, ColumnDbTable
from db import Session
from receivers import get_task_receivers
from counters import increment_changes_counters
from senders.mail_sender import send_mail_async
from senders.push_sender import send_app_push
from i18n_setup import t
from utils import _safe_int
from app_settings import APP_MODE

log = logging.getLogger("notifier")


def _dispatch(session, task_id, project_id, sender_id,
              task_name, column_name, template_key, change_action):
    mail_targets, app_push_targets = get_task_receivers(
        task_id=task_id,
        sender_id=sender_id,
        session=session,
    )

    if not mail_targets and not app_push_targets:
        return

    # Collect all receiver IDs for counter update
    from config import UserTaskLinkDbTable, UserDbTable
    receiver_ids = [
        row[0] for row in session.query(UserTaskLinkDbTable.user_id)
        .filter(
            UserTaskLinkDbTable.task_id == task_id,
            UserTaskLinkDbTable.active == True,
            UserTaskLinkDbTable.user_id != sender_id,
        ).all()
    ]

    if receiver_ids:
        increment_changes_counters(
            project_id=project_id,
            task_id=task_id,
            receiver_ids=receiver_ids,
            session=session,
            change_action=change_action,
            sender_id=sender_id,
        )

    task_data = {
        "task_name": task_name,
        "status": column_name,
        "column_name": column_name,
        "project_id": project_id,
        "task_id": task_id,
    }
    send_mail_async(mail_targets, template_key, task_data)


    push_payload = {
        "payloadVersion": 1,
        "type": "task_status",
        "targetType": "task",
        "targetId": task_id,
        "projectId": project_id,
        "taskId": task_id,
    }
    push_title = task_name or "Branzy"
    push_body = column_name or ""

    send_app_push(app_push_targets, push_title, push_body, push_payload)


def handle_update_column(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] update-task-column received: task_id=%s project_id=%s",
                     event.get("task_id"), event.get("project_id"))
            if APP_MODE != "production":
                print("[KAFKA] update-task-column received:", event, flush=True)
            task_id = _safe_int(event.get("task_id"))
            project_id = _safe_int(event.get("project_id"))
            sender_id = _safe_int(event.get("user_id"))
            column_name = event.get("column_name") or ""
            move_direction = event.get("move_direction") or ""

            if not task_id or not project_id or not sender_id:
                log.error("Bad column event payload, skip: %s", event)
                continue

            session = Session()
            task = session.query(TaskDbTable.name).filter(TaskDbTable.id == task_id).first()
            task_name = task[0] if task else ""

            _dispatch(
                session=session,
                task_id=task_id,
                project_id=project_id,
                sender_id=sender_id,
                task_name=task_name,
                column_name=column_name,
                template_key="update_column",
                change_action=move_direction,
            )

        except Exception as e:
            log.error("Error in update-column handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass


def handle_update_column_success_status(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] update-task-column-success-status received: task_id=%s project_id=%s",
                     event.get("task_id"), event.get("project_id"))
            if APP_MODE != "production":
                print("[KAFKA] update-task-column-success-status received:", event, flush=True)
            task_id = _safe_int(event.get("task_id"))
            project_id = _safe_int(event.get("project_id"))
            sender_id = _safe_int(event.get("user_id"))
            column_id = _safe_int(event.get("column_id"))
            success_status = bool(event.get("status"))
            task_name = str(event.get("task_name") or "").strip()

            if not task_id or not project_id or not sender_id:
                log.error("Bad success-status event payload, skip: %s", event)
                continue

            session = Session()

            if not task_name:
                task = session.query(TaskDbTable.name).filter(TaskDbTable.id == task_id).first()
                task_name = task[0] if task else ""

            column_name = ""
            if column_id:
                col = session.query(ColumnDbTable.name).filter(ColumnDbTable.id == column_id).first()
                column_name = col[0] if col else ""

            if success_status:
                template_key = "update_column_status_to_success"
                change_action = lambda locale, _c=column_name: t(
                    "change_action.work_completed", locale, column=_c)
            else:
                template_key = "update_column_status_to_default"
                change_action = lambda locale, _c=column_name: t(
                    "change_action.work_resumed", locale, column=_c)

            _dispatch(
                session=session,
                task_id=task_id,
                project_id=project_id,
                sender_id=sender_id,
                task_name=task_name,
                column_name=column_name,
                template_key=template_key,
                change_action=change_action,
            )

        except Exception as e:
            log.error("Error in column-success-status handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass

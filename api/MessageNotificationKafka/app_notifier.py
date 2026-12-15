import logging
import threading

from kafka import KafkaConsumer
from app_settings import APP_MODE, PUSH_PROVIDER, KAFKA_BOOTSTRAP
from utils import json_deserializer

from handlers.message_handler import handle_message_event
from handlers.task_status_handler import handle_update_column, handle_update_column_success_status
from handlers.task_subscriber_handler import (
    handle_add_subscriber,
    handle_remove_subscriber,
    handle_update_subscriber_role,
)
from handlers.welcome_handler import handle_welcome_new_user
from handlers.email_verification_handler import handle_email_verification_code
from handlers.project_invite_handler import handle_project_invite
from handlers.company_invite_handler import handle_company_invite
from handlers.badge_sync_handler import handle_badge_sync_event
from handlers.task_deadline_handler import handle_task_deadline_reminders
from handlers.task_deadline_mail_handler import handle_task_deadline_mail_reminders
from handlers.approval_handler import handle_approval_event


# ---------------------------------------------------------
# LOGGING
# ---------------------------------------------------------
log = logging.getLogger("notifier")
log.setLevel(logging.INFO)

fh = logging.FileHandler("basic_logging.log")
fh.setFormatter(logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s"))
log.addHandler(fh)

# Propagate to root so all sub-loggers (senders.*, handlers.*) go to the same file
logging.getLogger("senders").setLevel(logging.INFO)
logging.getLogger("handlers").setLevel(logging.INFO)
for name in ("senders.mail_sender", "senders.push_sender",
             "handlers.message_handler", "handlers.task_status_handler",
             "handlers.task_subscriber_handler",
             "handlers.welcome_handler", "handlers.project_invite_handler",
             "handlers.email_verification_handler",
             "handlers.task_deadline_handler", "handlers.task_deadline_mail_handler",
             "handlers.approval_handler"):
    child = logging.getLogger(name)
    child.setLevel(logging.INFO)
    child.addHandler(fh)


# ---------------------------------------------------------
# KAFKA CONSUMERS
# ---------------------------------------------------------
def _consumer(topic, group_id, offset="earliest", enable_auto_commit=True):
    return KafkaConsumer(
        topic,
        bootstrap_servers=KAFKA_BOOTSTRAP,
        auto_offset_reset=offset,
        enable_auto_commit=enable_auto_commit,
        group_id=group_id,
        value_deserializer=json_deserializer,
    )


def main():
    log.info(
        "Notifier started | mode=%s | push_provider=%s",
        APP_MODE, PUSH_PROVIDER,
    )

    threads = [
        # Messages
        threading.Thread(
            target=handle_message_event,
            args=(_consumer("messages", "multiple-user-notifier-group"),),
            name="messages",
            daemon=False,
        ),
        # Task status
        threading.Thread(
            target=handle_update_column,
            args=(_consumer("update-task-column", "multiple-user-notifier-group"),),
            name="update-task-column",
            daemon=False,
        ),
        threading.Thread(
            target=handle_update_column_success_status,
            args=(_consumer("update-task-column-success-status", "multiple-user-notifier-group"),),
            name="update-task-column-success-status",
            daemon=False,
        ),
        # Task subscriber events
        threading.Thread(
            target=handle_add_subscriber,
            args=(_consumer("add-subscriber-to-task", "one-user-notifier-group"),),
            name="add-subscriber",
            daemon=False,
        ),
        threading.Thread(
            target=handle_remove_subscriber,
            args=(_consumer("remove-subscriber-from-task", "one-user-notifier-group"),),
            name="remove-subscriber",
            daemon=False,
        ),
        threading.Thread(
            target=handle_update_subscriber_role,
            args=(_consumer("update-susbscriber-role", "one-user-notifier-group"),),
            name="update-subscriber-role",
            daemon=False,
        ),
        # Welcome (email always)
        threading.Thread(
            target=handle_welcome_new_user,
            args=(_consumer("welcome-new-user", "one-user-notifier-group"),),
            name="welcome",
            daemon=False,
        ),
        # Email verification codes: signup / login / profile email change
        threading.Thread(
            target=handle_email_verification_code,
            args=(_consumer("email-verification-code", "one-user-notifier-group"),),
            name="email-verification-code",
            daemon=False,
        ),
        # Project invite
        threading.Thread(
            target=handle_project_invite,
            args=(_consumer("project-invite", "project-invite-notifier-group"),),
            name="project-invite",
            daemon=False,
        ),
        threading.Thread(
            target=handle_company_invite,
            args=(_consumer("company-invite", "company-invite-notifier-group"),),
            name="company-invite",
            daemon=False,
        ),
        # A read / mark-unread action can happen on web or another device.
        # Keep inactive iOS clients' icon badges in sync too.
        threading.Thread(
            target=handle_badge_sync_event,
            args=(_consumer("sync-ios-badge", "sync-ios-badge-notifier-group"),),
            name="sync-ios-badge",
            daemon=False,
        ),
        # Task deadline reminders (tomorrow / today / overdue) — push
        threading.Thread(
            target=handle_task_deadline_reminders,
            args=(_consumer("task-deadline-reminders", "task-deadline-notifier-group"),),
            name="task-deadline-reminders",
            daemon=False,
        ),
        # Согласования: пуш и письмо
        threading.Thread(
            target=handle_approval_event,
            args=(_consumer("approval-events", "approval-notifier-group"),),
            name="approval-events",
            daemon=False,
        ),
        # Task deadline reminders — aggregated email
        threading.Thread(
            target=handle_task_deadline_mail_reminders,
            args=(_consumer(
                "task-deadline-mail-reminders",
                "task-deadline-mail-notifier-group",
                enable_auto_commit=False,
            ),),
            name="task-deadline-mail-reminders",
            daemon=False,
        ),
    ]

    for t in threads:
        t.start()
    log.info("Started %d threads: %s", len(threads), [t.name for t in threads])

    for t in threads:
        t.join()


if __name__ == "__main__":
    main()

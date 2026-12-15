import logging
import traceback

from sqlalchemy import func

from config import UserDbTable
from db import Session
from senders.mail_sender import send_mail_from_template

log = logging.getLogger("notifier")


def handle_project_invite(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            email = event.get("email", "")
            project_name = event.get("project_name", "")
            inviter_name = event.get("inviter_name", "")
            user_exists = event.get("user_exists", True)

            template_key = "project_invite" if user_exists else "project_invite_new_user"
            data = {
                "inviter_name": inviter_name,
                "project_name": project_name,
            }

            language = None
            if user_exists and email:
                session = Session()
                language = (
                    session.query(UserDbTable.language)
                    .filter(func.lower(UserDbTable.email) == str(email).strip().lower())
                    .scalar()
                )

            send_mail_from_template(
                targets=[{"email": email, "language": language}],
                template_key=template_key,
                data=data,
            )

        except Exception as e:
            log.error("Error in project_invite handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass

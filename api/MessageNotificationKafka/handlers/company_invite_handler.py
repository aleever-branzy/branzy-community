import logging
from html import escape

from sqlalchemy import func
from config import UserDbTable
from db import Session
from senders.mail_sender import send_mail_from_template

log = logging.getLogger("notifier")


def handle_company_invite(consumer):
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            email = str(event.get("email") or "").strip().lower()
            if not email:
                continue
            session = Session()
            language = session.query(UserDbTable.language).filter(func.lower(UserDbTable.email) == email).scalar()
            send_mail_from_template(targets=[{"email": email, "language": language}],
                template_key="company_invite", data={"inviter_name": escape(str(event.get("inviter_name") or "")),
                                                     "company_name": escape(str(event.get("company_name") or ""))})
        except Exception:
            log.exception("Error in company invitation handler")
        finally:
            if session:
                session.close()

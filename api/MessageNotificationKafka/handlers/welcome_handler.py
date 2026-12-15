import logging
import traceback

from config import UserDbTable
from db import Session
from i18n_setup import SUPPORTED_LOCALES
from mail_templates import render_welcome_mail
from senders.mail_sender import send_mail
from utils import _safe_int
from app_settings import APP_MODE

log = logging.getLogger("notifier")


def handle_welcome_new_user(consumer):
    """
    Sends the "Welcome to Branzy!" email to a new account: self-registration
    (password / Google / Apple) and SCIM provisioning share this one path.
    Always email — no push, no preference check. English unless the user picked Russian at signup.
    """
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            log.info("[KAFKA] welcome-new-user received: user_id=%s", event.get("user_id"))
            if APP_MODE != "production":
                print("[KAFKA] welcome-new-user received:", event, flush=True)
            user_id = _safe_int(event.get("user_id"))
            if not user_id:
                continue

            session = Session()
            user = session.query(UserDbTable).filter_by(id=user_id).first()
            if not user or not user.email:
                continue

            # Not user.language: its default is "ru", indistinguishable from a
            # deliberate choice. The event carries only an explicit choice.
            language = str(event.get("language") or "").strip().lower()
            subject, body = render_welcome_mail(
                language if language in SUPPORTED_LOCALES else "en",
                user.email,
                first_name=user.first_name,
                source=event.get("source") or "signup",
            )
            send_mail([user.email], subject, body)

        except Exception as e:
            log.error("Error in welcome handler: %s\n%s", e, traceback.format_exc())
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass

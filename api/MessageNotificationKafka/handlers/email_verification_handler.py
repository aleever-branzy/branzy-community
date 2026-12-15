import logging
import os
import traceback

from senders.mail_sender import send_mail_from_template

log = logging.getLogger("notifier")


def handle_email_verification_code(consumer):
    """Sends a one-time email verification code (signup / login / profile
    email change — see BaseFlaskApp/services/email_verification.py).

    allow_unverified=True is required here: the whole point of this code is
    to prove ownership of an address that isn't verified yet — filtering by
    email_verified (the default) would silently drop every one of these.

    language: threaded through from the Flask side (client's own i18n for
    signup, before any user row exists; user.language for login/profile —
    see BaseFlaskApp/services/email_verification.py). Missing/unknown falls
    back to "ru" in render_mail.
    """
    for message in consumer:
        try:
            event = message.value or {}
            email = str(event.get("email") or "").strip().lower()
            code = str(event.get("code") or "").strip()
            if not email or not code:
                continue

            # Самостоятельное развёртывание без SMTP: письмо отправить некуда, поэтому код
            # выводим в лог сервиса (`./start.sh codes`). На проде INFO_MAIL_PASSWORD задан — ветка не срабатывает.
            if not (os.environ.get("INFO_MAIL_PASSWORD") or "").strip():
                print(f"[EMAIL CODE] {email} -> {code}  (SMTP не настроен, письмо не отправлено)", flush=True)
                continue

            send_mail_from_template(
                targets=[{"email": email, "language": event.get("language")}],
                template_key="email_verification_code",
                data={"code": code, "digits": len(code)},
                allow_unverified=True,
            )
        except Exception as e:
            log.error("Error in email_verification handler: %s\n%s", e, traceback.format_exc())

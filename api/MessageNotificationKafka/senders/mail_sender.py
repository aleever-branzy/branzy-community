import logging
from concurrent.futures import ThreadPoolExecutor
from app_settings import APP_MODE, EXECUTOR_MAX_WORKERS
from classes.Mail import Mail
from sqlalchemy import func
from config import UserDbTable
from db import Session
from i18n_setup import render_mail, DEFAULT_LOCALE

log = logging.getLogger("notifier")

_mail = Mail()
_executor = ThreadPoolExecutor(max_workers=EXECUTOR_MAX_WORKERS)


def _ensure_executor():
    global _executor
    if getattr(_executor, "_shutdown", False):
        _executor = ThreadPoolExecutor(max_workers=EXECUTOR_MAX_WORKERS)
    return _executor


def _filter_unverified_emails(emails):
    normalized = {
        str(email or "").strip().lower()
        for email in emails
        if str(email or "").strip()
    }
    if not normalized:
        return []

    session = None
    try:
        session = Session()
        rows = (
            session.query(func.lower(UserDbTable.email), UserDbTable.email_verified)
            .filter(func.lower(UserDbTable.email).in_(normalized))
            .all()
        )
        unverified = {
            email for email, verified in rows if not bool(verified)
        }
        filtered = [
            email for email in emails
            if str(email or "").strip().lower() not in unverified
        ]
        blocked = [email for email in emails if email not in filtered]
        if blocked:
            log.info("MAIL SKIP | unverified recipients=%s", blocked)
        return filtered
    except Exception:
        # Не отправляем уведомления, если состояние в БД нельзя проверить.
        log.exception("MAIL SKIP | failed to check email verification state")
        return []
    finally:
        if session:
            session.close()


def send_mail(emails, subject, body, allow_unverified=False):
    """Synchronous batch mail send. Returns list of delivered addresses."""
    if not emails:
        return []

    if not allow_unverified:
        emails = _filter_unverified_emails(emails)
        if not emails:
            return []

    if APP_MODE != "production":
        print("MAIL DEBUG | TO: {} | SUBJECT: {} | BODY: {}".format(emails, subject, body), flush=True)
        return list(emails)

    log.info("MAIL SEND | to=%s | subject=%s", emails, subject)
    delivered = _mail.send_multiple_mail(emails, subject, body) or []
    if len(delivered) != len(emails):
        failed = [e for e in emails if e not in delivered]
        log.warning("MAIL SEND | incomplete: requested=%d delivered=%d failed=%s",
                    len(emails), len(delivered), failed)
    else:
        log.info("MAIL SEND | ok: delivered=%d subject=%s", len(delivered), subject)
    return delivered


def _normalize_targets(targets):
    """
    targets: mix of plain email strings and {"email", "language"} dicts (see
    receivers.py). Returns [(email, locale), ...], deduplicated by email.
    Locale is whatever the target carries; render_mail falls back to
    DEFAULT_LOCALE ("ru") for anything missing/unknown, which matches the
    pre-i18n behaviour for users who haven't picked a language yet.
    """
    normalized = []
    seen = set()
    for item in targets or []:
        if isinstance(item, dict):
            email = str(item.get("email") or "").strip().lower()
            locale = item.get("language")
        else:
            email = str(item or "").strip().lower()
            locale = None
        if not email or email in seen:
            continue
        seen.add(email)
        normalized.append((email, locale or DEFAULT_LOCALE))
    return normalized


def _group_by_locale(normalized_targets):
    groups = {}
    for email, locale in normalized_targets:
        groups.setdefault(locale, []).append(email)
    return groups


def send_mail_from_template(targets, template_key, data, allow_unverified=False):
    """
    Renders a locales/*.yml template per recipient's language and sends it.

    targets: list of plain emails or {"email", "language"} dicts (mixed
        languages are grouped and rendered separately).
    template_key: top-level key in locales/en.yml & ru.yml (former
        MESSAGING_OPTIONS key), e.g. "welcome_new_user".
    data: dict of interpolation values, or a callable data(locale) -> dict
        for templates whose text itself depends on the recipient's language
        (see message_handler.py's per-locale link_label/fallback names).
    """
    normalized = _normalize_targets(targets)
    if not normalized:
        return []

    delivered = []
    for locale, emails in _group_by_locale(normalized).items():
        locale_data = data(locale) if callable(data) else data
        subject, body = render_mail(template_key, locale, locale_data)
        delivered.extend(
            send_mail(emails, subject, body, allow_unverified=allow_unverified)
        )
    return delivered


def send_mail_async(targets, template_key, data, allow_unverified=False):
    """Fire-and-forget template mail. Does not block the caller."""
    if not targets:
        return

    def _worker():
        try:
            send_mail_from_template(
                targets,
                template_key,
                data,
                allow_unverified=allow_unverified,
            )
        except Exception as e:
            log.error("Async mail send failed: %s", e)

    try:
        _ensure_executor().submit(_worker)
    except RuntimeError:
        try:
            _worker()
        except Exception as e:
            log.error("Inline mail send failed: %s", e)


def send_mail_with_ics(recipients, subject, body, ics_text, method="REQUEST"):
    """Synchronous calendar-invite send (always email, ignores APP_MODE guard)."""
    if not recipients:
        return

    recipients = _filter_unverified_emails(recipients)
    if not recipients:
        return

    if APP_MODE != "production":
        print("CALENDAR INVITE DEBUG | RECIPIENTS: {} | METHOD: {} | SUBJECT: {} | BODY: {}".format(
            recipients, method, subject, body), flush=True)
        return

    _mail.send_mail_with_ics(
        recipients=recipients,
        subject=subject,
        body=body,
        ics_text=ics_text,
        method=method,
    )

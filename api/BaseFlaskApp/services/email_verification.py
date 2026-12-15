"""Email ownership codes — one table, three flavors.

- Signup: user_id IS NULL, one active row per email (the account doesn't
  exist yet, so there is no user row to key off of).
- Login: user_id is set, purpose='login' — passwordless sign-in for an
  existing, currently logged-out user (replaces the old magic-link and
  reset-password-by-link flows).
- Profile: user_id is set, purpose='profile' — changing/re-verifying the
  email of a currently logged-in user.

`login` and `profile` are mutually exclusive by auth state in practice (you
can't be both logged out requesting a login code and logged in changing
your email on the same account), but `purpose` keeps them from silently
overwriting each other's row on the rare cross-device overlap.

A partial unique index on each side (see the migration in support_scripts/)
keeps the DB itself from ever holding two active rows for the same email
(signup) or the same (user, purpose) pair (login/profile).
"""
from datetime import datetime, timedelta
import hashlib
import hmac
import math
import re
import secrets

from flask import current_app
from sqlalchemy.exc import IntegrityError

from services.user_languages import SUPPORTED_USER_LANGUAGES

from db_config.config import db, EmailVerificationDbTable
from support_functions import _safe_kafka_send

RESEND_SECONDS = 60
CODE_LIFETIME_SECONDS = 600
PROOF_LIFETIME_SECONDS = 1800
MAX_ATTEMPTS = 5
# 6 digits (1,000,000 combos) instead of 4 (10,000) — 4 was brute-forceable
# within the existing per-email send-rate limits over a few days.
CODE_DIGITS = 6


class EmailCodeError(Exception):
    def __init__(self, message, status=400, retry_after=None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


def normalize_email(value):
    email = str(value or "").strip().lower()
    if len(email) > 255 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise EmailCodeError("Enter a valid email address")
    return email


def _code_hash(token, code):
    # A keyed hash prevents offline enumeration of the 10,000 possible codes.
    return hmac.new(
        str(current_app.config["SECRET_KEY"]).encode(),
        f"{token}:{code}".encode(), hashlib.sha256,
    ).hexdigest()


def _check_code(stored_hash, token, code):
    return bool(stored_hash) and re.fullmatch(fr"[0-9]{{{CODE_DIGITS}}}", str(code or "")) and hmac.compare_digest(
        stored_hash, _code_hash(token, code),
    )


def _consume_attempt(row, code, now):
    """Shared expiry/attempts/code check for all flavors. Raises
    EmailCodeError on any failure (persisting the failed attempt first);
    on success, just increments attempts and returns — callers apply
    whatever "verified" means for them."""
    if row.expires_at <= now:
        raise EmailCodeError("The code has expired. Request a new code.")
    if row.attempts >= MAX_ATTEMPTS:
        raise EmailCodeError("Too many attempts. Request a new code.")
    row.attempts += 1
    if not _check_code(row.code_hash, row.challenge_id, code):
        # Persist failed attempts even though the request returns an error.
        db.session.commit()
        raise EmailCodeError("The code is incorrect. Check the digits in the email.")


def _send_code_mail(email, code, language=None):
    # Fire-and-forget, like every other notification in this codebase
    # (_safe_kafka_send swallows and logs its own failures) — the actual
    # SMTP send happens in MessageNotificationKafka's consumer, off the
    # request path. We can no longer report a delivery failure to the
    # caller as a 502; the trade-off for not blocking on SMTP.
    #
    # Always goes through Kafka, debug included: MessageNotificationKafka's
    # own APP_MODE decides whether to actually send mail or just print it
    # (see senders/mail_sender.py), so this stays consistent with every
    # other notification instead of special-casing Flask debug mode here.
    #
    # language: for signup (no user row yet) the caller passes what the
    # client's i18n already resolved; for login/profile it's user.language.
    # MessageNotificationKafka falls back to "ru" when omitted/invalid.
    payload = {"email": email, "code": code}
    # Письма есть на всех языках интерфейса; неизвестный язык получает en.
    if language:
        payload["language"] = language if language in SUPPORTED_USER_LANGUAGES else "en"
    _safe_kafka_send("email-verification-code", payload)


def _check_resend_cooldown(sent_at, now):
    if not sent_at:
        return
    retry_after = math.ceil(RESEND_SECONDS - (now - sent_at).total_seconds())
    if retry_after > 0:
        raise EmailCodeError("You can request another email in one minute", 429, retry_after)


def _issue(row, email, now, language=None):
    """(Re)generates a code on `row`, sends it, and resets its attempt state."""
    code = f"{secrets.randbelow(10 ** CODE_DIGITS):0{CODE_DIGITS}d}"
    row.email = email
    row.challenge_id = secrets.token_urlsafe(32)
    row.code_hash = _code_hash(row.challenge_id, code)
    row.sent_at = now
    row.expires_at = now + timedelta(seconds=CODE_LIFETIME_SECONDS)
    row.attempts = 0
    row.verified_at = None
    row.consumed_at = None
    _send_code_mail(email, code, language=language)


# ---------------------------------------------------------------------------
# Signup — user_id IS NULL, one active row per email
# ---------------------------------------------------------------------------

def request_signup_code(email, language=None):
    email = normalize_email(email)
    now = datetime.utcnow()
    row = EmailVerificationDbTable.query.filter_by(
        user_id=None, email=email,
    ).with_for_update().first()
    if row is None:
        row = EmailVerificationDbTable(
            user_id=None, purpose="signup", email=email, challenge_id="", code_hash="",
            sent_at=now - timedelta(seconds=RESEND_SECONDS), expires_at=now, attempts=0,
        )
        try:
            db.session.add(row)
            db.session.flush()
        except IntegrityError:
            # Two simultaneous first sends for the same email: the partial
            # unique index serializes them, the loser just re-reads the row.
            db.session.rollback()
            row = EmailVerificationDbTable.query.filter_by(
                user_id=None, email=email,
            ).with_for_update().first()

    _check_resend_cooldown(row.sent_at, now)
    _issue(row, email, now, language=language)
    db.session.commit()
    return {"challengeId": row.challenge_id, "email": email,
            "retryAfter": RESEND_SECONDS, "expiresIn": CODE_LIFETIME_SECONDS}


def _get_signup_row(challenge_id, email):
    row = EmailVerificationDbTable.query.filter_by(
        user_id=None, email=normalize_email(email),
    ).with_for_update().first()
    if not row or row.consumed_at or row.challenge_id != str(challenge_id or ""):
        raise EmailCodeError("The verification request has expired. Request a new code.")
    return row


def verify_signup_code(challenge_id, email, code):
    row = _get_signup_row(challenge_id, email)
    if row.verified_at:
        raise EmailCodeError("The code has already been used. Request a new code.")
    now = datetime.utcnow()
    _consume_attempt(row, code, now)
    row.verified_at = now
    # Caller commits together with its own mutation (or the signup itself).
    return row


def consume_signup_proof(challenge_id, email):
    row = _get_signup_row(challenge_id, email)
    if not row.verified_at or row.verified_at + timedelta(seconds=PROOF_LIFETIME_SECONDS) <= datetime.utcnow():
        raise EmailCodeError("Verify your email first using the code we sent you.")
    row.consumed_at = datetime.utcnow()
    # _create_user commits this in the same transaction as account creation.
    return row


# ---------------------------------------------------------------------------
# Login / Profile — user_id is set, one active row per (user, purpose)
# ---------------------------------------------------------------------------

def _request_user_code(user, email, purpose):
    email = normalize_email(email)
    now = datetime.utcnow()
    row = EmailVerificationDbTable.query.filter_by(
        user_id=user.id, purpose=purpose,
    ).with_for_update().first()
    if row is None:
        row = EmailVerificationDbTable(
            user_id=user.id, purpose=purpose, email=email, challenge_id="", code_hash="",
            sent_at=now - timedelta(seconds=RESEND_SECONDS), expires_at=now, attempts=0,
        )
        db.session.add(row)
        db.session.flush()
    elif row.email == email:
        # Resending to the same target respects the cooldown; requesting a
        # different target starts a fresh code immediately.
        _check_resend_cooldown(row.sent_at, now)

    _issue(row, email, now, language=getattr(user, "language", None))
    db.session.commit()
    return {"challengeId": row.challenge_id, "email": email,
            "retryAfter": RESEND_SECONDS, "expiresIn": CODE_LIFETIME_SECONDS}


def _verify_user_code(user, challenge_id, email, code, purpose):
    email = normalize_email(email)
    row = EmailVerificationDbTable.query.filter_by(
        user_id=user.id, purpose=purpose,
    ).with_for_update().first()
    if not row or row.email != email or row.challenge_id != str(challenge_id or ""):
        raise EmailCodeError("The verification request has expired. Request a new code.")
    _consume_attempt(row, code, datetime.utcnow())
    return row


def request_profile_code(user, email):
    return _request_user_code(user, email, "profile")


def verify_profile_code(user, challenge_id, email, code):
    """Checks the code and returns the row; the caller applies
    user.email/email_verified and deletes the row as part of its own commit
    (there's no separate "consume" step for profile — verify and apply
    happen in the same request)."""
    return _verify_user_code(user, challenge_id, email, code, "profile")


def request_login_code(user, email):
    return _request_user_code(user, email, "login")


def verify_login_code(user, challenge_id, email, code):
    """Checks the code and returns the row; the caller logs the user in
    and deletes the row as part of its own commit."""
    return _verify_user_code(user, challenge_id, email, code, "login")


def invalidate_login_code(user):
    """Drops any pending login code for `user`, e.g. because it was sent to
    an email address they just changed away from. Caller commits."""
    EmailVerificationDbTable.query.filter_by(user_id=user.id, purpose="login").delete()

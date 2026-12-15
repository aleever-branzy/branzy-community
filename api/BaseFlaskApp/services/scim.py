"""SCIM 2.0 provisioning for a company's identity provider (Entra ID, Okta).

Token handling plus the create / activate / deactivate rules. Blocking is
reversible: a SCIM deactivation blocks the account (services/account_blocking)
and frees its seat, and re-creating or re-activating the user lifts the block
and takes a seat again. Callers own the transaction.
"""

import hashlib
import re
import secrets
from datetime import datetime, timedelta

from db_config.config import (
    db,
    CompanyDbTable,
    LicenseDbTable,
    UserDbTable,
    UserLicenceDbTable,
)
from services.account_blocking import BlockingError, block_user, unblock_user
from services.user_languages import SUPPORTED_USER_LANGUAGES

TOKEN_PREFIX = "brz_scim_"
LAST_USED_TOUCH_INTERVAL = timedelta(minutes=5)
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ScimError(Exception):
    def __init__(self, status, detail, scim_type=None):
        super().__init__(detail)
        self.status = status
        self.detail = detail
        self.scim_type = scim_type


def _hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_scim_token(company_id):
    """Create or replace the company's token and return the plaintext once."""
    company = CompanyDbTable.query.filter_by(id=company_id).with_for_update().first()
    if company is None:
        raise ScimError(404, "Company not found")
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    company.scim_token_hash = _hash_token(token)
    company.scim_token_last4 = token[-4:]
    company.scim_token_issued_at = datetime.utcnow()
    company.scim_token_last_used_at = None
    db.session.flush()
    return token


def revoke_scim_token(company_id):
    company = CompanyDbTable.query.filter_by(id=company_id).with_for_update().first()
    if company is None or company.scim_token_hash is None:
        return False
    company.scim_token_hash = None
    company.scim_token_last4 = None
    db.session.flush()
    return True


def authenticate_bearer(header_value):
    """Return the company whose token is in an ``Authorization: Bearer`` header."""
    parts = str(header_value or "").split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return None
    company = CompanyDbTable.query.filter_by(scim_token_hash=_hash_token(parts[1].strip())).first()
    if company is None:
        return None
    now = datetime.utcnow()
    last_used = company.scim_token_last_used_at
    if last_used is None or now - last_used > LAST_USED_TOUCH_INTERVAL:
        company.scim_token_last_used_at = now
        db.session.commit()
    return company


def parse_active(value):
    """IdPs send booleans; Entra also sends the strings "True" / "False"."""
    if isinstance(value, bool):
        return value
    if isinstance(value, str) and value.strip().lower() in {"true", "false"}:
        return value.strip().lower() == "true"
    raise ScimError(400, "active must be a boolean", "invalidValue")


def extract_email(body):
    candidates = [body.get("userName")]
    for item in body.get("emails") or []:
        if isinstance(item, dict) and item.get("primary"):
            candidates.insert(0, item.get("value"))
    for item in body.get("emails") or []:
        if isinstance(item, dict):
            candidates.append(item.get("value"))
    for candidate in candidates:
        email = str(candidate or "").strip().lower()
        if _EMAIL_RE.match(email) and len(email) <= 255:
            return email
    raise ScimError(400, "A valid email is required in userName or emails", "invalidValue")


def extract_names(body, *, required):
    name = body.get("name") if isinstance(body.get("name"), dict) else {}
    first = str(name.get("givenName") or "").strip()
    second = str(name.get("familyName") or "").strip()
    if not first:
        formatted = str(name.get("formatted") or body.get("displayName") or "").strip()
        if formatted:
            first, _, second = formatted.partition(" ")
            second = second.strip()
    if required and not first:
        raise ScimError(400, "name.givenName is required", "invalidValue")
    return first[:50], second[:50]


def extract_language(body):
    """UI-язык из стандартных SCIM-атрибутов locale / preferredLanguage.

    "ru-RU", "en_US", "fr-CA", "en-GB,ru;q=0.5" -> "ru" / "en" / "fr"; неизвестное -> None
    (пользователь получит серверный дефолт).
    """
    for key in ("preferredLanguage", "locale"):
        raw = str(body.get(key) or "").strip().lower()
        code = re.split(r"[-_,;\s]", raw, maxsplit=1)[0]
        if code in SUPPORTED_USER_LANGUAGES:
            return code
    return None


def company_license(company_id):
    """The company's team license that currently provides seats."""
    return (
        LicenseDbTable.query.filter_by(company_id=company_id, license_type="team")
        .filter(LicenseDbTable.status.in_(("active", "cancel_at_period_end")))
        .order_by(LicenseDbTable.id)
        .first()
    )


def has_free_seat(license_row):
    return (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id, status="available").first()
        is not None
    )


def user_in_scope(user, company_id):
    from services.companies import is_company_member
    return (
        user is not None
        and is_company_member(user.id, company_id)
        and user.deactivated_reason != "deleted"
    )


def apply_active(user, active):
    """Block or unblock through SCIM; returns True when a change was made."""
    if bool(active) == bool(user.is_active):
        return False
    try:
        if active:
            company = db.session.get(CompanyDbTable, user.company_id) if user.company_id else None
            auto_seat = True if company is None else bool(company.scim_auto_assign_seat)
            unblock_user(user, "scim", assign_seat_in_company=auto_seat)
        else:
            block_user(user, "scim")
    except BlockingError as error:
        raise ScimError(409 if "another reason" not in str(error) else 403, str(error)) from error
    return True

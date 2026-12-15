"""Reversible account blocking (SCIM, moderation).

Unlike account deletion, a blocked account keeps its email, data and company
membership so it can be unblocked later. ``is_active`` stays the single gate
checked by login, JWT lookup and sockets; ``deactivated_reason`` tells why.

Callers own the transaction. Call ``disconnect_blocked_user`` after commit.
"""

from datetime import datetime

from db_config.config import db, LicenseDbTable, TokensDbTable, UserDbTable, UserLicenceDbTable
from services.companies import CompanyStateError, active_admin_count, managed_company_ids

BLOCK_REASONS = {"scim", "moderation"}


class BlockingError(ValueError):
    """The account cannot be blocked / unblocked in its current state."""


def block_user(user, reason):
    """Deactivate a live account and free its (non-owner) seats."""
    if reason not in BLOCK_REASONS:
        raise BlockingError("Unknown block reason")
    if not user.is_active:
        if user.deactivated_reason == reason:
            return user
        raise BlockingError("Account is already inactive")
    for company_id in managed_company_ids(user.id):
        if active_admin_count(company_id, excluding_user_id=user.id) == 0:
            raise BlockingError("The last administrator of a company cannot be blocked")

    user.is_active = False
    user.deactivated_reason = reason
    user.deactivated_at = datetime.utcnow()
    TokensDbTable.query.filter_by(user_id=user.id).delete()

    now = datetime.utcnow()
    seats = (
        UserLicenceDbTable.query.filter_by(user_id=user.id, status="assigned", is_owner_seat=False)
        .with_for_update(of=UserLicenceDbTable)
        .all()
    )
    for seat in seats:
        seat.user_id = None
        seat.status = "available"
        seat.assigned_by_user_id = None
        seat.assigned_at = None
        seat.released_at = now
    db.session.flush()
    return user


def unblock_user(user, reason, *, assign_seat_in_company=True):
    """Re-activate a blocked account and give it a seat back in its company.

    Only a block with the same ``reason`` can be lifted, so SCIM can never
    override a moderation block.
    """
    if user.is_active:
        return user
    if user.deactivated_reason != reason:
        raise BlockingError("Account was deactivated for another reason")

    if assign_seat_in_company and user.company_id:
        _take_seat(user)

    user.is_active = True
    user.deactivated_reason = None
    user.deactivated_at = None
    db.session.flush()
    return user


def _take_seat(user):
    from services.licenses import LicenseStateError, assign_available_seat

    already = (
        UserLicenceDbTable.query.join(LicenseDbTable, LicenseDbTable.id == UserLicenceDbTable.license_id)
        .filter(LicenseDbTable.company_id == user.company_id, UserLicenceDbTable.user_id == user.id)
        .first()
    )
    if already:
        return
    license_row = (
        LicenseDbTable.query.filter_by(company_id=user.company_id, license_type="team")
        .filter(LicenseDbTable.status.in_(("active", "cancel_at_period_end")))
        .order_by(LicenseDbTable.id)
        .first()
    )
    if not license_row:
        raise BlockingError("The company has no active subscription")
    try:
        assign_available_seat(license_row.id, user_id=user.id, assigned_by_user_id=user.id)
    except (LicenseStateError, CompanyStateError) as error:
        raise BlockingError(str(error)) from error


def disconnect_blocked_user(user_id):
    """Drop live socket sessions; clients treat this like a forced logout."""
    from services.account_deletion import disconnect_account

    disconnect_account(user_id)

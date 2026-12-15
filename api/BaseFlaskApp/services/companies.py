"""Company membership and administration primitives.

Memberships are stored in ``UserCompanyLinkDbTable``; ``UserDbTable.company_id``
is the selected company for legacy company-scoped routes. A company may have
a team subscription, independently of membership.

Callers own the surrounding transaction; nothing here commits.
"""

import logging
from datetime import datetime, timedelta

from sqlalchemy import func

from db_config.config import (
    db,
    CompanyDbTable,
    CompanyInvitationDbTable,
    CompanyManagementDbTable,
    LicenseDbTable,
    UserDbTable,
    UserCompanyLinkDbTable,
    UserLicenceDbTable,
)


class CompanyStateError(ValueError):
    """The requested company operation conflicts with the current state."""


def create_company(name, created_by_user_id):
    name = " ".join(str(name or "").split())
    if not name:
        raise CompanyStateError("Company name is required")
    if len(name) > 255:
        raise CompanyStateError("Company name is too long")
    company = CompanyDbTable(name=name, created_by_user_id=created_by_user_id)
    db.session.add(company)
    db.session.flush()
    add_admin(company.id, created_by_user_id, created_by_user_id=created_by_user_id)
    return company


def create_company_for_user(name, user):
    """Create a company with ``user`` as its first administrator and member.

    No subscription is involved: the company exists on its own and a
    subscription can be bought for it later.
    """
    company = create_company(name, user.id)
    attach_user(user, company.id)
    user.company_id = company.id
    user.company_position = None
    return company


def seats_by_user(company_id):
    """user_id -> (license_id, seat_number, is_owner_seat) for every occupied seat."""
    rows = (
        db.session.query(
            UserLicenceDbTable.user_id,
            UserLicenceDbTable.license_id,
            UserLicenceDbTable.seat_number,
            UserLicenceDbTable.is_owner_seat,
        )
        .join(LicenseDbTable, LicenseDbTable.id == UserLicenceDbTable.license_id)
        .filter(LicenseDbTable.company_id == company_id)
        .filter(UserLicenceDbTable.status == "assigned")
        .all()
    )
    return {row[0]: (row[1], row[2], row[3]) for row in rows}


def active_company_license(company_id):
    """The team license that currently provides seats to the company."""
    from services.licenses import ACTIVE_SEAT_LICENSE_STATUSES

    return (
        LicenseDbTable.query.filter_by(company_id=company_id, license_type="team")
        .filter(LicenseDbTable.status.in_(ACTIVE_SEAT_LICENSE_STATUSES))
        .order_by(LicenseDbTable.id)
        .first()
    )


def company_has_subscription(company_id):
    from services.licenses import ACTIVE_SEAT_LICENSE_STATUSES

    return (
        db.session.query(LicenseDbTable.id)
        .filter(LicenseDbTable.company_id == company_id)
        .filter(LicenseDbTable.status.in_(ACTIVE_SEAT_LICENSE_STATUSES))
        .first()
        is not None
    )


INVITATION_TTL = timedelta(days=7)


class CompanyInvitationError(CompanyStateError):
    """Invitation cannot be used; ``status`` is the suggested HTTP status."""

    def __init__(self, message, status=409):
        super().__init__(message)
        self.status = status


def normalize_email(value):
    return str(value or "").strip().lower()


def pending_invitations_query(company_id=None, email=None):
    query = CompanyInvitationDbTable.query.filter(
        CompanyInvitationDbTable.revoked.is_(False),
        CompanyInvitationDbTable.accepted_at.is_(None),
        CompanyInvitationDbTable.expires_at > datetime.utcnow(),
    )
    if company_id is not None:
        query = query.filter(CompanyInvitationDbTable.company_id == company_id)
    if email is not None:
        query = query.filter(func.lower(CompanyInvitationDbTable.email) == normalize_email(email))
    return query


def create_invitation(company_id, email, invited_by_user_id):
    """Invite an existing user by email. Returns (invitation, created).

    Re-inviting the same address refreshes the pending invitation instead of
    stacking a second one. Callers own the transaction.
    """
    email = normalize_email(email)
    user = UserDbTable.query.filter(func.lower(UserDbTable.email) == email).first()
    if user and is_company_member(user.id, company_id):
        raise CompanyInvitationError("This user is already in the company")
    existing = pending_invitations_query(company_id, email).first()
    if existing:
        existing.expires_at = datetime.utcnow() + INVITATION_TTL
        existing.invited_by_user_id = invited_by_user_id
        db.session.flush()
        return existing, False
    invitation = CompanyInvitationDbTable(
        company_id=company_id,
        invited_by_user_id=invited_by_user_id,
        email=email,
        expires_at=datetime.utcnow() + INVITATION_TTL,
    )
    db.session.add(invitation)
    db.session.flush()
    return invitation, True


def _invitation_for_user(invitation_id, user):
    invitation = CompanyInvitationDbTable.query.filter_by(id=invitation_id, revoked=False).first()
    if invitation is None or invitation.accepted_at is not None:
        raise CompanyInvitationError("Invitation not found or has already been used", 404)
    if normalize_email(invitation.email) != normalize_email(user.email):
        raise CompanyInvitationError("Invitation is intended for another user", 403)
    return invitation


def accept_invitation(invitation_id, user):
    invitation = _invitation_for_user(invitation_id, user)
    if invitation.expires_at < datetime.utcnow():
        raise CompanyInvitationError("Invitation has expired", 410)
    attach_user(user, invitation.company_id)
    invitation.accepted_at = datetime.utcnow()
    db.session.flush()
    return invitation


def decline_invitation(invitation_id, user):
    invitation = _invitation_for_user(invitation_id, user)
    invitation.revoked = True
    db.session.flush()
    return invitation


def revoke_invitation(company_id, invitation_id):
    invitation = CompanyInvitationDbTable.query.filter_by(
        id=invitation_id, company_id=company_id, revoked=False
    ).first()
    if invitation is None or invitation.accepted_at is not None:
        raise CompanyInvitationError("Invitation not found", 404)
    invitation.revoked = True
    db.session.flush()
    return invitation


def managed_company_ids(user_id):
    rows = CompanyManagementDbTable.query.filter_by(user_id=user_id).all()
    return [row.company_id for row in rows]


def is_company_admin(user_id, company_id):
    if not company_id:
        return False
    return (
        CompanyManagementDbTable.query.filter_by(user_id=user_id, company_id=company_id).first()
        is not None
    )


def active_admin_count(company_id, *, excluding_user_id=None):
    query = (
        db.session.query(CompanyManagementDbTable.user_id)
        .join(UserDbTable, UserDbTable.id == CompanyManagementDbTable.user_id)
        .filter(CompanyManagementDbTable.company_id == company_id)
        .filter(UserDbTable.is_active.is_(True))
    )
    if excluding_user_id is not None:
        query = query.filter(CompanyManagementDbTable.user_id != excluding_user_id)
    return query.count()


def add_admin(company_id, user_id, *, created_by_user_id=None):
    """Grant admin rights to an existing member of the company."""
    user = UserDbTable.query.filter_by(id=user_id).first()
    if not user:
        raise CompanyStateError("User not found")
    existing = CompanyManagementDbTable.query.filter_by(company_id=company_id, user_id=user_id).first()
    if existing:
        return existing
    row = CompanyManagementDbTable(
        company_id=company_id,
        user_id=user_id,
        created_by_user_id=created_by_user_id,
    )
    db.session.add(row)
    db.session.flush()
    return row


def is_company_owner(company_id, user_id):
    """The creator of the company: always an administrator, cannot be removed."""
    company = db.session.get(CompanyDbTable, company_id)
    return bool(company and company.created_by_user_id == user_id)


def remove_admin(company_id, user_id):
    row = CompanyManagementDbTable.query.filter_by(company_id=company_id, user_id=user_id).first()
    if not row:
        raise CompanyStateError("User is not an administrator of this company")
    if is_company_owner(company_id, user_id):
        raise CompanyStateError("The company owner always remains an administrator")
    if active_admin_count(company_id, excluding_user_id=user_id) == 0:
        raise CompanyStateError("A company must keep at least one active administrator")
    db.session.delete(row)
    db.session.flush()


def company_membership(user_id, company_id):
    return UserCompanyLinkDbTable.query.filter_by(user_id=user_id, company_id=company_id).first()


def is_company_member(user_id, company_id):
    return bool(company_id and company_membership(user_id, company_id))


def attach_user(user, company_id):
    """Add a membership without disturbing the user's other companies."""
    if not company_membership(user.id, company_id):
        db.session.add(UserCompanyLinkDbTable(user_id=user.id, company_id=company_id))
        db.session.flush()
    if not user.company_id:
        user.company_id = company_id
        user.company_position = None


def _delete_membership(user, company_id):
    row = company_membership(user.id, company_id)
    if row:
        db.session.delete(row)
        db.session.flush()
    if user.company_id == company_id:
        next_row = UserCompanyLinkDbTable.query.filter_by(user_id=user.id).order_by(UserCompanyLinkDbTable.id).first()
        user.company_id = next_row.company_id if next_row else None
        user.company_position = next_row.position if next_row else None


def detach_user(user, company_id, *, keep_if_seat_remains=True):
    """Remove the membership after the user left the company's subscription."""
    if not is_company_member(user.id, company_id):
        return
    if keep_if_seat_remains:
        still_seated = (
            db.session.query(UserLicenceDbTable.id)
            .join(LicenseDbTable, LicenseDbTable.id == UserLicenceDbTable.license_id)
            .filter(LicenseDbTable.company_id == company_id)
            .filter(UserLicenceDbTable.user_id == user.id)
            .filter(UserLicenceDbTable.status == "assigned")
            .first()
        )
        if still_seated:
            return
    if is_company_admin(user.id, company_id):
        remove_admin(company_id, user.id)
    from services.teams import leave_all_teams

    leave_all_teams(company_id, user.id)
    _delete_membership(user, company_id)


def normalize_profile_text(value, limit=100):
    text = " ".join(str(value or "").split())
    if len(text) > limit:
        raise CompanyStateError("Value is too long (at most %d characters)" % limit)
    return text or None


def update_member_profile(company_id, user, *, position):
    membership = company_membership(user.id, company_id)
    if not membership:
        raise CompanyStateError("User is not a member of this company")
    membership.position = normalize_profile_text(position)
    if user.company_id == company_id:
        user.company_position = membership.position
    return membership.position


def remove_member(company_id, user):
    """Take ``user`` out of the company: seats are freed, admin rights and the
    profile fields cleared. The account and its data stay untouched.

    The company owner and the owner of a company subscription (who permanently
    holds its seat 1) cannot be removed; neither can the last administrator.
    """
    if not is_company_member(user.id, company_id):
        raise CompanyStateError("User is not a member of this company")
    if is_company_owner(company_id, user.id):
        raise CompanyStateError("The company owner cannot be removed")

    seats = (
        UserLicenceDbTable.query.join(LicenseDbTable, LicenseDbTable.id == UserLicenceDbTable.license_id)
        .filter(LicenseDbTable.company_id == company_id)
        .filter(UserLicenceDbTable.user_id == user.id)
        .with_for_update(of=UserLicenceDbTable)
        .all()
    )
    if any(seat.is_owner_seat for seat in seats):
        raise CompanyStateError("The owner of the company subscription cannot be removed")
    if is_company_admin(user.id, company_id):
        remove_admin(company_id, user.id)
    for seat in seats:
        seat.user_id = None
        seat.status = "available"
        seat.assigned_by_user_id = None
        seat.assigned_at = None
        seat.released_at = datetime.utcnow()
    from services.teams import leave_all_teams

    leave_all_teams(company_id, user.id)
    _delete_membership(user, company_id)
    db.session.flush()


def company_name_passes_moderation(name):
    """OpenAI moderation for a user-typed company name; fails open on outages."""
    from services.openai_tracked_client import OpenAIUnavailableError, is_openai_configured, tracked_client

    logger = logging.getLogger(__name__)
    if not is_openai_configured():
        logger.warning("OpenAI is not configured - skipping company name moderation for %r", name)
        return True
    try:
        result = tracked_client.moderations_create(model="omni-moderation-latest", input=name)
        return not bool(result.results[0].flagged)
    except OpenAIUnavailableError:
        return True
    except Exception:
        logger.exception("Company name moderation call failed for %r", name)
        return True

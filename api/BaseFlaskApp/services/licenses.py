"""License lifecycle primitives independent of a payment provider.

Routes and provider webhooks should call these functions inside their existing
database transaction.  They intentionally do not commit on their own.
"""

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from math import ceil

from db_config.config import (
    db,
    LicenseCatalogDbTable,
    LicenseDbTable,
    UserDbTable,
    UserLicenceDbTable,
)
from services.companies import CompanyStateError, attach_user, is_company_member


ACTIVE_SEAT_LICENSE_STATUSES = {"active", "cancel_at_period_end"}


class LicenseStateError(ValueError):
    """The requested operation conflicts with the license state."""


def create_pending_license(
    catalog: LicenseCatalogDbTable,
    owner_user_id: int,
    *,
    auto_renew=True,
    company_id=None,
):
    """Create a purchasable license with an immutable catalog-price snapshot."""
    if not catalog.is_active:
        raise LicenseStateError("The selected license is no longer available")

    license_row = LicenseDbTable(
        catalog_id=catalog.id,
        owner_user_id=owner_user_id,
        company_id=company_id,
        catalog_code=catalog.code,
        license_type=catalog.license_type,
        billing_period=catalog.billing_period,
        seats_count=catalog.seats_count,
        base_price_per_seat=catalog.base_price_per_seat,
        billing_months=catalog.billing_months,
        discount_percent=catalog.discount_percent,
        gross_amount=catalog.gross_amount,
        discount_amount=catalog.discount_amount,
        price_amount=catalog.price_amount,
        currency=catalog.currency,
        status="pending",
        auto_renew=auto_renew,
    )
    db.session.add(license_row)
    db.session.flush()
    return license_row


def activate_license(license_id: int, *, period_started_at: datetime, period_ends_at: datetime):
    """Mark a successfully paid license active and create its immutable seat map."""
    license_row = _locked_license(license_id)
    if license_row.status not in {"pending", "past_due", "expired"}:
        raise LicenseStateError("License cannot be activated from its current state")
    if period_ends_at <= period_started_at:
        raise LicenseStateError("License period end must be later than its start")

    license_row.status = "active"
    license_row.period_started_at = period_started_at
    license_row.period_ends_at = period_ends_at
    _ensure_seat_map(license_row)
    if license_row.company_id:
        owner = UserDbTable.query.filter_by(id=license_row.owner_user_id).with_for_update().first()
        try:
            attach_user(owner, license_row.company_id)
        except CompanyStateError as error:
            raise LicenseStateError(str(error)) from error
    return license_row


def assign_available_seat(license_id: int, *, user_id: int, assigned_by_user_id: int):
    """Assign the next free non-owner seat to a member."""
    license_row = _locked_license(license_id)
    _require_seat_management_allowed(license_row)
    if user_id == license_row.owner_user_id:
        raise LicenseStateError("The owner is permanently assigned to seat number one")

    already_assigned = UserLicenceDbTable.query.filter_by(
        license_id=license_row.id,
        user_id=user_id,
    ).first()
    if already_assigned:
        raise LicenseStateError("User already occupies a seat in this license")

    seat = (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id, status="available")
        .order_by(UserLicenceDbTable.seat_number)
        .with_for_update(of=UserLicenceDbTable)
        .first()
    )
    if not seat:
        raise LicenseStateError("There are no available seats in this license")

    if license_row.company_id:
        # A seat is given to a person who already belongs to the company:
        # membership is managed separately (People), not by seats.
        member = UserDbTable.query.filter_by(id=user_id).with_for_update().first()
        if member is None or not is_company_member(member.id, license_row.company_id):
            raise LicenseStateError("Add the person to the company before giving them a seat")

    seat.user_id = user_id
    seat.status = "assigned"
    seat.assigned_by_user_id = assigned_by_user_id
    seat.assigned_at = datetime.utcnow()
    seat.released_at = None
    return seat


def release_seat(license_id: int, *, user_id: int):
    """Release a member seat. The owner's first seat can never be released."""
    license_row = _locked_license(license_id)
    _require_seat_management_allowed(license_row)
    seat = (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id, user_id=user_id)
        .with_for_update(of=UserLicenceDbTable)
        .first()
    )
    if not seat:
        raise LicenseStateError("User does not occupy a seat in this license")
    if seat.is_owner_seat:
        raise LicenseStateError("The owner's first seat cannot be released")

    seat.user_id = None
    seat.status = "available"
    seat.assigned_by_user_id = None
    seat.assigned_at = None
    seat.released_at = datetime.utcnow()
    db.session.flush()
    # Releasing a seat does not take the person out of the company.
    return seat


def change_license_catalog(license_id: int, catalog: LicenseCatalogDbTable):
    """Resize a team license while preserving every assigned seat.

    The caller owns the surrounding transaction.  Reducing a license is safe
    only when every seat that would disappear is available; assigned users are
    never silently removed or relocated.
    """
    license_row = _locked_license(license_id)
    adjustment = preview_license_catalog_change(license_row, catalog)

    seats = (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id)
        .order_by(UserLicenceDbTable.seat_number)
        .with_for_update(of=UserLicenceDbTable)
        .all()
    )
    expected_numbers = list(range(1, license_row.seats_count + 1))
    if [seat.seat_number for seat in seats] != expected_numbers:
        raise LicenseStateError("License has an invalid seat map")

    target_seats_count = catalog.seats_count
    if target_seats_count < license_row.seats_count:
        removed_seats = [seat for seat in seats if seat.seat_number > target_seats_count]
        if any(seat.status == "assigned" or seat.user_id is not None for seat in removed_seats):
            raise LicenseStateError("Release members from the seats being removed before reducing the license")
        for seat in removed_seats:
            db.session.delete(seat)
    elif target_seats_count > license_row.seats_count:
        for seat_number in range(license_row.seats_count + 1, target_seats_count + 1):
            db.session.add(
                UserLicenceDbTable(
                    license_id=license_row.id,
                    seat_number=seat_number,
                    is_owner_seat=False,
                    status="available",
                )
            )

    license_row.catalog_id = catalog.id
    license_row.catalog_code = catalog.code
    license_row.seats_count = catalog.seats_count
    license_row.base_price_per_seat = catalog.base_price_per_seat
    license_row.billing_months = catalog.billing_months
    license_row.discount_percent = catalog.discount_percent
    license_row.gross_amount = catalog.gross_amount
    license_row.discount_amount = catalog.discount_amount
    license_row.price_amount = catalog.price_amount
    license_row.currency = catalog.currency
    db.session.flush()
    return license_row, adjustment


def preview_license_catalog_change(license_row: LicenseDbTable, catalog: LicenseCatalogDbTable, *, now=None):
    """Calculate the prorated upgrade amount and next full renewal amount."""
    _validate_license_catalog_change(license_row, catalog)
    current_time = now or datetime.utcnow()
    period_started_at = license_row.period_started_at
    period_ends_at = license_row.period_ends_at
    if not period_started_at or not period_ends_at or period_ends_at <= period_started_at:
        raise LicenseStateError("License has an invalid billing period")

    total_days = max(
        1,
        ceil((period_ends_at - period_started_at).total_seconds() / 86400),
    )
    remaining_days = max(
        0,
        ceil((period_ends_at - current_time).total_seconds() / 86400),
    )
    proration_ratio = Decimal(remaining_days) / Decimal(total_days)
    current_gross = Decimal(license_row.gross_amount)
    current_price = Decimal(license_row.price_amount)
    next_gross = Decimal(catalog.gross_amount)
    next_price = Decimal(catalog.price_amount)

    # A downgrade takes effect for the next renewal without a retroactive
    # refund. An upgrade charges only the prorated positive difference.
    upgrade_gross = max(Decimal("0"), next_gross - current_gross)
    upgrade_price = max(Decimal("0"), next_price - current_price)
    cents = Decimal("0.01")
    prorated_gross = (upgrade_gross * proration_ratio).quantize(cents, rounding=ROUND_HALF_UP)
    prorated_price = (upgrade_price * proration_ratio).quantize(cents, rounding=ROUND_HALF_UP)

    return {
        "current_period": {
            "gross_amount": prorated_gross,
            "discount_amount": max(Decimal("0"), prorated_gross - prorated_price),
            "price_amount": prorated_price,
            "remaining_days": remaining_days,
            "total_days": total_days,
            "currency": catalog.currency,
        },
        "next_period": {
            "gross_amount": next_gross,
            "discount_amount": Decimal(catalog.discount_amount),
            "price_amount": next_price,
            "currency": catalog.currency,
        },
    }


def _validate_license_catalog_change(license_row: LicenseDbTable, catalog: LicenseCatalogDbTable):
    _require_seat_management_allowed(license_row)
    if not catalog.is_active:
        raise LicenseStateError("The selected license is no longer available")
    if license_row.license_type != "team" or catalog.license_type != "team":
        raise LicenseStateError("Only team licenses can be resized")
    if catalog.billing_period != license_row.billing_period:
        raise LicenseStateError("The billing period cannot be changed while resizing")


def _locked_license(license_id: int):
    # ``catalog`` is eagerly loaded with a LEFT OUTER JOIN. PostgreSQL cannot
    # apply a plain FOR UPDATE to both sides of such a join, so lock only the
    # mutable license row. This is the row whose state and seat map we change.
    license_row = (
        LicenseDbTable.query.filter_by(id=license_id)
        .with_for_update(of=LicenseDbTable)
        .first()
    )
    if not license_row:
        raise LicenseStateError("License does not exist")
    return license_row


def _require_seat_management_allowed(license_row: LicenseDbTable):
    if license_row.status not in ACTIVE_SEAT_LICENSE_STATUSES:
        raise LicenseStateError("Seats can only be managed for an active license")


def _ensure_seat_map(license_row: LicenseDbTable):
    """Create every seat once and validate the owner-seat invariant thereafter."""
    seats = (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id)
        .order_by(UserLicenceDbTable.seat_number)
        .all()
    )
    if seats:
        expected_numbers = list(range(1, license_row.seats_count + 1))
        if [seat.seat_number for seat in seats] != expected_numbers:
            raise LicenseStateError("License has an invalid seat map")
        owner_seat = seats[0]
        if (
            not owner_seat.is_owner_seat
            or owner_seat.status != "assigned"
            or owner_seat.user_id != license_row.owner_user_id
        ):
            raise LicenseStateError("License owner must occupy seat number one")
        return seats

    now = datetime.utcnow()
    db.session.add(
        UserLicenceDbTable(
            license_id=license_row.id,
            seat_number=1,
            is_owner_seat=True,
            user_id=license_row.owner_user_id,
            status="assigned",
            assigned_by_user_id=license_row.owner_user_id,
            assigned_at=now,
        )
    )
    for seat_number in range(2, license_row.seats_count + 1):
        db.session.add(
            UserLicenceDbTable(
                license_id=license_row.id,
                seat_number=seat_number,
                is_owner_seat=False,
                status="available",
            )
        )
    db.session.flush()

    return (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id)
        .order_by(UserLicenceDbTable.seat_number)
        .all()
    )

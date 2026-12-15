"""Paddle checkout and provider-neutral license/seat management endpoints."""

from calendar import monthrange
from datetime import datetime
from secrets import token_urlsafe
from uuid import uuid4

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from db_config.config import (
    db,
    LicencePaymentsDbTable,
    LicenseCatalogDbTable,
    CompanyDbTable,
    LicenseDbTable,
    UserDbTable,
    UserLicenceDbTable,
)
from services.companies import (
    CompanyStateError,
    company_name_passes_moderation,
    create_company,
    is_company_admin,
    managed_company_ids,
)
from services.licenses import (
    LicenseStateError,
    assign_available_seat,
    change_license_catalog,
    create_pending_license,
    preview_license_catalog_change,
    release_seat,
)
from services.paddle import (
    PaddleAPIError,
    PaddleConfigurationError,
    api_request,
    catalog_price_id,
    client_token,
)
from ..safe_decorator import api_safe_route
from . import api


def _number(value):
    return float(value) if value is not None else None


def _timestamp(value):
    return value.isoformat() + "Z" if value is not None else None


def _catalog_payload(row):
    return {
        "id": row.id,
        "code": row.code,
        "name": row.name,
        "description": row.description,
        "licenseType": row.license_type,
        "billingPeriod": row.billing_period,
        "seatsCount": row.seats_count,
        "basePricePerSeat": _number(row.base_price_per_seat),
        "billingMonths": row.billing_months,
        "discountPercent": _number(row.discount_percent),
        "grossAmount": _number(row.gross_amount),
        "discountAmount": _number(row.discount_amount),
        "priceAmount": _number(row.price_amount),
        "currency": row.currency,
        "appleProductId": row.apple_product_id,
        "googleProductId": row.google_product_id,
        "googleBasePlanId": row.google_base_plan_id,
    }


def _company_name(company_id):
    if not company_id:
        return None
    company = db.session.get(CompanyDbTable, company_id)
    return company.name if company else None


def _license_payload(row, *, seat=None):
    payload = {
        "id": row.id,
        "catalogCode": row.catalog_code,
        "licenseType": row.license_type,
        "billingPeriod": row.billing_period,
        "seatsCount": row.seats_count,
        "companyId": row.company_id,
        "companyName": _company_name(row.company_id),
        "discountPercent": _number(row.discount_percent),
        "priceAmount": _number(row.price_amount),
        "currency": row.currency,
        "status": row.status,
        "autoRenew": row.auto_renew,
        "periodStartedAt": _timestamp(row.period_started_at),
        "periodEndsAt": _timestamp(row.period_ends_at),
        # paddle | apple | google: где подписку можно отменить (Paddle — через API, сторы — только в своих настройках).
        "provider": row.provider,
    }
    if seat is not None:
        payload["seatNumber"] = seat.seat_number
        payload["isOwnerSeat"] = seat.is_owner_seat
    return payload


def _payment_payload(row):
    return {
        "id": row.id,
        "licenseId": row.license_id,
        "kind": row.payment_kind,
        "status": row.status,
        "amount": _number(row.amount),
        "currency": row.currency,
        "provider": row.provider,
        "checkoutUrl": row.checkout_url,
        "checkoutExpiresAt": _timestamp(row.checkout_expires_at),
        "createdAt": _timestamp(row.created_at),
        "paidAt": _timestamp(row.paid_at),
        "failedAt": _timestamp(row.failed_at),
        "errorMessage": row.error_message,
    }


def _payment_history_payload(row):
    payload = _payment_payload(row)
    license_row = row.license
    payload["license"] = {
        "id": license_row.id,
        "licenseType": license_row.license_type,
        "seatsCount": license_row.seats_count,
        "billingPeriod": license_row.billing_period,
    }
    return payload


def _change_preview_payload(preview):
    def amount_payload(row):
        return {
            "grossAmount": _number(row["gross_amount"]),
            "discountAmount": _number(row["discount_amount"]),
            "priceAmount": _number(row["price_amount"]),
            "currency": row["currency"],
        }

    current_period = amount_payload(preview["current_period"])
    current_period["remainingDays"] = preview["current_period"]["remaining_days"]
    current_period["totalDays"] = preview["current_period"]["total_days"]
    return {
        "currentPeriod": current_period,
        "nextPeriod": amount_payload(preview["next_period"]),
    }


def _error(message, status_code=400, code="invalid_request"):
    return make_response(jsonify({"error": code, "message": message}), status_code)


def _paddle_api_error(error):
    if isinstance(error, PaddleConfigurationError):
        return _error("Paddle API is not configured", 503, "paddle_not_configured")
    status = error.status_code if isinstance(error, PaddleAPIError) else 502
    if status < 500:
        status = 502
    return _error("Paddle could not update the subscription", status, "paddle_request_failed")


def _add_months(value, months):
    """Return the equivalent calendar date after ``months`` months."""
    month_index = value.month - 1 + months
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    return value.replace(day=min(value.day, monthrange(year, month)[1]), year=year, month=month)


def _managed_filter():
    """Licenses the current user administers: their company's, or their own personal ones."""
    company_ids = managed_company_ids(api_current_user.id)
    condition = (LicenseDbTable.company_id.is_(None)) & (
        LicenseDbTable.owner_user_id == api_current_user.id
    )
    if company_ids:
        condition = condition | LicenseDbTable.company_id.in_(company_ids)
    return condition


def _owned_license(license_id, *, lock=False):
    """Return the license if the current user may manage it (company admin or personal owner)."""
    query = LicenseDbTable.query.filter_by(id=license_id).filter(_managed_filter())
    if lock:
        # LicenseCatalogDbTable is eager-loaded through an outer join; lock
        # only the owner license row to keep PostgreSQL's FOR UPDATE valid.
        query = query.with_for_update(of=LicenseDbTable)
    return query.first()


def _seat_payload(seat):
    user = UserDbTable.query.filter_by(id=seat.user_id).first() if seat.user_id else None
    return {
        "id": seat.id,
        "seatNumber": seat.seat_number,
        "isOwnerSeat": seat.is_owner_seat,
        "status": seat.status,
        "assignedAt": _timestamp(seat.assigned_at),
        "releasedAt": _timestamp(seat.released_at),
        "user": (
            {
                "id": user.id,
                "email": user.email,
                "firstName": user.first_name,
                "secondName": user.second_name,
                "userPic": user.user_pic,
            }
            if user
            else None
        ),
    }


@api.route("/api/licenses/catalog", methods=["GET"])
@jwt_required()
@api_safe_route
def get_license_catalog():
    catalog = (
        LicenseCatalogDbTable.query.filter_by(is_active=True)
        .order_by(LicenseCatalogDbTable.sort_order, LicenseCatalogDbTable.id)
        .all()
    )
    return jsonify({"items": [_catalog_payload(item) for item in catalog]})


@api.route("/api/licenses/paddle-config", methods=["GET"])
@jwt_required()
@api_safe_route
def get_paddle_config():
    token = client_token()
    if not token:
        return _error("Paddle checkout is not configured", 503, "paddle_not_configured")
    return jsonify({"clientToken": token})


@api.route("/api/licenses/mine", methods=["GET"])
@jwt_required()
@api_safe_route
def get_my_licenses():
    user_id = api_current_user.id
    owned = (
        LicenseDbTable.query.filter(_managed_filter())
        .order_by(LicenseDbTable.created_at.desc(), LicenseDbTable.id.desc())
        .all()
    )

    assigned_seats = (
        UserLicenceDbTable.query.filter_by(user_id=user_id, status="assigned")
        .join(LicenseDbTable, LicenseDbTable.id == UserLicenceDbTable.license_id)
        .order_by(LicenseDbTable.created_at.desc(), UserLicenceDbTable.seat_number)
        .all()
    )
    return jsonify(
        {
            "owned": [{**_license_payload(item), "canManage": True} for item in owned],
            "assigned": [
                {**_license_payload(seat.license, seat=seat), "canManage": False}
                for seat in assigned_seats
            ],
        }
    )


@api.route("/api/licenses", methods=["POST"])
@jwt_required()
@api_safe_route
def create_license_purchase_intent():
    """Create a pending local purchase and return the matching Paddle checkout item."""
    payload = request.get_json(silent=True) or {}
    catalog_code = str(payload.get("catalogCode") or payload.get("catalog_code") or "").strip()
    if not catalog_code:
        return _error("catalogCode is required")

    auto_renew = payload.get("autoRenew", payload.get("auto_renew", True))
    if not isinstance(auto_renew, bool):
        return _error("autoRenew must be a boolean")
    if not auto_renew:
        return _error("Paddle subscriptions renew automatically; cancel renewal after purchase", 400, "paddle_subscription_recurring")

    idempotency_key = str(
        request.headers.get("Idempotency-Key") or payload.get("idempotencyKey") or uuid4().hex
    ).strip()
    if not idempotency_key or len(idempotency_key) > 128:
        return _error("Idempotency-Key must contain 1-128 characters")

    existing_payment = LicencePaymentsDbTable.query.filter_by(
        idempotency_key=idempotency_key
    ).first()
    if existing_payment:
        if existing_payment.license.owner_user_id != api_current_user.id:
            return _error("Idempotency key is already in use", 409, "idempotency_conflict")
        if existing_payment.provider != "paddle":
            return _error("Idempotency key belongs to a non-Paddle payment", 409, "idempotency_conflict")
        if existing_payment.status in {"failed", "canceled", "refunded"}:
            return _error("This payment attempt is no longer available; start a new attempt", 409, "payment_attempt_closed")
        if existing_payment.status == "succeeded":
            return jsonify(
                {
                    "license": _license_payload(existing_payment.license),
                    "payment": _payment_payload(existing_payment),
                    "checkout": None,
                    "alreadyPaid": True,
                }
            )
        checkout = _paddle_checkout_payload(existing_payment)
        return jsonify(
            {
                "license": _license_payload(existing_payment.license),
                "payment": _payment_payload(existing_payment),
                "checkout": checkout,
            }
        )

    catalog = LicenseCatalogDbTable.query.filter_by(
        code=catalog_code,
        is_active=True,
    ).first()
    if not catalog:
        return _error("Selected license is unavailable", 404, "catalog_not_found")
    paddle_token = client_token()
    if not paddle_token:
        return _error("Paddle checkout is not configured", 503, "paddle_not_configured")
    selected_price_id = catalog_price_id(catalog)
    if not selected_price_id:
        return _error("Paddle price is not mapped for this license", 503, "paddle_price_not_configured")

    company_id = None
    if catalog.license_type == "team":
        if api_current_user.company_id:
            # The company already exists (created in People): the subscription
            # is attached to it, but only its administrators may buy it.
            if not is_company_admin(api_current_user.id, api_current_user.company_id):
                return _error(
                    "Only a company administrator can buy a subscription for the company",
                    403,
                    "not_company_admin",
                )
            company_id = api_current_user.company_id
        else:
            company_name = " ".join(str(payload.get("companyName") or payload.get("company_name") or "").split())
            if not company_name:
                return _error("companyName is required for a team license", 400, "company_name_required")
            if not company_name_passes_moderation(company_name):
                return _error("The company name looks inappropriate", 400, "company_name_rejected")
            try:
                company_id = create_company(company_name, api_current_user.id).id
            except CompanyStateError as error:
                return _error(str(error), 400, "company_name_invalid")

    license_row = create_pending_license(
        catalog,
        api_current_user.id,
        auto_renew=auto_renew,
        company_id=company_id,
    )
    checkout_nonce = token_urlsafe(32)
    payment = LicencePaymentsDbTable(
        license_id=license_row.id,
        payment_kind="initial",
        status="created",
        amount=license_row.price_amount,
        currency=license_row.currency,
        idempotency_key=idempotency_key,
        provider="paddle",
        provider_payload={
            "checkout_nonce": checkout_nonce,
        },
    )
    db.session.add(payment)
    db.session.commit()
    return make_response(
        jsonify({
            "license": _license_payload(license_row),
            "payment": _payment_payload(payment),
            "checkout": _paddle_checkout_payload(payment),
        }),
        201,
    )


def _paddle_checkout_payload(payment):
    license_row = payment.license
    token = client_token()
    stored_payload = payment.provider_payload if isinstance(payment.provider_payload, dict) else {}
    price_id = catalog_price_id(license_row.catalog)
    if not token or not price_id or not stored_payload.get("checkout_nonce"):
        return None
    return {
        "clientToken": token,
        "priceId": price_id,
        "quantity": 1,
        "customerEmail": api_current_user.email if api_current_user else None,
        "customData": {
            "branzy_license_id": str(license_row.id),
            "branzy_payment_id": str(payment.id),
            "branzy_checkout_nonce": stored_payload["checkout_nonce"],
        },
    }


@api.route("/api/licenses/<int:license_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_license(license_id):
    license_row = LicenseDbTable.query.filter_by(id=license_id).first()
    if not license_row:
        return _error("License not found", 404, "license_not_found")

    is_owner = (
        license_row.company_id in managed_company_ids(api_current_user.id)
        if license_row.company_id
        else license_row.owner_user_id == api_current_user.id
    )
    seat = None
    if not is_owner:
        seat = UserLicenceDbTable.query.filter_by(
            license_id=license_row.id,
            user_id=api_current_user.id,
            status="assigned",
        ).first()
    if not is_owner and not seat:
        return _error("License not found", 404, "license_not_found")

    return jsonify({"license": _license_payload(license_row, seat=seat), "isOwner": is_owner})


@api.route("/api/licenses/<int:license_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def change_license_subscription(license_id):
    """Resize an owned team license to another catalog package."""
    if not _owned_license(license_id):
        return _error("License not found", 404, "license_not_found")

    payload = request.get_json(silent=True) or {}
    catalog_code = str(payload.get("catalogCode") or payload.get("catalog_code") or "").strip()
    if not catalog_code:
        return _error("catalogCode is required")

    catalog = LicenseCatalogDbTable.query.filter_by(code=catalog_code, is_active=True).first()
    if not catalog:
        return _error("Selected license is unavailable", 404, "catalog_not_found")

    license_row = _owned_license(license_id)
    if license_row.provider != "paddle" or not license_row.provider_subscription_id:
        return _error("This license is not linked to a Paddle subscription", 409, "provider_subscription_missing")

    try:
        adjustment = preview_license_catalog_change(license_row, catalog)
    except LicenseStateError as error:
        return _error(str(error), 409, "license_state_conflict")

    try:
        subscription_id = license_row.provider_subscription_id
        target_price_id = catalog_price_id(catalog)
        if not target_price_id:
            return _error("Paddle price is not mapped for this license", 503, "paddle_price_not_configured")
        api_request(
            "PATCH",
            f"/subscriptions/{subscription_id}",
            {
                "items": [{"price_id": target_price_id, "quantity": 1}],
                "proration_billing_mode": "prorated_immediately",
                "on_payment_failure": "prevent_change",
            },
        )
        license_row = _owned_license(license_id, lock=True)
        if not license_row:
            db.session.rollback()
            return _error("License not found", 404, "license_not_found")
        if license_row.provider_subscription_id != subscription_id:
            raise LicenseStateError("The linked Paddle subscription changed during this request")
        license_row, _ = change_license_catalog(license_row.id, catalog)
        db.session.commit()
    except (PaddleAPIError, PaddleConfigurationError) as error:
        db.session.rollback()
        return _paddle_api_error(error)
    except LicenseStateError as error:
        db.session.rollback()
        return _error(str(error), 409, "license_state_conflict")
    return jsonify(
        {
            "license": _license_payload(license_row),
            "adjustment": _change_preview_payload(adjustment),
        }
    )


@api.route("/api/licenses/<int:license_id>/change-preview", methods=["POST"])
@jwt_required()
@api_safe_route
def preview_license_subscription_change(license_id):
    license_row = _owned_license(license_id)
    if not license_row:
        return _error("License not found", 404, "license_not_found")

    payload = request.get_json(silent=True) or {}
    catalog_code = str(payload.get("catalogCode") or payload.get("catalog_code") or "").strip()
    if not catalog_code:
        return _error("catalogCode is required")
    catalog = LicenseCatalogDbTable.query.filter_by(code=catalog_code, is_active=True).first()
    if not catalog:
        return _error("Selected license is unavailable", 404, "catalog_not_found")

    try:
        preview = preview_license_catalog_change(license_row, catalog)
    except LicenseStateError as error:
        return _error(str(error), 409, "license_state_conflict")
    return jsonify({"preview": _change_preview_payload(preview)})


@api.route("/api/licenses/<int:license_id>/seats", methods=["GET"])
@jwt_required()
@api_safe_route
def get_license_seats(license_id):
    license_row = _owned_license(license_id)
    if not license_row:
        return _error("License not found", 404, "license_not_found")

    seats = (
        UserLicenceDbTable.query.filter_by(license_id=license_row.id)
        .order_by(UserLicenceDbTable.seat_number)
        .all()
    )
    return jsonify({"license": _license_payload(license_row), "items": [_seat_payload(seat) for seat in seats]})


@api.route("/api/licenses/<int:license_id>/payments", methods=["GET"])
@jwt_required()
@api_safe_route
def get_license_payments(license_id):
    if not _owned_license(license_id):
        return _error("License not found", 404, "license_not_found")
    payments = (
        LicencePaymentsDbTable.query.filter_by(license_id=license_id)
        .filter(LicencePaymentsDbTable.status.in_(("succeeded", "failed")))
        .order_by(LicencePaymentsDbTable.created_at.desc(), LicencePaymentsDbTable.id.desc())
        .all()
    )
    return jsonify({"items": [_payment_history_payload(payment) for payment in payments]})


@api.route("/api/licenses/<int:license_id>/seats", methods=["POST"])
@jwt_required()
@api_safe_route
def assign_license_seat(license_id):
    if not _owned_license(license_id):
        return _error("License not found", 404, "license_not_found")

    payload = request.get_json(silent=True) or {}
    raw_user_id = payload.get("userId", payload.get("user_id"))
    try:
        user_id = int(raw_user_id)
    except (TypeError, ValueError):
        return _error("userId must be a positive integer")
    if user_id <= 0:
        return _error("userId must be a positive integer")

    user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
    if not user:
        return _error("User not found", 404, "user_not_found")

    try:
        seat = assign_available_seat(
            license_id,
            user_id=user.id,
            assigned_by_user_id=api_current_user.id,
        )
    except LicenseStateError as error:
        return _error(str(error), 409, "license_state_conflict")

    db.session.commit()
    return make_response(jsonify({"seat": _seat_payload(seat)}), 201)


@api.route("/api/licenses/<int:license_id>/seats/<int:seat_number>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def release_license_seat(license_id, seat_number):
    license_row = _owned_license(license_id)
    if not license_row:
        return _error("License not found", 404, "license_not_found")

    seat = UserLicenceDbTable.query.filter_by(
        license_id=license_row.id,
        seat_number=seat_number,
    ).first()
    if not seat:
        return _error("Seat not found", 404, "seat_not_found")
    if seat.user_id is None:
        return _error("Seat is already available", 409, "license_state_conflict")

    try:
        release_seat(license_id, user_id=seat.user_id)
    except LicenseStateError as error:
        return _error(str(error), 409, "license_state_conflict")

    db.session.commit()
    return jsonify({"releasedSeatNumber": seat_number})


@api.route("/api/licenses/<int:license_id>/cancel-auto-renew", methods=["POST"])
@jwt_required()
@api_safe_route
def cancel_license_auto_renew(license_id):
    license_row = _owned_license(license_id)
    if not license_row:
        return _error("License not found", 404, "license_not_found")
    if license_row.status != "active":
        return _error("Auto-renewal can only be disabled for an active license", 409, "license_state_conflict")

    if license_row.provider != "paddle" or not license_row.provider_subscription_id:
        return _error("This license is not linked to a Paddle subscription", 409, "provider_subscription_missing")

    subscription_id = license_row.provider_subscription_id
    try:
        api_request(
            "POST",
            f"/subscriptions/{subscription_id}/cancel",
            {"effective_from": "next_billing_period"},
        )
    except (PaddleAPIError, PaddleConfigurationError) as error:
        db.session.rollback()
        return _paddle_api_error(error)

    license_row = _owned_license(license_id, lock=True)
    if not license_row:
        db.session.rollback()
        return _error("License not found", 404, "license_not_found")
    if license_row.provider_subscription_id != subscription_id:
        db.session.rollback()
        return _error("The linked Paddle subscription changed during this request", 409, "provider_subscription_conflict")
    license_row.auto_renew = False
    license_row.status = "cancel_at_period_end"
    license_row.cancelled_at = datetime.utcnow()
    db.session.commit()
    return jsonify({"license": _license_payload(license_row)})


@api.route("/api/licenses/<int:license_id>/resume-auto-renew", methods=["POST"])
@jwt_required()
@api_safe_route
def resume_license_auto_renew(license_id):
    license_row = _owned_license(license_id)
    if not license_row:
        return _error("License not found", 404, "license_not_found")
    if license_row.status != "cancel_at_period_end":
        return _error("Auto-renewal is not disabled for this license", 409, "license_state_conflict")

    if license_row.provider != "paddle" or not license_row.provider_subscription_id:
        return _error("This license is not linked to a Paddle subscription", 409, "provider_subscription_missing")

    subscription_id = license_row.provider_subscription_id
    try:
        api_request(
            "PATCH",
            f"/subscriptions/{subscription_id}",
            {"scheduled_change": None},
        )
    except (PaddleAPIError, PaddleConfigurationError) as error:
        db.session.rollback()
        return _paddle_api_error(error)

    license_row = _owned_license(license_id, lock=True)
    if not license_row:
        db.session.rollback()
        return _error("License not found", 404, "license_not_found")
    if license_row.provider_subscription_id != subscription_id:
        db.session.rollback()
        return _error("The linked Paddle subscription changed during this request", 409, "provider_subscription_conflict")
    license_row.auto_renew = True
    license_row.status = "active"
    license_row.cancelled_at = None
    db.session.commit()
    return jsonify({"license": _license_payload(license_row)})

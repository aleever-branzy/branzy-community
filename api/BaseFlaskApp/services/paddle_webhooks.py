"""Idempotent Paddle event processing for Branzy licenses."""

from datetime import datetime
from db_config.config import (
    db,
    LicencePaymentsDbTable,
    LicenseCatalogDbTable,
    LicenseDbTable,
    PaddleWebhookEventDbTable,
)
from services.licenses import LicenseStateError, activate_license, change_license_catalog
from services.paddle import parse_paddle_datetime


def process_paddle_event(event):
    event_id = str(event.get("event_id") or "").strip()
    event_type = str(event.get("event_type") or "").strip()
    data = event.get("data")
    if not event_id or not event_type or not isinstance(data, dict):
        raise ValueError("Paddle event is missing required fields")

    if db.session.get(PaddleWebhookEventDbTable, event_id):
        return False

    occurred_at = parse_paddle_datetime(event.get("occurred_at"))
    db.session.add(
        PaddleWebhookEventDbTable(
            event_id=event_id,
            event_type=event_type,
            occurred_at=occurred_at,
            payload=event,
        )
    )
    try:
        if event_type == "transaction.completed":
            _handle_transaction_completed(data)
        elif event_type == "transaction.payment_failed":
            _handle_transaction_failed(data)
        elif event_type.startswith("subscription."):
            _handle_subscription_event(event_type, data)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise
    return True


def _metadata(data):
    value = data.get("custom_data") or {}
    return value if isinstance(value, dict) else {}


def _license_for(data):
    metadata = _metadata(data)
    raw_license_id = metadata.get("branzy_license_id") or metadata.get("license_id")
    if raw_license_id:
        try:
            license_row = LicenseDbTable.query.filter_by(id=int(raw_license_id)).first()
        except (TypeError, ValueError):
            license_row = None
        if license_row:
            return license_row
    subscription_id = data.get("subscription_id") or data.get("id")
    if subscription_id:
        return LicenseDbTable.query.filter_by(
            provider="paddle",
            provider_subscription_id=subscription_id,
        ).first()
    return None


def _price_ids(data):
    result = set()
    for item in data.get("items") or []:
        if not isinstance(item, dict):
            continue
        price_id = item.get("price_id")
        price = item.get("price")
        if not price_id and isinstance(price, dict):
            price_id = price.get("id")
        if price_id:
            result.add(price_id)
    return result


def _billing_period(data, license_row):
    period = data.get("current_billing_period") or data.get("billing_period") or {}
    starts_at = parse_paddle_datetime(period.get("starts_at"))
    ends_at = parse_paddle_datetime(period.get("ends_at"))
    if starts_at and ends_at and ends_at > starts_at:
        return starts_at, ends_at
    starts_at = datetime.utcnow()
    month_index = starts_at.month - 1 + license_row.billing_months
    year = starts_at.year + month_index // 12
    month = month_index % 12 + 1
    from calendar import monthrange

    ends_at = starts_at.replace(day=min(starts_at.day, monthrange(year, month)[1]), year=year, month=month)
    return starts_at, ends_at


def _handle_transaction_completed(transaction):
    transaction_id = transaction.get("id")
    if not transaction_id:
        raise ValueError("Completed Paddle transaction has no ID")

    existing = LicencePaymentsDbTable.query.filter_by(
        provider="paddle",
        provider_payment_id=transaction_id,
    ).first()
    if existing:
        if existing.status != "succeeded":
            existing.status = "succeeded"
            existing.paid_at = datetime.utcnow()
        return

    metadata = _metadata(transaction)
    payment = None
    raw_payment_id = metadata.get("branzy_payment_id") or metadata.get("payment_id")
    if raw_payment_id:
        try:
            payment = LicencePaymentsDbTable.query.filter_by(id=int(raw_payment_id)).first()
        except (TypeError, ValueError):
            payment = None
        if not payment:
            raise ValueError("Paddle transaction references an unknown Branzy payment")

    if payment and payment.status == "succeeded" and payment.provider_payment_id != transaction_id:
        # Paddle may retain the checkout custom_data on renewal transactions.
        # Keep the first payment immutable and record each renewal separately.
        license_from_initial_payment = payment.license
        payment = None
    else:
        license_from_initial_payment = None

    license_row = payment.license if payment else (license_from_initial_payment or _license_for(transaction))
    if not license_row:
        raise ValueError("Completed Paddle transaction cannot be matched to a Branzy license")
    if license_row.provider not in (None, "paddle"):
        raise ValueError("License is linked to a different payment provider")

    expected_price_ids = {
        value for value in (
            license_row.catalog.paddle_price_id,
        ) if value
    }
    if not expected_price_ids.intersection(_price_ids(transaction)):
        raise ValueError("Completed Paddle transaction does not contain the selected catalog price")

    now = datetime.utcnow()
    raw_license_id = metadata.get("branzy_license_id") or metadata.get("license_id")
    if raw_license_id and str(license_row.id) != str(raw_license_id):
        raise ValueError("Paddle transaction metadata does not match the payment license")
    if payment:
        stored_payload = payment.provider_payload if isinstance(payment.provider_payload, dict) else {}
        expected_nonce = stored_payload.get("checkout_nonce")
        supplied_nonce = metadata.get("branzy_checkout_nonce")
        if not expected_nonce or not supplied_nonce or not hmac_compare(expected_nonce, supplied_nonce):
            raise ValueError("Paddle transaction metadata does not match the checkout attempt")
    if payment and payment.license_id != license_row.id:
        raise ValueError("Paddle payment does not belong to the matched license")
    if payment and payment.status == "succeeded":
        payment.provider_payment_id = transaction_id
        payment.provider_subscription_id = transaction.get("subscription_id")
        payment.paid_at = payment.paid_at or now
    elif payment:
        payment.provider = "paddle"
        payment.provider_payment_id = transaction_id
        payment.provider_subscription_id = transaction.get("subscription_id")
        payment.status = "succeeded"
        payment.paid_at = now
        payment.billing_period_started_at, payment.billing_period_ends_at = _billing_period(
            transaction, license_row
        )
    else:
        payment = LicencePaymentsDbTable(
            license_id=license_row.id,
            payment_kind="renewal",
            status="succeeded",
            amount=license_row.price_amount,
            currency=license_row.currency,
            provider="paddle",
            provider_payment_id=transaction_id,
            provider_subscription_id=transaction.get("subscription_id"),
            idempotency_key=f"paddle-txn-{transaction_id}",
            provider_payload={"transaction_id": transaction_id},
            paid_at=now,
        )
        payment.billing_period_started_at, payment.billing_period_ends_at = _billing_period(
            transaction, license_row
        )
        db.session.add(payment)

    license_row.provider = "paddle"
    if transaction.get("subscription_id"):
        license_row.provider_subscription_id = transaction["subscription_id"]
    if license_row.status in {"pending", "past_due", "expired"}:
        starts_at, ends_at = _billing_period(transaction, license_row)
        activate_license(license_row.id, period_started_at=starts_at, period_ends_at=ends_at)
    elif license_row.status in {"active", "cancel_at_period_end"}:
        starts_at, ends_at = _billing_period(transaction, license_row)
        license_row.period_started_at = starts_at
        license_row.period_ends_at = ends_at
        license_row.status = "active"


def hmac_compare(left, right):
    import hmac

    return hmac.compare_digest(str(left), str(right))


def _handle_transaction_failed(transaction):
    transaction_id = transaction.get("id")
    payment = None
    metadata = _metadata(transaction)
    raw_payment_id = metadata.get("branzy_payment_id") or metadata.get("payment_id")
    if raw_payment_id:
        try:
            payment = LicencePaymentsDbTable.query.filter_by(id=int(raw_payment_id)).first()
        except (TypeError, ValueError):
            payment = None
    if not payment and transaction_id:
        payment = LicencePaymentsDbTable.query.filter_by(
            provider="paddle",
            provider_payment_id=transaction_id,
        ).first()
    license_row = payment.license if payment else _license_for(transaction)
    if not license_row:
        return

    now = datetime.utcnow()
    if payment and payment.status not in {"succeeded", "refunded"}:
        payment.provider = "paddle"
        payment.provider_payment_id = payment.provider_payment_id or transaction_id
        payment.status = "failed"
        payment.failed_at = now
        payment.error_code = "paddle_payment_failed"
    if license_row.status == "active":
        license_row.status = "past_due"


def _handle_subscription_event(event_type, subscription):
    metadata = _metadata(subscription)
    license_row = _license_for(subscription)
    if not license_row:
        # A subscription event can arrive before transaction.completed; its
        # metadata still needs to identify the pending local license.
        return

    raw_payment_id = metadata.get("branzy_payment_id") or metadata.get("payment_id")
    if raw_payment_id:
        try:
            payment = LicencePaymentsDbTable.query.filter_by(id=int(raw_payment_id)).first()
        except (TypeError, ValueError):
            payment = None
        if not payment or payment.license_id != license_row.id:
            raise ValueError("Paddle subscription metadata does not match a Branzy payment")
        stored_payload = payment.provider_payload if isinstance(payment.provider_payload, dict) else {}
        expected_nonce = stored_payload.get("checkout_nonce")
        supplied_nonce = metadata.get("branzy_checkout_nonce")
        if not expected_nonce or not supplied_nonce or not hmac_compare(expected_nonce, supplied_nonce):
            raise ValueError("Paddle subscription metadata does not match the checkout attempt")

    subscription_id = subscription.get("id")
    if subscription_id:
        license_row.provider = "paddle"
        license_row.provider_subscription_id = subscription_id

    matching_price_ids = _price_ids(subscription)
    if matching_price_ids:
        catalog = LicenseCatalogDbTable.query.filter(
            LicenseCatalogDbTable.paddle_price_id.in_(matching_price_ids),
            LicenseCatalogDbTable.is_active.is_(True),
        ).first()
        if catalog and catalog.id != license_row.catalog_id:
            try:
                change_license_catalog(license_row.id, catalog)
            except LicenseStateError:
                # Do not apply an external downgrade that would remove assigned seats.
                raise ValueError("Paddle subscription price conflicts with assigned Branzy seats")

    status = subscription.get("status")
    scheduled_change = subscription.get("scheduled_change") or {}
    if status == "active" and scheduled_change.get("action") == "cancel":
        license_row.status = "cancel_at_period_end"
        license_row.auto_renew = False
    elif status == "active":
        if license_row.status != "pending":
            license_row.status = "active"
        license_row.auto_renew = True
        license_row.cancelled_at = None
    elif status == "past_due":
        license_row.status = "past_due"
    elif status == "canceled":
        license_row.status = "canceled"
        license_row.auto_renew = False
        license_row.cancelled_at = datetime.utcnow()
    elif status == "paused":
        license_row.status = "expired"
        license_row.auto_renew = False

    starts_at, ends_at = _billing_period(subscription, license_row)
    if license_row.status != "pending":
        license_row.period_started_at = starts_at
        license_row.period_ends_at = ends_at

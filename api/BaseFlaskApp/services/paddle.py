"""Small Paddle Billing API and webhook-signature helpers."""

import hashlib
import hmac
import json
import os
import time

import requests


LIVE_API_BASE = "https://api.paddle.com"


class PaddleConfigurationError(RuntimeError):
    pass


class PaddleAPIError(RuntimeError):
    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code


def client_token():
    token = (os.environ.get("PADDLE_CLIENT_TOKEN") or "").strip()
    return token if token.startswith("live_") else ""


def api_key():
    """Return a live API key; sandbox keys are deliberately unsupported here."""
    key = (os.environ.get("PADDLE_API_KEY") or "").strip()
    return "" if "sdbx" in key[:32] else key


def catalog_price_id(catalog):
    return catalog.paddle_price_id


def api_request(method, path, payload=None):
    selected_key = api_key()
    if not selected_key:
        raise PaddleConfigurationError("No Paddle API key is configured")
    try:
        response = requests.request(
            method,
            LIVE_API_BASE + path,
            headers={"Authorization": f"Bearer {selected_key}", "Accept": "application/json"},
            json=payload,
            timeout=20,
        )
    except requests.RequestException as error:
        raise PaddleAPIError(502, "Could not reach Paddle") from error
    if not response.ok:
        try:
            error_data = response.json().get("error", {})
            detail = error_data.get("detail") or error_data.get("code") or "Paddle request failed"
        except (ValueError, AttributeError):
            detail = "Paddle request failed"
        raise PaddleAPIError(response.status_code, detail)
    try:
        return response.json().get("data", {})
    except ValueError as error:
        raise PaddleAPIError(502, "Paddle returned an invalid response") from error


def verify_webhook_signature(raw_body, signature_header):
    secret = (os.environ.get("PADDLE_NOTIFICATION_KEY") or "").strip()
    if not secret or not signature_header:
        return False

    parts = {}
    for piece in signature_header.split(";"):
        name, separator, value = piece.partition("=")
        if separator:
            parts.setdefault(name.strip(), []).append(value.strip())
    timestamp = (parts.get("ts") or [""])[0]
    signatures = parts.get("h1", [])
    try:
        timestamp_int = int(timestamp)
    except (TypeError, ValueError):
        return False
    if abs(time.time() - timestamp_int) > 300 or not signatures:
        return False

    signed_payload = timestamp.encode("utf-8") + b":" + raw_body
    expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return any(hmac.compare_digest(expected, candidate) for candidate in signatures)


def parse_paddle_datetime(value):
    if not value:
        return None
    try:
        from datetime import datetime

        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.replace(tzinfo=None)
    except (AttributeError, TypeError, ValueError):
        return None


def json_object(raw_body):
    try:
        value = json.loads(raw_body)
    except (TypeError, ValueError):
        return None
    return value if isinstance(value, dict) else None

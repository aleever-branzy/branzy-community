"""Unauthenticated, signature-verified Paddle webhook endpoint."""

from flask import current_app, jsonify, request

from services.paddle import json_object, verify_webhook_signature
from services.paddle_webhooks import process_paddle_event
from . import api


@api.route("/api/webhooks/paddle", methods=["POST"])
def paddle_webhook():
    raw_body = request.get_data(cache=False)
    signature = request.headers.get("Paddle-Signature", "")
    if not verify_webhook_signature(raw_body, signature):
        return jsonify({"error": "invalid_signature"}), 401

    event = json_object(raw_body)
    if not event:
        return jsonify({"error": "invalid_event"}), 400
    try:
        process_paddle_event(event)
    except Exception:
        current_app.logger.exception("Failed to process Paddle webhook event")
        return jsonify({"error": "event_processing_failed"}), 500
    return jsonify({"received": True}), 200

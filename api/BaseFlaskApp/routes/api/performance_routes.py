from flask import jsonify, request
from flask_jwt_extended import jwt_required
from routes.api import api
from routes.rate_limit import RateLimitRule, key_by_ip, rate_limited
from services.performance_monitor import emit, enabled, valid_page_measurement


@api.route("/api/performance/page", methods=["POST"])
@jwt_required()
@rate_limited(scope="performance_page", request_rules=[
    RateLimitRule(name="ip", limit=240, window_seconds=60, key_builder=key_by_ip()),
])
def performance_page():
    if not enabled():
        return "", 204
    data = request.get_json(silent=True)
    if not valid_page_measurement(data):
        return jsonify({"error": "invalid_measurement"}), 400
    emit({"type": "page", "page": data["page"], "duration_ms": round(data["duration_ms"], 2)})
    return "", 204

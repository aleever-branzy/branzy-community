"""Видеозвонки по ссылке.

Пользователь в один клик заводит комнату и отдаёт ссылку /call/<room_key>.
Войти по ней может любой, у кого она есть: сотрудник — под своим именем, гость
без аккаунта — под тем, которое введёт сам. Закрыть ссылку может только автор,
удалив звонок.
"""

import secrets

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..rate_limit import RateLimitRule, key_by_ip, rate_limited
from ..safe_decorator import api_safe_route
from db_config.config import UserDbTable, VideoCallDbTable, db
from services import livekit_service
from services.paywall import check_call_paywall
from services.user_name import compose_display_name

LIST_LIMIT = 50
GUEST_NAME_MAX = 60

# Публичные ручки — неаутентифицированный вход, ограничиваем по IP. Лимиты
# щедрые: за одной NAT может сидеть вся команда контрагента.
_PUBLIC_CALL_RATE_RULES = [
    RateLimitRule(name="ip", limit=60, window_seconds=60, key_builder=key_by_ip()),
]
_GUEST_TOKEN_RATE_RULES = [
    RateLimitRule(name="ip", limit=20, window_seconds=60, key_builder=key_by_ip()),
    RateLimitRule(name="ip_hour", limit=120, window_seconds=3600, key_builder=key_by_ip()),
]


def _error(message, status, code=None):
    payload = {"status": "error", "message": message}
    if code:
        payload["code"] = code
    return make_response(jsonify(payload), status)


def _serialize(call):
    # В БД datetime naive и означает UTC — помечаем явно.
    return {
        "roomKey": call.room_key,
        "createdAt": call.created_at.replace(microsecond=0).isoformat() + "Z",
    }


def _find_call(room_key):
    """Звонок по ключу. Ссылки отключённого аккаунта не работают."""
    return (
        VideoCallDbTable.query.join(
            UserDbTable, UserDbTable.id == VideoCallDbTable.created_by_user_id
        )
        .filter(VideoCallDbTable.room_key == room_key, UserDbTable.is_active.is_(True))
        .first()
    )


def _not_found():
    return _error("Call not found", 404, "call_not_found")


def _token_response(call, identity, display_name, metadata):
    try:
        token = livekit_service.build_access_token(
            room=call.room_key,
            identity=identity,
            display_name=display_name,
            metadata=metadata,
        )
    except livekit_service.LiveKitNotConfigured:
        return _error(
            "Video calling is not configured on the server", 503, "calls_not_configured"
        )
    response = make_response(
        jsonify({"token": token, "url": livekit_service.livekit_url()}), 200
    )
    response.headers["Cache-Control"] = "no-store"
    return response


@api.route("/api/calls/", methods=["GET"])
@jwt_required()
@api_safe_route
def list_video_calls():
    calls = (
        VideoCallDbTable.query.filter_by(created_by_user_id=api_current_user.id)
        .order_by(VideoCallDbTable.created_at.desc(), VideoCallDbTable.id.desc())
        .limit(LIST_LIMIT)
        .all()
    )
    return jsonify({"calls": [_serialize(call) for call in calls]})


@api.route("/api/calls/", methods=["POST"])
@jwt_required()
@api_safe_route
def create_video_call():
    # Платно только создание звонка; вход по ссылке (в том числе гостем) свободный.
    paywall_error = check_call_paywall(api_current_user.id)
    if paywall_error:
        return make_response(jsonify(paywall_error), 402)
    # 16 hex-символов: не угадывается, но остаётся читаемым в ссылке.
    call = VideoCallDbTable(
        room_key=secrets.token_hex(8), created_by_user_id=api_current_user.id
    )
    db.session.add(call)
    db.session.commit()
    return make_response(jsonify({"call": _serialize(call)}), 201)


@api.route("/api/calls/<room_key>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def delete_video_call(room_key):
    call = VideoCallDbTable.query.filter_by(
        room_key=room_key, created_by_user_id=api_current_user.id
    ).first()
    if call is None:
        return _not_found()
    db.session.delete(call)
    db.session.commit()
    return jsonify({"status": "ok"})


@api.route("/api/calls/<room_key>/token", methods=["POST"])
@jwt_required()
@api_safe_route
def create_call_token(room_key):
    call = _find_call(room_key)
    if call is None:
        return _not_found()
    return _token_response(
        call,
        livekit_service.identity_for_user(api_current_user.id),
        compose_display_name(
            api_current_user.first_name,
            api_current_user.second_name,
            api_current_user.full_name,
        ),
        {"userPic": api_current_user.user_pic or ""},
    )


@api.route("/api/calls/<room_key>/public", methods=["GET"])
@rate_limited(scope="call_public_room", request_rules=_PUBLIC_CALL_RATE_RULES)
@api_safe_route
def get_public_call(room_key):
    """Проверка ссылки гостем до ввода имени."""
    call = _find_call(room_key)
    if call is None:
        return _not_found()
    response = make_response(jsonify({"call": {"roomKey": call.room_key}}), 200)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


@api.route("/api/calls/<room_key>/guest_token", methods=["POST"])
@rate_limited(scope="call_guest_token", request_rules=_GUEST_TOKEN_RATE_RULES)
@api_safe_route
def create_guest_call_token(room_key):
    call = _find_call(room_key)
    if call is None:
        return _not_found()
    data = request.get_json(silent=True) or {}
    display_name = str(data.get("name") or "").strip()[:GUEST_NAME_MAX]
    if not display_name:
        return _error("Enter your name to join the call", 400, "guest_name_required")
    # Пометка гостя едет в LiveKit: имя он себе выбирает любое.
    return _token_response(
        call, livekit_service.identity_for_guest(), display_name, {"isGuest": True}
    )

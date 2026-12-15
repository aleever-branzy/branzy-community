from datetime import datetime

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import UserDbTable, db
from services.content_report_notifications import notify_user_block
from services.user_blocks import (
    ALREADY_BLOCKED,
    BLOCKED,
    LIMIT_REACHED,
    MAX_BLOCKED_USERS,
    SELF_BLOCK,
    USER_NOT_FOUND,
    block_user_pair,
    blocked_ids,
    unblock_user_pair,
)
from services.user_name import compose_display_name


def _target_id():
    data = request.get_json(silent=True) or {}
    try:
        return int(data.get("userId") or 0)
    except (TypeError, ValueError):
        return 0


def _emit_blocks_changed(user_id):
    """Остальные устройства блокирующего обновляют свой список."""
    try:
        from ..sockets import socketio

        socketio.emit(
            "blocks_changed",
            {"blockedUserIds": sorted(blocked_ids(UserDbTable.query.get(int(user_id))))},
            room=f"user_{int(user_id)}",
        )
    except Exception:
        pass


def apply_block(blocker_id, blocked_id):
    """Общая точка для /api/user/block и legacy /api/direct_chat/block."""
    status = block_user_pair(blocker_id, blocked_id)
    if status == BLOCKED:
        blocked_at = datetime.utcnow()
        notify_user_block(blocker_id, blocked_id, blocked_at)
        try:
            from services.suspicious_users import register_block

            register_block(blocked_id, blocker_id)
        except Exception:
            pass
        try:
            from .message_routes import refresh_unread_after_block

            refresh_unread_after_block(blocker_id, blocked_id)
        except Exception:
            db.session.rollback()
        _emit_blocks_changed(blocker_id)
    return status


def block_error_response(status):
    if status == LIMIT_REACHED:
        return make_response(
            jsonify({"status": "error", "message": "block_limit_reached", "limit": MAX_BLOCKED_USERS}),
            409,
        )
    if status == SELF_BLOCK:
        return make_response(jsonify({"status": "error", "message": "cannot_block_self"}), 400)
    if status == USER_NOT_FOUND:
        return make_response(jsonify({"status": "error", "message": "user_not_found"}), 404)
    return None


@api.route("/api/user/block", methods=["POST"])
@jwt_required()
@api_safe_route
def block_user_route():
    target_id = _target_id()
    if target_id <= 0:
        return make_response(jsonify({"status": "error", "message": "userId_required"}), 400)
    status = apply_block(api_current_user.id, target_id)
    error = block_error_response(status)
    if error is not None:
        return error
    return make_response(
        jsonify({"status": "ok", "userId": target_id, "blocked": True,
                 "alreadyBlocked": status == ALREADY_BLOCKED}),
        200,
    )


@api.route("/api/user/unblock", methods=["POST"])
@jwt_required()
@api_safe_route
def unblock_user_route():
    target_id = _target_id()
    if target_id <= 0:
        return make_response(jsonify({"status": "error", "message": "userId_required"}), 400)
    unblock_user_pair(api_current_user.id, target_id)
    _emit_blocks_changed(api_current_user.id)
    return make_response(jsonify({"status": "ok", "userId": target_id, "blocked": False}), 200)


@api.route("/api/user/blocks", methods=["GET"])
@jwt_required()
@api_safe_route
def list_blocked_users():
    ids = sorted(blocked_ids(api_current_user))
    users = (
        UserDbTable.query.filter(UserDbTable.id.in_(ids)).all() if ids else []
    )
    return make_response(
        jsonify({
            "status": "ok",
            "limit": MAX_BLOCKED_USERS,
            "blockedUserIds": ids,
            "users": [
                {
                    "id": int(user.id),
                    "name": compose_display_name(
                        user.first_name, user.second_name, fallback=user.email or ""
                    ),
                    "userPic": user.user_pic,
                }
                for user in users
            ],
        }),
        200,
    )

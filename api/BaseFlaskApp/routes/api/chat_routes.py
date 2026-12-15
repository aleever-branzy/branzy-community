from .api_routes import *
from datetime import datetime
from flask_jwt_extended import jwt_required
from sqlalchemy import case, func

from db_config.config import ChatDbTable, MessagesDbTable, UserChatLinkDbTable, db
from services.user_name import compose_display_name
from services.user_blocks import blocked_ids, unblock_user_pair
from .user_block_routes import apply_block, block_error_response
from .chat_helpers import (
    CHANNEL_TYPE_INTERNAL,
    CHAT_KIND_DIRECT,
    CHAT_KIND_GROUP,
    can_manage_chat,
)


def _direct_counterpart_id(chat_id, user_id):
    """Собеседник в личном чате, в котором участвует user_id."""
    chat = ChatDbTable.query.filter(
        ChatDbTable.id == int(chat_id),
        ChatDbTable.chat_kind == CHAT_KIND_DIRECT,
        ChatDbTable.channel_type == CHANNEL_TYPE_INTERNAL,
        ChatDbTable.deleted.is_(False),
    ).first()
    if chat is None:
        return None, (jsonify({"status": "error", "message": "direct_chat_not_found"}), 404)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=int(chat.id), user_id=int(user_id), active=True
    ).first()
    if link is None:
        return None, (jsonify({"status": "error", "message": "direct_chat_access_denied"}), 403)

    low_id, high_id = int(chat.direct_user_low_id), int(chat.direct_user_high_id)
    return (high_id if low_id == int(user_id) else low_id), None


def _direct_chat_block_request():
    data = request.get_json(silent=True) or {}
    try:
        chat_id = int(data.get("chatId") or 0)
    except (TypeError, ValueError):
        chat_id = 0
    if not chat_id:
        return None, None, make_response(jsonify({"status": "error", "message": "chatId_required"}), 400)
    counterpart_id, error = _direct_counterpart_id(chat_id, api_current_user.id)
    if error:
        return None, None, make_response(*error)
    return chat_id, counterpart_id, None


@api.route("/api/direct_chat/block", methods=["POST"])
@jwt_required()
@api_safe_route
def block_direct_chat():
    """Legacy-вход нативного клиента: блок собеседника по id личного чата."""
    chat_id, counterpart_id, error = _direct_chat_block_request()
    if error is not None:
        return error
    status = apply_block(api_current_user.id, counterpart_id)
    failure = block_error_response(status)
    if failure is not None:
        return failure
    return make_response(
        jsonify({"status": "ok", "chatId": chat_id, "blocked": True}),
        200,
    )


@api.route("/api/direct_chat/unblock", methods=["POST"])
@jwt_required()
@api_safe_route
def unblock_direct_chat():
    chat_id, counterpart_id, error = _direct_chat_block_request()
    if error is not None:
        return error
    unblock_user_pair(api_current_user.id, counterpart_id)
    return make_response(
        jsonify({"status": "ok", "chatId": chat_id, "blocked": False}),
        200,
    )


@api.route("/api/rename_chat", methods=["POST"])
@jwt_required()
@api_safe_route
def rename_chat():
    data = request.get_json(silent=True) or {}

    try:
        chat_id = int(data.get("chatId"))
    except (TypeError, ValueError):
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    chat = (
        ChatDbTable.query.filter(
            ChatDbTable.id == chat_id,
            ChatDbTable.chat_kind == CHAT_KIND_GROUP,
            ChatDbTable.channel_type == "internal",
        )
        .first()
    )
    if chat is None:
        return make_response("Not found", 404)

    if not can_manage_chat(chat, api_current_user.id):
        return make_response(
            jsonify({"status": "error", "message": "Insufficient permissions to change the chat"}),
            403,
        )

    title = str(data.get("title", "")).strip()
    if len(title) < 1:
        return make_response(
            jsonify({"status": "error", "message": "Enter a chat name"}), 400
        )

    chat.title = title[:255]
    db.session.commit()

    return make_response(
        jsonify(
            {
                "chat": {
                    "chatId": chat.id,
                    "title": chat.title,
                    "chatType": chat.chat_kind,
                },
                "status": "ok",
            }
        ),
        200,
    )


MY_CONTACTS_LIMIT = 100
MY_CONTACTS_MAX_PAGE = 100


def _serialize_contact(user):
    return {
        "id": int(user.id),
        "firstName": user.first_name or "",
        "secondName": user.second_name or "",
        "fullName": compose_display_name(
            user.first_name, user.second_name, fallback=user.email or ""
        ),
        "userPic": user.user_pic or None,
        "email": user.email or "",
    }


@api.route("/api/my_contacts", methods=["GET"])
@jwt_required()
@api_safe_route
def my_contacts():
    """Собеседники личных чатов текущего пользователя — «Мои контакты».

    Лёгкая замена /load_chats для пикеров участников: тянет только
    пользователей, без чатов, сообщений и их превью. Форма элемента совпадает
    с people-выдачей /search_entities, поэтому пикер рисует обе выдачи одним
    компонентом, а выбранное в одном режиме не нужно перемаппливать в другом.

    Неактивные и удалённые пользователи не предлагаются для нового участия.
    """
    me = int(api_current_user.id)
    limit = min(
        max(request.args.get("limit", 50, type=int) or 50, 1), MY_CONTACTS_LIMIT
    )
    page = min(max(request.args.get("page", 1, type=int) or 1, 1), MY_CONTACTS_MAX_PAGE)
    offset = (page - 1) * limit

    # Собеседник берётся прямо из пары direct_user_low_id/high_id, без второго
    # join к UserChatLink: обе колонки проиндексированы, а лишняя связь дала бы
    # ещё один проход по самой большой таблице связей.
    counterpart_id = case(
        (ChatDbTable.direct_user_low_id == me, ChatDbTable.direct_user_high_id),
        else_=ChatDbTable.direct_user_low_id,
    )
    direct_chats = (
        db.session.query(
            counterpart_id.label("user_id"),
            ChatDbTable.last_message_datetime.label("last_message_datetime"),
        )
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatDbTable.id)
        .filter(
            UserChatLinkDbTable.user_id == me,
            UserChatLinkDbTable.active.is_(True),
            ChatDbTable.chat_kind == CHAT_KIND_DIRECT,
            ChatDbTable.channel_type == CHANNEL_TYPE_INTERNAL,
            ChatDbTable.deleted.is_(False),
        )
        .subquery()
    )

    my_blocked_ids = blocked_ids(api_current_user)
    rows = (
        db.session.query(UserDbTable)
        .join(direct_chats, direct_chats.c.user_id == UserDbTable.id)
        .filter(UserDbTable.id != me, UserDbTable.is_active.is_(True))
        .filter(~UserDbTable.id.in_(list(my_blocked_ids)) if my_blocked_ids else True)
        .order_by(
            direct_chats.c.last_message_datetime.desc().nullslast(),
            func.lower(UserDbTable.first_name),
            UserDbTable.id,
        )
        .offset(offset)
        .limit(limit + 1)
        .all()
    )
    has_more = len(rows) > limit
    return make_response(
        jsonify(
            {
                # "My contacts" is the recent/default state of UserPicker
                # and global search, not an explicit global people search.
                "items": [_serialize_contact(user) for user in rows[:limit]],
                "page": page,
                "limit": limit,
                "hasMore": has_more,
            }
        ),
        200,
    )

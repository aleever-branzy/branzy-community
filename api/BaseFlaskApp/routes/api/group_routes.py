from .api_routes import *
from flask_jwt_extended import jwt_required
from datetime import datetime
from services.invite_people import can_invite_people

from db_config.config import (
    ChatDbTable,
    UserChatLinkDbTable,
    UserDbTable,
)
from .chat_helpers import (
    CHAT_KIND_GROUP,
    create_group,
    ensure_user_chat_link,
    get_chat_pic,
)


def _serialize_group(chat):
    return {
        "chatId": chat.id,
        "title": chat.title or "Группа",
        "chatType": "group",
        "projectId": None,
        "chatPic": get_chat_pic(chat),
        "chatPicOverride": getattr(chat, "chat_pic", None),
        "isArchived": bool(getattr(chat, "is_archived", False)),
        "lastMessageDatetime": (
            chat.last_message_datetime.isoformat()
            if chat.last_message_datetime
            else None
        ),
    }


def _serialize_group_user(user):
    return {
        "userId": int(user.id),
        "userPic": getattr(user, "user_pic", "") or "",
        "userName": getattr(user, "first_name", "") or "",
    }


def _get_group_or_none(chat_id: int):
    return ChatDbTable.query.filter_by(
        id=int(chat_id),
        chat_kind=CHAT_KIND_GROUP,
        channel_type="internal",
        deleted=False,
    ).first()


def _group_link(user_id: int, chat_id: int):
    return UserChatLinkDbTable.query.filter_by(
        user_id=int(user_id), chat_id=int(chat_id)
    ).first()


def _is_group_member(user_id: int, chat_id: int) -> bool:
    link = _group_link(user_id, chat_id)
    return link is not None and getattr(link, "active", True)


def _is_group_admin(user_id: int, chat_id: int) -> bool:
    link = _group_link(user_id, chat_id)
    if link is None:
        return False
    return (getattr(link, "channel_role", None) or "").lower() == "admin"


@api.route("/api/create_group", methods=["POST"])
@jwt_required()
@api_safe_route
def create_group_route():
    data = request.get_json(silent=True) or {}

    title = str(data.get("title", "")).strip()
    if len(title) < 1:
        return make_response(
            jsonify({"status": "error", "message": "Enter a group name"}), 400
        )

    raw_ids = data.get("participantIds")
    participant_ids = []
    if isinstance(raw_ids, list):
        for uid in raw_ids:
            try:
                participant_ids.append(int(uid))
            except (TypeError, ValueError):
                continue

    if not can_invite_people(api_current_user, participant_ids):
        return make_response(jsonify({"message": "Add this person to your company before adding them to a group", "code": "person_not_available"}), 403)

    chat = create_group(
        title,
        creator_user_id=api_current_user.id,
        participant_ids=participant_ids or None,
    )
    return make_response(
        jsonify({"group": _serialize_group(chat), "status": "ok"}), 200
    )


GROUP_NAME_SUGGESTIONS_COUNT = 5
_GROUP_NAME_LANGUAGES = {
    "ru": "Russian", "en": "English", "hi": "Hindi", "bn": "Bengali",
    "fr": "French", "de": "German", "es": "Spanish", "pt": "Portuguese",
    "it": "Italian", "nl": "Dutch", "sv": "Swedish",
}


@api.route("/api/suggest_group_names", methods=["POST"])
@jwt_required()
@api_safe_route
def suggest_group_names():
    """Пять вариантов названия группы по составу участников и текущему времени."""
    import json

    from services.openai_client import GPT_ROUTER_MODEL
    from services.openai_tracked_client import OpenAIUnavailableError, tracked_client

    data = request.get_json(silent=True) or {}
    participant_ids = []
    for uid in data.get("participantIds") or []:
        try:
            participant_ids.append(int(uid))
        except (TypeError, ValueError):
            continue

    users = (
        UserDbTable.query.filter(UserDbTable.id.in_(participant_ids)).all()
        if participant_ids
        else []
    )
    names = []
    for user in [api_current_user] + [u for u in users if u.id != api_current_user.id]:
        name = (
            getattr(user, "full_name", None)
            or " ".join(
                p for p in (getattr(user, "first_name", None), getattr(user, "second_name", None)) if p
            )
        )
        if name:
            names.append(str(name).strip())

    lang_code = str(data.get("language") or getattr(api_current_user, "language", "") or "ru")[:2].lower()
    language = _GROUP_NAME_LANGUAGES.get(lang_code, "English")
    # Локальное время клиента важнее серверного: «вечер пятницы» зависит от пояса.
    local_datetime = str(data.get("localDatetime") or "").strip()[:64] or datetime.utcnow().isoformat()

    schema = {
        "type": "object",
        "properties": {
            "names": {
                "type": "array",
                "items": {"type": "string"},
                "minItems": GROUP_NAME_SUGGESTIONS_COUNT,
                "maxItems": GROUP_NAME_SUGGESTIONS_COUNT,
            }
        },
        "required": ["names"],
        "additionalProperties": False,
    }
    system = (
        "You come up with fun, catchy names for a chat group. Suggest exactly {n} different "
        "short names (1-4 words, up to 40 characters, no quotes, no trailing punctuation). "
        "Use the members' names and the date/time as inspiration, play with them, add a touch "
        "of humor, an emoji at the start is allowed but not required. Write in {lang}."
    ).format(n=GROUP_NAME_SUGGESTIONS_COUNT, lang=language)
    payload = {"members": names, "current_local_datetime": local_datetime}

    try:
        completion = tracked_client.chat_completions_create(
            model=GPT_ROUTER_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "group_names", "strict": True, "schema": schema},
            },
            reasoning_effort="low",
            timeout=30,
        )
        raw = json.loads(completion.choices[0].message.content or "{}")
    except OpenAIUnavailableError:
        return make_response(
            jsonify({"status": "error", "message": "AI is unavailable"}), 503
        )
    except Exception:
        return make_response(
            jsonify({"status": "error", "message": "Unable to suggest names"}), 502
        )

    suggestions = []
    for item in raw.get("names") or []:
        text = str(item or "").strip()
        if text and text not in suggestions:
            suggestions.append(text[:60])
    return make_response(
        jsonify({"status": "ok", "names": suggestions[:GROUP_NAME_SUGGESTIONS_COUNT]}), 200
    )


@api.route("/api/add_user_to_group", methods=["POST"])
@jwt_required()
@api_safe_route
def add_user_to_group():
    data = request.get_json(silent=True) or {}

    try:
        chat_id = int(data.get("chatId"))
        user_id = int(data.get("userId"))
    except (TypeError, ValueError):
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    client_socket_id = data.get("clientSocketId")

    # Добавлять может любой участник группы (у групп нет project-гейта).
    if not _is_group_member(api_current_user.id, chat_id):
        return make_response(
            jsonify({"status": "error", "message": "You are not in this group"}), 403
        )

    chat = _get_group_or_none(chat_id)
    if chat is None:
        return make_response("Not found", 404)

    target_user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
    if target_user is None:
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    if not can_invite_people(api_current_user, [target_user.id]):
        return make_response(jsonify({"message": "Add this person to your company before adding them to a group", "code": "person_not_available"}), 403)

    try:
        _, created, reactivated = ensure_user_chat_link(
            user_id=user_id,
            chat_id=chat_id,
            timestamp=datetime.now(),
            touch_last_visit=False,
        )
        if not created and not reactivated:
            return make_response(
                jsonify({"status": "error", "message": "User already added"}), 400
            )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    payload = {
        "chatId": chat_id,
        "action": "add",
        **_serialize_group_user(target_user),
    }
    try:
        socketio.emit(
            "add_subscriber_to_group",
            payload,
            room=f"chat_{chat_id}",
            skip_sid=client_socket_id,
        )
    except Exception:
        log.exception("Failed to emit add_subscriber_to_group")

    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/remove_user_from_group", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_user_from_group():
    data = request.get_json(silent=True) or {}

    try:
        chat_id = int(data.get("chatId"))
        user_id = int(data.get("userId"))
    except (TypeError, ValueError):
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    client_socket_id = data.get("clientSocketId")

    if not _is_group_admin(api_current_user.id, chat_id):
        return make_response(
            jsonify({"status": "error", "message": "Only group admins can remove users"}),
            403,
        )

    chat = _get_group_or_none(chat_id)
    if chat is None:
        return make_response("Not found", 404)

    link = _group_link(user_id, chat_id)
    if link is None:
        return make_response(
            jsonify({"status": "error", "message": "User is not in group"}), 400
        )

    members_count = UserChatLinkDbTable.query.filter_by(chat_id=chat_id).count()
    if members_count <= 1:
        return make_response(
            jsonify({"status": "error", "message": "You can't remove the last user from the group"}),
            400,
        )

    target_user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
    if target_user is None:
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    try:
        db.session.delete(link)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    payload = {
        "chatId": chat_id,
        "action": "remove",
        **_serialize_group_user(target_user),
    }
    try:
        socketio.emit(
            "remove_subscriber_from_group",
            payload,
            room=f"chat_{chat_id}",
            skip_sid=client_socket_id,
        )
    except Exception:
        log.exception("Failed to emit remove_subscriber_from_group")

    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/set_group_role", methods=["POST"])
@jwt_required()
@api_safe_route
def set_group_role():
    data = request.get_json(silent=True) or {}

    try:
        chat_id = int(data.get("chatId"))
        user_id = int(data.get("userId"))
    except (TypeError, ValueError):
        return make_response(
            jsonify({"status": "error", "message": "Incorrect request"}), 400
        )

    group_role = str(data.get("groupRole", "")).strip().lower()
    if group_role not in ("admin", "member"):
        return make_response(
            jsonify({"status": "error", "message": "Invalid role"}), 400
        )

    chat = _get_group_or_none(chat_id)
    if chat is None:
        return make_response("Not found", 404)

    if not _is_group_admin(api_current_user.id, chat_id):
        return make_response(
            jsonify({"status": "error", "message": "Only group admins can change roles"}),
            403,
        )

    link = _group_link(user_id, chat_id)
    if link is None:
        return make_response(
            jsonify({"status": "error", "message": "User is not in group"}), 400
        )

    link.channel_role = group_role
    db.session.commit()

    return make_response(jsonify({"status": "ok", "groupRole": group_role}), 200)


def exit_group_for_current_user(chat_id):
    """Used by /api/chat/exit; remove membership without deleting history."""
    chat = _get_group_or_none(chat_id)
    if chat is None:
        return make_response("Not found", 404)

    link = _group_link(api_current_user.id, chat_id)
    if link is None:
        return make_response(
            jsonify({"status": "error", "message": "You are not in this group"}), 400
        )

    is_admin = (getattr(link, "channel_role", None) or "").lower() == "admin"
    if is_admin:
        other_admins = UserChatLinkDbTable.query.filter(
            UserChatLinkDbTable.chat_id == chat_id,
            UserChatLinkDbTable.user_id != api_current_user.id,
            UserChatLinkDbTable.channel_role == "admin",
        ).count()
        members_count = UserChatLinkDbTable.query.filter_by(chat_id=chat_id).count()
        # Единственному админу можно выйти, только если он последний участник
        # (иначе группа осталась бы без админа).
        if other_admins == 0 and members_count > 1:
            return make_response(
                jsonify({
                    "status": "error",
                    "message": "Assign another admin before leaving",
                }),
                400,
            )

    target_user = UserDbTable.query.filter_by(id=api_current_user.id).first()

    try:
        db.session.delete(link)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(
            jsonify({"status": "error", "message": "DB error"}), 500
        )

    if target_user:
        payload = {
            "chatId": chat_id,
            "action": "remove",
            **_serialize_group_user(target_user),
        }
        try:
            socketio.emit(
                "remove_subscriber_from_group",
                payload,
                room=f"chat_{chat_id}",
            )
        except Exception:
            log.exception("Failed to emit remove_subscriber_from_group on leave")

    return make_response(jsonify({"status": "ok"}), 200)

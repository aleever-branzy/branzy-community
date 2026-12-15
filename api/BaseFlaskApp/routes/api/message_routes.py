import re
from sqlalchemy import and_, case, or_, text as sql_text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from datetime import datetime, timezone

from .api_routes import *
from .file_routes import _has_file_access
from services.soft_delete import soft_delete_chat, soft_delete_message
from db_config.config import (
    ChatMessagePinDbTable,
    ExternalUserChatLinkDbTable,
)
from support_functions import _safe_kafka_send
from classes.HtmlSanitizer import (
    sanitize_chat_message_html,
    trim_chat_message_empty_lines_html,
)
from .chat_helpers import (
    CHAT_KIND_CLIENT,
    CHAT_KIND_DIRECT,
    CHAT_KIND_GROUP,
    CHAT_KIND_CALL,
    CHAT_KIND_TASK,
    get_task_for_chat,
    get_chat_task_id,
    ensure_task_chat,
    ensure_user_chat_link,
    get_chat_pic,
    find_direct_chat,
    get_chat_by_id,
    get_channel_type,
    get_chat_kind,
    get_direct_counterpart,
    get_or_create_direct_chat,
    get_reported_message_ids,
    LINK_TYPE_TASK_INTERNAL,
    user_has_effective_chat_access,
)
from services.presence_store import get_presence_store
from services.attachment_kinds import (
    KIND_AUDIO,
    KIND_FILE,
    KIND_PHOTO,
    KIND_VIDEO,
    KIND_VOICE,
    classify_attachment,
)
from services.user_name import compose_display_name
from services.user_blocks import blocked_ids, blocked_by_ids, merge_skip_sids
from flask_jwt_extended import get_jwt
from services.message_translation import (
    compute_translation_basket,
    detect_peer_language,
    normalize_language,
    outgoing_target_language,
    plan_translation,
    plan_translation_for_language,
    schedule_translation,
    translate_outgoing,
    visible_translations,
)

CONTEXT_MESSAGES_LIMIT = 5
CONTEXT_MESSAGE_MAX_CHARS = 800


def _user_display_name(user, fallback=""):
    if not user:
        return fallback
    return compose_display_name(
        getattr(user, "first_name", None),
        getattr(user, "second_name", None),
        fallback=getattr(user, "email", None) or fallback,
    )


def _hidden_authors_filter(hidden_author_ids):
    """SQL-условие «автор не заблокирован»; системные (user_id NULL) остаются."""
    return or_(
        MessagesDbTable.user_id.is_(None),
        ~MessagesDbTable.user_id.in_(list(hidden_author_ids)),
    )


def _viewer_blocked_ids(user_id):
    """Заблокированные пользователем id (строка пользователя уже в сессии)."""
    user = db.session.get(UserDbTable, int(user_id))
    return blocked_ids(user) if user is not None else set()


def _visible_last_message_for_link(chat_id, link, candidate, hidden_author_ids=()):
    """Return the latest message visible to this user for chat previews."""
    reported_ids = get_reported_message_ids(link)
    candidate_id = getattr(candidate, "id", None)
    candidate_hidden = (
        candidate is not None
        and bool(hidden_author_ids)
        and getattr(candidate, "user_id", None) in set(hidden_author_ids)
    )
    if not candidate_hidden and (not reported_ids or candidate_id not in set(reported_ids)):
        return candidate
    query = MessagesDbTable.query.filter(
        MessagesDbTable.chat_id == int(chat_id),
        MessagesDbTable.deleted == False,  # noqa: E712
        MessagesDbTable.thread_id == None,  # noqa: E711
    )
    if reported_ids:
        query = query.filter(~MessagesDbTable.id.in_(reported_ids))
    if hidden_author_ids:
        query = query.filter(_hidden_authors_filter(hidden_author_ids))
    return query.order_by(MessagesDbTable.id.desc()).first()


def _utc_iso(value):
    """Serialize a message timestamp as an unambiguous UTC instant."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    else:
        value = value.astimezone(timezone.utc)
    return value.isoformat().replace("+00:00", "Z")


def _fetch_chat_context_messages(
    *,
    chat_id=None,
    task_id=None,
    limit: int = CONTEXT_MESSAGES_LIMIT,
    before_id=None,
    exclude_id=None,
):
    """
    Returns last `limit` messages for a task (excluding deleted).
    - if before_id is set: only messages with id < before_id (useful for "previous messages")
    - if exclude_id is set: exclude this message id (useful for edit)
    Payload is intentionally small to avoid oversized Kafka messages.
    """
    try:
        q = MessagesDbTable.query.filter_by(deleted=False)

        if chat_id is not None:
            q = q.filter(MessagesDbTable.chat_id == int(chat_id))
        elif task_id is not None:
            q = q.filter(MessagesDbTable.task_id == int(task_id))
        else:
            return []

        if before_id is not None:
            q = q.filter(MessagesDbTable.id < int(before_id))

        if exclude_id is not None:
            q = q.filter(MessagesDbTable.id != int(exclude_id))

        items = q.order_by(MessagesDbTable.id.desc()).limit(int(limit)).all()
        items = list(reversed(items or []))

        out = []
        for m in items:
            text = (getattr(m, "message", None) or "").strip()
            if CONTEXT_MESSAGE_MAX_CHARS and len(text) > CONTEXT_MESSAGE_MAX_CHARS:
                text = text[:CONTEXT_MESSAGE_MAX_CHARS].rstrip() + "…"

            out.append(
                {
                    "id": m.id,
                    "user_id": m.user_id,
                    "text": text,
                    "created_at": (
                        m.registration_datetime.isoformat()
                        if getattr(m, "registration_datetime", None)
                        else None
                    ),
                }
            )

        return out
    except Exception:
        return []


# Метка превью в списке чатов для каждого files_meta[].kind. Обычные вложения
# классифицирует _stamp_attachment_kinds (см. services/attachment_kinds.py),
# "sticker" и card-виды (task_card/meet_card/call_card/contact_card) приходят
# с явным kind от отправителя.
ATTACHMENT_PREVIEW_LABELS = {
    "sticker": "Стикер",
    KIND_PHOTO: "Фотография",
    KIND_VIDEO: "Видео",
    KIND_AUDIO: "Аудио",
    KIND_VOICE: "Голосовое сообщение",
    KIND_FILE: "Файл",
    "task_card": "Задача",
    "meet_card": "Встреча",
    "record_card": "Запись",
    "call_card": "Звонок",
    "contact_card": "Контакт",
    "html_card": "Письмо",
}

# Виды вложений, для которых имеет смысл считать пачку ("Фотографии (3)") —
# карточки-виджеты в списке всегда одна штука на сообщение, а голосовое
# сообщение по одному на отправку.
_ATTACHMENT_COUNTABLE_KINDS = {KIND_PHOTO, KIND_VIDEO, KIND_AUDIO, KIND_FILE}
_ATTACHMENT_COUNTABLE_PLURAL = {
    KIND_PHOTO: "Фотографии",
    KIND_VIDEO: "Видео",
    KIND_AUDIO: "Аудио",
    KIND_FILE: "Файлы",
}


def _stamp_attachment_kinds(files_meta):
    """Проставляет явный files_meta[].kind на обычных вложениях, у которых его
    ещё нет. Стикеры, карточки и голосовые (уже несущие свой kind от
    отправителя) не трогает — см. services/attachment_kinds.py. Вызывается
    один раз, в _insert_message_row, при записи сообщения: все последующие
    чтения (превью в списке чатов, realtime-события, доставка в мессенджеры)
    работают с готовым полем, а не гадают по mime."""
    if not isinstance(files_meta, list):
        return []
    normalized = []
    for entry in files_meta:
        if not isinstance(entry, dict):
            normalized.append(entry)
            continue
        stamped = dict(entry)
        if not stamped.get("kind"):
            stamped["kind"] = classify_attachment(
                file_name=entry.get("fileName") or entry.get("name"),
                mime=entry.get("mimeType") or entry.get("mime"),
                is_image=entry.get("isImage"),
            )

        # Размеры вложения определяет сервер при загрузке. Не доверяем meta,
        # пришедшему от клиента: по id берём канонический снимок из FileDbTable.
        try:
            file_id = int(stamped.get("id") or stamped.get("fileId") or 0)
        except (TypeError, ValueError):
            file_id = 0
        if file_id > 0:
            file_item = FileDbTable.query.filter(FileDbTable.id == file_id).first()
            if file_item is not None and isinstance(getattr(file_item, "meta", None), dict):
                stamped["meta"] = dict(file_item.meta)
        normalized.append(stamped)
    return normalized


def _message_list_preview_text(*, text, files_meta):
    """Last-message preview for the chat list. Text-less messages resolve to a
    label from their (already explicit) attachment kind — see
    ATTACHMENT_PREVIEW_LABELS / _stamp_attachment_kinds."""
    if (text or "").strip():
        return text

    metas = files_meta if isinstance(files_meta, list) else []
    kinds = [m.get("kind") for m in metas if isinstance(m, dict) and m.get("kind")]
    if not kinds:
        return text or ""

    first_kind = kinds[0]
    same_kind_count = sum(1 for k in kinds if k == first_kind)
    if (
        first_kind in _ATTACHMENT_COUNTABLE_KINDS
        and same_kind_count == len(kinds)
        and same_kind_count > 1
    ):
        return f"{_ATTACHMENT_COUNTABLE_PLURAL[first_kind]} ({same_kind_count})"

    return ATTACHMENT_PREVIEW_LABELS.get(first_kind, "Вложение")


def _extract_tagged_user_ids(message_html):
    if not message_html:
        return []
    ids = []
    for raw in re.findall(r'data-userid=["\'](\d+)["\']', str(message_html)):
        try:
            ids.append(int(raw))
        except Exception:
            pass
    return list(dict.fromkeys(ids))


def _get_task_message_recipient_ids(*, task_id, sender_id, message_html=None):
    recipient_rows = (
        db.session.query(UserTaskLinkDbTable.user_id)
        .filter(
            UserTaskLinkDbTable.task_id == int(task_id),
            UserTaskLinkDbTable.active == True,  # noqa: E712
            UserTaskLinkDbTable.user_id != int(sender_id),
        )
        .all()
    )
    recipient_ids = {
        int(row[0]) for row in recipient_rows if row and row[0] is not None
    }

    for tagged_user_id in _extract_tagged_user_ids(message_html):
        if int(tagged_user_id) != int(sender_id):
            recipient_ids.add(int(tagged_user_id))

    return list(recipient_ids)


def _agent_from_jwt():
    """(agent_id, agent_name) из токена, выданного OAuth-клиенту (агенту).

    Автор помечается только по токену: параметра запроса, которым можно было бы
    назвать себя агентом или не-агентом, нет. Обычный логин claims не содержит.
    """
    try:
        claims = get_jwt() or {}
    except Exception:
        return None, None
    agent_id = str(claims.get("agent_id") or "").strip()[:64]
    if not agent_id:
        return None, None
    agent_name = str(claims.get("agent_name") or "").strip()[:100] or "Агент"
    return agent_id, agent_name


def _publish_message_to_notifier(
    *,
    msg_item,
    chat_item,
    project_id,
    user_name,
    event_type,
    frontend_message_id=None,
    notify_on_success=False,
):
    sender_user_id = getattr(msg_item, "user_id", None)
    agent_name = getattr(msg_item, "agent_name", None)
    if agent_name:
        user_name = agent_name

    payload = {
        "chat_id": int(chat_item.id),
        "chat_kind": get_chat_kind(chat_item),
        "channel_type": get_channel_type(chat_item),
        "project_id": int(project_id),
        "task_id": int(msg_item.task_id) if getattr(msg_item, "task_id", None) else None,
        "user_id": int(sender_user_id) if sender_user_id is not None else None,
        "user_name": user_name or "",
        "agent_id": getattr(msg_item, "agent_id", None),
        "agent_name": agent_name,
        "message_id": int(msg_item.id),
        "frontend_message_id": (
            frontend_message_id
            or getattr(msg_item, "frontend_message_id", None)
            or None
        ),
        "client_id": int(getattr(msg_item, "client_id", 0) or 0) or None,
        # Для сообщений без текста (одно вложение) сюда идёт та же метка вида,
        # что и в превью списка чатов: этот текст уходит в тело пуша, письма
        # и в счётчик непрочитанных (см. handlers/message_handler.py).
        # Раньше вместо неё было пустое место, а входящие из мессенджеров
        # затыкались фальшивым текстом вроде "[Фото]" прямо в теле сообщения.
        "message": _message_list_preview_text(
            text=msg_item.message or "",
            files_meta=getattr(msg_item, "files_meta", None) or [],
        ),
        "answer_id": msg_item.answer_id,
        # The notifier historically only needed the preview text.  Keep that
        # field unchanged for push/mail compatibility and expose the message
        # kind for consumers which build secondary projections (for example
        # the OpenSearch message index).
        "kind": getattr(msg_item, "kind", None) or "message",
        "event_type": event_type,
        "created_at": (
            msg_item.registration_datetime.isoformat()
            if getattr(msg_item, "registration_datetime", None)
            else None
        ),
        "updated_at": (
            msg_item.update_datetime.isoformat()
            if getattr(msg_item, "update_datetime", None)
            else None
        ),
        "notify_on_success": bool(notify_on_success),
    }
    _safe_kafka_send("messages", payload)


def _publish_deleted_message_to_notifier(
    *,
    message_id,
    chat_item,
    project_id,
    task_id=None,
    user_id=None,
    user_name="",
    kind="message",
):
    """Publish a tombstone-like message event after the row was deleted.

    The existing notifier topic is also consumed by the OpenSearch indexer.
    A delete event intentionally carries only stable identifiers: the source
    row no longer exists by the time consumers process this record.
    """
    _safe_kafka_send(
        "messages",
        {
            "chat_id": int(chat_item.id),
            "chat_kind": get_chat_kind(chat_item),
            "channel_type": get_channel_type(chat_item),
            "project_id": int(project_id or 0),
            "task_id": int(task_id) if task_id else None,
            "user_id": int(user_id) if user_id is not None else None,
            "user_name": user_name or "",
            "message_id": int(message_id),
            "kind": kind or "message",
            "event_type": "delete",
        },
    )


def _get_chat_room_name(chat_id):
    return "chat_" + str(int(chat_id))


def compute_unread(user_id, chat_id, last_read_message_id=None):
    """Phase 3a: derive unread for (user, chat) from the read-cursor.

    unread = COUNT(messages in chat with id > last_read_message_id,
                   not authored by the user, not deleted).

    This is self-correcting: unlike an accumulating counter it can't drift on
    reconnect / missed events. `message_ntfc` is kept as a cache of this value.
    Pass `last_read_message_id` to skip a lookup; None -> read it from the link.
    A NULL/zero cursor means "nothing read yet" -> counts the whole chat.
    """
    cursor = last_read_message_id
    if cursor is None:
        cursor = (
            db.session.query(UserChatLinkDbTable.last_read_message_id)
            .filter(
                UserChatLinkDbTable.user_id == int(user_id),
                UserChatLinkDbTable.chat_id == int(chat_id),
            )
            .scalar()
        )
    author_filter = or_(
        MessagesDbTable.user_id != int(user_id),
        MessagesDbTable.client_id.isnot(None),
        MessagesDbTable.agent_id.isnot(None),
    )

    q = db.session.query(func.count(MessagesDbTable.id)).filter(
        MessagesDbTable.chat_id == int(chat_id),
        MessagesDbTable.deleted == False,  # noqa: E712
        author_filter,
    )
    link_for_hidden = UserChatLinkDbTable.query.filter_by(
        user_id=int(user_id),
        chat_id=int(chat_id),
    ).first()
    reported_message_ids = get_reported_message_ids(link_for_hidden)
    if reported_message_ids:
        q = q.filter(~MessagesDbTable.id.in_(reported_message_ids))
    hidden_authors = _viewer_blocked_ids(user_id)
    if hidden_authors:
        q = q.filter(_hidden_authors_filter(hidden_authors))
    if cursor:
        q = q.filter(MessagesDbTable.id > int(cursor))
    return int(q.scalar() or 0)


# ---------------------------------------------------------------------------
# Read-state choke-point.
#
# `last_read_message_id` (the read cursor) and `message_ntfc` (its cached unread
# count) are two representations of the same fact. To keep them from drifting,
# EVERY write to those two columns goes through the two helpers below — nothing
# else in this module assigns them directly. Shapes:
#   * _write_link_unread  — one (user, chat) link: read, mark-unread, leave-chat,
#                           post-delete recompute, sender-read-on-reply.
#   * _bump_links_unread  — many recipients at once: +1 on a new message.
# Neither emits sockets; the caller owns the `unread_messages` broadcast.
# ---------------------------------------------------------------------------


def _write_link_unread(link, *, cursor=None, cursor_mode="advance", unread=None, recompute=False):
    """Write the read cursor and/or the unread cache for a single link.

    cursor / cursor_mode:
      - "advance" (default): last_read_message_id = max(prev, cursor). Monotonic —
        the cursor never moves backwards on a normal read.
      - "set": last_read_message_id = cursor. Used by mark-unread to rewind.
      - cursor is None: the cursor is left untouched (pure counter change).
    unread / recompute (choose one):
      - unread=<int>: message_ntfc is set to this absolute value.
      - recompute=True: message_ntfc = compute_unread(user, chat, effective cursor).
      - neither: message_ntfc is left untouched.
    Returns the effective cursor stored on the link (or None for a null link).
    """
    if link is None:
        return None

    effective_cursor = int(getattr(link, "last_read_message_id", 0) or 0)
    if cursor is not None:
        new_cursor = int(cursor or 0)
        effective_cursor = new_cursor if cursor_mode == "set" else max(effective_cursor, new_cursor)
        link.last_read_message_id = effective_cursor

    if unread is not None:
        link.message_ntfc = int(unread)
    elif recompute:
        link.message_ntfc = compute_unread(
            link.user_id,
            link.chat_id,
            last_read_message_id=effective_cursor,
        )

    return effective_cursor


def _bump_links_unread(chat_id, user_ids, delta):
    """Bulk unread bump: message_ntfc += delta for these (users, chat) in one
    UPDATE. The read cursor is intentionally untouched — a bump means "new unread
    arrived", not a change in read position. NULL counters coalesce to 0 first.
    """
    ids = [int(u) for u in (user_ids or [])]
    if not ids or not delta:
        return
    db.session.query(UserChatLinkDbTable).filter(
        UserChatLinkDbTable.chat_id == int(chat_id),
        UserChatLinkDbTable.user_id.in_(ids),
    ).update(
        {
            UserChatLinkDbTable.message_ntfc: func.coalesce(
                UserChatLinkDbTable.message_ntfc, 0
            )
            + int(delta)
        },
        synchronize_session=False,
    )


def refresh_unread_after_block(blocker_id, blocked_id):
    """Пересчитать непрочитанное блокирующего там, где писал заблокированный:
    его сообщения скрыты и не должны висеть бейджем."""
    chat_ids = [
        int(row[0])
        for row in db.session.query(MessagesDbTable.chat_id)
        .filter(
            MessagesDbTable.user_id == int(blocked_id),
            MessagesDbTable.deleted == False,  # noqa: E712
        )
        .distinct()
        .all()
    ]
    if not chat_ids:
        return
    links = UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.user_id == int(blocker_id),
        UserChatLinkDbTable.chat_id.in_(chat_ids),
        UserChatLinkDbTable.active == True,  # noqa: E712
    ).all()
    for link in links:
        _write_link_unread(link, recompute=True)
    db.session.commit()


def _build_chat_read_state(chat_id):
    """Return the monotonic read cursors for active human chat members."""
    rows = (
        db.session.query(
            UserChatLinkDbTable.user_id,
            UserChatLinkDbTable.last_read_message_id,
        )
        .filter(
            UserChatLinkDbTable.chat_id == int(chat_id),
            UserChatLinkDbTable.active == True,  # noqa: E712
        )
        .all()
    )
    return {
        "participants": [
            {
                "userId": int(user_id),
                "lastReadMessageId": int(last_read_id or 0),
            }
            for user_id, last_read_id in rows
            if user_id is not None
        ]
    }


def _sanitize_files_meta_for_socket(meta):
    if not isinstance(meta, list):
        return []
    out = []
    for x in meta:
        if not isinstance(x, dict):
            continue
        y = dict(x)
        y.pop("filePath", None)
        y.pop("thumbPath", None)
        out.append(y)
    return out


@api.route("/api/chats/<int:chat_id>/shared", methods=["GET"])
@jwt_required()
@api_safe_route
def load_shared_chat_messages(chat_id):
    chat = get_chat_by_id(chat_id)
    user_id = api_current_user.id
    if not chat or chat.deleted or not user_has_effective_chat_access(user_id=user_id, chat=chat):
        return jsonify(error="chat_not_found"), 404

    category = request.args.get("category", "media")
    if category not in ("media", "files", "links"):
        return jsonify(error="invalid_category"), 400
    before = request.args.get("before", 0, type=int)
    term = request.args.get("q", "").strip()[:200]
    query = _visible_chat_messages(chat_id)
    if before > 0:
        query = query.filter(MessagesDbTable.id < before)

    if category == "links":
        query = query.filter(MessagesDbTable.message.op("~*")(r"https?://"))
        if term:
            query = query.filter(sql_text("strpos(lower(message), lower(:term)) > 0").bindparams(term=term))
    else:
        media = r"""(
            attachment->>'kind' IN ('photo', 'image', 'video')
            OR lower(coalesce(attachment->>'mimeType', attachment->>'mime', '')) ~ '^(image|video)/'
            OR lower(coalesce(attachment->>'fileName', attachment->>'name', ''))
                ~ '[.](jpg|jpeg|png|gif|webp|heic|heif|bmp|svg|mp4|mov|m4v|mkv|avi|mpeg|mpg|3gp|ogv)$'
        )"""
        category_filter = f"coalesce({media}, false)" if category == "media" else f"NOT coalesce({media}, false)"
        query = query.filter(sql_text(f"""
            EXISTS (
                SELECT 1 FROM jsonb_array_elements(
                    CASE WHEN jsonb_typeof(files_meta) = 'array' THEN files_meta ELSE '[]'::jsonb END
                ) AS item(attachment)
                WHERE coalesce(attachment->>'fileId', attachment->>'id', '') ~ '^[1-9][0-9]*$'
                  AND {category_filter}
                  AND strpos(lower(coalesce(attachment->>'fileName', attachment->>'name', '')), lower(:term)) > 0
            )
        """).bindparams(term=term))
    rows = query.order_by(MessagesDbTable.id.desc()).limit(41).all()
    return jsonify(
        messages=[{
            "id": row.id,
            "userId": row.user_id,
            "message": row.message,
            "createdAt": _utc_iso(row.registration_datetime),
            "filesMeta": _sanitize_files_meta_for_socket(row.files_meta),
        } for row in rows[:40]],
        nextBefore=rows[39].id if len(rows) > 40 else None,
    )


def _visible_chat_messages(chat_id):
    user_id = api_current_user.id
    link = UserChatLinkDbTable.query.filter_by(chat_id=chat_id, user_id=user_id).first()
    reported = get_reported_message_ids(link)
    hidden = blocked_ids(api_current_user)
    query = MessagesDbTable.query.filter(
        MessagesDbTable.chat_id == chat_id,
        MessagesDbTable.deleted.is_(False),
        MessagesDbTable.thread_id.is_(None),
    )
    if reported:
        query = query.filter(~MessagesDbTable.id.in_(reported))
    if hidden:
        query = query.filter(_hidden_authors_filter(hidden))
    return query


@api.route("/api/chats/<int:chat_id>/pins", methods=["GET"])
@jwt_required()
@api_safe_route
def list_chat_pins(chat_id):
    chat = get_chat_by_id(chat_id)
    if not chat or chat.deleted or not user_has_effective_chat_access(user_id=api_current_user.id, chat=chat):
        return jsonify(error="chat_not_found"), 404
    rows = _visible_chat_messages(chat_id).join(
        ChatMessagePinDbTable, ChatMessagePinDbTable.message_id == MessagesDbTable.id,
    ).order_by(ChatMessagePinDbTable.pinned_at.desc(), MessagesDbTable.id.desc()).all()
    return jsonify(messages=[{
        "id": row.id,
        "message": row.message,
        "createdAt": _utc_iso(row.registration_datetime),
        "filesMeta": _sanitize_files_meta_for_socket(row.files_meta),
    } for row in rows])


@api.route("/api/chats/<int:chat_id>/pins/<int:message_id>", methods=["PUT", "DELETE"])
@jwt_required()
@api_safe_route
def update_chat_pin(chat_id, message_id):
    chat = get_chat_by_id(chat_id)
    if not chat or chat.deleted or not user_has_effective_chat_access(
        user_id=api_current_user.id, chat=chat, require_write=True,
    ):
        return jsonify(error="chat_not_found"), 404
    if not _visible_chat_messages(chat_id).filter(MessagesDbTable.id == message_id).first():
        return jsonify(error="message_not_found"), 404
    if request.method == "PUT":
        db.session.execute(pg_insert(ChatMessagePinDbTable).values(message_id=message_id).on_conflict_do_nothing())
    else:
        ChatMessagePinDbTable.query.filter_by(message_id=message_id).delete(synchronize_session=False)
    db.session.commit()
    socketio.emit("chat_pins_updated", {"chatId": chat_id}, room=_get_chat_room_name(chat_id))
    return jsonify(pinned=request.method == "PUT")


def _build_new_message_socket_payload(*, msg_item, chat_item, project_id, task_id, sender, client=None):
    """Builds the `new_message` socket payload from freshly committed data.

    Mirrors MessageNotificationKafka._build_new_message_payload so the
    synchronous emit and the Kafka-consumer emit are byte-compatible — the
    frontend dedupes by message id (upsertMessage), so receiving both is safe.
    """
    ts = getattr(msg_item, "registration_datetime", None) or datetime.utcnow()

    if sender:
        user_name = _user_display_name(sender)
        user_pic = getattr(sender, "user_pic", None) or ""
    elif client:
        user_name = client.name or ""
        user_pic = client.user_pic or ""
    else:
        user_name = ""
        user_pic = ""

    agent_name = getattr(msg_item, "agent_name", None)
    if agent_name:
        # Для клиентов без поддержки агентов подпись всё равно будет агентской.
        user_name = agent_name
        user_pic = ""

    payload = {
        "id": int(msg_item.id),
        "clientId": getattr(msg_item, "frontend_message_id", None) or "",
        "agentId": getattr(msg_item, "agent_id", None),
        "agentName": agent_name,
        "chatId": int(chat_item.id),
        "chatType": get_chat_kind(chat_item),
        "channelType": get_channel_type(chat_item),
        "taskId": int(task_id) if task_id else None,
        "projectId": int(project_id) if project_id else None,
        "userId": int(getattr(msg_item, "user_id", 0) or 0),
        "userName": user_name,
        "userPic": user_pic,
        "message": getattr(msg_item, "message", "") or "",
        "kind": str(getattr(msg_item, "kind", "message") or "message"),
        "forwarded": bool(getattr(msg_item, "is_forwarded", False)),
        "cardType": getattr(msg_item, "card_type", None),
        "cardPayload": getattr(msg_item, "card_payload", None),
        "filesMeta": _sanitize_files_meta_for_socket(
            getattr(msg_item, "files_meta", None) or []
        ),
        "createdAt": _utc_iso(ts),
        "delivered": True,
        "deleted": False,
        "emojies": getattr(msg_item, "emojies", "[]"),
        "wasChanged": False,
        "threadId": getattr(msg_item, "thread_id", None),
        # Статусы переводов (pending на момент создания). Клиент берёт запись по
        # своему translate_to; готовый текст приходит событием message_translated.
        "translations": getattr(msg_item, "translations", None),
    }

    answer_id = getattr(msg_item, "answer_id", None)
    if answer_id:
        try:
            parent = (
                MessagesDbTable.query.filter(MessagesDbTable.id == int(answer_id)).first()
            )
            if parent:
                puser = (
                    UserDbTable.query.filter(
                        UserDbTable.id == int(getattr(parent, "user_id", 0) or 0)
                    ).first()
                )
                payload["answerId"] = int(answer_id)
                payload["answerParentUserId"] = getattr(parent, "user_id", None)
                payload["answerParentUserName"] = _user_display_name(puser)
                payload["answerParentMessage"] = getattr(parent, "message", None)
        except Exception:
            pass

    return payload


def _increment_and_emit_unread_for_recipients(
    *, chat_item, project_id, task_id, msg_item, sender_name, sender_pic="", created_dt
):
    """Phase 2: refresh unread counters and push `unread_messages` to every chat
    recipient (except the sender), so the badge / sidebar / chat list preview
    update instantly without waiting for the Kafka consumer.

    Variant A: `message_ntfc` is bumped by +1 per recipient (the discipline
    model — one increment site), not recomputed per recipient. There is no
    presence-based auto-read here: a recipient who has the chat open clears the
    unread via /api/chat/read, which owns the read cursor. Drift, if any, self-
    heals on the next read (that path recomputes from the cursor). The Kafka
    consumer still must NOT touch counters for `create` events (its path is
    gated).
    """
    chat_id = int(chat_item.id)
    # Сообщение агента владелец токена не писал: для него оно входящее.
    sender_id = (
        0 if getattr(msg_item, "agent_id", None)
        else int(getattr(msg_item, "user_id", 0) or 0)
    )
    chat_kind = get_chat_kind(chat_item)

    recipient_rows = (
        db.session.query(UserChatLinkDbTable.user_id)
        .filter(
            UserChatLinkDbTable.chat_id == chat_id,
            UserChatLinkDbTable.active == True,  # noqa: E712
            UserChatLinkDbTable.user_id != sender_id,
        )
    )
    author_id = int(getattr(msg_item, "user_id", 0) or 0)
    sender_row = db.session.get(UserDbTable, author_id) if author_id else None
    sender_blocked_by = blocked_by_ids(sender_row)
    if sender_blocked_by:
        recipient_rows = recipient_rows.filter(
            ~UserChatLinkDbTable.user_id.in_(list(sender_blocked_by))
        )
    recipient_rows = recipient_rows.all()
    recipient_ids = [int(r[0]) for r in recipient_rows if r and r[0] is not None]
    if not recipient_ids:
        return

    safe_project_id = int(project_id) if project_id else None
    safe_task_id = int(task_id) if task_id else None
    if safe_task_id is None and chat_kind == CHAT_KIND_TASK:
        # Клиент мог прислать только chatId: доска ищет карточку по taskId.
        linked_task_id = (
            db.session.query(ChatTaskLinkDbTable.task_id)
            .filter(
                ChatTaskLinkDbTable.chat_id == chat_id,
                ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            )
            .scalar()
        )
        safe_task_id = int(linked_task_id) if linked_task_id else None

    # Advance the per-link "last message" pointers (preview/order) and bump the
    # unread cache by 1 — two bulk UPDATEs, one commit, independent of recipient
    # count. The read cursor is untouched (that's /api/chat/read's job).
    try:
        db.session.query(UserChatLinkDbTable).filter(
            UserChatLinkDbTable.user_id.in_(recipient_ids),
            UserChatLinkDbTable.chat_id == chat_id,
        ).update(
            {
                "last_message_id": msg_item.id,
                "last_message_datetime": created_dt,
            },
            synchronize_session=False,
        )
        _bump_links_unread(chat_id, recipient_ids, 1)
        db.session.commit()
    except Exception:
        db.session.rollback()
        log.exception("Failed to advance chat pointers / bump unread")
        return

    # Authoritative per-chat unread after the bump + both scope/project totals,
    # all batched: one readback + two grouped aggregates for the whole recipient
    # set instead of a per-recipient query storm.
    chat_unread_by_uid = {
        int(uid): int(cnt or 0)
        for uid, cnt in db.session.query(
            UserChatLinkDbTable.user_id,
            UserChatLinkDbTable.message_ntfc,
        )
        .filter(
            UserChatLinkDbTable.chat_id == chat_id,
            UserChatLinkDbTable.user_id.in_(recipient_ids),
        )
        .all()
    }
    scope_by_uid = _load_unread_scope_totals_bulk(recipient_ids)
    project_by_uid = _load_project_unread_totals_bulk(recipient_ids, safe_project_id)

    message_text = _message_list_preview_text(
        text=getattr(msg_item, "message", "") or "",
        files_meta=getattr(msg_item, "files_meta", None),
    )
    channel_type = get_channel_type(chat_item) or None

    for uid in recipient_ids:
        try:
            scope = scope_by_uid.get(uid) or {"personal": 0, "project": 0}
            unread_personal = int(scope.get("personal", 0))
            unread_project = int(scope.get("project", 0))

            socketio.emit(
                "unread_messages",
                {
                    "action": "increment",
                    "chatId": chat_id,
                    "chatType": chat_kind or None,
                    "channelType": channel_type,
                    "taskId": safe_task_id,
                    "messageId": int(msg_item.id),
                    "message": message_text,
                    "author": sender_name or "",
                    "authorId": int(msg_item.user_id or 0),
                    "authorPic": sender_pic or "",
                    "createdAt": _utc_iso(created_dt),
                    # Authoritative per-chat unread after the +1 bump, so the
                    # client applies it directly instead of guessing.
                    "messageNtfc": int(chat_unread_by_uid.get(uid, 0)),
                    "projectId": safe_project_id,
                    "projectMessageNtfc": int(project_by_uid.get(uid, 0)),
                    "totalMessageNtfc": int(unread_personal + unread_project),
                    "unreadPersonal": unread_personal,
                    "unreadProject": unread_project,
                },
                room=f"user_{uid}",
            )
        except Exception:
            log.exception("Failed to emit synchronous unread_messages for user %s", uid)


def _resolve_chat_payload(data, *, require_access_user_id=None, require_write=False):
    chat_id = 0
    task_id = 0
    if data is None:
        data = {}

    try:
        chat_id = int(data.get("chatId") or 0)
    except Exception:
        chat_id = 0
    try:
        task_id = int(data.get("taskId") or 0)
    except Exception:
        task_id = 0

    chat = get_chat_by_id(chat_id) if chat_id else None
    if chat is None and task_id:
        chat = ensure_task_chat(task_id)

    if chat is None or chat.deleted:
        return None, None, None

    project_id = getattr(chat, "project_id", None)
    # ChatDbTable.task_id снят: задача чата живёт только в ChatTaskLinkDbTable.
    resolved_task_id = None
    if get_chat_kind(chat) == CHAT_KIND_TASK:
        linked_task = get_task_for_chat(int(chat.id))
        resolved_task_id = int(linked_task.id) if linked_task is not None else None

    if require_access_user_id is not None:
        if not user_has_effective_chat_access(
            user_id=int(require_access_user_id),
            chat=chat,
            require_write=require_write,
        ):
            return None, None, None

    return chat, resolved_task_id, project_id


def _build_chat_meta(chat, viewer_user_id, task=None):
    """task — предзагруженная задача этого чата (chat_kind='task'), если она
    нужна вызывающему коду (статус/приоритет в шапке чата). Раньше бралась
    через ChatDbTable.task_id/backref task_info, снятые вместе с колонкой —
    теперь чат и задача связаны только через ChatTaskLinkDbTable, обратного
    объекта у ChatDbTable больше нет, вызывающий должен сам решить, нужна ли
    задача, и передать её (см. get_task_for_chat)."""
    chat_kind = get_chat_kind(chat)
    counterpart = get_direct_counterpart(chat, viewer_user_id) if chat_kind == CHAT_KIND_DIRECT else None
    external_links = getattr(chat, "external_user_links", None) or []
    client = next(
        (
            getattr(link, "external_user", None)
            for link in external_links
            if getattr(link, "external_user", None) is not None
        ),
        None,
    )
    project = getattr(chat, "project_info", None)

    subscribers_list = []
    for sub in (chat.user_links or []):
        subscribers_list.append(
            {
                "userId": sub.user_id,
                "userPic": sub.user_info.user_pic if sub.user_info else "",
                "userName": _user_display_name(sub.user_info),
                "lastVisit": (
                    sub.last_visit.isoformat()
                    if getattr(sub, "last_visit", None) is not None
                    else None
                ),
                "active": sub.active,
                "channelRole": getattr(sub, "channel_role", None) or "member",
            }
        )

    external_users_list = []
    for link in external_links:
        external_user = getattr(link, "external_user", None)
        if external_user is None:
            continue
        source = str(getattr(external_user, "source", None) or "").strip().lower()
        source_id = str(getattr(external_user, "source_id", None) or "").strip()
        external_users_list.append(
            {
                "id": int(external_user.id),
                "name": getattr(external_user, "name", None) or "",
                "email": source_id.lower() if source == "gmail" else "",
                "source": source,
                "sourceId": source_id,
                "userPic": getattr(external_user, "user_pic", None) or "",
                "active": bool(getattr(link, "active", True)),
                "channelRole": getattr(link, "channel_role", None) or "member",
            }
        )

    if chat_kind == CHAT_KIND_DIRECT:
        title = _user_display_name(counterpart, "Direct messages")
    else:
        title = getattr(chat, "title", None) or ""

    viewer_link = next(
        (
            link
            for link in (getattr(chat, "user_links", None) or [])
            if int(getattr(link, "user_id", 0) or 0) == int(viewer_user_id)
        ),
        None,
    )

    return {
        "id": int(chat.id),
        "chatId": int(chat.id),
        "chatType": chat_kind,
        # meetingId (= id записи звонка) оставлен для установленных клиентов.
        "meetingId": None,
        "recordId": None,
        "callId": None,
        "meetingOrganizerId": None,
        "blocked": bool(
            chat_kind == CHAT_KIND_DIRECT
            and counterpart is not None
            and int(counterpart.id) in _viewer_blocked_ids(viewer_user_id)
        ),
        "archived": bool(getattr(viewer_link, "archived", False)),
        "translateTo": getattr(viewer_link, "translate_to", None),
        "translateFrom": getattr(viewer_link, "translate_from", None),
        "translateWrite": bool(getattr(viewer_link, "translate_write", True)),
        "channelType": get_channel_type(chat),
        "name": title,
        "title": title,
        "projectId": getattr(chat, "project_id", None),
        "projectName": getattr(project, "name", None) or "",
        "projectPic": getattr(project, "project_pic", None),
        "chatPic": get_chat_pic(chat, viewer_user_id),
        "chatPicOverride": getattr(chat, "chat_pic", None),
        "taskId": getattr(task, "id", None),
        "status": getattr(getattr(task, "column_info", None), "name", None) or "",
        "priority": getattr(task, "priority", None),
        "subscribers": subscribers_list,
        "externalUsers": external_users_list,
        "activeCalls": [],
        "counterpart": (
            {
                "userId": counterpart.id,
                "userName": _user_display_name(counterpart),
                "firstName": getattr(counterpart, "first_name", None) or "",
                "secondName": getattr(counterpart, "second_name", None) or "",
                "userPic": counterpart.user_pic,
                "email": counterpart.email,
                "aboutMe": getattr(counterpart, "about_me", None) or "",
                "companyName": getattr(getattr(counterpart, "company", None), "name", None) or "",
            }
            if counterpart is not None
            else None
        ),
        "client": (
            {
                "id": client.id,
                "name": client.name or "",
                "userPic": client.user_pic or "",
                "source": client.source or "",
            }
            if client is not None
            else None
        ),
        "lastMessageDatetime": (
            _utc_iso(chat.last_message_datetime)
            if getattr(chat, "last_message_datetime", None)
            else None
        ),
    }

# Группа не привязана к проекту, поэтому в агрегатах непрочитанных она относится
# к личному скоупу (как direct), а не к проектному.
PERSONAL_CHAT_TYPES = {CHAT_KIND_DIRECT, CHAT_KIND_GROUP}
PROJECT_CHAT_TYPES = {CHAT_KIND_TASK, CHAT_KIND_CLIENT}

def _normalize_chat_limit(raw_limit, default=20, minimum=1, maximum=100):
    try:
        limit = int(raw_limit or default)
    except Exception:
        limit = int(default)

    if limit < minimum:
        return int(minimum)
    if limit > maximum:
        return int(maximum)
    return int(limit)


def _project_scoped_chat_filter(project_id):
    if not project_id:
        return ChatDbTable.id == -1

    project_id = int(project_id)
    return and_(ChatDbTable.deleted.is_(False), or_(
        ChatDbTable.project_id == project_id,
        and_(
            ChatDbTable.chat_kind == CHAT_KIND_CLIENT,
            ChatDbTable.id.in_(
                db.session.query(ChatTaskLinkDbTable.chat_id)
                .join(TaskDbTable, TaskDbTable.id == ChatTaskLinkDbTable.task_id)
                .filter(
                    ChatTaskLinkDbTable.link_type == "client",
                    TaskDbTable.project_id == project_id,
                )
            ),
        ),
    ))


def _load_project_unread_total(user_id, project_id, *, active_only=False):
    if not project_id:
        return 0

    query = (
        db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == int(user_id),
            _project_scoped_chat_filter(project_id),
        )
    )
    if active_only:
        query = query.filter(UserChatLinkDbTable.active == True)  # noqa: E712
    return int(query.scalar() or 0)


def _load_unread_scope_totals(user_id):
    rows = (
        db.session.query(
            ChatDbTable.chat_kind,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == int(user_id),
            UserChatLinkDbTable.active == True,  # noqa: E712
            ChatDbTable.deleted.is_(False),
        )
        .group_by(ChatDbTable.chat_kind)
        .all()
    )

    unread_personal = 0
    unread_project = 0

    for chat_kind, unread_count in rows:
        chat_type_norm = str(chat_kind or "").strip().lower()
        count = int(unread_count or 0)
        if chat_type_norm in PERSONAL_CHAT_TYPES:
            unread_personal += count
        elif chat_type_norm in PROJECT_CHAT_TYPES:
            unread_project += count

    return {
        "personal": int(unread_personal or 0),
        "project": int(unread_project or 0),
    }


def _load_folder_unread_counts(user_id):
    """Unread messages and total chat count in this user's archive."""
    base = (
        db.session.query(UserChatLinkDbTable)
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == int(user_id),
            UserChatLinkDbTable.active.is_(True),
            UserChatLinkDbTable.archived.is_(True),
            ChatDbTable.deleted.is_(False),
            or_(ChatDbTable.chat_kind.is_(None), ChatDbTable.chat_kind != CHAT_KIND_CALL),
        )
    )
    unread = base.filter(UserChatLinkDbTable.message_ntfc > 0).with_entities(
        func.sum(UserChatLinkDbTable.message_ntfc)
    ).scalar()
    total = base.with_entities(func.count(UserChatLinkDbTable.chat_id)).scalar()
    return {"archived": int(unread or 0), "archivedCount": int(total or 0)}


def _load_unread_total(user_id):
    totals = _load_unread_scope_totals(user_id)
    return int(totals.get("personal", 0) or 0) + int(totals.get("project", 0) or 0)


def _load_unread_scope_totals_bulk(user_ids):
    """Batch of `_load_unread_scope_totals` for many users at once. One grouped
    query -> {user_id: {"personal": int, "project": int}} for every id passed
    (missing rows default to zeros), so the new-message fan-out avoids N queries.
    """
    ids = [int(u) for u in (user_ids or [])]
    out = {uid: {"personal": 0, "project": 0} for uid in ids}
    if not ids:
        return out

    rows = (
        db.session.query(
            UserChatLinkDbTable.user_id,
            ChatDbTable.chat_kind,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id.in_(ids),
            UserChatLinkDbTable.active == True,  # noqa: E712
            ChatDbTable.deleted.is_(False),
        )
        .group_by(UserChatLinkDbTable.user_id, ChatDbTable.chat_kind)
        .all()
    )
    for uid, chat_kind, unread_count in rows:
        bucket = out.get(int(uid))
        if bucket is None:
            continue
        norm = str(chat_kind or "").strip().lower()
        count = int(unread_count or 0)
        if norm in PERSONAL_CHAT_TYPES:
            bucket["personal"] += count
        elif norm in PROJECT_CHAT_TYPES:
            bucket["project"] += count
    return out


def _load_project_unread_totals_bulk(user_ids, project_id):
    """Batch of `_load_project_unread_total` for many users. One grouped query ->
    {user_id: int}; users with no project unread are simply absent from the map.
    """
    ids = [int(u) for u in (user_ids or [])]
    if not ids or not project_id:
        return {}

    rows = (
        db.session.query(
            UserChatLinkDbTable.user_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id.in_(ids),
            _project_scoped_chat_filter(project_id),
        )
        .group_by(UserChatLinkDbTable.user_id)
        .all()
    )
    return {int(uid): int(count or 0) for uid, count in rows}


@api.route("/api/chat/unread_overview", methods=["GET"])
@jwt_required()
@api_safe_route
def chat_unread_overview():
    """Authoritative unread total for the current user."""
    totals = _load_unread_scope_totals(api_current_user.id)
    personal = int(totals.get("personal", 0) or 0)
    project = int(totals.get("project", 0) or 0)
    total = personal + project
    return make_response(
        jsonify(
            {
                "personal": personal,
                "project": project,
                "total": total,
                "unreadTotal": total,
            }
        ),
        200,
    )


@api.route("/api/load_chats/<int:page>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_chats(page):
    per_page = _normalize_chat_limit(request.args.get("limit"), default=20)
    scope = str(request.args.get("scope") or "all").strip().lower()
    if scope not in {"all", "personal", "project", "archived"}:
        return make_response(jsonify({"status": "error", "message": "Incorrect scope"}), 400)

    query = (
        UserChatLinkDbTable.query.options(
            selectinload(UserChatLinkDbTable.chat_info).selectinload(ChatDbTable.project_info),
            selectinload(UserChatLinkDbTable.chat_info)
            .selectinload(ChatDbTable.external_user_links)
            .selectinload(ExternalUserChatLinkDbTable.external_user),
            selectinload(UserChatLinkDbTable.chat_info)
            .selectinload(ChatDbTable.last_message)
            .selectinload(MessagesDbTable.user_info),
        )
        .join(
            ChatDbTable,
            ChatDbTable.id == UserChatLinkDbTable.chat_id,
        )
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            UserChatLinkDbTable.active == True,  # noqa: E712
            ChatDbTable.deleted.is_(False),
            or_(ChatDbTable.chat_kind.is_(None), ChatDbTable.chat_kind != CHAT_KIND_CALL),
            ChatDbTable.last_message_id.isnot(None),
        )
    )
    # Hide the viewer's blocked direct chats before applying pagination.
    my_blocked_ids = blocked_ids(api_current_user)
    if my_blocked_ids:
        direct_counterpart_id = case(
            (ChatDbTable.direct_user_low_id == int(api_current_user.id), ChatDbTable.direct_user_high_id),
            else_=ChatDbTable.direct_user_low_id,
        )
        query = query.filter(or_(
            ChatDbTable.chat_kind != CHAT_KIND_DIRECT,
            ~direct_counterpart_id.in_(list(my_blocked_ids)),
        ))
    # "personal" and "project" are legacy aliases currently used by callers
    # as the regular list scope.  Folder selection is intentionally orthogonal
    # to chat kind/project filters.
    if scope == "archived":
        query = query.filter(UserChatLinkDbTable.archived.is_(True))
    else:
        query = query.filter(UserChatLinkDbTable.archived.is_(False))
    # Вкладка «Мессенджер» показывает только личные и групповые чаты: чаты
    # задач (и клиентские чаты задач) живут внутри самих задач. Scope "all"
    # остаётся полным списком для пикеров и прогрева кеша.
    if scope in {"personal", "archived"}:
        query = query.filter(
            ChatDbTable.chat_kind.in_((CHAT_KIND_DIRECT, CHAT_KIND_GROUP))
        )

    ordered_query = (
        query
        .order_by(
            ChatDbTable.last_message_datetime.desc().nullslast(),
            ChatDbTable.last_message_id.desc().nullslast(),
        )
    )
    page_offset = max(0, (int(page) - 1) * int(per_page))
    page_rows = ordered_query.offset(page_offset).limit(per_page + 1).all()
    has_more = len(page_rows) > per_page
    page_items = page_rows[:per_page]
    counterpart_ids = set()
    for link in page_items:
        chat = getattr(link, "chat_info", None)
        if chat is None or get_chat_kind(chat) != CHAT_KIND_DIRECT:
            continue
        low_id = int(getattr(chat, "direct_user_low_id", 0) or 0)
        high_id = int(getattr(chat, "direct_user_high_id", 0) or 0)
        counterpart_id = high_id if low_id == int(api_current_user.id) else low_id
        if counterpart_id:
            counterpart_ids.add(counterpart_id)
    counterparts_by_id = {
        int(user.id): user
        for user in (
            UserDbTable.query.filter(UserDbTable.id.in_(counterpart_ids)).all()
            if counterpart_ids
            else []
        )
    }

    task_id_by_chat = {}
    task_chat_ids = [
        int(l.chat_info.id) for l in page_items
        if getattr(l, "chat_info", None) is not None
        and get_chat_kind(l.chat_info) == CHAT_KIND_TASK
    ]
    if task_chat_ids:
        task_id_by_chat = {
            int(c): int(t)
            for c, t in db.session.query(
                ChatTaskLinkDbTable.chat_id, ChatTaskLinkDbTable.task_id
            ).filter(
                ChatTaskLinkDbTable.chat_id.in_(task_chat_ids),
                ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            ).all()
        }

    items_list = []
    for link in page_items:
        chat = getattr(link, "chat_info", None)
        last_message = (
            _visible_last_message_for_link(
                chat.id,
                link,
                getattr(chat, "last_message", None),
                my_blocked_ids,
            )
            if chat is not None
            else None
        )
        if chat is None:
            continue
        chat_last_message_datetime = (
            getattr(last_message, "registration_datetime", None)
            if last_message is not getattr(chat, "last_message", None)
            else getattr(chat, "last_message_datetime", None)
        )

        chat_type = get_chat_kind(chat)
        channel_type = get_channel_type(chat)
        counterpart = None
        if chat_type == CHAT_KIND_DIRECT:
            low_id = int(getattr(chat, "direct_user_low_id", 0) or 0)
            high_id = int(getattr(chat, "direct_user_high_id", 0) or 0)
            counterpart_id = high_id if low_id == int(api_current_user.id) else low_id
            counterpart = counterparts_by_id.get(counterpart_id)

        if chat_type == "direct":
            title = _user_display_name(counterpart, "Direct messages")
            avatar = getattr(counterpart, "user_pic", None) or ""
        else:
            title = getattr(chat, "title", None) or ""
            avatar = (
                getattr(getattr(last_message, "user_info", None), "user_pic", None)
                or ""
            )

        message_to_show = _message_list_preview_text(
            text=getattr(last_message, "message", None) or "",
            files_meta=getattr(last_message, "files_meta", None),
        )

        items_list.append(
            {
                "chatId": chat.id,
                "chatType": chat_type,
                "channelType": channel_type,
                "blocked": bool(
                    chat_type == CHAT_KIND_DIRECT
                    and counterpart is not None
                    and int(counterpart.id) in my_blocked_ids
                ),
                "counterpartUserId": (
                    getattr(counterpart, "id", None)
                    if chat_type == "direct"
                    else None
                ),
                "firstName": (
                    getattr(counterpart, "first_name", None) or ""
                    if counterpart is not None and chat_type == "direct"
                    else ""
                ),
                "secondName": (
                    getattr(counterpart, "second_name", None) or ""
                    if counterpart is not None and chat_type == "direct"
                    else ""
                ),
                "projectId": getattr(chat, "project_id", None),
                "projectPic": getattr(getattr(chat, "project_info", None), "project_pic", None),
                "chatPic": avatar if chat_type == CHAT_KIND_DIRECT else get_chat_pic(chat, api_current_user.id),
                "taskId": task_id_by_chat.get(int(chat.id)),
                "taskName": title,
                "title": title,
                "author": (
                    _user_display_name(getattr(last_message, "user_info", None))
                ),
                "userPic": avatar,
                "lastMessageDatetime": (
                    _utc_iso(chat_last_message_datetime)
                    if chat_last_message_datetime
                    else None
                ),
                "messageId": getattr(last_message, "id", None),
                "message": message_to_show,
                "active": "active" if int(getattr(link, "message_ntfc", 0) or 0) > 0 else "",
                "messageNtfc": int(getattr(link, "message_ntfc", 0) or 0),
                "showEmoji": bool(getattr(link, "show_emoji", False)),
                "needsAnswer": bool(getattr(link, "needs_answer", False)),
                "archived": bool(getattr(link, "archived", False)),
            }
        )

    unread_totals = _load_unread_scope_totals(api_current_user.id)
    folder_unread = (
        _load_folder_unread_counts(api_current_user.id)
        if scope == "all" and int(page) == 1
        else None
    )
    unread_total = int(unread_totals.get("personal", 0)) + int(
        unread_totals.get("project", 0)
    )

    payload = {
        "chats": items_list,
        "page": int(page),
        "perPage": int(per_page),
        "scope": scope,
        "hasMore": bool(has_more),
        "unread": unread_totals,
        "unreadTotal": int(unread_total),
        "unreadPersonal": int(unread_totals.get("personal", 0)),
        "unreadProject": int(unread_totals.get("project", 0)),
    }
    if folder_unread is not None:
        payload["folderUnread"] = folder_unread
    return make_response(jsonify(payload), 200)


@api.route("/api/chat/archive", methods=["POST"])
@jwt_required()
@api_safe_route
def set_chats_archived():
    """Move current user's chat links between the regular and archive folders."""
    rqst = request.json or {}
    raw_ids = rqst.get("chatIds")
    if raw_ids is None:
        raw_ids = [rqst.get("chatId")]
    if not isinstance(raw_ids, list) or not raw_ids or len(raw_ids) > 100:
        return make_response("Incorrect request", 400)
    if not isinstance(rqst.get("archived"), bool):
        return make_response("Incorrect request", 400)

    try:
        chat_ids = list(dict.fromkeys(int(chat_id) for chat_id in raw_ids))
    except (TypeError, ValueError):
        return make_response("Incorrect request", 400)
    if any(chat_id <= 0 for chat_id in chat_ids):
        return make_response("Incorrect request", 400)

    # Validate every target before mutating anything, so the batch is atomic
    # from the caller's point of view.
    links = (
        UserChatLinkDbTable.query
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            UserChatLinkDbTable.chat_id.in_(chat_ids),
            UserChatLinkDbTable.active == True,  # noqa: E712
        )
        .all()
    )
    by_chat_id = {int(link.chat_id): link for link in links}
    if len(by_chat_id) != len(chat_ids):
        return make_response(jsonify({"status": "error", "message": "Chat not found"}), 404)

    archived = rqst["archived"]
    for link in links:
        link.archived = archived
    db.session.commit()

    return make_response(
        jsonify({"chatIds": chat_ids, "archived": archived}),
        200,
    )


def _build_direct_chat_item(chat, link, target_user, viewer_id):
    """Serialize a direct chat into the list-item shape used by the client."""
    linked_last_message = getattr(link, "message_info", None) if link else None
    last_message = _visible_last_message_for_link(
        chat.id,
        link,
        linked_last_message,
        _viewer_blocked_ids(viewer_id),
    )
    meta = _build_chat_meta(chat, int(viewer_id)) or {}
    counterpart = meta.get("counterpart") or {}
    title = (
        meta.get("title")
        or counterpart.get("userName")
        or _user_display_name(target_user)
    )

    return {
        "id": meta.get("id") or chat.id,
        "chatId": meta.get("chatId") or chat.id,
        "chatType": "direct",
        "blocked": bool(meta.get("blocked", False)),
        "archived": bool(meta.get("archived", False)),
        "projectId": meta.get("projectId"),
        "projectPic": meta.get("projectPic"),
        "chatPic": meta.get("chatPic"),
        "chatPicOverride": meta.get("chatPicOverride"),
        "taskId": meta.get("taskId"),
        "taskName": title,
        "title": title,
        "name": title,
        "counterpart": counterpart or None,
        "firstName": counterpart.get("firstName") or "",
        "secondName": counterpart.get("secondName") or "",
        "subscribers": meta.get("subscribers") or [],
        "author": (
            _user_display_name(getattr(last_message, "user_info", None))
        ),
        "userPic": counterpart.get("userPic") or getattr(target_user, "user_pic", None) or "",
        "lastMessageDatetime": (
            _utc_iso(
                getattr(last_message, "registration_datetime", None)
                if last_message is not linked_last_message
                else getattr(link, "last_message_datetime", None)
            )
            if link is not None and getattr(link, "last_message_datetime", None)
            else None
        ),
        "messageId": getattr(last_message, "id", None),
        "message": _message_list_preview_text(
            text=getattr(last_message, "message", None) or "",
            files_meta=getattr(last_message, "files_meta", None),
        ),
        "active": "active" if int(getattr(link, "message_ntfc", 0) or 0) > 0 else "",
        "messageNtfc": int(getattr(link, "message_ntfc", 0) or 0),
        "showEmoji": bool(getattr(link, "show_emoji", False)),
        "needsAnswer": bool(getattr(link, "needs_answer", False)),
    }


@api.route("/api/open_or_create_direct_chat", methods=["POST"])
@jwt_required()
@api_safe_route
def open_or_create_direct_chat():
    data = request.get_json(silent=True) or {}

    try:
        target_user_id = int(data.get("targetUserId") or 0)
    except Exception:
        target_user_id = 0

    if not target_user_id:
        return make_response("Incorrect request", 400)
    if int(target_user_id) == int(api_current_user.id):
        return make_response(jsonify({"message": "self_chat_not_allowed"}), 400)

    target_user = UserDbTable.query.filter_by(id=target_user_id, is_active=True).first()
    if target_user is None:
        return make_response(jsonify({"message": "user_not_found"}), 404)

    chat = get_or_create_direct_chat(
        user_a_id=int(api_current_user.id),
        user_b_id=int(target_user_id),
    )

    link = UserChatLinkDbTable.query.filter_by(
        user_id=api_current_user.id,
        chat_id=chat.id,
    ).first()

    return make_response(
        jsonify(
            {
                "chat": _build_direct_chat_item(
                    chat, link, target_user, int(api_current_user.id)
                )
            }
        ),
        200,
    )


@api.route("/api/open_or_permit_creation", methods=["POST"])
@jwt_required()
@api_safe_route
def open_or_permit_creation():
    """
    Open an existing direct chat if one already exists for the current user,
    otherwise permit creation by returning a draft descriptor WITHOUT writing
    anything to the database. The real chat is created on the first message
    send via /open_or_create_direct_chat.
    """
    data = request.get_json(silent=True) or {}

    try:
        target_user_id = int(data.get("targetUserId") or 0)
    except Exception:
        target_user_id = 0

    if not target_user_id:
        return make_response("Incorrect request", 400)
    if int(target_user_id) == int(api_current_user.id):
        return make_response(jsonify({"message": "self_chat_not_allowed"}), 400)

    target_user = UserDbTable.query.filter_by(id=target_user_id, is_active=True).first()
    if target_user is None:
        return make_response(jsonify({"message": "user_not_found"}), 404)

    chat = find_direct_chat(
        user_a_id=int(api_current_user.id),
        user_b_id=int(target_user_id),
    )

    link = None
    if chat is not None:
        link = UserChatLinkDbTable.query.filter_by(
            user_id=api_current_user.id,
            chat_id=chat.id,
            active=True,
        ).first()

    if chat is not None and link is not None:
        return make_response(
            jsonify(
                {
                    "exists": True,
                    "chat": _build_direct_chat_item(
                        chat, link, target_user, int(api_current_user.id)
                    ),
                }
            ),
            200,
        )

    name = _user_display_name(target_user)
    return make_response(
        jsonify(
            {
                "exists": False,
                "draft": {
                    "counterpartUserId": int(target_user_id),
                    "chatType": "direct",
                    "title": name,
                    "userName": name,
                    "firstName": getattr(target_user, "first_name", None) or "",
                    "secondName": getattr(target_user, "second_name", None) or "",
                    "userPic": target_user.user_pic or "",
                    "email": target_user.email or "",
                },
            }
        ),
        200,
    )

# ---------------------------------------
# ------------ CHAT MESSAGES ------------
# ---------------------------------------
def emit_unread_messages_event(
    user_id,
    project_id,
    total_message_ntfc,
    project_message_ntfc,
    action="update",
    chat_id=None,
    task_id=None,
    chat_type=None,
    unread_personal=None,
    unread_project=None,
    message_ntfc=None,
):
    """
    Отправляет в сокет новое состояние счетчиков непрочитанных сообщений для конкретного пользователя.
    """
    try:
        if not task_id and chat_id and chat_type == CHAT_KIND_TASK:
            # Клиент мог прислать только chatId: доска ищет карточку по taskId.
            task_id = (
                db.session.query(ChatTaskLinkDbTable.task_id)
                .filter(
                    ChatTaskLinkDbTable.chat_id == int(chat_id),
                    ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
                )
                .scalar()
            )
        if unread_personal is None or unread_project is None:
            unread_totals = _load_unread_scope_totals(user_id)
            unread_personal = unread_totals.get("personal", 0)
            unread_project = unread_totals.get("project", 0)

        payload = {
            "action": action,
            "chatId": chat_id,
            "chatType": chat_type,
            "projectId": project_id,
            "projectMessageNtfc": int(project_message_ntfc or 0),
            "totalMessageNtfc": int(total_message_ntfc or 0),
            "taskId": task_id,
            "unreadPersonal": int(unread_personal or 0),
            "unreadProject": int(unread_project or 0),
        }
        if message_ntfc is not None:
            payload["messageNtfc"] = int(message_ntfc or 0)

        socketio.emit(
            "unread_messages",
            payload,
            room=f"user_{user_id}",
        )
    except Exception:
        log.exception("Failed to emit unread_messages event")

@api.route("/api/chat/reconcile_messages", methods=["POST"])
@jwt_required()
@api_safe_route
def reconcile_chat_messages():
    """Return cached IDs that are no longer visible in an authorized chat."""
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return make_response("Invalid request", 400)
    try:
        chat_id = int(data.get("chatId") or 0)
    except (TypeError, ValueError):
        return make_response("Invalid chat", 400)
    raw_ids = data.get("ids")
    if not isinstance(raw_ids, list) or len(raw_ids) > 500:
        return make_response("Invalid message ids", 400)
    try:
        ids = {int(value) for value in raw_ids if not isinstance(value, bool)}
    except (TypeError, ValueError, OverflowError):
        return make_response("Invalid message ids", 400)
    if any(value <= 0 or value > 9223372036854775807 for value in ids):
        return make_response("Invalid message ids", 400)
    chat = ChatDbTable.query.filter_by(id=chat_id).first()
    if chat is None or chat.deleted:
        return make_response("Chat not found", 400)
    if not user_has_effective_chat_access(user_id=api_current_user.id, chat=chat):
        return make_response("Restricted access", 400)
    if not ids:
        return jsonify({"missingIds": []})
    link = UserChatLinkDbTable.query.filter_by(chat_id=chat_id, user_id=api_current_user.id).first()
    reported = set(get_reported_message_ids(link)) if link else set()
    query = MessagesDbTable.query.with_entities(MessagesDbTable.id).filter(
        MessagesDbTable.chat_id == chat_id,
        MessagesDbTable.id.in_(ids),
        MessagesDbTable.deleted == False,  # noqa: E712
        MessagesDbTable.thread_id == None,  # noqa: E711
    )
    hidden = blocked_ids(api_current_user)
    if hidden:
        query = query.filter(_hidden_authors_filter(hidden))
    visible = {int(message.id) for message in query.all()} - reported
    return jsonify({"missingIds": sorted(ids - visible)})


@api.route("/api/load_chat_messages/<int:chat_target_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_chat_messages(chat_target_id):
    load_by = str(request.args.get("by") or "").strip().lower()
    chat = None
    if load_by == "chat":
        chat = (
            ChatDbTable.query.options(
                selectinload(ChatDbTable.user_links).selectinload(UserChatLinkDbTable.user_info),
                selectinload(ChatDbTable.external_user_links)
                .selectinload(ExternalUserChatLinkDbTable.external_user),
                selectinload(ChatDbTable.project_info),
            )
            .filter_by(id=chat_target_id)
            .first()
        )
        if chat is None or chat.deleted:
            return make_response("Chat not found", 400)
        if not user_has_effective_chat_access(user_id=api_current_user.id, chat=chat):
            return make_response("Restricted access", 400)
    else:
        chat = ensure_task_chat(chat_target_id)
        # ensure_task_chat находит и мягко удалённый чат (иначе он создался бы заново).
        if chat is None or chat.deleted:
            return make_response("Task not found", 400)
        if getattr(chat, "project_id", None) not in user_projects(api_current_user) and (
            UserTaskLinkDbTable.query.filter_by(
                task_id=chat_target_id, user_id=api_current_user.id, active=True
            ).first() is None
        ):
            return make_response("Restricted access", 400)
        chat = (
            ChatDbTable.query.options(
                selectinload(ChatDbTable.user_links).selectinload(UserChatLinkDbTable.user_info),
                selectinload(ChatDbTable.external_user_links)
                .selectinload(ExternalUserChatLinkDbTable.external_user),
                selectinload(ChatDbTable.project_info),
            )
            .filter_by(id=chat.id)
            .first()
        )

    # Статус/приоритет в шапке чата нужны только для task-чатов — задача
    # больше не бэкреф на ChatDbTable (см. ChatTaskLinkDbTable), поэтому
    # подгружаем её отдельно, только когда она реально может быть.
    chat_task = None
    if get_chat_kind(chat) == CHAT_KIND_TASK:
        chat_task = (
            TaskDbTable.query
            .join(ChatTaskLinkDbTable, ChatTaskLinkDbTable.task_id == TaskDbTable.id)
            .filter(
                ChatTaskLinkDbTable.chat_id == chat.id,
                ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            )
            .options(selectinload(TaskDbTable.column_info))
            .first()
        )
    chat_meta = _build_chat_meta(chat, api_current_user.id, task=chat_task)
    chat_id = int(chat.id)

    try:
        page = int(request.args.get("page", 1))
        if page < 1:
            page = 1
    except Exception:
        page = 1

    # Phase 3b: lightweight catch-up. When the client already has messages and
    # only needs what arrived since, it passes ?after=<max loaded id>. We then
    # return ONLY messages with id > after (ascending), skipping pagination.
    # after<=0 means a normal paginated load.
    try:
        after_id = int(request.args.get("after", 0))
        if after_id < 0:
            after_id = 0
    except Exception:
        after_id = 0
    is_delta = after_id > 0

    # Курсор на историю вверх: отдать сообщения СТРОГО СТАРШЕ (id меньше)
    # переданного. Это замена ?page= для листания: offset считается от конца
    # ленты, поэтому каждое новое сообщение сдвигал окно на единицу — вторая
    # страница частично повторяла первую, дедуп на клиенте её съедал, список не
    # рос, и подгрузка вставала. Курсор к длине ленты не привязан.
    # before<=0 — обычная загрузка (первое открытие чата, самые новые).
    try:
        before_id = int(request.args.get("before", 0))
        if before_id < 0:
            before_id = 0
    except Exception:
        before_id = 0
    is_cursor = before_id > 0

    page_size = 50
    try:
        limit = int(request.args.get("limit", page_size))
    except Exception:
        limit = page_size
    limit = max(1, min(limit, 200))
    # Cap on a single delta response — far more than a chat realistically
    # accumulates between catch-ups, but bounded so a stale cursor can't pull
    # the whole history.
    delta_cap = 500
    offset = (page - 1) * page_size

    last_visit = datetime(2070, 1, 1, 0, 0, 0, 0)
    user_chat_link = UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == chat_id,
        UserChatLinkDbTable.user_id == api_current_user.id,
    ).first()
    if user_chat_link is not None and getattr(user_chat_link, "last_visit", None) is not None:
        last_visit = user_chat_link.last_visit
    reported_message_ids = get_reported_message_ids(user_chat_link)
    reported_message_id_set = set(reported_message_ids)

    viewer_translate_to = getattr(user_chat_link, "translate_to", None)
    chat_meta["needsAnswer"] = bool(getattr(user_chat_link, "needs_answer", False))
    hidden_author_ids = blocked_ids(api_current_user)
    chat_meta["lastMessageDatetime"] = (
        _utc_iso(user_chat_link.last_message_datetime)
        if user_chat_link is not None and getattr(user_chat_link, "last_message_datetime", None)
        else chat_meta.get("lastMessageDatetime")
    )

    def _sanitize_files_meta(meta):
        """
        Frontend should preview/download attachments by id via /api/view_image and /api/download_file.
        Do not ship any local filesystem paths (or direct URLs) in message payloads.
        """
        if not isinstance(meta, list):
            return []
        out = []
        for x in meta:
            if not isinstance(x, dict):
                continue
            y = dict(x)
            y.pop("filePath", None)
            y.pop("thumbPath", None)
            out.append(y)
        return out

    # ---- 1) LOAD PAGE MESSAGES ----
    if is_delta:
        # Delta catch-up: only messages newer than the client's max id, ascending.
        # No pagination — the result is the tail since `after`.
        delta_query = (
            MessagesDbTable.query
            .options(selectinload(MessagesDbTable.user_info))
            .filter(
                MessagesDbTable.chat_id == chat_id,
                MessagesDbTable.deleted == False,  # noqa: E712
                MessagesDbTable.id > after_id,
                MessagesDbTable.thread_id == None,  # noqa: E711
            )
            .order_by(MessagesDbTable.id.asc())
            .limit(delta_cap)
        )
        if reported_message_ids:
            delta_query = delta_query.filter(~MessagesDbTable.id.in_(reported_message_ids))
        if hidden_author_ids:
            delta_query = delta_query.filter(_hidden_authors_filter(hidden_author_ids))
        page_messages = delta_query.all()  # already ascending
    else:
        base_query = (
            MessagesDbTable.query
            .options(selectinload(MessagesDbTable.user_info))
            .filter(
                MessagesDbTable.chat_id == chat_id,
                MessagesDbTable.deleted == False,  # noqa: E712
                MessagesDbTable.thread_id == None,  # noqa: E711
            )
            .order_by(MessagesDbTable.id.desc())
        )
        if reported_message_ids:
            base_query = base_query.filter(~MessagesDbTable.id.in_(reported_message_ids))
        if hidden_author_ids:
            base_query = base_query.filter(_hidden_authors_filter(hidden_author_ids))

        if is_cursor:
            # Курсорная ветка: offset не участвует вовсе.
            base_query = base_query.filter(MessagesDbTable.id < before_id)
            page_rows = base_query.limit(limit + 1).all()
            has_more = len(page_rows) > limit
            page_messages = page_rows[:limit]
        else:
            # Первая порция ленты. limit тут тоже уважаем — клиенту бывает
            # нужно окно шире одной страницы (прогрев кеша).
            window = limit if request.args.get("limit") else page_size
            page_rows = base_query.offset(offset).limit(window + 1).all()
            has_more = len(page_rows) > window
            page_messages = page_rows[:window]
        page_messages.reverse()  # отдаём по возрастанию

    # ---- 2) COLLECT answer_ids AND LOAD PARENTS IN ONE QUERY ----
    answer_ids = []
    for m in page_messages:
        if m.answer_id is not None:
            answer_ids.append(m.answer_id)

    parents_by_id = {}
    if answer_ids:
        # Родителей грузим и среди удалённых: ответ на удалённое сообщение
        # по замыслу продолжает показывать его текст (answer_id мы не трогаем).
        parent_rows = (
            MessagesDbTable.query
            .options(selectinload(MessagesDbTable.user_info))
            .filter(MessagesDbTable.id.in_(list(set(answer_ids))))
            .all()
        )
        for p in parent_rows:
            parents_by_id[p.id] = p

    # ---- 3) BUILD RESPONSE ----
    messages_list = []
    for msg in page_messages:
        sc = getattr(msg, "client", None)
        if msg.user_info:
            msg_user_name = _user_display_name(msg.user_info)
            msg_user_pic = msg.user_info.user_pic or ""
        elif sc:
            msg_user_name = sc.name or ""
            msg_user_pic = sc.user_pic or ""
        else:
            msg_user_name = ""
            msg_user_pic = ""

        agent_name = getattr(msg, "agent_name", None)
        if agent_name:
            msg_user_name = agent_name
            msg_user_pic = ""

        msg_data = {
            "id": msg.id,
            "clientId": getattr(msg, "frontend_message_id", None) or "",
            "agentId": getattr(msg, "agent_id", None),
            "agentName": agent_name,
            "userId": msg.user_id,
            "userName": msg_user_name,
            "userPic": msg_user_pic,
            "message": msg.message,
            "createdAt": _utc_iso(msg.registration_datetime),
            "updatedAt": _utc_iso(getattr(msg, "update_datetime", None)),
            "wasChanged": False,
            "kind": str(getattr(msg, "kind", "message") or "message"),
            "forwarded": bool(getattr(msg, "is_forwarded", False)),
            "cardType": getattr(msg, "card_type", None),
            "cardPayload": getattr(msg, "card_payload", None),
            "filesMeta": _sanitize_files_meta(getattr(msg, "files_meta", None) or []),
            "delivered": True,
            "emojies": msg.emojies,
            "unread": True if msg.registration_datetime > last_visit else False,
        }
        translations_view = visible_translations(
            getattr(msg, "translations", None), viewer_translate_to
        )
        if translations_view:
            msg_data["translations"] = translations_view
        # Исходный текст исходящего перевода отдаём только автору: он нужен для правки.
        if getattr(msg, "original_text", None) and msg.user_id == api_current_user.id:
            msg_data["originalText"] = msg.original_text

        if msg.answer_id is not None:
            parent = parents_by_id.get(msg.answer_id)
            if parent and (
                parent.id in reported_message_id_set
                or parent.user_id in hidden_author_ids
            ):
                msg_data["answerId"] = parent.id
                msg_data["answerHidden"] = True
            elif parent:
                parent_user_id = parent.user_id
                parent_user_name = _user_display_name(parent.user_info)

                parent_msg = parent.message or ""
                msg_data["answerId"] = parent.id
                msg_data["answerUserId"] = parent_user_id
                msg_data["answerUserName"] = parent_user_name
                msg_data["answerMessage"] = parent_msg
            else:
                log.warning(
                    "Broken answer_id reference",
                    extra={
                        "chat_id": chat_id,
                        "message_id": msg.id,
                        "answer_id": msg.answer_id,
                    },
                )

        messages_list.append(msg_data)

    chat_meta["readState"] = _build_chat_read_state(chat_id)

    if is_delta:
        # If we hit the cap there may be older-than-cap gaps the client should
        # backfill with a full load; otherwise the tail is complete.
        has_more = len(page_messages) >= delta_cap

    return make_response(
        jsonify(
            {
                "task": chat_meta,
                "messages": messages_list,
                "hasMore": has_more,
                "page": page,
                "delta": is_delta,
                "cursor": is_cursor,
            }
        ),
        200,
    )


@api.route("/api/load_chat_external_users/<int:chat_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_chat_external_users(chat_id):
    """Return the authoritative external participants for a chat.

    Mail settings must not rely on cached chat metadata: the participant list
    is represented by ExternalUserChatLinkDbTable and the identity data lives
    in ExternalUserDbTable. Keep both active and inactive links in the
    response so clients can distinguish a current participant from someone
    explicitly removed from the conversation.
    """
    chat = (
        ChatDbTable.query
        .options(
            selectinload(ChatDbTable.external_user_links)
            .selectinload(ExternalUserChatLinkDbTable.external_user)
        )
        .filter_by(id=int(chat_id))
        .first()
    )
    if chat is None:
        return make_response(jsonify({"error": "Chat not found"}), 404)
    if not user_has_effective_chat_access(
        user_id=api_current_user.id,
        chat=chat,
    ):
        return make_response(jsonify({"error": "Restricted access"}), 403)

    links = sorted(
        getattr(chat, "external_user_links", None) or [],
        key=lambda link: (
            not bool(getattr(link, "active", True)),
            getattr(link, "last_seen_at", None) or datetime.min,
            int(getattr(link, "id", 0) or 0),
        ),
        reverse=False,
    )
    external_users = []
    for link in links:
        external_user = getattr(link, "external_user", None)
        if external_user is None:
            continue
        source = str(getattr(external_user, "source", None) or "").strip().lower()
        source_id = str(getattr(external_user, "source_id", None) or "").strip()
        external_users.append(
            {
                "id": int(getattr(external_user, "id", 0) or 0),
                "externalUserId": int(getattr(external_user, "id", 0) or 0),
                "name": getattr(external_user, "name", None) or "",
                "email": source_id.lower() if source == "gmail" else "",
                "source": source,
                "sourceId": source_id,
                "userPic": getattr(external_user, "user_pic", None) or "",
                "active": bool(getattr(link, "active", True)),
                "channelRole": getattr(link, "channel_role", None) or "member",
                "firstSeenAt": _utc_iso(getattr(link, "first_seen_at", None)),
                "lastSeenAt": _utc_iso(getattr(link, "last_seen_at", None)),
            }
        )

    return make_response(jsonify({"externalUsers": external_users}), 200)


@api.route("/api/chat/read", methods=["POST"])
@jwt_required()
@api_safe_route
def mark_chat_read():
    """Advance the current user's read cursor and broadcast a read receipt."""
    rqst = request.json or {}
    try:
        chat_id = int(rqst.get("chatId") or rqst.get("chat_id") or 0)
        message_id = int(
            rqst.get("lastReadMessageId")
            or rqst.get("last_read_message_id")
            or rqst.get("messageId")
            or 0
        )
    except Exception:
        return make_response("Incorrect request", 400)

    if chat_id <= 0 or message_id <= 0:
        return make_response("chatId and lastReadMessageId are required", 400)

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id},
        require_access_user_id=api_current_user.id,
    )
    if chat is None:
        return make_response("Incorrect request", 400)

    target = (
        MessagesDbTable.query
        .filter(
            MessagesDbTable.id == message_id,
            MessagesDbTable.chat_id == chat.id,
            MessagesDbTable.deleted == False,  # noqa: E712
        )
        .first()
    )
    if target is None:
        return make_response("Message not found in chat", 404)

    link = (
        UserChatLinkDbTable.query
        .filter_by(chat_id=chat.id, user_id=api_current_user.id)
        .with_for_update()
        .first()
    )
    if link is None:
        link = UserChatLinkDbTable(
            user_id=api_current_user.id,
            chat_id=chat.id,
            last_read_message_id=0,
        )
        db.session.add(link)
        db.session.flush()
    elif hasattr(link, "active") and not getattr(link, "active", True):
        link.active = True

    # Single read authority: advance the cursor monotonically and recompute the
    # unread cache from it — the one place that clears unread in Variant A.
    next_cursor = _write_link_unread(link, cursor=message_id, recompute=True)
    message_ntfc = int(link.message_ntfc or 0)
    link.last_visit = datetime.now()
    link.show_emoji = False
    db.session.commit()

    try:
        socketio.emit(
            "message_read",
            {
                "chatId": int(chat.id),
                "userId": int(api_current_user.id),
                "lastReadMessageId": int(next_cursor),
                "messageId": int(message_id),
                "readAt": datetime.now().isoformat(),
            },
            room=_get_chat_room_name(chat.id),
        )
    except Exception:
        log.exception("Failed to emit message_read for chat %s", chat.id)

    try:
        emit_unread_messages_event(
            user_id=api_current_user.id,
            project_id=project_id,
            total_message_ntfc=_load_unread_total(api_current_user.id),
            project_message_ntfc=_load_project_unread_total(
                api_current_user.id,
                project_id,
            ),
            action="read",
            chat_id=chat.id,
            task_id=task_id,
            chat_type=get_chat_kind(chat),
            message_ntfc=message_ntfc,
        )
    except Exception:
        log.exception("Failed to broadcast unread counters after mark_chat_read")

    # Socket updates reach active sessions only.  A background APNs update
    # clears the icon on this user's other iOS devices as well.
    _safe_kafka_send("sync-ios-badge", {"user_id": int(api_current_user.id)})

    return make_response(
        jsonify(
            {
                "chatId": int(chat.id),
                "lastReadMessageId": int(next_cursor),
                "messageNtfc": int(getattr(link, "message_ntfc", 0) or 0),
                "readState": _build_chat_read_state(chat.id),
            }
        ),
        200,
    )


@api.route("/api/chat/needs_answer", methods=["POST"])
@jwt_required()
@api_safe_route
def set_chat_needs_answer():
    rqst = request.json or {}
    try:
        chat_id = int(rqst.get("chatId") or 0)
    except Exception:
        return make_response("Incorrect request", 400)

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id},
        require_access_user_id=api_current_user.id,
    )
    if chat is None:
        return make_response("Incorrect request", 400)

    needs_answer = bool(rqst.get("needsAnswer", False))

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat.id,
        user_id=api_current_user.id,
    ).first()

    if link is None:
        link = UserChatLinkDbTable(
            user_id=api_current_user.id,
            chat_id=chat.id,
        )
        db.session.add(link)
    else:
        if hasattr(link, "active") and not getattr(link, "active", True):
            link.active = True

    link.needs_answer = needs_answer
    db.session.commit()

    return make_response(
        jsonify(
            {
                "chatId": chat.id,
                "taskId": task_id,
                "projectId": project_id,
                "needsAnswer": bool(link.needs_answer),
            }
        ),
        200,
    )

@api.route("/api/chat/translation", methods=["POST"])
@jwt_required()
@api_safe_route
def set_chat_translation():
    """Настройки переводчика текущего пользователя в этом чате.

    language — на каком языке читать чат ('en', 'ka'…); null/"" — выключить переводчик
    (translate_from и translate_write сбрасываются). Если переводчик включается, а
    from не передан, язык собеседника определяется автоматически (одним вызовом).
    from — язык собеседника, выбранный вручную (null — сбросить).
    write — переводить ли мои сообщения на язык собеседника.
    Настройка личная: на сообщения других участников не влияет.
    """
    rqst = request.get_json(silent=True) or {}
    try:
        chat_id = int(rqst.get("chatId") or 0)
    except Exception:
        return make_response("Incorrect request", 400)

    language_given = "language" in rqst
    language = None
    if language_given and rqst.get("language") not in (None, ""):
        language = normalize_language(rqst.get("language"))
        if language is None:
            return make_response(jsonify({"status": "error", "message": "unsupported_language"}), 400)

    from_given = "from" in rqst
    from_language = None
    if from_given and rqst.get("from") not in (None, ""):
        from_language = normalize_language(rqst.get("from"))
        if from_language is None:
            return make_response(jsonify({"status": "error", "message": "unsupported_language"}), 400)

    write_given = isinstance(rqst.get("write"), bool)

    chat, _task_id, _project_id = _resolve_chat_payload(
        {"chatId": chat_id},
        require_access_user_id=api_current_user.id,
    )
    if chat is None:
        return make_response("Incorrect request", 400)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat.id,
        user_id=api_current_user.id,
    ).first()
    if link is None:
        link = UserChatLinkDbTable(user_id=api_current_user.id, chat_id=chat.id)
        db.session.add(link)
    elif hasattr(link, "active") and not getattr(link, "active", True):
        link.active = True

    was_enabled = bool(link.translate_to)
    if language_given:
        link.translate_to = language
    if not link.translate_to:
        # Переводчик выключен: язык собеседника и исходящий перевод сбрасываем,
        # при следующем включении они определяются заново.
        link.translate_from = None
        link.translate_write = True
    else:
        if from_given:
            link.translate_from = from_language
        elif not was_enabled:
            # Включение: основной язык собеседника определяем один раз, дальше он не меняется сам.
            link.translate_from = None
            db.session.commit()
            try:
                link.translate_from = detect_peer_language(chat.id, api_current_user.id)
            except Exception:
                log.exception("Failed to detect peer language")
            link.translate_write = True
        if write_given:
            link.translate_write = bool(rqst.get("write"))
    db.session.commit()

    state = {
        "chatId": int(chat.id),
        "translateTo": link.translate_to,
        "translateFrom": link.translate_from,
        "translateWrite": bool(link.translate_write),
    }
    # Остальные устройства пользователя узнают о смене настроек без перезагрузки.
    try:
        socketio.emit("chat_translation_changed", state, room=f"user_{api_current_user.id}")
    except Exception:
        log.exception("Failed to emit chat_translation_changed")

    return make_response(jsonify(state), 200)


def _queue_message_translation(msg, lang, source_lang=None):
    """Ставит перевод одного сообщения на язык читателя; возвращает срез для клиента."""
    current = visible_translations(msg.translations, lang)
    if current and current[lang]["status"] != "failed":
        return current
    langs, pending = plan_translation_for_language(msg.message, lang)
    if not langs:
        return None
    msg.translations = {**(msg.translations or {}), **pending}
    db.session.commit()
    schedule_translation(msg.id, langs, source_lang)
    return visible_translations(msg.translations, lang)


@api.route("/api/message/translate", methods=["POST"])
@jwt_required()
@api_safe_route
def translate_message_on_demand():
    """Перевод одного сообщения на язык читателя: старые сообщения и «повторить».

    Новые сообщения переводятся автоматически при отправке; сюда приходят за тем,
    что было написано до включения переводчика, или за failed-переводом.
    """
    rqst = request.get_json(silent=True) or {}
    try:
        message_id = int(rqst.get("id") or 0)
    except Exception:
        return make_response("Incorrect request", 400)

    msg = MessagesDbTable.query.filter_by(id=message_id, deleted=False).first()
    if msg is None or (msg.kind or "message") != "message":
        return make_response("Message not found", 404)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=msg.chat_id, user_id=api_current_user.id, active=True
    ).first()
    chat = get_chat_by_id(msg.chat_id)
    if link is None or chat is None or not user_has_effective_chat_access(
        user_id=api_current_user.id, chat=chat
    ):
        return make_response("Chat access denied", 403)
    lang = getattr(link, "translate_to", None)
    if not lang:
        return make_response(jsonify({"status": "error", "message": "translation_disabled"}), 400)

    translations = _queue_message_translation(
        msg, lang, rqst.get("sourceLanguage") or getattr(link, "translate_from", None)
    )
    return make_response(jsonify({"id": msg.id, "translations": translations}), 200)


TRANSLATE_BATCH_LIMIT = 20


@api.route("/api/message/translate_batch", methods=["POST"])
@jwt_required()
@api_safe_route
def translate_messages_batch():
    """Перевод пачки загруженных на экране сообщений чужих авторов на язык читателя.

    Вызывается сразу после выбора языка: клиент присылает id видимых сообщений.
    Свои сообщения, уже переведённые и пустые пропускаются; готовый текст
    приходит событиями message_translated, в ответе — текущие статусы по id.
    """
    rqst = request.get_json(silent=True) or {}
    try:
        chat_id = int(rqst.get("chatId") or 0)
        ids = [int(i) for i in (rqst.get("ids") or [])][:TRANSLATE_BATCH_LIMIT]
    except Exception:
        return make_response("Incorrect request", 400)
    if not chat_id or not ids:
        return make_response(jsonify({"translations": {}}), 200)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat_id, user_id=api_current_user.id, active=True
    ).first()
    chat = get_chat_by_id(chat_id)
    if link is None or chat is None or not user_has_effective_chat_access(
        user_id=api_current_user.id, chat=chat
    ):
        return make_response("Chat access denied", 403)
    lang = getattr(link, "translate_to", None)
    if not lang:
        return make_response(jsonify({"status": "error", "message": "translation_disabled"}), 400)

    rows = MessagesDbTable.query.filter(
        MessagesDbTable.id.in_(ids),
        MessagesDbTable.chat_id == chat_id,
        MessagesDbTable.deleted.is_(False),
        MessagesDbTable.kind == "message",
        MessagesDbTable.user_id != api_current_user.id,
    ).all()
    result = {}
    for msg in rows:
        try:
            result[str(msg.id)] = _queue_message_translation(
                msg, lang, rqst.get("sourceLanguage") or getattr(link, "translate_from", None)
            )
        except Exception:
            db.session.rollback()
            log.exception("Failed to queue translation of message %s", msg.id)
    return make_response(jsonify({"translations": result}), 200)


# Primary route
@api.route("/api/chat/mark_unread", methods=["POST"])
@jwt_required()
@api_safe_route
def mark_chat_unread():
    rqst = request.json or {}
    try:
        chat_id = int(rqst.get("chatId") or 0)
        task_id = int(rqst.get("taskId") or 0)
    except Exception:
        return make_response("Incorrect request", 400)

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id, "taskId": task_id},
        require_access_user_id=api_current_user.id,
    )
    if chat is None:
        return make_response("Incorrect request", 400)

    set_needs_answer = rqst.get("setNeedsAnswer", None)
    if set_needs_answer is None:
        set_needs_answer = rqst.get("needsAnswer", None)

    if set_needs_answer is not None:
        set_needs_answer = bool(set_needs_answer)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat.id,
        user_id=api_current_user.id,
    ).first()

    if link is None:
        link = UserChatLinkDbTable(
            user_id=api_current_user.id,
            chat_id=chat.id,
        )
        db.session.add(link)
    else:
        if hasattr(link, "active") and not getattr(link, "active", True):
            link.active = True

    # "Mark as unread" must be deterministic and idempotent.
    # Phase 3a: pull the read-cursor back to just before the newest message so
    # compute_unread() == 1 stays consistent with the message_ntfc cache.
    newest_two = (
        db.session.query(MessagesDbTable.id)
        .filter(
            MessagesDbTable.chat_id == chat.id,
            MessagesDbTable.deleted == False,  # noqa: E712
        )
        .order_by(MessagesDbTable.id.desc())
        .limit(2)
        .all()
    )
    # single/zero messages -> newest counts, so rewind to 0.
    rewind_to = int(newest_two[1][0]) if len(newest_two) >= 2 else 0
    _write_link_unread(link, cursor=rewind_to, cursor_mode="set", unread=1)

    if set_needs_answer is True:
        link.needs_answer = True
    elif set_needs_answer is False:
        link.needs_answer = False

    if getattr(link, "last_message_id", None) is None:
        last_msg = (
            MessagesDbTable.query.filter_by(chat_id=chat.id, deleted=False)
            .order_by(MessagesDbTable.id.desc())
            .first()
        )
        if last_msg:
            link.last_message_id = last_msg.id
            link.last_message_datetime = last_msg.registration_datetime

    db.session.commit()

    try:
        total_message_ntfc = (
            db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
            .filter(UserChatLinkDbTable.user_id == api_current_user.id)
            .scalar()
            or 0
        )

        project_message_ntfc = _load_project_unread_total(
            api_current_user.id,
            project_id,
        )

        emit_unread_messages_event(
            user_id=api_current_user.id,
            project_id=project_id,
            total_message_ntfc=total_message_ntfc,
            project_message_ntfc=project_message_ntfc,
            action="mark_unread",
            chat_id=chat.id,
            task_id=task_id,
            chat_type=get_chat_kind(chat),
        )
    except Exception:
        log.exception("Failed to broadcast unread counters after mark_chat_unread")

    _safe_kafka_send("sync-ios-badge", {"user_id": int(api_current_user.id)})

    return make_response(
        jsonify(
            {
                "chatId": chat.id,
                "taskId": task_id,
                "messageNtfc": int(getattr(link, "message_ntfc", 0) or 0),
                "needsAnswer": bool(getattr(link, "needs_answer", False)),
            }
        ),
        200,
    )


@api.route("/api/chat/exit", methods=["POST"])
@jwt_required()
@api_safe_route
def exit_chat_for_current_user():
    rqst = request.json or {}
    try:
        chat_id = int(rqst.get("chatId") or 0)
        task_id = int(rqst.get("taskId") or 0)
    except Exception:
        return make_response("Incorrect request", 400)

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id, "taskId": task_id},
        require_access_user_id=api_current_user.id,
    )
    if chat is None:
        return make_response("Incorrect request", 400)
    project_id = int(rqst.get("projectId") or project_id or 0) or None

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat.id,
        user_id=api_current_user.id,
    ).first()
    if link is None or not link.active:
        return make_response("Chat link not found", 404)

    if get_chat_kind(chat) == CHAT_KIND_CALL:
        # Чат неотделим от звонка: участник может только архивировать его,
        # удалить чат (вместе со звонком) может лишь организатор.
        return make_response("Call chat cannot be left, archive it instead", 403)

    if get_chat_kind(chat) == CHAT_KIND_GROUP:
        from .group_routes import exit_group_for_current_user

        response = exit_group_for_current_user(chat.id)
        if response.status_code != 200:
            return response
    else:
        link.active = False
        # Leaving the chat marks it fully read so a future re-activation doesn't
        # surface stale unread from the cursor.
        newest_id = (
            db.session.query(func.max(MessagesDbTable.id))
            .filter(
                MessagesDbTable.chat_id == chat.id,
                MessagesDbTable.deleted == False,  # noqa: E712
            )
            .scalar()
        )
        _write_link_unread(link, cursor=newest_id or 0, unread=0)
        link.show_emoji = False
        link.needs_answer = False
        db.session.commit()

    try:
        socketio.emit("exit_chat", {"chatId": chat.id}, room=f"user_{api_current_user.id}")
    except Exception:
        log.exception("Failed to broadcast exit_chat for chat %s", chat.id)

    try:
        total_message_ntfc = (
            db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
            .filter(
                UserChatLinkDbTable.user_id == api_current_user.id,
                UserChatLinkDbTable.active == True,  # noqa: E712
            )
            .scalar()
            or 0
        )

        project_message_ntfc = 0
        if project_id:
            project_message_ntfc = _load_project_unread_total(
                api_current_user.id,
                project_id,
                active_only=True,
            )

        emit_unread_messages_event(
            user_id=api_current_user.id,
            project_id=project_id,
            total_message_ntfc=total_message_ntfc,
            project_message_ntfc=project_message_ntfc,
            action="exit_chat",
            chat_id=chat.id,
            task_id=task_id,
            chat_type=get_chat_kind(chat),
        )
    except Exception:
        log.exception("Failed to broadcast unread counters after exit_chat")

    return make_response(
        jsonify(
            {
                "chatId": chat.id,
                "taskId": task_id,
                "exited": True,
            }
        ),
        200,
    )


@api.route("/api/chat/delete", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_chat_for_everyone():
    data = request.get_json(silent=True) or {}
    try:
        chat_id = int(data.get("chatId") or 0)
    except (TypeError, ValueError):
        return make_response("Incorrect request", 400)
    chat = ChatDbTable.query.filter_by(id=chat_id, deleted=False).with_for_update().first()
    if chat is None:
        return make_response("Chat not found", 404)
    kind = get_chat_kind(chat)
    if kind not in (CHAT_KIND_DIRECT, CHAT_KIND_GROUP) or get_channel_type(chat) != "internal":
        return make_response("This chat cannot be deleted", 403)

    link = UserChatLinkDbTable.query.filter_by(
        chat_id=chat_id, user_id=api_current_user.id, active=True,
    ).first()
    if link is None:
        return make_response("Chat access denied", 403)
    if kind == CHAT_KIND_GROUP and str(link.channel_role or "").lower() != "admin":
        return make_response("Only group admins can delete the group", 403)

    participant_ids = [int(uid) for (uid,) in db.session.query(
        UserChatLinkDbTable.user_id,
    ).filter(UserChatLinkDbTable.chat_id == chat_id).all() if uid]
    try:
        soft_delete_chat(chat, api_current_user.id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    for user_id in set(participant_ids):
        try:
            socketio.emit("delete_chat", {"chatId": chat_id}, room=f"user_{user_id}")
            totals = _load_unread_scope_totals(user_id)
            emit_unread_messages_event(
                user_id=user_id, project_id=None,
                total_message_ntfc=int(totals.get("personal", 0) + totals.get("project", 0)),
                project_message_ntfc=0, action="delete_chat",
                chat_id=chat_id, chat_type=kind,
                unread_personal=totals.get("personal", 0),
                unread_project=totals.get("project", 0),
            )
        except Exception:
            log.exception("Failed to broadcast deleted chat %s to user %s", chat_id, user_id)
    return make_response(jsonify({"chatId": chat_id, "deleted": True}), 200)


def _insert_message_row(
    *,
    chat,
    sender_user_id,
    task_id=None,
    message="",
    files_meta=None,
    frontend_message_id=None,
    client_id=None,
    answer_id=None,
    thread_id=None,
    timestamp=None,
    kind="message",
    card_type=None,
    card_payload=None,
    forwarded=False,
    translations=None,
    agent_id=None,
    agent_name=None,
    original_text=None,
    commit=True,
):
    """Единое место сборки строки сообщения (обычного и системной карточки).

    Возвращает (msg_item, timestamp). Используется и юзерским `add_message`,
    и системным путём `create_message_core`, чтобы форма строки (включая
    kind/card_type/card_payload) жила в одном месте.
    """
    ts = timestamp or datetime.utcnow()
    fm = _stamp_attachment_kinds(files_meta if isinstance(files_meta, list) else [])

    msg_item = MessagesDbTable(
        user_id=sender_user_id,
        chat_id=chat.id,
        task_id=task_id,
        frontend_message_id=frontend_message_id or None,
        client_id=client_id,
        message=message,
        answer_id=answer_id,
        thread_id=thread_id,
        registration_datetime=ts,
        files_meta=fm,
        kind=kind,
        card_type=card_type,
        card_payload=card_payload,
        is_forwarded=bool(forwarded),
        translations=translations,
        agent_id=agent_id,
        agent_name=agent_name,
        original_text=original_text,
    )
    db.session.add(msg_item)
    # last_message_id ставим синхронно, не дожидаясь Kafka: по нему список чатов
    # отличает пустые чаты, и первое сообщение сразу делает чат видимым.
    db.session.flush()
    if not chat.last_message_id or chat.last_message_id < msg_item.id:
        chat.last_message_id = msg_item.id
    if commit:
        db.session.commit()
    return msg_item, ts


def create_message_core(
    *,
    chat,
    project_id=None,
    task_id=None,
    sender_user_id=None,
    sender=None,
    client_id=None,
    message="",
    files_meta=None,
    kind="message",
    card_type=None,
    card_payload=None,
    forwarded=False,
    frontend_message_id=None,
    answer_id=None,
    timestamp=None,
    client_socket_id=None,
):
    """Ядро добавления сообщения: вставка строки → обновление last_message чата →
    сокет-эмит `new_message` → fan-out непрочитанного.

    Не содержит юзер-специфичной логики (dedupe, read-курсор отправителя,
    подписка на задачу, нотифаер) — её делает роут `add_message`. Системные
    источники (`add_system_message`) зовут только
    это ядро.
    """
    resolved_project_id = project_id if project_id is not None else getattr(chat, "project_id", None)

    client = None
    if client_id:
        client = ExternalUserDbTable.query.get(client_id)

    translation_langs, translations = [], None
    if kind == "message":
        try:
            translation_langs, translations = plan_translation(chat.id, sender_user_id, message)
        except Exception:
            log.exception("Failed to plan translation (create_message_core)")

    msg_item, ts = _insert_message_row(
        chat=chat,
        sender_user_id=sender_user_id,
        task_id=task_id,
        message=message,
        files_meta=files_meta,
        frontend_message_id=frontend_message_id,
        client_id=client_id,
        answer_id=answer_id,
        timestamp=timestamp,
        kind=kind,
        card_type=card_type,
        card_payload=card_payload,
        forwarded=forwarded,
        translations=translations,
    )

    try:
        ChatDbTable.query.filter(ChatDbTable.id == chat.id).update(
            {"last_message_id": msg_item.id, "last_message_datetime": ts}
        )
        db.session.commit()
    except Exception:
        db.session.rollback()

    resolved_sender_name = ""
    resolved_sender_pic = ""
    if sender:
        resolved_sender_name = _user_display_name(sender)
        resolved_sender_pic = getattr(sender, "user_pic", "") or ""
    elif client:
        resolved_sender_name = client.name or ""
        resolved_sender_pic = client.user_pic or ""

    try:
        socket_payload = _build_new_message_socket_payload(
            msg_item=msg_item,
            chat_item=chat,
            project_id=resolved_project_id or 0,
            task_id=task_id or 0,
            sender=sender,
            client=client,
        )
        room_name = _get_chat_room_name(chat.id)
        skip_sid = merge_skip_sids(client_socket_id, sender)
        if skip_sid:
            socketio.emit("new_message", socket_payload, room=room_name, skip_sid=skip_sid)
        else:
            socketio.emit("new_message", socket_payload, room=room_name)
    except Exception:
        log.exception("Failed to emit new_message (create_message_core)")

    if translation_langs:
        schedule_translation(msg_item.id, translation_langs)

    try:
        _increment_and_emit_unread_for_recipients(
            chat_item=chat,
            project_id=resolved_project_id or 0,
            task_id=task_id or 0,
            msg_item=msg_item,
            sender_name=resolved_sender_name,
            sender_pic=resolved_sender_pic,
            created_dt=ts,
        )
    except Exception:
        log.exception("Failed unread fan-out (create_message_core)")

    return msg_item, ts


def add_system_message(*, chat_id, card_type, card_payload, message=""):
    """Внутренний вход для доменных событий: постит system_card от лица системы.

    Не роут — зовётся серверным кодом (продюсеры фазы 4). Возвращает msg_item
    или None, если чат не найден.
    """
    chat = get_chat_by_id(int(chat_id))
    if chat is None:
        return None

    msg_item, _ts = create_message_core(
        chat=chat,
        sender_user_id=None,
        message=message or "",
        kind="system_card",
        card_type=card_type,
        card_payload=card_payload,
    )
    return msg_item


@api.route("/api/add_message", methods=["POST"])
@jwt_required()
@api_safe_route
def add_message():
    data = request.get_json(silent=True) or {}

    if not is_active_user(api_current_user.id):
        return make_response(
            jsonify({"status": "error", "error": "account_inactive"}),
            403,
        )

    try:
        chat_id = int(data.get("chatId") or 0)
        task_id = int(data.get("taskId") or 0)
        message = str(data.get("message") or "")
        answer_flag = bool(data.get("answerFlag", False))
        answer_id = int(data.get("answerId") or 0)
        files_meta = data.get("filesMeta") or []
        frontend_message_id = str(data.get("clientId") or "")
        client_socket_id = data.get("clientSocketId")
        thread_id = int(data.get("threadId") or 0) or None
        timestamp = datetime.utcnow()
    except Exception:
        return make_response("Incorrect request", 400)

    # Пометка агента берётся только из токена. Для владельца такое сообщение
    # входящее: не двигаем его read-курсор, не гасим его непрочитанное.
    agent_id, agent_name = _agent_from_jwt()
    is_agent = bool(agent_id)

    # Server-side sanitize: never trust the client HTML.
    try:
        message = sanitize_chat_message_html(message or "")
    except Exception:
        message = str(message or "")

    # Defense-in-depth: remove leading/trailing empty lines even if client didn't.
    try:
        message = trim_chat_message_empty_lines_html(message or "")
    except Exception:
        message = str(message or "")

    if not isinstance(files_meta, list):
        files_meta = []

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id, "taskId": task_id},
        require_access_user_id=api_current_user.id,
        require_write=True,
    )
    if not chat:
        return make_response("Incorrect request", 400)
    if getattr(chat, "is_archived", False):
        return make_response(jsonify({"status": "error", "message": "channel_archived"}), 403)

    if get_chat_kind(chat) == CHAT_KIND_DIRECT:
        current_link = UserChatLinkDbTable.query.filter_by(
            chat_id=int(chat.id), user_id=int(api_current_user.id), active=True
        ).first()
        counterpart_id = (
            int(chat.direct_user_high_id)
            if int(chat.direct_user_low_id) == int(api_current_user.id)
            else int(chat.direct_user_low_id)
        )
        if (
            current_link is None
            or counterpart_id in blocked_ids(api_current_user)
            or counterpart_id in blocked_by_ids(api_current_user)
        ):
            return make_response(
                jsonify({"status": "error", "message": "direct_chat_blocked"}),
                403,
            )

    column_id = None
    if task_id:
        task = (
            db.session.query(TaskDbTable.project_id, TaskDbTable.column_id)
            .filter_by(id=task_id)
            .first()
        )
        if not task:
            return make_response("Incorrect request", 400)
        project_id = task[0]
        column_id = task[1]
        check = check_user_access_to_project(
            user_id=api_current_user.id, project_id=project_id,
            require_write=True,
        )
        if not check:
            return make_response("forbidden", 403)
    if frontend_message_id:
        existing = (
            MessagesDbTable.query.filter(
                MessagesDbTable.chat_id == chat.id,
                MessagesDbTable.user_id == api_current_user.id,
                MessagesDbTable.frontend_message_id == frontend_message_id,
                MessagesDbTable.deleted == False,  # noqa: E712
            )
            .order_by(MessagesDbTable.id.desc())
            .first()
        )
        if existing is not None:
            existing_ts = getattr(existing, "registration_datetime", None) or datetime.utcnow()
            return make_response(
                jsonify(
                    {
                        "status": "ok",
                        "id": existing.id,
                        "clientId": frontend_message_id,
                        "createdAt": _utc_iso(existing_ts),
                        "filesMeta": _sanitize_files_meta_for_socket(
                            getattr(existing, "files_meta", None) or []
                        ),
                    }
                ),
                200,
            )

    active_user_ids = []
    try:
        store = get_presence_store()
        if store is not None:
            active_user_ids = list({
                int(viewer["userId"])
                for viewer in store.chat_viewers_get(chat.id)
                if viewer.get("userId") is not None
            })
    except Exception:
        active_user_ids = []

    if active_user_ids and not is_agent:
        UserChatLinkDbTable.query.filter(
            UserChatLinkDbTable.chat_id == chat.id,
            UserChatLinkDbTable.user_id.in_(active_user_ids),
        ).update({"last_visit": timestamp})

    # Исходящий перевод: у автора включён переводчик чата и известен язык собеседника.
    # Переводим синхронно до вставки, чтобы все получили сообщение уже на нужном языке;
    # оригинал остаётся только в original_text. Не удалось перевести — не отправляем молча
    # «не на том» языке: клиент предложит повторить или отправить как есть.
    original_text = None
    written_lang = None
    if not is_agent and not data.get("skipTranslation"):
        out_link = UserChatLinkDbTable.query.filter_by(
            chat_id=chat.id, user_id=api_current_user.id, active=True
        ).first()
        out_target = outgoing_target_language(out_link, message)
        if out_target:
            try:
                translated = translate_outgoing(
                    chat.id, message, out_target, getattr(out_link, "translate_to", None)
                )
            except Exception:
                log.exception("Outgoing translation failed (add_message)")
                return make_response(
                    jsonify({"status": "error", "message": "translation_failed"}), 422
                )
            if translated:
                try:
                    translated = sanitize_chat_message_html(translated)
                except Exception:
                    pass
                original_text = message
                message = translated
            written_lang = out_target

    # Корзина языков считается до вставки: в 99% чатов она пуста, и тогда
    # translations остаётся NULL, а OpenAI не вызывается.
    translation_langs, translations = [], None
    try:
        translation_langs, translations = plan_translation(
            chat.id, api_current_user.id, message, written_lang
        )
    except Exception:
        log.exception("Failed to plan translation (add_message)")

    msg_item, _ts = _insert_message_row(
        chat=chat,
        sender_user_id=api_current_user.id,
        task_id=task_id,
        message=message,
        files_meta=files_meta,
        frontend_message_id=frontend_message_id,
        answer_id=answer_id if answer_flag == True else None,
        thread_id=thread_id,
        timestamp=timestamp,
        kind="message",
        translations=translations,
        agent_id=agent_id,
        agent_name=agent_name,
        original_text=original_text,
    )

    try:
        tagged_user_ids = (
            _extract_tagged_user_ids(message)
            if get_chat_kind(chat) == CHAT_KIND_TASK
            else []
        )
        ensure_user_chat_link(
            user_id=int(api_current_user.id),
            chat_id=int(chat.id),
            timestamp=timestamp,
            touch_last_visit=not is_agent,
        )
        for tagged_user_id in tagged_user_ids:
            if int(tagged_user_id) == int(api_current_user.id):
                continue
            ensure_user_chat_link(
                user_id=int(tagged_user_id),
                chat_id=int(chat.id),
                timestamp=timestamp,
            )
        if task_id:
            subscribe_user_to_task_with_notifications(
                project_id=project_id,
                task_id=task_id,
                user_id=int(api_current_user.id),
                user_pic=getattr(api_current_user, "user_pic", "") or "",
                user_name=getattr(api_current_user, "first_name", "") or "",
                initiator_user_id=int(api_current_user.id),
                initiator_user_name=getattr(api_current_user, "first_name", "") or "",
                client_socket_id=None,
                column_id=column_id,
                timestamp=timestamp,
                touch_last_visit=not is_agent,
            )
        db.session.commit()
    except Exception:
        db.session.rollback()

    try:
        sender_link = (
            None if is_agent else
            UserChatLinkDbTable.query.filter_by(
                chat_id=chat.id,
                user_id=api_current_user.id,
            ).first()
        )
        if sender_link is not None:
            sender_link.last_message_id = msg_item.id
            sender_link.last_message_datetime = timestamp
            # Sending a message means the sender has read everything up to (and
            # including) their own message. Advance the cursor and zero unread via
            # the choke-point so a chat that was already open and accumulated
            # unread while open clears on reply (not only on re-open).
            _write_link_unread(sender_link, cursor=msg_item.id, unread=0)
        ChatDbTable.query.filter(ChatDbTable.id == chat.id).update(
            {
                "last_message_id": msg_item.id,
                "last_message_datetime": timestamp,
            }
        )
        db.session.commit()
    except Exception:
        db.session.rollback()

    if not is_agent:
        try:
            UserChatLinkDbTable.query.filter(
                UserChatLinkDbTable.chat_id == chat.id,
                UserChatLinkDbTable.active == True,  # noqa: E712
            ).update({"needs_answer": False})
            db.session.commit()
        except Exception:
            db.session.rollback()

    # Phase 2: deliver the message to the chat room synchronously, right after
    # commit — independent of Kafka. Previously `new_message` was emitted only
    # by the Kafka consumer, so recipients got nothing if the consumer lagged or
    # was down. The sender's own socket is skipped (it already has the optimistic
    # message + the real id from this HTTP response). The consumer still emits
    # `new_message` too; the frontend dedupes by id, so the double emit is safe.
    # Kafka remains the owner of mail/push/mentions and unread counters.
    try:
        socket_payload = _build_new_message_socket_payload(
            msg_item=msg_item,
            chat_item=chat,
            project_id=project_id or 0,
            task_id=task_id or 0,
            sender=api_current_user,
        )
        room_name = _get_chat_room_name(chat.id)
        skip_sid = merge_skip_sids(client_socket_id, api_current_user)
        if skip_sid:
            socketio.emit("new_message", socket_payload, room=room_name, skip_sid=skip_sid)
        else:
            socketio.emit("new_message", socket_payload, room=room_name)
    except Exception:
        log.exception("Failed to emit synchronous new_message event")

    if translation_langs:
        schedule_translation(msg_item.id, translation_langs)

    # Phase 2: bump unread counters + push `unread_messages` to recipients
    # synchronously (badge / sidebar / chat-list preview). The Kafka consumer no
    # longer increments counters for `create` events, so there is no double count.
    try:
        _increment_and_emit_unread_for_recipients(
            chat_item=chat,
            project_id=project_id or 0,
            task_id=task_id or 0,
            msg_item=msg_item,
            sender_name=agent_name or _user_display_name(api_current_user),
            sender_pic="" if is_agent else (getattr(api_current_user, "user_pic", "") or ""),
            created_dt=timestamp,
        )
    except Exception:
        log.exception("Failed during synchronous unread fan-out")

    # The sender read the chat by replying (cursor advanced + message_ntfc zeroed
    # above). Broadcast the authoritative reset so the sender's own badge / list /
    # sidebar update immediately — mirrors what load_chat_messages emits on open.
    if not is_agent:
        try:
            sender_total_ntfc = (
                db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
                .filter(UserChatLinkDbTable.user_id == api_current_user.id)
                .scalar()
                or 0
            )
            effective_project_id = int(project_id or getattr(chat, "project_id", 0) or 0) or None
            sender_project_ntfc = _load_project_unread_total(
                api_current_user.id,
                effective_project_id,
            )
            emit_unread_messages_event(
                user_id=api_current_user.id,
                project_id=effective_project_id,
                total_message_ntfc=sender_total_ntfc,
                project_message_ntfc=sender_project_ntfc,
                action="reset",
                chat_id=chat.id,
                task_id=task_id or None,
                chat_type=get_chat_kind(chat),
            )
        except Exception:
            log.exception("Failed to emit sender unread reset after send")

    _publish_message_to_notifier(
        msg_item=msg_item,
        chat_item=chat,
        project_id=project_id or 0,
        user_name=api_current_user.first_name,
        event_type="create",
        frontend_message_id=frontend_message_id or None,
    )

    return make_response(
        jsonify(
            {
                "status": "ok",
                "id": msg_item.id,
                "clientId": frontend_message_id,
                "createdAt": _utc_iso(timestamp),
                "filesMeta": _sanitize_files_meta_for_socket(
                    getattr(msg_item, "files_meta", None) or []
                ),
                # Если сообщение переведено при отправке, клиент заменяет свой пузырь.
                **({"message": msg_item.message} if original_text else {}),
            }
        ),
        200,
    )


@api.route("/api/forward_messages", methods=["POST"])
@jwt_required()
@api_safe_route
def forward_messages_api():
    """Create sender-authored copies of selected messages in a destination chat
    (direct, group, task or call; client chats are excluded).

    Attachments keep their original FileDbTable rows and storage bytes. The
    message-file link grants destination-chat members protected access.
    """
    data = request.get_json(silent=True) or {}
    if not is_active_user(api_current_user.id):
        return make_response(jsonify({"status": "error", "error": "account_inactive"}), 403)
    if not isinstance(data.get("messageIds"), list):
        return make_response(jsonify({"status": "error", "error": "invalid_request"}), 400)

    try:
        source_chat_id = int(data.get("sourceChatId") or 0)
        destination_chat_id = int(data.get("chatId") or 0)
        raw_ids = data.get("messageIds")
        message_ids = list(dict.fromkeys(int(value) for value in raw_ids))
        operation_id = str(data.get("operationId") or "").strip()
    except (TypeError, ValueError):
        return make_response(jsonify({"status": "error", "error": "invalid_request"}), 400)

    if (
        not source_chat_id
        or not destination_chat_id
        or not operation_id
        or len(operation_id) > 80
        or not message_ids
        or len(message_ids) > 100
    ):
        return make_response(jsonify({"status": "error", "error": "invalid_request"}), 400)

    source_chat = get_chat_by_id(source_chat_id)
    if source_chat is None or source_chat.deleted or not user_has_effective_chat_access(
        user_id=int(api_current_user.id), chat=source_chat
    ):
        return make_response(jsonify({"status": "error", "error": "source_chat_forbidden"}), 403)

    destination, destination_task_id, project_id = _resolve_chat_payload(
        {"chatId": destination_chat_id},
        require_access_user_id=api_current_user.id,
        require_write=True,
    )
    destination_kind = get_chat_kind(destination) if destination is not None else None
    if destination_kind not in (
        CHAT_KIND_DIRECT,
        CHAT_KIND_GROUP,
        CHAT_KIND_TASK,
        CHAT_KIND_CALL,
    ):
        # client-чаты не берём: пересылка уйдёт наружу (Telegram/WhatsApp/почта).
        return make_response(jsonify({"status": "error", "error": "invalid_destination"}), 400)
    if getattr(destination, "is_archived", False):
        return make_response(jsonify({"status": "error", "error": "channel_archived"}), 403)
    if destination_kind == CHAT_KIND_DIRECT:
        current_link = UserChatLinkDbTable.query.filter_by(
            chat_id=int(destination.id), user_id=int(api_current_user.id), active=True
        ).first()
        counterpart_id = (
            int(destination.direct_user_high_id)
            if int(destination.direct_user_low_id) == int(api_current_user.id)
            else int(destination.direct_user_low_id)
        )
        if (
            current_link is None
            or counterpart_id in blocked_ids(api_current_user)
            or counterpart_id in blocked_by_ids(api_current_user)
        ):
            return make_response(jsonify({"status": "error", "error": "direct_chat_blocked"}), 403)

    source_messages = (
        MessagesDbTable.query.filter(
            MessagesDbTable.id.in_(message_ids),
            MessagesDbTable.chat_id == source_chat_id,
            MessagesDbTable.deleted == False,  # noqa: E712
            MessagesDbTable.kind == "message",
        )
        .order_by(MessagesDbTable.registration_datetime.asc(), MessagesDbTable.id.asc())
        .all()
    )
    if len(source_messages) != len(message_ids):
        return make_response(jsonify({"status": "error", "error": "invalid_source_messages"}), 400)

    created_or_existing = []
    try:
        for source in source_messages:
            client_id = f"fwd:{operation_id}:{int(source.id)}"
            existing = (
                MessagesDbTable.query.filter(
                    MessagesDbTable.chat_id == destination.id,
                    MessagesDbTable.user_id == api_current_user.id,
                    MessagesDbTable.frontend_message_id == client_id,
                    MessagesDbTable.deleted == False,  # noqa: E712
                )
                .first()
            )
            files_meta = [
                dict(item)
                for item in (getattr(source, "files_meta", None) or [])
                if isinstance(item, dict)
            ]
            for item in files_meta:
                item.pop("filePath", None)
                item.pop("thumbPath", None)
            forwarded = existing
            if forwarded is None:
                forwarded, _ = create_message_core(
                    chat=destination,
                    project_id=project_id,
                    task_id=destination_task_id,
                    sender_user_id=int(api_current_user.id),
                    sender=api_current_user,
                    message=source.message or "",
                    files_meta=files_meta,
                    frontend_message_id=client_id,
                    forwarded=True,
                )
                _publish_message_to_notifier(
                    msg_item=forwarded,
                    chat_item=destination,
                    project_id=project_id or 0,
                    user_name=_user_display_name(api_current_user),
                    event_type="create",
                    frontend_message_id=client_id,
                )

            file_ids = set()
            for item in files_meta:
                try:
                    file_id = int(item.get("id") or item.get("fileId") or 0)
                except (TypeError, ValueError):
                    file_id = 0
                if file_id:
                    file_ids.add(file_id)
            existing_file_ids = {
                int(row[0])
                for row in db.session.query(FileDbTable.id)
                .filter(FileDbTable.id.in_(file_ids))
                .all()
            } if file_ids else set()
            linked_file_ids = {
                int(row[0])
                for row in db.session.query(MessageFileLinkDbTable.file_id)
                .filter(MessageFileLinkDbTable.message_id == forwarded.id)
                .all()
            }
            for file_id in existing_file_ids - linked_file_ids:
                db.session.add(MessageFileLinkDbTable(message_id=forwarded.id, file_id=file_id))
            if existing_file_ids - linked_file_ids:
                db.session.commit()
            created_or_existing.append(forwarded)
    except Exception:
        db.session.rollback()
        log.exception("Failed to forward messages into chat %s", destination_chat_id)
        return make_response(jsonify({"status": "error", "error": "forward_failed"}), 500)

    response_messages = [
        _build_new_message_socket_payload(
            msg_item=message,
            chat_item=destination,
            project_id=project_id or 0,
            task_id=destination_task_id or 0,
            sender=api_current_user,
        )
        for message in created_or_existing
    ]
    return make_response(jsonify({"status": "ok", "messages": response_messages}), 200)


@api.route("/api/chat/<int:chat_id>/cards", methods=["GET"])
@jwt_required()
@api_safe_route
def chat_cards_snapshot(chat_id):
    """Актуальный files_meta сообщений чата с карточками задач.

    WidgetsUpdaterKafka обновляет карточки в базе и шлёт сокет-событие. Клиент,
    у которого чат был закрыт, офлайн или показан из кеша, событие пропускает, а
    дельта `?after=` старые сообщения не досылает — поэтому при открытии он
    спрашивает карточки своего окна (`min_id` — самое старое сообщение с карточкой).
    """
    chat = get_chat_by_id(chat_id)
    if chat is None or chat.deleted or not user_has_effective_chat_access(
        user_id=int(api_current_user.id), chat=chat
    ):
        return make_response(jsonify({"status": "error", "error": "chat_forbidden"}), 403)

    min_id = max(request.args.get("min_id", 0, type=int) or 0, 0)
    rows = (
        db.session.query(MessagesDbTable.id, MessagesDbTable.files_meta)
        .filter(
            MessagesDbTable.chat_id == chat_id,
            MessagesDbTable.deleted == False,  # noqa: E712
            MessagesDbTable.id >= min_id,
            MessagesDbTable.files_meta.contains([{"kind": "task_card"}]),
        )
        .order_by(MessagesDbTable.id.desc())
        .limit(200)
        .all()
    )
    return make_response(
        jsonify({
            "status": "ok",
            "cards": [
                {"messageId": int(row.id), "filesMeta": _sanitize_files_meta_for_socket(row.files_meta)}
                for row in rows
            ],
        }),
        200,
    )


@api.route("/api/edit_message", methods=["POST"])
@jwt_required()
@api_safe_route
def edit_message_api():
    data = request.get_json(silent=True) or {}

    if not is_active_user(api_current_user.id):
        return make_response(
            jsonify({"status": "error", "error": "account_inactive"}),
            403,
        )

    try:
        message_id = int(data["id"])
        message = str(data.get("message") or "")
        chat_id = int(data.get("chatId") or 0)
        task_id = int(data.get("taskId") or 0)
        client_socket_id = data.get("clientSocketId")
    except Exception:
        return make_response("Incorrect request", 400)

    # Server-side sanitize: never trust the client HTML.
    try:
        message = sanitize_chat_message_html(message or "")
    except Exception:
        message = str(message or "")

    # Defense-in-depth: remove leading/trailing empty lines even if client didn't.
    try:
        message = trim_chat_message_empty_lines_html(message or "")
    except Exception:
        message = str(message or "")

    item = MessagesDbTable.query.filter_by(
        id=message_id, user_id=api_current_user.id
    ).first()

    if not item:
        return make_response("Incorrect request", 400)

    chat = get_chat_by_id(getattr(item, "chat_id", None) or chat_id)
    if chat is None:
        return make_response("Incorrect request", 400)

    # Сообщение было переведено при отправке: клиент прислал правку на языке автора
    # (originalText), переводим её заново по текущим настройкам чата.
    written_lang = None
    new_original = None
    if item.original_text is not None and not data.get("skipTranslation"):
        edit_link = UserChatLinkDbTable.query.filter_by(
            chat_id=chat.id, user_id=api_current_user.id, active=True
        ).first()
        out_target = outgoing_target_language(edit_link, message)
        if out_target:
            try:
                translated = translate_outgoing(
                    chat.id, message, out_target, getattr(edit_link, "translate_to", None)
                )
            except Exception:
                log.exception("Outgoing translation failed (edit_message)")
                return make_response(
                    jsonify({"status": "error", "message": "translation_failed"}), 422
                )
            if translated:
                try:
                    translated = sanitize_chat_message_html(translated)
                except Exception:
                    pass
                new_original = message
                message = translated
            written_lang = out_target

    item.message = message
    item.original_text = new_original
    item.update_flag = True
    item.update_datetime = datetime.now()
    # Правка делает прежние переводы недействительными: заводим новую корзину
    # (или чистим translations, если переводить больше некому).
    translation_langs, translations = [], None
    try:
        translation_langs, translations = plan_translation(
            chat.id, item.user_id, message, written_lang
        )
    except Exception:
        log.exception("Failed to plan translation (edit_message)")
    item.translations = translations
    task_id = int(get_chat_task_id(chat) or 0)
    project_id = getattr(chat, "project_id", None)
    if task_id:
        for tagged_user_id in _extract_tagged_user_ids(message):
            if int(tagged_user_id) == int(api_current_user.id):
                continue
            ensure_user_chat_link(
                user_id=int(tagged_user_id),
                chat_id=int(chat.id),
            )
    db.session.commit()

    _publish_message_to_notifier(
        msg_item=item,
        chat_item=chat,
        project_id=project_id or 0,
        user_name=api_current_user.first_name,
        event_type="edit",
    )
    room_name = _get_chat_room_name(chat.id)
    payload = {
        "id": message_id,
        "chatId": chat.id,
        "taskId": task_id,
        "message": message,
        "translations": translations,
    }
    try:
        if client_socket_id:
            socketio.emit("edit_message", payload, room=room_name, skip_sid=client_socket_id)
        else:
            socketio.emit("edit_message", payload, room=room_name)
    except Exception:
        pass

    if translation_langs:
        schedule_translation(item.id, translation_langs)

    return make_response(
        jsonify({"status": "ok", **({"message": message} if new_original else {})}), 200
    )


@api.route("/api/delete_message", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_message_api():
    data = request.get_json(silent=True) or {}

    try:
        message_id = int(data["id"])
        chat_id = int(data.get("chatId") or 0)
        task_id = int(data.get("taskId") or 0)
        client_socket_id = data.get("clientSocketId")
    except Exception:
        return make_response("Incorrect request", 400)

    item = MessagesDbTable.query.filter_by(id=message_id).first()

    if not item:
        return make_response("Incorrect request", 400)

    if item.kind == "system_card":
        chat_for_perm = get_chat_by_id(getattr(item, "chat_id", None) or chat_id)
        if chat_for_perm is None:
            return make_response("Incorrect request", 400)
        link = UserChatLinkDbTable.query.filter_by(
            chat_id=chat_for_perm.id, user_id=api_current_user.id
        ).first()
        if not link:
            return make_response("Incorrect request", 403)
    elif item.user_id != api_current_user.id:
        return make_response("Incorrect request", 400)

    chat = get_chat_by_id(getattr(item, "chat_id", None) or chat_id)
    if chat is None:
        return make_response("Incorrect request", 400)
    task_id = get_chat_task_id(chat)
    # Capture the identifiers needed for the Kafka delete event before the
    # physical row removal expires the SQLAlchemy object.
    deleted_message_user_id = getattr(item, "user_id", None)
    deleted_message_task_id = getattr(item, "task_id", None)
    deleted_message_kind = getattr(item, "kind", None) or "message"

    # Мягкое удаление: строка, вложения, answer_id/thread_id и ссылки событий
    # остаются как были — откат (services/deletion_restore.py) вернёт сообщение
    # целиком, а физическую чистку делает шедулер.
    if item.deleted:
        return make_response(jsonify({"status": "ok"}), 200)

    # Указатели last_message_* на это сообщение снимаем: ниже они пересчитываются
    # на последнее живое сообщение чата.
    UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.last_message_id == message_id
    ).update(
        {"last_message_id": None, "last_message_datetime": None},
        synchronize_session=False,
    )
    UserTaskLinkDbTable.query.filter(
        UserTaskLinkDbTable.last_message_id == message_id
    ).update(
        {"last_message_id": None, "last_message_datetime": None},
        synchronize_session=False,
    )
    ChatDbTable.query.filter(
        ChatDbTable.last_message_id == message_id
    ).update(
        {"last_message_id": None, "last_message_datetime": None},
        synchronize_session=False,
    )

    soft_delete_message(
        item, api_current_user.id, project_id=getattr(chat, "project_id", None)
    )
    db.session.flush()

    links = UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == chat.id,
        UserChatLinkDbTable.user_id != api_current_user.id,
    ).all()
    ids_to_update = []

    for link in links:
        try:
            if link.last_visit and link.last_visit < item.registration_datetime:
                ids_to_update.append(link.user_id)
        except Exception:
            pass

    # Deleting a message drops the unread count only for recipients who had not
    # yet read past it (cursor < deleted id). Recompute those via the choke-point
    # — cursor-based, not the last_visit heuristic used for the preview pointer.
    # The row has already been physically flushed, so compute_unread reflects
    # the post-delete state.
    for link in links:
        if int(getattr(link, "last_read_message_id", 0) or 0) < message_id:
            _write_link_unread(link, recompute=True)

    last_message_in_task = (
        MessagesDbTable.query.filter_by(chat_id=chat.id, deleted=False)
        .order_by(MessagesDbTable.id.desc())
        .first()
    )
    if last_message_in_task:
        if ids_to_update:
            UserChatLinkDbTable.query.filter(
                UserChatLinkDbTable.chat_id == chat.id,
                UserChatLinkDbTable.user_id.in_(ids_to_update),
            ).update(
                {
                    "last_message_id": last_message_in_task.id,
                    "last_message_datetime": last_message_in_task.registration_datetime,
                }
            )

        UserChatLinkDbTable.query.filter(
            UserChatLinkDbTable.chat_id == chat.id,
            UserChatLinkDbTable.user_id == api_current_user.id,
        ).update(
            {
                "last_message_id": last_message_in_task.id,
                "last_message_datetime": last_message_in_task.registration_datetime,
            }
        )
        ChatDbTable.query.filter(ChatDbTable.id == chat.id).update(
            {
                "last_message_id": last_message_in_task.id,
                "last_message_datetime": last_message_in_task.registration_datetime,
            }
        )
    else:
        ChatDbTable.query.filter(ChatDbTable.id == chat.id).update(
            {
                "last_message_id": None,
                "last_message_datetime": None,
            }
        )

    db.session.commit()

    _publish_deleted_message_to_notifier(
        message_id=message_id,
        chat_item=chat,
        project_id=getattr(chat, "project_id", None) or 0,
        task_id=deleted_message_task_id or task_id,
        user_id=deleted_message_user_id,
        user_name=getattr(api_current_user, "first_name", "") or "",
        kind=deleted_message_kind,
    )

    room_name = _get_chat_room_name(chat.id)
    payload = {"id": message_id, "chatId": chat.id, "taskId": task_id}
    try:
        if client_socket_id:
            socketio.emit("delete_message", payload, room=room_name, skip_sid=client_socket_id)
        else:
            socketio.emit("delete_message", payload, room=room_name)
    except Exception:
        pass

    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/update_message_emojies", methods=["POST"])
@jwt_required()
@api_safe_route
def update_message_emojies_api():
    data = request.get_json(silent=True) or {}

    try:
        message_id = int(data["messageId"])
        chat_id = int(data.get("chatId") or 0)
        task_id = int(data.get("taskId") or 0)
        emoji = int(data["emoji"])
        action = str(data.get("action", "add"))
    except Exception:
        return make_response("Incorrect request", 400)

    if action not in ("add", "remove"):
        return make_response("Incorrect request", 400)

    chat, task_id, project_id = _resolve_chat_payload(
        {"chatId": chat_id, "taskId": task_id},
        require_access_user_id=api_current_user.id,
        require_write=True,
    )
    if chat is None:
        return make_response("Incorrect request", 400)

    message = (
        db.session.query(MessagesDbTable.emojies)
        .filter_by(id=message_id, chat_id=chat.id)
        .first()
    )
    if message is None:
        return make_response("Message not found", 400)

    raw_emojies = message[0]
    try:
        if isinstance(raw_emojies, list):
            emojies_list = raw_emojies
        elif isinstance(raw_emojies, str):
            emojies_list = json.loads(raw_emojies) if raw_emojies else []
        else:
            emojies_list = []
    except Exception:
        emojies_list = []

    if not isinstance(emojies_list, list):
        emojies_list = []

    target_emoji_key = None
    target_emoji_count = 0

    for key, em in enumerate(emojies_list):
        if em.get("emoji") == emoji:
            target_emoji_key = key
            target_emoji_count = em.get("count", 0)

    if target_emoji_key is not None:
        if action == "add":
            for u in emojies_list[target_emoji_key].get("users", []):
                if u.get("id") == api_current_user.id:
                    return make_response(
                        jsonify(
                            {"message": "User already added this emoji", "status": "error"}
                        ),
                        400,
                    )

            emojies_list[target_emoji_key]["users"].append(
                {"id": api_current_user.id, "pic": api_current_user.user_pic}
            )
            emojies_list[target_emoji_key]["count"] = (
                emojies_list[target_emoji_key].get("count", 0) + 1
            )
        elif action == "remove":
            if target_emoji_count > 1:
                for u in list(emojies_list[target_emoji_key].get("users", [])):
                    if u.get("id") == api_current_user.id:
                        emojies_list[target_emoji_key]["users"].remove(u)
                        emojies_list[target_emoji_key]["count"] -= 1
            elif target_emoji_count == 1:
                for u in list(emojies_list[target_emoji_key].get("users", [])):
                    if u.get("id") == api_current_user.id:
                        emojies_list.pop(target_emoji_key)
                        break
    elif action == "add":
        emojies_list.append(
            {
                "emoji": emoji,
                "count": 1,
                "users": [{"id": api_current_user.id, "pic": api_current_user.user_pic}],
            }
        )

    MessagesDbTable.query.filter_by(chat_id=chat.id, id=message_id).update(
        {"emojies": json.dumps(emojies_list)}
    )
    db.session.commit()

    # update_payload = {
    #     "change_ntfc": UserTaskLinkDbTable.change_ntfc + 1,
    #     "last_change_datetime": datetime.now(),
    #     "change_action": "emoji",
    # }
    # if action == "add":
    #     update_payload["show_emoji"] = True

    # UserTaskLinkDbTable.query.filter(
    #     UserTaskLinkDbTable.task_id == task_id,
    #     UserTaskLinkDbTable.user_id != api_current_user.id,
    # ).update(update_payload)
    # db.session.commit()

    if action == "add":
        try:
            target_user_ids = (
                db.session.query(UserChatLinkDbTable.user_id)
                .filter(
                    UserChatLinkDbTable.chat_id == chat.id,
                    UserChatLinkDbTable.user_id != api_current_user.id,
                )
                .all()
            )
            for row in target_user_ids:
                user_id = (
                    row[0] if isinstance(row, (tuple, list)) else getattr(row, "user_id", None)
                )
                if not user_id:
                    continue
                socketio.emit(
                    "unread_emoji",
                    {
                        "chatId": chat.id,
                        "taskId": task_id,
                        "projectId": project_id,
                        "showEmoji": True,
                    },
                    room=f"user_{user_id}",
                )
        except Exception:
            pass

    for i in emojies_list:
        if i.get("emoji") == emoji:
            i["animate"] = "active"
            break

    payload = {
        "messageId": message_id,
        "chatId": chat.id,
        "taskId": task_id,
        "emojies_data": emojies_list,
    }
    try:
        socketio.emit("update_emojies_in_task", payload, room=_get_chat_room_name(chat.id))
    except Exception:
        pass

    return make_response(jsonify({"emojies": emojies_list, "status": "ok"}), 200)


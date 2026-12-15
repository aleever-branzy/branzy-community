from datetime import datetime
from flask import g, request
from sqlalchemy import func

from db_config.config import (
    db,
    ChatDbTable,
    ChatTaskLinkDbTable,
    TaskDbTable,
    MessagesDbTable,
    UserChatLinkDbTable,
    UserDbTable,
    UserTaskLinkDbTable,
)
from support_functions import check_user_access_to_project


CHAT_KIND_CLIENT = "client"
CHAT_KIND_TASK = "task"
CHAT_KIND_DIRECT = "direct"
CHAT_KIND_GROUP = "group"
CHAT_KIND_CALL = "call"

LINK_TYPE_TASK_INTERNAL = "task_internal"
LINK_TYPE_CLIENT = "client"

# Разговорные виды чата: composer + быстрые команды + общее меню настроек.
CONVERSATIONAL_CHAT_KINDS = (CHAT_KIND_TASK, CHAT_KIND_DIRECT, CHAT_KIND_GROUP, CHAT_KIND_CALL)

CHANNEL_TYPE_INTERNAL = "internal"
CHANNEL_TYPE_TELEGRAM = "telegram"
CHANNEL_TYPE_WHATSAPP = "whatsapp"
CHANNEL_TYPE_FACEBOOK = "facebook"
CHANNEL_TYPE_INSTAGRAM = "instagram"


def get_reported_message_ids(link) -> list[int]:
    """Return valid hidden message ids from a user's chat link."""
    raw_ids = getattr(link, "reported_message_ids", None) if link is not None else None
    if not isinstance(raw_ids, list):
        return []

    result = []
    seen = set()
    for raw_id in raw_ids:
        try:
            message_id = int(raw_id)
        except (TypeError, ValueError):
            continue
        if message_id <= 0 or message_id in seen:
            continue
        seen.add(message_id)
        result.append(message_id)
    return result


def normalize_direct_pair(user_a_id: int, user_b_id: int) -> tuple[int, int]:
    a = int(user_a_id)
    b = int(user_b_id)
    return (a, b) if a < b else (b, a)


def get_chat_kind(chat: ChatDbTable | None, default: str = CHAT_KIND_TASK) -> str:
    return str(getattr(chat, "chat_kind", "") or default).strip().lower()


def get_channel_type(chat: ChatDbTable | None, default: str = CHANNEL_TYPE_INTERNAL) -> str:
    return str(getattr(chat, "channel_type", "") or default).strip().lower()


def get_chat_pic(chat: ChatDbTable | None, viewer_user_id: int | None = None) -> str:
    """Return the effective image for a chat.

    ``chat_pic`` is an explicit override only for group chats. The
    remaining kinds retain their existing domain-owned image source so task
    chats always follow the project image.
    """
    if chat is None:
        return ""

    own_pic = str(getattr(chat, "chat_pic", None) or "").strip()
    chat_kind = get_chat_kind(chat)
    if chat_kind == CHAT_KIND_GROUP:
        return own_pic

    if chat_kind == CHAT_KIND_DIRECT and viewer_user_id:
        counterpart = get_direct_counterpart(chat, int(viewer_user_id))
        return str(getattr(counterpart, "user_pic", None) or "").strip()

    if chat_kind == CHAT_KIND_CLIENT:
        external_links = getattr(chat, "external_user_links", None) or []
        external_user = next(
            (
                getattr(link, "external_user", None)
                for link in external_links
                if getattr(link, "external_user", None) is not None
            ),
            None,
        )
        return str(getattr(external_user, "user_pic", None) or "").strip()

    project = getattr(chat, "project_info", None)
    return str(getattr(project, "project_pic", None) or "").strip()


def can_manage_chat(chat: ChatDbTable | None, user_id: int) -> bool:
    """Check whether a user may edit a group chat."""
    if chat is None:
        return False

    link = UserChatLinkDbTable.query.filter_by(
        user_id=int(user_id),
        chat_id=int(chat.id),
        active=True,
    ).first()
    return bool(
        link
        and str(getattr(link, "channel_role", "") or "").lower() == "admin"
    )


def ensure_user_chat_link(
    *,
    user_id: int,
    chat_id: int,
    timestamp: datetime | None = None,
    touch_last_visit: bool = False,
    reactivate: bool = True,
):
    ts = timestamp or datetime.now()
    link = UserChatLinkDbTable.query.filter_by(user_id=user_id, chat_id=chat_id).first()
    created = False
    reactivated = False

    if link is None:
        latest_message_id = (
            db.session.query(func.max(MessagesDbTable.id))
            .filter(
                MessagesDbTable.chat_id == int(chat_id),
                MessagesDbTable.deleted == False,  # noqa: E712
            )
            .scalar()
        )
        link = UserChatLinkDbTable(
            user_id=user_id,
            chat_id=chat_id,
            last_visit=ts,
            # A newly added member should not inherit the whole chat history
            # as unread. New messages will advance unread from this cursor.
            last_read_message_id=int(latest_message_id or 0),
        )
        db.session.add(link)
        created = True
    elif reactivate and hasattr(link, "active") and not getattr(link, "active", True):
        link.active = True
        reactivated = True

    if touch_last_visit:
        link.last_visit = ts

    return link, created, reactivated


def get_task_chat(task_id: int, link_type: str) -> ChatDbTable | None:
    """У задачи максимум один чат каждого link_type — см. ChatTaskLinkDbTable."""
    return (
        ChatDbTable.query
        .join(ChatTaskLinkDbTable, ChatTaskLinkDbTable.chat_id == ChatDbTable.id)
        .filter(
            ChatTaskLinkDbTable.task_id == int(task_id),
            ChatTaskLinkDbTable.link_type == link_type,
        )
        .first()
    )


def get_task_internal_chat(task_id: int) -> ChatDbTable | None:
    return get_task_chat(int(task_id), LINK_TYPE_TASK_INTERNAL)


def get_task_client_chat(task_id: int) -> ChatDbTable | None:
    return get_task_chat(int(task_id), LINK_TYPE_CLIENT)


def get_task_for_chat(chat_id: int, link_type: str = LINK_TYPE_TASK_INTERNAL) -> "TaskDbTable | None":
    """Обратный поиск: чат → задача. Заменяет снятый бэкреф
    ChatDbTable.task_info (тот держался на удалённом ChatDbTable.task_id)."""
    return (
        TaskDbTable.query
        .join(ChatTaskLinkDbTable, ChatTaskLinkDbTable.task_id == TaskDbTable.id)
        .filter(
            ChatTaskLinkDbTable.chat_id == int(chat_id),
            ChatTaskLinkDbTable.link_type == link_type,
        )
        .first()
    )


def get_chat_task_id(chat: "ChatDbTable | None") -> int | None:
    """Задача task-чата (ChatDbTable.task_id снят — связь в ChatTaskLinkDbTable)."""
    if chat is None or get_chat_kind(chat) != CHAT_KIND_TASK:
        return None
    row = (
        db.session.query(ChatTaskLinkDbTable.task_id)
        .filter(
            ChatTaskLinkDbTable.chat_id == int(chat.id),
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
        )
        .first()
    )
    return int(row[0]) if row else None


def link_chat_to_task(task_id: int, chat_id: int, link_type: str) -> ChatTaskLinkDbTable:
    """Идемпотентно создаёт связь. UNIQUE(task_id, link_type) на уровне БД —
    вызывающий код всё равно обязан сам гарантировать, что для link_type='client'
    он проверил chat_kind='client' (см. create_task_core)."""
    link = ChatTaskLinkDbTable.query.filter_by(
        task_id=int(task_id), link_type=link_type
    ).first()
    if link is None:
        link = ChatTaskLinkDbTable(
            task_id=int(task_id), chat_id=int(chat_id), link_type=link_type
        )
        db.session.add(link)
        db.session.flush()
    return link


def ensure_task_chat(task_id: int, *, commit: bool = True) -> ChatDbTable | None:
    task = (
        db.session.query(TaskDbTable.id, TaskDbTable.project_id, TaskDbTable.name, TaskDbTable.client_id)
        .filter(TaskDbTable.id == int(task_id))
        .first()
    )
    if task is None:
        return None

    chat = get_task_internal_chat(int(task_id))
    if chat is None:
        chat = ChatDbTable(
            chat_kind=CHAT_KIND_TASK,
            channel_type=CHANNEL_TYPE_INTERNAL,
            project_id=int(task.project_id),
            title=getattr(task, "name", None) or "",
        )
        db.session.add(chat)
        db.session.flush()
        link_chat_to_task(int(task_id), int(chat.id), LINK_TYPE_TASK_INTERNAL)

    task_links = (
        UserTaskLinkDbTable.query.with_entities(UserTaskLinkDbTable.user_id)
        .filter(UserTaskLinkDbTable.task_id == int(task_id))
        .all()
    )
    for (user_id,) in task_links:
        ensure_user_chat_link(user_id=int(user_id), chat_id=int(chat.id), reactivate=False)

    if commit:
        db.session.commit()

    return chat










def set_chat_operator(chat_id: int, user_id: int | None, *, commit: bool = True) -> None:
    """Назначает единственного оператора client-чата. user_id=None снимает
    оператора, ничего не назначая взамен (например при уходе последнего
    активного оператора из очереди stream).

    Не решает вопрос доступа остальных участников — за это отвечает
    sync_client_chat_members, её и нужно вызвать следом.
    """
    now = datetime.now()
    UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == int(chat_id),
        UserChatLinkDbTable.is_operator == True,  # noqa: E712
    ).update({"is_operator": False}, synchronize_session=False)

    if user_id is not None:
        link, _, _ = ensure_user_chat_link(user_id=int(user_id), chat_id=int(chat_id))
        link.is_operator = True
        link.assigned_at = now

    if commit:
        db.session.commit()


def _client_chat_task_subscriber_ids(chat_id: int) -> set[int]:
    """Активные подписчики всех задач, у которых client-связь ведёт на этот чат."""
    rows = (
        db.session.query(UserTaskLinkDbTable.user_id)
        .join(
            ChatTaskLinkDbTable,
            ChatTaskLinkDbTable.task_id == UserTaskLinkDbTable.task_id,
        )
        .join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
        .filter(
            ChatTaskLinkDbTable.chat_id == int(chat_id),
            ChatTaskLinkDbTable.link_type == LINK_TYPE_CLIENT,
            UserTaskLinkDbTable.active == True,  # noqa: E712
            TaskDbTable.deleted.is_(False),
        )
        .distinct()
        .all()
    )
    return {int(uid) for (uid,) in rows if uid is not None}


def sync_client_chat_members(chat_id: int, *, commit: bool = True) -> None:
    """Пересчитывает эффективных участников client-чата: текущий оператор +
    подписчики всех связанных задач. У кого
    не осталось ни одного из этих источников — доступ снимается (active=False).
    Вызывать при: создании client-связи задачи, добавлении/удалении подписчика
    задачи, назначении/смене оператора и удалении задачи.
    """
    chat = ChatDbTable.query.filter_by(id=int(chat_id), chat_kind=CHAT_KIND_CLIENT).first()
    if chat is None:
        return

    operator_row = UserChatLinkDbTable.query.filter_by(
        chat_id=int(chat_id), is_operator=True
    ).first()
    operator_id = int(operator_row.user_id) if operator_row is not None else None

    effective_ids = _client_chat_task_subscriber_ids(chat_id)
    if operator_id is not None:
        effective_ids.add(operator_id)

    for uid in effective_ids:
        ensure_user_chat_link(user_id=uid, chat_id=int(chat_id))

    active_links = UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == int(chat_id),
        UserChatLinkDbTable.active == True,  # noqa: E712
    ).all()
    for link in active_links:
        if int(link.user_id) not in effective_ids:
            link.active = False
            link.is_operator = False

    if commit:
        db.session.commit()


def create_group(
    title: str,
    *,
    creator_user_id: int,
    participant_ids: list[int] | None = None,
    commit: bool = True,
) -> ChatDbTable:
    """Создать группу — разговорный групповой чат без привязки к проекту/задаче.

    project_id остаётся NULL. Создатель получает channel_role='admin'.
    participant_ids — кого подписать помимо создателя (создатель добавляется
    всегда).
    """
    clean_title = (str(title or "").strip() or "Группа")[:255]
    created_ts = datetime.now()

    chat = ChatDbTable(
        chat_kind=CHAT_KIND_GROUP,
        channel_type=CHANNEL_TYPE_INTERNAL,
        project_id=None,
        title=clean_title,
        last_message_datetime=created_ts,
    )
    db.session.add(chat)
    db.session.flush()

    ids_to_subscribe = list(participant_ids or [])
    if int(creator_user_id) not in {int(uid) for uid in ids_to_subscribe}:
        ids_to_subscribe.append(int(creator_user_id))

    for user_id in ids_to_subscribe:
        link, _, _ = ensure_user_chat_link(
            user_id=int(user_id),
            chat_id=int(chat.id),
            timestamp=created_ts,
        )
        link.last_message_datetime = created_ts
        if int(user_id) == int(creator_user_id):
            link.channel_role = "admin"

    if commit:
        db.session.commit()

    return chat


def get_chat_by_id(chat_id: int) -> ChatDbTable | None:
    if not chat_id:
        return None
    return ChatDbTable.query.filter_by(id=int(chat_id)).first()


def get_chat_for_task(task_id: int) -> ChatDbTable | None:
    if not task_id:
        return None
    return ensure_task_chat(int(task_id))


def get_or_create_direct_chat(
    *,
    user_a_id: int,
    user_b_id: int,
    commit: bool = True,
) -> ChatDbTable:
    low_id, high_id = normalize_direct_pair(user_a_id, user_b_id)

    chat = (
        ChatDbTable.query.filter_by(
            chat_kind=CHAT_KIND_DIRECT,
            channel_type=CHANNEL_TYPE_INTERNAL,
            direct_user_low_id=low_id,
            direct_user_high_id=high_id,
            deleted=False,
        )
        .first()
    )
    if chat is None:
        chat = ChatDbTable(
            chat_kind=CHAT_KIND_DIRECT,
            channel_type=CHANNEL_TYPE_INTERNAL,
            direct_user_low_id=low_id,
            direct_user_high_id=high_id,
        )
        db.session.add(chat)
        db.session.flush()

    ensure_user_chat_link(user_id=low_id, chat_id=int(chat.id))
    ensure_user_chat_link(user_id=high_id, chat_id=int(chat.id))

    if commit:
        db.session.commit()

    return chat


def find_direct_chat(
    *,
    user_a_id: int,
    user_b_id: int,
) -> ChatDbTable | None:
    """Find an existing direct chat between two users without creating it."""
    low_id, high_id = normalize_direct_pair(user_a_id, user_b_id)
    return (
        ChatDbTable.query.filter_by(
            chat_kind=CHAT_KIND_DIRECT,
            channel_type=CHANNEL_TYPE_INTERNAL,
            direct_user_low_id=low_id,
            direct_user_high_id=high_id,
            deleted=False,
        )
        .first()
    )


def user_has_chat_access(*, user_id: int, chat_id: int) -> bool:
    link = UserChatLinkDbTable.query.filter_by(
        user_id=int(user_id),
        chat_id=int(chat_id),
        active=True,
    ).first()
    return link is not None


def user_has_effective_chat_access(
    *,
    user_id: int,
    chat: ChatDbTable | None = None,
    chat_id: int | None = None,
    require_write: bool = False,
) -> bool:
    """Check membership; paid chat mutations must explicitly request write access."""
    target_chat = chat
    if target_chat is None and chat_id:
        target_chat = get_chat_by_id(int(chat_id))
    if target_chat is None or target_chat.deleted:
        return False

    # An explicit /api/chat/exit wins over project/call membership fallbacks.
    own_link = UserChatLinkDbTable.query.filter_by(
        user_id=int(user_id), chat_id=int(target_chat.id),
    ).first()
    if own_link is not None and not own_link.active:
        return False

    chat_kind = get_chat_kind(target_chat)
    if chat_kind == CHAT_KIND_CALL:
        return False
    project_id = getattr(target_chat, "project_id", None)

    if own_link is not None and own_link.active:
        has_access = True
    elif chat_kind == CHAT_KIND_TASK and project_id:
        has_access = bool(
            check_user_access_to_project(
                user_id=int(user_id),
                project_id=int(project_id),
            )
        )
    else:
        has_access = False

    if not has_access:
        return False

    # Opening a chat also sends POST read receipts and translation requests.
    # Gate content writes explicitly, including for pre-existing chat members.
    # Personal/group chats remain free regardless of subscription state.
    if require_write and chat_kind in (CHAT_KIND_TASK, CHAT_KIND_CALL):
        from services.paywall import check_task_or_call_chat_paywall

        paywall_error = check_task_or_call_chat_paywall(int(user_id))
        if paywall_error:
            g.paywall_error = paywall_error
            return False

    return True


def get_direct_counterpart(chat: ChatDbTable, viewer_user_id: int):
    if chat is None:
        return None
    if get_chat_kind(chat) != CHAT_KIND_DIRECT:
        return None

    low_id = getattr(chat, "direct_user_low_id", None)
    high_id = getattr(chat, "direct_user_high_id", None)
    viewer_id = int(viewer_user_id)
    counterpart_id = high_id if int(low_id or 0) == viewer_id else low_id
    if not counterpart_id:
        return None
    return UserDbTable.query.filter_by(id=int(counterpart_id)).first()

import logging
from datetime import datetime
from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError

from config import (
    UserTaskLinkDbTable,
    UserChatLinkDbTable,
    UserProjectLinkDbTable,
    ChatDbTable,
    ChatTaskLinkDbTable,
    TaskDbTable,
    ChangesDbTable,
)
from socket_emitter import socketio

log = logging.getLogger("notifier")


def _project_scoped_chat_filter(project_id, session):
    if not project_id:
        return ChatDbTable.id == -1

    project_id = int(project_id)
    return or_(
        ChatDbTable.project_id == project_id,
        and_(
            ChatDbTable.chat_kind == "client",
            ChatDbTable.id.in_(
                session.query(ChatTaskLinkDbTable.chat_id)
                .join(TaskDbTable, TaskDbTable.id == ChatTaskLinkDbTable.task_id)
                .filter(
                    ChatTaskLinkDbTable.link_type == "client",
                    TaskDbTable.project_id == project_id,
                )
            ),
        ),
    )


CHANGE_ACTION_MAX_LEN = 50  # UserTaskLinkDbTable.change_action is VARCHAR(50)


def increment_changes_counters(project_id, task_id, receiver_ids, session,
                               change_action="", sender_id=None):
    """change_action: готовая строка либо callable(locale) -> str — тогда текст
    собирается на языке каждого получателя (получатели группируются по языку)."""
    if not receiver_ids:
        return
    if callable(change_action):
        from push_i18n import user_locales

        locales = user_locales(session, receiver_ids)
        groups = {}
        for uid in receiver_ids:
            groups.setdefault(locales.get(int(uid)), []).append(uid)
        texts = {
            tuple(ids): str(change_action(locale) or "")[:CHANGE_ACTION_MAX_LEN]
            for locale, ids in groups.items()
        }
    else:
        texts = {tuple(receiver_ids): str(change_action or "")[:CHANGE_ACTION_MAX_LEN]}
    for ids, text in texts.items():
        session.query(UserTaskLinkDbTable).filter(
            UserTaskLinkDbTable.user_id.in_(list(ids)),
            UserTaskLinkDbTable.task_id == task_id,
        ).update(
            {
                "change_ntfc": UserTaskLinkDbTable.change_ntfc + 1,
                "last_change_datetime": datetime.now(),
                "change_action": text,
            },
            synchronize_session=False,
        )
    ids_for_activity = list(receiver_ids)
    if sender_id and sender_id not in ids_for_activity:
        ids_for_activity.append(sender_id)
    session.query(UserProjectLinkDbTable).filter(
        UserProjectLinkDbTable.user_id.in_(ids_for_activity),
        UserProjectLinkDbTable.project_id == project_id,
    ).update({"last_activity": datetime.now()}, synchronize_session=False)
    session.commit()


def increment_messages_counters(project_id, chat_id, receiver_ids,
                                last_message_id, last_message_datetime,
                                session, sender_id=None):
    if not receiver_ids:
        return
    session.query(UserChatLinkDbTable).filter(
        UserChatLinkDbTable.user_id.in_(receiver_ids),
        UserChatLinkDbTable.chat_id == chat_id,
    ).update(
        {
            "message_ntfc": UserChatLinkDbTable.message_ntfc + 1,
            "last_message_id": last_message_id,
            "last_message_datetime": last_message_datetime,
        },
        synchronize_session=False,
    )
    ids_for_activity = list(receiver_ids)
    if sender_id and sender_id not in ids_for_activity:
        ids_for_activity.append(sender_id)
    session.query(UserProjectLinkDbTable).filter(
        UserProjectLinkDbTable.user_id.in_(ids_for_activity),
        UserProjectLinkDbTable.project_id == project_id,
    ).update({"last_activity": datetime.now()}, synchronize_session=False)
    session.commit()


def update_my_message_history(user_id, chat_id, last_message_id,
                              last_message_datetime, session):
    session.query(UserChatLinkDbTable).filter(
        UserChatLinkDbTable.user_id == user_id,
        UserChatLinkDbTable.chat_id == chat_id,
    ).update(
        {
            "last_message_id": last_message_id,
            "last_message_datetime": last_message_datetime,
        },
        synchronize_session=False,
    )
    session.commit()


def emit_unread_counter_update(user_id, project_id, session, action="increment",
                               chat_id=None, task_id=None, chat_type=None,
                               message_id=None, message=None, author=None,
                               created_at=None):
    try:
        project_count = 0
        if project_id:
            project_count = (
                session.query(func.sum(UserChatLinkDbTable.message_ntfc))
                .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
                .filter(
                    UserChatLinkDbTable.user_id == user_id,
                    _project_scoped_chat_filter(project_id, session),
                )
                .scalar() or 0
            )
        total_count = (
            session.query(func.sum(UserChatLinkDbTable.message_ntfc))
            .filter(UserChatLinkDbTable.user_id == user_id)
            .scalar() or 0
        )
        grouped = (
            session.query(ChatDbTable.chat_kind, func.sum(UserChatLinkDbTable.message_ntfc))
            .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
            .filter(UserChatLinkDbTable.user_id == user_id)
            .group_by(ChatDbTable.chat_kind)
            .all()
        )
        unread_personal = 0
        unread_project = 0
        for ct, cnt in grouped:
            ct_norm = str(ct or "").strip().lower()
            count = int(cnt or 0)
            if ct_norm == "direct":
                unread_personal += count
            elif ct_norm in {"task", "channel", "client"}:
                unread_project += count

        socketio.emit("unread_messages", {
            "action": action,
            "chatId": chat_id,
            "chatType": str(chat_type or "").strip().lower() or None,
            "taskId": task_id,
            "messageId": message_id,
            "message": message,
            "author": author,
            "createdAt": created_at,
            "projectId": project_id,
            "projectMessageNtfc": int(project_count),
            "totalMessageNtfc": int(total_count),
            "unreadPersonal": int(unread_personal),
            "unreadProject": int(unread_project),
        }, room="user_{}".format(user_id))
    except Exception as e:
        log.error("Socket emit unread_messages failed for user %s: %s", user_id, e)


def task_exists(session, task_id):
    try:
        return session.query(TaskDbTable.id).filter(TaskDbTable.id == task_id).first() is not None
    except Exception:
        return False


def safe_add_change(session, user_id, task_id, change_key, change_params=None):
    """Write a change record, skipping silently if the task no longer exists."""
    if not task_exists(session, task_id):
        return False
    try:
        session.add(ChangesDbTable(
            user_id=user_id,
            task_id=task_id,
            change_key=change_key,
            change_params=dict(change_params or {}),
            registration_datetime=datetime.now(),
        ))
        session.commit()
        return True
    except IntegrityError:
        session.rollback()
        return False
    except Exception:
        session.rollback()
        return False

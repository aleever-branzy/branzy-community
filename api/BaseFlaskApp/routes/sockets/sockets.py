from flask import request, current_app
from flask_socketio import emit, join_room, leave_room, disconnect
from . import socketio
import json
from db_config.config import (
    db,
    ChatDbTable,
    TaskDbTable,
    ActiveSessionDbTable,
    UserChatLinkDbTable,
    UserTaskLinkDbTable,
)

from support_functions import check_user_access_to_project, _parse_int
from datetime import datetime
from .sessions import session_data, _emit_presence_update
from ..api.chat_helpers import ensure_task_chat, get_chat_task_id, user_has_effective_chat_access
from services.presence_store import get_presence_store


def _get_user_from_session():
    session_id = request.sid
    session_info = session_data.get(session_id)
    user = session_info.get("user") if session_info else None
    return session_id, user


def _emit_chat_presence(action, chat_id, user_id, include_self=False):
    """Broadcast "is this user viewing this specific chat right now" deltas to
    everyone else already in chat_<id> (joined via join_chat_room). Separate
    event name from other presence events on purpose.
    """
    if not chat_id or not user_id:
        return

    try:
        socketio.emit(
            "chat_viewer_update",
            {"action": action, "chatId": chat_id, "userId": user_id},
            room=f"chat_{chat_id}",
            include_self=include_self,
        )
    except Exception:
        pass


# -----------------------------------------------------------------------------
# ---- ОБЯЗАТЕЛЬНЫЙ МЕТОД, КОТОРЫЙ ПРОВЕРЯЕТ РАБОТОСПОСОБНОСТЬ СОКЕТА ---------
# -----------------------------------------------------------------------------

@socketio.on("ping_app")
def ping_app(_data=None):
    session_id, user = _get_user_from_session()
    # A transport-level pong is not enough after a sleeping browser resumes:
    # the client must know that this worker still has its authenticated SID.
    if not user:
        disconnect()
        return {
            "status": "error",
            "authenticated": False,
            "code": "session_lost",
        }

    try:
        store = get_presence_store()
        if store is not None:
            # Воскрешение hb (сокет жил, но heartbeat молчал, пока
            # приложение было в фоне) — единственный момент, когда
            # наблюдатель может узнать о возврате в онлайн: дельт на
            # истечение/восстановление TTL больше никто не шлёт.
            if store.touch(user["id"], session_id):
                _emit_presence_update(user["id"], online=True)
            sess = session_data.get(session_id) or {}
            for chat_id in sess.get("open_chats", set()):
                store.chat_viewers_touch(
                    chat_id,
                    session_id,
                    {
                        "userId": user["id"],
                        "userName": user.get("first_name") or user.get("name") or "",
                        "userPic": user.get("user_pic"),
                    },
                )
    except Exception:
        pass

    return {
        "status": "ok",
        "authenticated": True,
        "sid": session_id,
        "ts": datetime.utcnow().isoformat() + "Z",
    }


# -----------------------------------------------------------------------------
# ----------------- PRESENCE: подписка на онлайн-статусы ----------------------
# -----------------------------------------------------------------------------
@socketio.on("presence_subscribe")
def presence_subscribe(data):
    """Подписывает текущий сокет на presence-дельты указанных пользователей и
    сразу возвращает снапшот их онлайн-статуса в ack."""
    _, user = _get_user_from_session()
    if not user:
        return {"status": "error", "message": "unauthorized"}

    raw_ids = (data or {}).get("userIds") or []
    ids = []
    for x in raw_ids:
        v = _parse_int(x)
        if v:
            ids.append(v)

    for uid in ids:
        try:
            join_room(f"presence:{uid}")
        except Exception:
            pass

    online = {}
    try:
        store = get_presence_store()
        if store is not None:
            online = {str(k): v for k, v in store.filter_online(ids).items()}
    except Exception:
        online = {}

    return {"status": "ok", "online": online}


@socketio.on("presence_unsubscribe")
def presence_unsubscribe(data):
    raw_ids = (data or {}).get("userIds") or []
    for x in raw_ids:
        uid = _parse_int(x)
        if uid:
            try:
                leave_room(f"presence:{uid}")
            except Exception:
                pass
    return {"status": "ok"}

# -----------------------------------------------------------------------------
# ----------------- СОБЫТИЯ ДЛЯ ROOM = PROJECT --------------------------------
# -----------------------------------------------------------------------------
@socketio.on("join_project_room")
def join_project_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    project_id = _parse_int((data or {}).get("projectId"))
    if not project_id:
        emit("error", {"message": "projectId required"})
        return {"status": "error", "message": "projectId required"}

    # access check
    has_access = check_user_access_to_project(user_id=user["id"], project_id=project_id)
    if not has_access:
        emit("error", {"message": "forbidden"})
        return {"status": "error", "message": "forbidden"}

    room_name = f"project_{project_id}"

    # --- always join room (idempotent) ---
    try:
        join_room(room_name)
    except Exception:
        return {"status": "error", "message": "join_room failed"}

    # --- ensure DB record exists (but do not block join) ---
    try:
        existing = ActiveSessionDbTable.query.filter(
            ActiveSessionDbTable.user_session_id == session_id,
            ActiveSessionDbTable.target_type == 1,  # project
            ActiveSessionDbTable.target_id == project_id,
        ).first()

        if existing is None:
            active = ActiveSessionDbTable(
                user_session_id=session_id,
                user_id=user["id"],
                user_name=user.get("first_name") or user.get("name") or "",
                user_pic=user.get("user_pic"),
                target_type=1,
                target_id=project_id,
                session_start=datetime.utcnow(),
            )
            db.session.add(active)
            db.session.commit()
    except Exception:
        db.session.rollback()
        # even if db failed, room join is ok

    # --- broadcast active users list update to project room ---
    try:
        socketio.emit(
            "update_list_of_project_active_users",
            {
                "action": "add",
                "user": {
                    "userId": user["id"],
                    "userName": user.get("first_name") or user.get("name") or "",
                    "userPic": user.get("user_pic"),
                    "userSessionId": session_id,
                },
            },
            room=room_name,
            include_self=True,
        )
    except Exception:
        pass

    return {"status": "ok", "projectId": project_id, "room": room_name}


@socketio.on("leave_project_room")
def leave_project_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    project_id = _parse_int((data or {}).get("projectId"))
    if not project_id:
        emit("error", {"message": "projectId required"})
        return {"status": "error", "message": "projectId required"}

    room_name = f"project_{project_id}"

    # leave room (idempotent)
    try:
        leave_room(room_name)
    except Exception:
        pass

    # clean DB
    try:
        ActiveSessionDbTable.query.filter(
            ActiveSessionDbTable.user_session_id == session_id,
            ActiveSessionDbTable.user_id == user["id"],
            ActiveSessionDbTable.target_type == 1,
            ActiveSessionDbTable.target_id == project_id,
        ).delete()
        db.session.commit()
    except Exception:
        db.session.rollback()

    # notify others in project room
    try:
        socketio.emit(
            "update_list_of_project_active_users",
            {"action": "remove", "user": {"userId": user["id"], "userSessionId": session_id}},
            room=room_name,
            include_self=False,
        )
    except Exception:
        pass

    return {"status": "ok", "projectId": project_id}


# -----------------------------------------------------------------------------
# ----------------- СОБЫТИЯ ДЛЯ ROOM = TASK -----------------------------------
# -----------------------------------------------------------------------------

@socketio.on("join_task_room")
def join_task_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    task_id = _parse_int((data or {}).get("taskId"))
    project_id = _parse_int((data or {}).get("projectId"))

    if not task_id or not project_id:
        return {"status": "error", "message": "taskId/projectId required"}

    # validate task belongs to project
    task = TaskDbTable.query.filter(
        TaskDbTable.id == task_id,
        TaskDbTable.project_id == project_id,
        TaskDbTable.deleted.is_(False),
    ).first()
    if task is None:
        return {"status": "error", "message": "Task not found"}

    # access check: участник проекта либо человек, добавленный в задачу
    has_access = check_user_access_to_project(user_id=user["id"], project_id=project_id)
    if not has_access:
        has_access = (
            UserTaskLinkDbTable.query.filter_by(
                task_id=task_id, user_id=user["id"], active=True
            ).first()
            is not None
        )
    if not has_access:
        return {"status": "error", "message": "No access to project"}

    task_room_name = f"task_{task_id}"

    # always join room (idempotent)
    try:
        join_room(task_room_name)
    except Exception:
        return {"status": "error", "message": "join_room failed"}

    print(f"[join_task_room] sid={session_id} user={user['id']} task={task_id}")

    return {
        "status": "ok",
        "taskId": task_id,
        "projectId": project_id,
        "room": task_room_name,
    }


@socketio.on("leave_task_room")
def leave_task_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    task_id = _parse_int((data or {}).get("taskId"))
    if not task_id:
        return {"status": "error", "message": "taskId required"}

    task_room_name = f"task_{task_id}"

    try:
        leave_room(task_room_name)
    except Exception:
        pass

    return {"status": "ok", "taskId": task_id}


@socketio.on("join_chat_room")
def join_chat_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    chat_id = _parse_int((data or {}).get("chatId"))
    task_id = _parse_int((data or {}).get("taskId"))

    chat = None
    if chat_id:
        chat = ChatDbTable.query.filter_by(id=chat_id).first()
    elif task_id:
        chat = ensure_task_chat(task_id)

    if chat is None or chat.deleted:
        return {"status": "error", "message": "Chat not found"}

    if not user_has_effective_chat_access(user_id=user["id"], chat=chat):
        return {"status": "error", "message": "No access to chat"}

    room_name = f"chat_{chat.id}"

    try:
        join_room(room_name)
    except Exception:
        return {"status": "error", "message": "join_room failed"}

    sess = session_data.get(session_id)
    if sess is not None:
        sess.setdefault("open_chats", set()).add(chat.id)

    already_in_redis = False
    active_viewer_ids = []
    try:
        store = get_presence_store()
        if store is not None:
            existing_viewers = store.chat_viewers_get(chat.id)
            already_in_redis = any(
                str(viewer.get("userSessionId")) == str(session_id)
                for viewer in existing_viewers
            )
            # Снэпшот тех, кто уже смотрит этот чат — отдаём его сразу в ack,
            # чтобы клиенту не пришлось ждать первой live-дельты, чтобы узнать
            # текущее состояние (см. chat_viewer_update ниже).
            active_viewer_ids = list({
                int(viewer["userId"])
                for viewer in existing_viewers
                if viewer.get("userId") is not None and viewer.get("userId") != user["id"]
            })
            store.chat_viewer_add(
                chat.id,
                session_id,
                {
                    "userId": user["id"],
                    "userName": user.get("first_name") or user.get("name") or "",
                    "userPic": user.get("user_pic"),
                },
            )
    except Exception:
        pass

    if not already_in_redis:
        _emit_chat_presence("add", chat.id, user["id"])

    return {
        "status": "ok",
        "chatId": chat.id,
        "taskId": get_chat_task_id(chat),
        "projectId": getattr(chat, "project_id", None),
        "activeViewerIds": active_viewer_ids,
        "room": room_name,
        "alreadyInRedis": already_in_redis,
    }


@socketio.on("leave_chat_room")
def leave_chat_room(data):
    session_id, user = _get_user_from_session()

    if not user:
        emit("error", {"message": "unauthorized"})
        disconnect()
        return {"status": "error", "message": "unauthorized"}

    chat_id = _parse_int((data or {}).get("chatId"))
    if not chat_id:
        return {"status": "error", "message": "chatId required"}

    room_name = f"chat_{chat_id}"

    # Затираем запись зрителя в Redis БЕЗУСЛОВНО. Раньше выход из чата зависел от
    # in-memory open_chats: если session_data потеряна (рестарт воркера, не тот
    # воркер без sticky), leave становился no-op и viewer висел до TTL, продолжая
    # подавлять push. Redis — источник правды, поэтому удаляем всегда.
    try:
        store = get_presence_store()
        if store is not None:
            was_viewer = any(
                str(viewer.get("userSessionId")) == str(session_id)
                for viewer in store.chat_viewers_get(chat_id)
            )
            store.chat_viewer_remove(chat_id, session_id)
            if was_viewer:
                _emit_chat_presence("remove", chat_id, user["id"])
    except Exception:
        pass

    try:
        leave_room(room_name)
    except Exception:
        pass

    sess = session_data.get(session_id)
    if sess is not None:
        sess.get("open_chats", set()).discard(chat_id)

    return {"status": "ok", "chatId": chat_id}

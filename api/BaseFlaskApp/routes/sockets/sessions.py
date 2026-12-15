from flask import request
from flask_socketio import emit, leave_room, join_room
from socketio.exceptions import ConnectionRefusedError
from flask_jwt_extended import decode_token
from jwt.exceptions import ExpiredSignatureError, InvalidTokenError
import math
from . import socketio

from kafka import KafkaProducer
from sqlalchemy import or_, and_

from db_config.config import (
    db,
    UserDbTable,
    ActiveSessionDbTable,
    TaskDbTable,
)

from services.presence_store import get_presence_store

# Временные данные по сессиям пользователей
session_data = {}


def _emit_presence_update(user_id, online):
    """Рассылает дельту присутствия подписчикам комнаты presence:<uid>."""
    try:
        socketio.emit(
            "presence_update",
            {"userId": int(user_id), "online": bool(online)},
            room=f"presence:{int(user_id)}",
        )
    except Exception:
        pass

# -----------------------------------------------------------------------------
# Хелперы
# -----------------------------------------------------------------------------
def _decode_access_token_from_auth(auth):
    if not auth or not isinstance(auth, dict):
        raise ConnectionRefusedError("unauthorized")

    encoded_token = auth.get("token")
    if not encoded_token:
        raise ConnectionRefusedError("unauthorized")

    try:
        decoded = decode_token(encoded_token)

        # тип токена — "access" или "refresh"
        token_type = decoded.get("type")
        if token_type != "access":
            # не даём подключаться по refresh / левым токенам
            raise ConnectionRefusedError("unauthorized")

        sub = decoded.get("sub")
        if not sub:
            raise ConnectionRefusedError("unauthorized")
        try:
            return int(sub)
        except (TypeError, ValueError):
            raise ConnectionRefusedError("unauthorized")

    except ExpiredSignatureError:
        # важно оставить именно "token_expired", фронт по нему триггерится
        raise ConnectionRefusedError("token_expired")
    except InvalidTokenError:
        raise ConnectionRefusedError("unauthorized")
    except ConnectionRefusedError:
        # пробрасываем как есть
        raise
    except Exception:
        raise ConnectionRefusedError("unauthorized")


def _cleanup_active_sessions_and_rooms(session_id):
    """
    Удаляем следы сессии пользователя из ActiveSessionDbTable (project)
    и из Redis (chat viewers), рассылаем события в комнаты и выходим из них.
    """
    # 1) chat viewers из Redis
    try:
        store = get_presence_store()
        if store is not None:
            chat_ids = store.chat_viewers_get_chat_ids_for_sid(session_id)
            for chat_id in chat_ids:
                viewers = store.chat_viewers_get(chat_id)
                user_id = None
                for viewer in viewers:
                    if viewer.get("userSessionId") == session_id:
                        user_id = viewer.get("userId")
                        break
                store.chat_viewer_remove(chat_id, session_id)
                if user_id is not None:
                    # Тот же chat_viewer_update, что шлёт join_chat_room/leave_chat_room
                    # в sockets.py (дублируем helper, а не импортируем — sockets.py уже
                    # импортирует session_data отсюда, обратный импорт дал бы цикл).
                    socketio.emit(
                        "chat_viewer_update",
                        {
                            "action": "remove",
                            "chatId": chat_id,
                            "userId": user_id,
                        },
                        room=f"chat_{chat_id}",
                        include_self=False,
                    )
    except Exception:
        pass

    # 3) project sessions из БД. Открытые чаты больше не хранятся в БД.
    active_sessions = ActiveSessionDbTable.query.filter(
        ActiveSessionDbTable.user_session_id == session_id,
        ActiveSessionDbTable.target_type == 1,
    ).all()

    for i in active_sessions:
        if i.target_type == 1:  # project
            room_name = f"project_{i.target_id}"
            emit(
                "update_list_of_project_active_users",
                {
                    "action": "remove",
                    "user": {
                        "userId": i.user_id,
                        "userSessionId": session_id,
                    },
                },
                room=room_name,
                include_self=False,
            )
    for s in active_sessions:
        db.session.delete(s)
    db.session.commit()


# -----------------------------------------------------------------------------
# События Socket.IO
# -----------------------------------------------------------------------------
@socketio.on("connect")
def on_connect(auth):
    session_id = request.sid
    try:
        user_id = _decode_access_token_from_auth(auth)
        current_user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
        if not current_user:
            # СООБЩЕНИЕ ДОЛЖНО БЫТЬ СТРОКОЙ (для совместимости разных версий клиентов)
            raise ConnectionRefusedError("unauthorized")

        session_data[session_id] = {
            "user": {
                "id": current_user.id,
                "email": current_user.email,
                "first_name": current_user.first_name,
                "user_pic": current_user.user_pic,
            }
        }
        print(f"[socket] User {user_id} connected (sid={session_id})")

        # Персональная комната пользователя для таргетированных событий (уведомления и т.п.)
        try:
            join_room(f"user_{user_id}")
        except Exception:
            pass

        # Presence: регистрируем вкладку; если стал online — рассылаем дельту
        try:
            store = get_presence_store()
            if store is not None and store.connect(user_id, session_id):
                _emit_presence_update(user_id, online=True)
        except Exception:
            pass


    except ConnectionRefusedError:
        # ВАЖНО: НЕ ПЕРЕЗАТИРАЕМ ПРИЧИНУ, А ПРОБРАСЫВАЕМ ДАЛЬШЕ
        raise
    except Exception:
        # Любая иная ошибка
        raise ConnectionRefusedError("unauthorized")

@socketio.on("disconnect")
def on_disconnect():
    session_id = request.sid

    # Достаём user_id ДО очистки session_data — нужен для presence-дельты
    sess = session_data.get(session_id)
    user_id = sess["user"]["id"] if sess and sess.get("user") else None

    # Чистим активные сессии и комнаты
    _cleanup_active_sessions_and_rooms(session_id)

    # Presence: снимаем вкладку; если ушла последняя — рассылаем offline-дельту
    if user_id is not None:
        try:
            store = get_presence_store()
            if store is not None and store.disconnect(user_id, session_id):
                _emit_presence_update(user_id, online=False)
        except Exception:
            pass

    # Удаляем временные данные по сессии
    session_data.pop(session_id, None)

    print(f"[socket] Client disconnected (sid={session_id})")

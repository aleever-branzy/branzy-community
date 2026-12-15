import os
"""Сообщает приложению, что реакция на ввод готова: событие в комнату пользователя."""

import logging

from flask_socketio import SocketIO

log = logging.getLogger("voice_agent")

# Те же настройки, что в MessageNotificationKafka/socket_emitter.py: общая очередь Redis,
# так emit() работает из отдельного процесса без Flask-приложения.
socketio = SocketIO(message_queue=os.environ.get("SOCKETIO_REDIS_URL", "redis://127.0.0.1:6379/0"), async_mode="threading")


def announce(row):
    """Событие voice_input_changed; сбой сокета не должен ронять разбор."""
    try:
        socketio.emit("voice_input_changed", {"id": int(row.id), "status": row.status}, room=f"user_{int(row.user_id)}")
    except Exception:
        log.exception("voice input %s: socket emit failed", getattr(row, "id", None))

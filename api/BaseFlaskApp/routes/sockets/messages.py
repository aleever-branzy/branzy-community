from flask import request
from flask_socketio import emit

from . import socketio
from .sessions import session_data


@socketio.on("typing_message")
def typing_message(data):
    session_id = request.sid
    session = session_data.get(session_id) or {}
    session_user = session.get("user")
    if not session_user:
        return

    try:
        chat_id = int(data.get("chatId") or 0)
    except Exception:
        chat_id = 0

    if chat_id:
        room_name = "chat_" + str(chat_id)
    else:
        try:
            task_id = int(data["taskId"])
        except Exception:
            return
        room_name = "task_" + str(task_id)
    emit("typing_message", data, room=room_name, include_self=False)

from flask_socketio import SocketIO
from functools import wraps


class AccountSocketIO(SocketIO):
    def on(self, message, namespace=None):
        register = super().on(message, namespace=namespace)

        def decorate(handler):
            @wraps(handler)
            def guarded(*args, **kwargs):
                if message not in {"connect", "disconnect"}:
                    from flask import request
                    from flask_socketio import disconnect, emit
                    from db_config.config import UserDbTable
                    from .sessions import session_data
                    user = session_data.get(request.sid, {}).get("user", {})
                    user_id = user.get("id")
                    if not user_id:
                        emit("socket_session_lost", {"code": "session_lost"})
                        disconnect()
                        return {"status": "error", "code": "session_lost"}
                    exists = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
                    if not exists:
                        emit("account_deleted", {"userId": user_id})
                        disconnect()
                        return {"error": "account_deleted"}
                return handler(*args, **kwargs)
            return register(guarded)
        return decorate

# -----------------------------------------------------------------------------
# Socket.IO сервер
#   - Redis как message queue (для масштабирования/нескольких воркеров)
#   - Пинги (heartbeat) согласованы с клиентом (pingInterval=25, pingTimeout=60)
#   - CORS открыт, при необходимости сузьте список доменов
# -----------------------------------------------------------------------------
socketio = AccountSocketIO()

from . import sockets, description, sessions, messages

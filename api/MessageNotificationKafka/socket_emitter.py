import os
from flask_socketio import SocketIO

# Emitter connects to the shared Redis message queue so emit() works
# from this standalone process without a running Flask app.
# Keep this process on the standard threading backend: eventlet conflicts
# with the HTTP/2 stack used by the APNs sender in the same process.
socketio = SocketIO(
    message_queue=os.environ.get("SOCKETIO_REDIS_URL", "redis://127.0.0.1:6379/0"),
    async_mode="threading",
)

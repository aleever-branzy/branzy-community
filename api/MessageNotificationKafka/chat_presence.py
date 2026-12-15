"""Read-only access to the shared Redis chat-viewer state."""

import json
import os
import threading
import time

try:
    import redis
except Exception:  # pragma: no cover - optional dependency in runtime
    redis = None


DEFAULT_URL = "redis://127.0.0.1:6379/3"
CHAT_VIEWER_TTL = 15
_CLIENT = None
_LOCK = threading.Lock()


def _client():
    global _CLIENT
    if _CLIENT is not None:
        return _CLIENT
    with _LOCK:
        if _CLIENT is not None:
            return _CLIENT
        if redis is None:
            return None
        try:
            _CLIENT = redis.Redis.from_url(
                (os.environ.get("PRESENCE_REDIS_URL") or DEFAULT_URL).strip(),
                decode_responses=True,
                socket_connect_timeout=0.4,
                socket_timeout=0.4,
                retry_on_timeout=True,
            )
        except Exception:
            _CLIENT = None
        return _CLIENT


def get_open_chat_user_ids(chat_id) -> set[int]:
    """Return users with an active socket in chat_viewers:<chat_id>.

    Redis is deliberately fail-open here: if presence is unavailable, the
    notification service must continue sending mail/push notifications.
    """
    try:
        safe_chat_id = int(chat_id)
        if safe_chat_id <= 0:
            return set()
        client = _client()
        if client is None:
            return set()

        result = set()
        now = int(time.time())
        for raw in client.hgetall(f"chat_viewers:{safe_chat_id}").values():
            try:
                viewer = json.loads(raw)
                last_seen_at = int(viewer.get("lastSeenAt") or 0)
                if last_seen_at and now - last_seen_at > CHAT_VIEWER_TTL:
                    continue
                user_id = viewer.get("userId")
                if user_id is not None:
                    result.add(int(user_id))
            except Exception:
                pass
        return result
    except Exception:
        return set()


def get_user_socket_ids(user_ids) -> list[str]:
    """Sid активных сессий пользователей (presence:sids:<uid>); fail-open."""
    sids = []
    try:
        client = _client()
        if client is None:
            return sids
        for uid in user_ids or ():
            sids.extend(client.smembers(f"presence:sids:{int(uid)}") or [])
    except Exception:
        return []
    return sids

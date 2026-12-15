from __future__ import annotations

import os
import time
import threading

try:
    import redis
except Exception:  # pragma: no cover - optional dependency in runtime
    redis = None


# Heartbeat TTL: клиент шлёт ping_app каждые 5с, держим запас в 7 пропусков.
HB_TTL = 35
# Last-seen храним отдельно, чтобы показывать "был в сети N назад" у оффлайн-юзеров.
LAST_SEEN_TTL = 60 * 60 * 24 * 30  # 30 дней

DEFAULT_URL = "redis://127.0.0.1:6379/3"



# TTL для просмотрщиков задачи — чуть больше HB_TTL, чтобы кратковременный разрыв
# heartbeat не убивал запись раньше disconnect.
# Окно «пользователь смотрит чат»: держим коротким (heartbeat ходит каждые 5с,
# так что живой зритель успевает обновиться 3 раза), чтобы после выхода/сворачивания
# push переставал подавляться почти сразу, а не спустя минуту.
CHAT_VIEWER_TTL = 15


class PresenceStore:
    """Эфемерное присутствие пользователей на Redis.

    Модель ключей (db3):
      presence:hb:<uid>         string(ts)  EX 35   -- online ⟺ ключ жив
      presence:sids:<uid>       set(sid)    EX 35   -- graceful disconnect
      presence:last:<uid>       string(ts)  EX 30d  -- last seen
      chat_viewers:<cid>        hash { sid → json }  EX 60  -- кто открыл чат

    Все методы fail-soft: при недоступном Redis возвращают нейтральное значение,
    а не бросают исключение (presence не должен ронять коннект/сообщения).
    """

    def __init__(self, redis_url: str, prefix: str = "presence"):
        if redis is None:
            raise RuntimeError("redis package is not installed")
        self._p = str(prefix or "presence").strip(":")
        self._c = redis.Redis.from_url(
            redis_url,
            decode_responses=True,
            socket_connect_timeout=0.4,
            socket_timeout=0.4,
            retry_on_timeout=True,
        )

    def _hb(self, uid):
        return f"{self._p}:hb:{uid}"

    def _sids(self, uid):
        return f"{self._p}:sids:{uid}"

    def _last(self, uid):
        return f"{self._p}:last:{uid}"

    def user_session_ids(self, uid):
        try:
            return self._c.smembers(self._sids(uid))
        except Exception:
            return set()

    def connect(self, uid, sid) -> bool:
        """Регистрирует вкладку. Возвращает True, если пользователь стал online
        (была первая активная вкладка) — повод эмитнуть online-дельту."""
        try:
            was_online = bool(self._c.exists(self._hb(uid)))
            pipe = self._c.pipeline()
            pipe.sadd(self._sids(uid), sid)
            pipe.expire(self._sids(uid), HB_TTL)
            pipe.set(self._hb(uid), int(time.time()), ex=HB_TTL)
            pipe.execute()
            return not was_online
        except Exception:
            return False

    def touch(self, uid, sid=None) -> bool:
        """Продлевает TTL присутствия на heartbeat.

        Возвращает True, если присутствие воскресло (hb-ключ успел протухнуть) —
        повод эмитнуть online-дельту. Наблюдатель живёт на снапшоте
        presence_subscribe плюс дельтах connect/disconnect, поэтому без этого
        возврат пользователя в фокус при живом сокете для него не виден вовсе:
        точка остаётся серой до собственного ремаунта экрана.

        sid возвращается в set сессий: пополнял его раньше только connect, а
        expire на протухшем ключе — no-op. Из-за этого набор сессий, истёкший
        пока ВСЕ вкладки были в фоне, уже не восстанавливался, и disconnect
        любой из них видел scard == 0 и гасил пользователя, у которого другая
        сессия в этот момент была в фокусе.
        """
        try:
            pipe = self._c.pipeline()
            pipe.exists(self._hb(uid))
            if sid:
                pipe.sadd(self._sids(uid), sid)
            pipe.set(self._hb(uid), int(time.time()), ex=HB_TTL)
            pipe.expire(self._sids(uid), HB_TTL)
            existed = pipe.execute()[0]
            return not existed
        except Exception:
            return False

    def disconnect(self, uid, sid) -> bool:
        """Снимает вкладку. Возвращает True, если это была последняя вкладка
        (пользователь ушёл в offline) — повод эмитнуть offline-дельту."""
        try:
            pipe = self._c.pipeline()
            pipe.srem(self._sids(uid), sid)
            pipe.scard(self._sids(uid))
            _, remaining = pipe.execute()
            if int(remaining or 0) <= 0:
                now = int(time.time())
                pipe = self._c.pipeline()
                pipe.delete(self._hb(uid), self._sids(uid))
                pipe.set(self._last(uid), now, ex=LAST_SEEN_TTL)
                pipe.execute()
                return True
            return False
        except Exception:
            return False

    def filter_online(self, uids) -> dict:
        """uid -> bool. Источник истины — наличие hb-ключа."""
        uids = [int(u) for u in uids if u is not None]
        if not uids:
            return {}
        try:
            vals = self._c.mget([self._hb(u) for u in uids])
            return {u: (v is not None) for u, v in zip(uids, vals)}
        except Exception:
            return {u: False for u in uids}

    def last_seen(self, uids) -> dict:
        """uid -> unix-ts(int) | None для оффлайн-юзеров."""
        uids = [int(u) for u in uids if u is not None]
        if not uids:
            return {}
        try:
            vals = self._c.mget([self._last(u) for u in uids])
            out = {}
            for u, v in zip(uids, vals):
                out[u] = int(v) if v is not None else None
            return out
        except Exception:
            return {u: None for u in uids}

    # ------------------------------------------------------------------
    # Chat viewers
    # ------------------------------------------------------------------

    def _cv(self, chat_id):
        return f"chat_viewers:{int(chat_id)}"

    def chat_viewer_add(self, chat_id, sid, user: dict) -> None:
        """Регистрирует просмотр чата для сессии sid."""
        import json as _json
        try:
            key = self._cv(chat_id)
            payload = dict(user or {})
            payload["lastSeenAt"] = int(time.time())
            self._c.hset(key, sid, _json.dumps(payload))
            self._c.expire(key, CHAT_VIEWER_TTL)
        except Exception:
            pass

    def chat_viewer_remove(self, chat_id, sid) -> None:
        """Снимает просмотр чата для сессии sid."""
        try:
            self._c.hdel(self._cv(chat_id), sid)
        except Exception:
            pass

    def chat_viewers_get(self, chat_id) -> list:
        """Возвращает список dict {userId, userName, userPic, userSessionId}."""
        import json as _json
        try:
            raw = self._c.hgetall(self._cv(chat_id))
            result = []
            seen_users = set()
            now = int(time.time())
            for sid, val in raw.items():
                try:
                    u = _json.loads(val)
                    last_seen_at = int(u.get("lastSeenAt") or 0)
                    if last_seen_at and now - last_seen_at > CHAT_VIEWER_TTL:
                        self._c.hdel(self._cv(chat_id), sid)
                        continue
                    uid = u.get("userId")
                    if uid not in seen_users:
                        seen_users.add(uid)
                        u["userSessionId"] = sid
                        result.append(u)
                except Exception:
                    pass
            return result
        except Exception:
            return []

    def chat_viewers_touch(self, chat_id, sid=None, user: dict | None = None) -> None:
        """Обновляет viewer и продлевает TTL хэша (вызывается из ping_app)."""
        import json as _json
        try:
            key = self._cv(chat_id)
            if sid and user:
                payload = dict(user)
                payload["lastSeenAt"] = int(time.time())
                self._c.hset(key, sid, _json.dumps(payload))
            self._c.expire(key, CHAT_VIEWER_TTL)
        except Exception:
            pass

    def chat_viewers_get_chat_ids_for_sid(self, sid) -> list:
        """Возвращает chat_id-ы, где sid зарегистрирован при disconnect."""
        try:
            keys = self._c.keys("chat_viewers:*")
            result = []
            pipe = self._c.pipeline()
            for key in keys:
                pipe.hexists(key, sid)
            exists = pipe.execute()
            for key, exists_for_sid in zip(keys, exists):
                if exists_for_sid:
                    try:
                        result.append(int(key.split(":", 1)[1]))
                    except Exception:
                        pass
            return result
        except Exception:
            return []


# ---------------------------------------------------------------------------
# Ленивый процессный синглтон (доступен из сокет-хендлеров без app-контекста).
# ---------------------------------------------------------------------------
_STORE: PresenceStore | None = None
_LOCK = threading.Lock()


def get_presence_store() -> PresenceStore | None:
    global _STORE
    if _STORE is not None:
        return _STORE
    with _LOCK:
        if _STORE is not None:
            return _STORE
        url = (os.environ.get("PRESENCE_REDIS_URL") or DEFAULT_URL).strip()
        try:
            _STORE = PresenceStore(redis_url=url)
        except Exception:
            _STORE = None
        return _STORE

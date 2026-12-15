from __future__ import annotations

from dataclasses import dataclass

try:
    import redis
except Exception:  # pragma: no cover - optional dependency in runtime
    redis = None


class RateLimitStoreError(RuntimeError):
    pass


@dataclass(frozen=True)
class ConsumeResult:
    count: int
    limit: int
    ttl_seconds: int
    blocked: bool


class RedisRateLimitStore:
    """
    Atomic fixed-window limiter based on Redis INCRBY + EXPIRE.
    """

    _CONSUME_SCRIPT = """
        local current = redis.call("INCRBY", KEYS[1], ARGV[1])
        if current == tonumber(ARGV[1]) then
        redis.call("EXPIRE", KEYS[1], ARGV[2])
        end
        local ttl = redis.call("TTL", KEYS[1])
        return {current, ttl}
    """

    def __init__(self, redis_url: str, prefix: str = "rl:v1"):
        if redis is None:
            raise RateLimitStoreError("redis package is not installed")
        if not redis_url:
            raise RateLimitStoreError("RATE_LIMIT_REDIS_URL is empty")

        self._prefix = str(prefix or "rl:v1").strip(":")
        self._client = redis.Redis.from_url(
            redis_url,
            decode_responses=True,
            socket_connect_timeout=0.4,
            socket_timeout=0.4,
            retry_on_timeout=True,
        )
        self._consume_script = self._client.register_script(self._CONSUME_SCRIPT)

    def _full_key(self, key: str) -> str:
        return f"{self._prefix}:{key}"

    def consume(self, key: str, *, limit: int, window_seconds: int, amount: int = 1) -> ConsumeResult:
        if limit <= 0:
            raise ValueError("limit must be > 0")
        if window_seconds <= 0:
            raise ValueError("window_seconds must be > 0")
        if amount <= 0:
            raise ValueError("amount must be > 0")

        redis_key = self._full_key(key)
        try:
            raw = self._consume_script(keys=[redis_key], args=[amount, window_seconds])
            current = int(raw[0])
            ttl = int(raw[1]) if len(raw) > 1 else window_seconds
        except Exception as exc:  # pragma: no cover - depends on redis runtime
            raise RateLimitStoreError(f"Redis consume failed for key={redis_key}") from exc

        if ttl < 0:
            ttl = int(window_seconds)

        return ConsumeResult(
            count=current,
            limit=limit,
            ttl_seconds=ttl,
            blocked=current > limit,
        )

    def delete(self, key: str) -> None:
        redis_key = self._full_key(key)
        try:
            self._client.delete(redis_key)
        except Exception as exc:  # pragma: no cover - depends on redis runtime
            raise RateLimitStoreError(f"Redis delete failed for key={redis_key}") from exc

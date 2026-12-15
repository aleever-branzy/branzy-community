from __future__ import annotations

from dataclasses import dataclass
from functools import wraps
from hashlib import sha256
import hmac
from threading import Lock
from typing import Callable

from flask import current_app, jsonify, make_response, request

from .logger import log
from services.rate_limit_store import RedisRateLimitStore, RateLimitStoreError

try:
    from flask_jwt_extended import current_user as api_current_user
except Exception:  # pragma: no cover - fallback for non-jwt contexts
    api_current_user = None


@dataclass(frozen=True)
class RateLimitContext:
    scope: str
    client_ip: str
    request_json: dict


@dataclass(frozen=True)
class RateLimitRule:
    name: str
    limit: int
    window_seconds: int
    key_builder: Callable[[RateLimitContext], str | None]


_STORE_LOCK = Lock()
_STORE: RedisRateLimitStore | None = None
_STORE_CONFIG_KEY: tuple[str, str] | None = None


def _parse_enabled(value, default: bool) -> bool:
    if value is None:
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _normalize_email(value: str | None) -> str:
    return str(value or "").strip().lower()


def _normalize_string(value: str | None, *, max_len: int = 256) -> str:
    return str(value or "").strip()[:max_len]


def _current_user_id() -> int | None:
    if api_current_user is None:
        return None
    try:
        value = getattr(api_current_user, "id", None)
    except Exception:
        return None
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _secret() -> str:
    cfg_secret = str(current_app.config.get("RATE_LIMIT_KEY_SECRET") or "").strip()
    if cfg_secret:
        return cfg_secret
    app_secret = str(current_app.config.get("SECRET_KEY") or "").strip()
    return app_secret or "branzy-rate-limit"


def _digest(value: str) -> str:
    encoded = value.encode("utf-8")
    key = _secret().encode("utf-8")
    return hmac.new(key, encoded, sha256).hexdigest()[:24]


def _client_ip() -> str:
    # request.remote_addr уже учитывает ProxyFix в app.wsgi_app.
    ip = str(request.remote_addr or "").strip()
    return ip or "0.0.0.0"


def _request_json() -> dict:
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else {}


def _build_key(
    *,
    scope: str,
    phase: str,
    rule_name: str,
    identifier: str,
    window_seconds: int,
) -> str:
    return f"{scope}:{phase}:{rule_name}:{identifier}:w{window_seconds}"


def _too_many_response(retry_after_seconds: int):
    response = make_response(
        jsonify(
            {
                "error": "rate_limited",
                "message": "Too many requests. Please retry later.",
            }
        ),
        429,
    )
    response.headers["Retry-After"] = str(max(1, int(retry_after_seconds or 1)))
    return response


def _get_store() -> RedisRateLimitStore:
    global _STORE
    global _STORE_CONFIG_KEY

    redis_url = str(current_app.config.get("RATE_LIMIT_REDIS_URL") or "").strip()
    prefix = str(current_app.config.get("RATE_LIMIT_PREFIX") or "rl:v1").strip()
    current_key = (redis_url, prefix)

    with _STORE_LOCK:
        if _STORE is not None and _STORE_CONFIG_KEY == current_key:
            return _STORE
        _STORE = RedisRateLimitStore(redis_url=redis_url, prefix=prefix)
        _STORE_CONFIG_KEY = current_key
        return _STORE


def _consume_rules(
    *,
    scope: str,
    phase: str,
    ctx: RateLimitContext,
    rules: list[RateLimitRule],
) -> tuple[bool, int]:
    if not rules:
        return False, 0

    store = _get_store()
    blocked = False
    retry_after = 0

    for rule in rules:
        if rule.limit <= 0 or rule.window_seconds <= 0:
            continue
        identifier = rule.key_builder(ctx)
        if not identifier:
            continue
        redis_key = _build_key(
            scope=scope,
            phase=phase,
            rule_name=rule.name,
            identifier=identifier,
            window_seconds=rule.window_seconds,
        )
        result = store.consume(
            redis_key,
            limit=rule.limit,
            window_seconds=rule.window_seconds,
            amount=1,
        )
        if result.blocked:
            blocked = True
            retry_after = max(retry_after, int(result.ttl_seconds or 1))

    return blocked, retry_after


def _reset_rules(
    *,
    scope: str,
    phase: str,
    ctx: RateLimitContext,
    rules: list[RateLimitRule],
) -> None:
    if not rules:
        return
    store = _get_store()
    for rule in rules:
        identifier = rule.key_builder(ctx)
        if not identifier:
            continue
        redis_key = _build_key(
            scope=scope,
            phase=phase,
            rule_name=rule.name,
            identifier=identifier,
            window_seconds=rule.window_seconds,
        )
        store.delete(redis_key)


def rate_limited(
    *,
    scope: str,
    request_rules: list[RateLimitRule] | None = None,
    failure_rules: list[RateLimitRule] | None = None,
    success_reset_rules: list[RateLimitRule] | None = None,
    is_failure_response: Callable[[object], bool] | None = None,
):
    request_rules = list(request_rules or [])
    failure_rules = list(failure_rules or [])
    success_reset_rules = list(success_reset_rules or [])

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            enabled = _parse_enabled(current_app.config.get("RATE_LIMIT_ENABLED"), True)
            if not enabled:
                return fn(*args, **kwargs)

            fail_open = _parse_enabled(current_app.config.get("RATE_LIMIT_FAIL_OPEN"), True)
            ctx = RateLimitContext(
                scope=scope,
                client_ip=_client_ip(),
                request_json=_request_json(),
            )

            try:
                blocked, retry_after = _consume_rules(
                    scope=scope,
                    phase="req",
                    ctx=ctx,
                    rules=request_rules,
                )
                if blocked:
                    log.warning(
                        "Rate limit blocked request: scope=%s phase=req ip=%s path=%s",
                        scope,
                        ctx.client_ip,
                        request.path,
                    )
                    return _too_many_response(retry_after)
            except RateLimitStoreError:
                if fail_open:
                    log.exception(
                        "Rate limit store unavailable (fail-open): scope=%s path=%s",
                        scope,
                        request.path,
                    )
                else:
                    return _too_many_response(60)

            result = fn(*args, **kwargs)
            response = make_response(result)

            failure_checker = is_failure_response or (lambda resp: getattr(resp, "status_code", 500) >= 400)
            failed = bool(failure_checker(response))

            try:
                if failed and failure_rules:
                    blocked, retry_after = _consume_rules(
                        scope=scope,
                        phase="fail",
                        ctx=ctx,
                        rules=failure_rules,
                    )
                    if blocked:
                        log.warning(
                            "Rate limit blocked failure flow: scope=%s phase=fail ip=%s path=%s",
                            scope,
                            ctx.client_ip,
                            request.path,
                        )
                        return _too_many_response(retry_after)
                elif (not failed) and success_reset_rules:
                    _reset_rules(
                        scope=scope,
                        phase="fail",
                        ctx=ctx,
                        rules=success_reset_rules,
                    )
            except RateLimitStoreError:
                if fail_open:
                    log.exception(
                        "Rate limit store unavailable post-call (fail-open): scope=%s path=%s",
                        scope,
                        request.path,
                    )
                else:
                    return _too_many_response(60)

            return response

        return wrapper

    return decorator


def key_by_ip() -> Callable[[RateLimitContext], str]:
    return lambda ctx: f"ip:{_digest(ctx.client_ip)}"


def key_by_json_email(field_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        email = _normalize_email(ctx.request_json.get(field_name))
        if not email:
            return None
        return f"email:{_digest(email)}"

    return _builder


def key_by_ip_and_json_email(field_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        email = _normalize_email(ctx.request_json.get(field_name))
        if not email:
            return None
        return f"ip_email:{_digest(ctx.client_ip)}:{_digest(email)}"

    return _builder


def key_by_json_string(field_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        value = _normalize_string(ctx.request_json.get(field_name))
        if not value:
            return None
        return f"value:{_digest(value)}"

    return _builder


def key_by_ip_and_json_string(field_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        value = _normalize_string(ctx.request_json.get(field_name))
        if not value:
            return None
        return f"ip_value:{_digest(ctx.client_ip)}:{_digest(value)}"

    return _builder


def key_by_view_arg_string(arg_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(_ctx: RateLimitContext) -> str | None:
        value = _normalize_string(request.view_args.get(arg_name) if isinstance(request.view_args, dict) else None)
        if not value:
            return None
        return f"value:{_digest(value)}"

    return _builder


def key_by_jwt_user_and_json_email(field_name: str) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        user_id = _current_user_id()
        email = _normalize_email(ctx.request_json.get(field_name))
        if user_id is None or not email:
            return None
        return f"user_email:u{user_id}:{_digest(email)}"

    return _builder


def key_by_jwt_user_project_and_email(
    *,
    project_field: str,
    email_field: str,
) -> Callable[[RateLimitContext], str | None]:
    def _builder(ctx: RateLimitContext) -> str | None:
        user_id = _current_user_id()
        email = _normalize_email(ctx.request_json.get(email_field))
        project_raw = ctx.request_json.get(project_field)
        try:
            project_id = int(project_raw)
        except (TypeError, ValueError):
            return None
        if user_id is None or not email:
            return None
        return f"user_project_email:u{user_id}:p{project_id}:{_digest(email)}"

    return _builder

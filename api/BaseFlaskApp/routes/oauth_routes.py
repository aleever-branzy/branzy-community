"""OAuth 2.1 endpoints used by remote MCP clients.

This module is a thin OAuth facade over Branzy's existing local account and
JWT authentication. The OAuth access token is a normal Branzy access JWT, so
existing ``@jwt_required()`` routes do not need to know whether the token came
from the web/mobile login flow or from MCP.

The first version supports public clients with PKCE (the flow used by Codex):

* dynamic client registration;
* authorization code grant;
* refresh token grant using the existing Branzy refresh JWT.

Authorization codes and registered clients are kept in Redis. We must not keep
either in process memory because production runs more than one worker.
"""

from __future__ import annotations

import base64
import hashlib
import html
import hmac
import json
import os
import secrets
from datetime import datetime, timezone
from threading import Lock
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from flask import Blueprint, current_app, jsonify, make_response, redirect, request
from flask_jwt_extended import create_access_token, get_jwt, jwt_required
from flask_jwt_extended import current_user as jwt_current_user
from werkzeug.security import check_password_hash

from db_config.config import UserDbTable
from routes.rate_limit import RateLimitRule, key_by_ip, rate_limited

try:
    import redis
except Exception:  # pragma: no cover - dependency is present in production
    redis = None


oauth = Blueprint("oauth", __name__)

_REDIS_LOCK = Lock()
_REDIS_CLIENT = None
_REDIS_CONFIG_KEY = None
_GETDEL_SCRIPT = """
local value = redis.call('GET', KEYS[1])
if value then
    redis.call('DEL', KEYS[1])
end
return value
"""

_REGISTER_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=600, key_builder=key_by_ip()),
]
_LOGIN_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=600, key_builder=key_by_ip()),
]


class OAuthStorageError(RuntimeError):
    """Redis is unavailable and an OAuth state transition cannot be safe."""


def _env_int(name: str, default: int, *, minimum: int = 1) -> int:
    try:
        value = int(os.environ.get(name, default))
    except (TypeError, ValueError):
        return default
    return value if value >= minimum else default


def _oauth_issuer() -> str:
    configured = (
        current_app.config.get("MCP_OAUTH_ISSUER")
        or current_app.config.get("PUBLIC_HOST")
        or current_app.config.get("HOST")
        or "https://branzy.app"
    )
    return str(configured).rstrip("/")


def _oauth_resource() -> str:
    configured = current_app.config.get("MCP_OAUTH_RESOURCE")
    return str(configured or _oauth_issuer()).rstrip("/")


def _redis():
    global _REDIS_CLIENT
    global _REDIS_CONFIG_KEY

    if redis is None:
        raise OAuthStorageError("redis package is not installed")

    redis_url = str(current_app.config.get("RATE_LIMIT_REDIS_URL") or "").strip()
    prefix = str(current_app.config.get("MCP_OAUTH_REDIS_PREFIX") or "oauth:v1").strip(":")
    config_key = (redis_url, prefix)

    with _REDIS_LOCK:
        if _REDIS_CLIENT is None or _REDIS_CONFIG_KEY != config_key:
            if not redis_url:
                raise OAuthStorageError("RATE_LIMIT_REDIS_URL is empty")
            _REDIS_CLIENT = redis.Redis.from_url(
                redis_url,
                decode_responses=True,
                socket_connect_timeout=0.5,
                socket_timeout=0.5,
                retry_on_timeout=True,
            )
            _REDIS_CONFIG_KEY = config_key
        return _REDIS_CLIENT, prefix


def _store_json(key: str, payload: dict, ttl_seconds: int) -> None:
    client, prefix = _redis()
    try:
        client.set(
            f"{prefix}:{key}",
            json.dumps(payload, separators=(",", ":")),
            ex=ttl_seconds,
        )
    except Exception as exc:  # pragma: no cover - depends on Redis runtime
        raise OAuthStorageError("OAuth state storage failed") from exc


def _get_json(key: str) -> dict | None:
    client, prefix = _redis()
    try:
        raw = client.get(f"{prefix}:{key}")
    except Exception as exc:  # pragma: no cover - depends on Redis runtime
        raise OAuthStorageError("OAuth state storage failed") from exc
    if not raw:
        return None
    try:
        value = json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise OAuthStorageError("OAuth state is corrupted") from exc
    return value if isinstance(value, dict) else None


def _consume_json(key: str) -> dict | None:
    client, prefix = _redis()
    try:
        raw = client.eval(_GETDEL_SCRIPT, 1, f"{prefix}:{key}")
    except Exception as exc:  # pragma: no cover - depends on Redis runtime
        raise OAuthStorageError("OAuth state storage failed") from exc
    if not raw:
        return None
    try:
        value = json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise OAuthStorageError("OAuth state is corrupted") from exc
    return value if isinstance(value, dict) else None


def _error(message: str, status: int = 400):
    return make_response(jsonify({"error": message}), status)


def _oauth_error_redirect(redirect_uri: str, error: str, *, state: str | None = None):
    parsed = urlparse(redirect_uri)
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query["error"] = error
    if state:
        query["state"] = state
    target = urlunparse(parsed._replace(query=urlencode(query)))
    return redirect(target)


def _valid_redirect_uri(value: str) -> bool:
    parsed = urlparse(str(value or ""))
    if parsed.fragment or not parsed.scheme or not parsed.netloc:
        return False
    if parsed.scheme == "https":
        return True
    return parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}


# Десктопное приложение Branzy — предзарегистрированный публичный клиент (PKCE, без
# секрета). Вход выполняется на сайте обычным способом (почта, Google), а сюда
# приложение возвращается кодом на loopback-порт (RFC 8252 §7.3, порт любой).
DESKTOP_CLIENT_ID = "branzy-desktop"
_DESKTOP_CLIENT = {
    "client_id": DESKTOP_CLIENT_ID,
    "client_name": "Branzy Desktop",
    "redirect_uris": [],
    "grant_types": ["authorization_code", "refresh_token"],
    "response_types": ["code"],
    "token_endpoint_auth_method": "none",
}


def _is_desktop_client(client_id: str) -> bool:
    return str(client_id or "") == DESKTOP_CLIENT_ID


def _desktop_redirect_allowed(value: str) -> bool:
    try:
        parsed = urlparse(str(value or ""))
        port = parsed.port
    except ValueError:
        return False
    return (
        parsed.scheme == "http"
        and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
        and parsed.path == "/callback"
        and not parsed.fragment
        and not parsed.query
        and port is not None
    )


def _redirect_uri_allowed(client: dict, redirect_uri: str) -> bool:
    if _is_desktop_client(client.get("client_id")):
        return _desktop_redirect_allowed(redirect_uri)
    return redirect_uri in (client.get("redirect_uris") or [])


def _redirect_with(redirect_uri: str, **params) -> str:
    parsed = urlparse(redirect_uri)
    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    query.update({key: value for key, value in params.items() if value})
    return urlunparse(parsed._replace(query=urlencode(query)))


def _client_key(client_id: str) -> str:
    return f"client:{client_id}"


def _refresh_key(refresh_token: str) -> str:
    digest = hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()
    return f"refresh:{digest}"


def _get_client(client_id: str) -> dict | None:
    if _is_desktop_client(client_id):
        return dict(_DESKTOP_CLIENT)
    return _get_json(_client_key(client_id))


def _requested_scope(raw_scope: str | None) -> str | None:
    values = [item for item in str(raw_scope or "branzy").split() if item]
    supported = {"branzy"}
    return " ".join(values) if values and set(values).issubset(supported) else None


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _public_client_registration(payload: dict) -> tuple[dict | None, str | None]:
    redirect_uris = payload.get("redirect_uris")
    if not isinstance(redirect_uris, list) or not redirect_uris:
        return None, "invalid_redirect_uri"
    normalized_redirects = [str(item).strip() for item in redirect_uris]
    if any(not _valid_redirect_uri(item) for item in normalized_redirects):
        return None, "invalid_redirect_uri"

    # RFC 7591: сервер вправе зарегистрировать клиента с поддерживаемым подмножеством
    # запрошенных метаданных и вернуть фактические значения. Клиент у нас всегда
    # публичный (PKCE, без секрета), поэтому способ аутентификации не обсуждается.
    supported_grants = ["authorization_code", "refresh_token"]
    requested_grants = payload.get("grant_types") or supported_grants
    requested_responses = payload.get("response_types") or ["code"]
    if not isinstance(requested_grants, list) or not isinstance(requested_responses, list):
        return None, "invalid_client_metadata"
    if "authorization_code" not in requested_grants or "code" not in requested_responses:
        return None, "invalid_client_metadata"
    grant_types = [item for item in supported_grants if item in requested_grants]
    response_types = ["code"]

    client_id = secrets.token_urlsafe(32)
    client = {
        "client_id": client_id,
        "client_name": str(payload.get("client_name") or "MCP client")[:100],
        "redirect_uris": normalized_redirects,
        "grant_types": grant_types,
        "response_types": response_types,
        "token_endpoint_auth_method": "none",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    return client, None


def _agent_display_name(client_id: str, default: str = "Агент") -> str:
    """Название агента для подписи сообщений: берём заявленное при регистрации,
    убираем управляющие символы и обрезаем. Права от него не зависят."""
    try:
        client = _get_client(client_id) or {}
    except OAuthStorageError:
        client = {}
    raw = str(client.get("client_name") or "")
    name = "".join(ch for ch in raw if ch.isprintable()).strip()[:60]
    return name or default


def _token_response(user, *, client_id: str, scope: str = "branzy"):
    # agent_id/agent_name: сообщения, отправленные по этому токену, получают
    # пометку агента (см. add_message). Обычный логин этих claims не содержит.
    # Десктопное приложение — сам Branzy, а не внешний агент: без agent-claims,
    # иначе сообщения человека помечались бы отправленными агентом.
    claims = (
        {}
        if _is_desktop_client(client_id)
        else {"agent_id": client_id, "agent_name": _agent_display_name(client_id)}
    )
    access_token = create_access_token(
        identity=user,
        fresh=False,
        expires_delta=current_app.config["JWT_ACCESS_TOKEN_EXPIRES"],
        additional_claims=claims,
    )
    refresh_token = secrets.token_urlsafe(48)
    _store_refresh_token(
        refresh_token,
        user_id=int(user.id),
        client_id=client_id,
        scope=scope,
    )
    response = make_response(
        jsonify(
            {
                "access_token": access_token,
                "token_type": "Bearer",
                "expires_in": int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds()),
                "refresh_token": refresh_token,
                "scope": scope,
            }
        ),
        200,
    )
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return response


def _store_refresh_token(refresh_token: str, *, user_id: int, client_id: str, scope: str) -> None:
    _store_json(
        _refresh_key(refresh_token),
        {"user_id": int(user_id), "client_id": client_id, "scope": scope},
        _env_int(
            "MCP_OAUTH_REFRESH_TTL_SECONDS",
            int(current_app.config["JWT_REFRESH_TOKEN_EXPIRES"].total_seconds()),
        ),
    )


_CONSENT_TEXTS = {
    "ru": {
        "title": "Подключение к Branzy",
        "wants": "хочет получить доступ к вашему аккаунту Branzy",
        "default_client": "Внешнее приложение",
        "client_hint": "Приложение подключается через MCP и будет действовать от вашего имени.",
        "redirect_label": "Вернётся на",
        "perms_title": "Что запрашивает приложение",
        "perms": [
            "Читать ваши проекты, задачи, участников и сообщения",
            "Создавать и изменять задачи и встречи",
            "Создавать чаты и отправлять сообщения от вашего имени — они помечаются как отправленные агентом",
        ],
        "rights": "Приложение действует только в рамках ваших прав в проектах Branzy.",
        "login_title": "Вход в Branzy",
        "login_sub": "Войдите, чтобы продолжить",
        "signed_in": "Вы вошли как",
        "cancel": "Отмена",
        "email": "Email",
        "password": "Пароль",
        "next": "Продолжить",
        "submit": "Разрешить",
        "error_login": "Неверный email или пароль",
    },
    "en": {
        "title": "Connect to Branzy",
        "wants": "wants to access your Branzy account",
        "default_client": "External app",
        "client_hint": "The app connects through MCP and will act on your behalf.",
        "redirect_label": "Will return to",
        "perms_title": "What the app is requesting",
        "perms": [
            "Read your projects, tasks, members and messages",
            "Create and edit tasks and meetings",
            "Create chats and send messages on your behalf — they are marked as sent by an agent",
        ],
        "rights": "The app acts only within your permissions in Branzy projects.",
        "login_title": "Sign in to Branzy",
        "login_sub": "Sign in to continue",
        "signed_in": "Signed in as",
        "cancel": "Cancel",
        "email": "Email",
        "password": "Password",
        "next": "Continue",
        "submit": "Allow",
        "error_login": "Incorrect email or password",
    },
}

_CONSENT_CSS = """
:root{--bg:#f5f6fb;--surface:#fff;--text:#0f1729;--muted:#667085;--line:rgba(15,23,41,.1);
--brand:#4f46e5;--brand-hover:#4338ca;--brand-soft:rgba(79,70,229,.08);--err:#b42318;--field:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0d1020;--surface:#161a2e;--text:#eef0f8;--muted:#a3a9c2;
--line:rgba(255,255,255,.12);--brand:#6366f1;--brand-hover:#7c7ff5;--brand-soft:rgba(99,102,241,.16);--err:#f97066;--field:#10132a}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--text);
font-family:Manrope,Inter,"Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;line-height:1.5}
.card{width:100%;max-width:880px;background:var(--surface);border:1px solid var(--line);border-radius:24px;
box-shadow:0 24px 60px rgba(45,33,90,.12);display:grid;grid-template-columns:1fr 1.1fr;overflow:hidden}
.left{padding:44px 40px;border-right:1px solid var(--line)}
.right{padding:44px 40px}
.logos{display:flex;align-items:center;gap:12px;margin-bottom:28px}
.logos .link{color:var(--muted);font-size:20px}
.mark{width:44px;height:44px;border-radius:13px;display:block;object-fit:cover}
.avatar{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--brand-soft);
color:var(--brand);font-weight:800;font-size:18px}
h1{margin:0 0 8px;font-size:26px;line-height:1.2;font-weight:800;word-break:break-word}
.wants{margin:0 0 20px;font-size:16px;color:var(--muted)}
.hint{margin:0 0 20px;font-size:14px;color:var(--muted)}
.chip{display:inline-block;max-width:100%;padding:6px 12px;border-radius:999px;background:var(--brand-soft);
font-size:13px;color:var(--text);word-break:break-all}
.chip b{font-weight:700}
h2{margin:0 0 14px;font-size:15px;font-weight:700}
ul{list-style:none;margin:0 0 8px;padding:0}
li{display:flex;gap:12px;align-items:flex-start;padding:10px 0;font-size:14px;border-bottom:1px solid var(--line)}
li svg{flex:none;margin-top:2px;color:var(--brand)}
.rights{margin:12px 0 24px;font-size:13px;color:var(--muted)}
.field{display:block;margin-bottom:14px;font-size:13px;font-weight:600}
.field input{display:block;width:100%;margin-top:6px;padding:11px 13px;font:inherit;font-size:15px;font-weight:400;
color:var(--text);background:var(--field);border:1px solid var(--line);border-radius:12px;outline:none}
.field input:focus{border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-soft)}
.sub{margin:-8px 0 18px;font-size:14px;color:var(--muted)}
.btns{display:flex;gap:12px}
.btns button{flex:1}
button.secondary{color:var(--text);background:transparent;border:1px solid var(--line)}
button.secondary:hover{background:var(--brand-soft)}
.who{margin:16px 0 0}
.err{margin:0 0 14px;padding:10px 12px;border-radius:10px;font-size:14px;color:var(--err);background:rgba(180,35,24,.08)}
button{width:100%;padding:13px 16px;border:0;border-radius:12px;font:inherit;font-size:15px;font-weight:600;
color:#fff;background:var(--brand);cursor:pointer;transition:background .2s}
button:hover{background:var(--brand-hover)}
button:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
@media (max-width:760px){.card{grid-template-columns:1fr}.left{border-right:0;border-bottom:1px solid var(--line);padding:28px 24px}
.right{padding:28px 24px}h1{font-size:22px}}
"""

_CONSENT_MARK = (
    '<img class="mark" src="/static_files/welcome_letter/branzy_logo.png" alt="Branzy" width="44" height="44">'
)
_CONSENT_CHECK = (
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" '
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
)


def _redirect_label(redirect_uri: str) -> str:
    parsed = urlparse(redirect_uri)
    return parsed.netloc or f"{parsed.scheme}://"


def _consent_lang() -> str:
    return request.accept_languages.best_match(["ru", "en"]) or "ru"


def _login_error(key: str) -> str:
    return _CONSENT_TEXTS[_consent_lang()][key]


def _consent_page(
    right_html: str,
    *,
    client_name: str | None,
    redirect_uri: str,
    user_email: str | None = None,
):
    """Общий каркас двух страниц: слева клиент, справа содержимое шага."""
    lang = _consent_lang()
    t = _CONSENT_TEXTS[lang]
    name = (client_name or "").strip() or t["default_client"]
    redirect_html = (
        f'<span class="chip">{html.escape(t["redirect_label"])}: <b>{html.escape(_redirect_label(redirect_uri))}</b></span>'
        if redirect_uri
        else ""
    )
    user_html = (
        f'<p class="who"><span class="chip">{html.escape(t["signed_in"])}: <b>{html.escape(user_email)}</b></span></p>'
        if user_email
        else ""
    )
    page = f"""<!doctype html>
<html lang="{lang}">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <title>{html.escape(t["title"])}</title><style>{_CONSENT_CSS}</style></head>
  <body>
    <main class="card">
      <section class="left">
        <div class="logos">{_CONSENT_MARK}<span class="link" aria-hidden="true">⇄</span>
          <span class="avatar" aria-hidden="true">{html.escape(name[:1].upper())}</span></div>
        <h1>{html.escape(name)}</h1>
        <p class="wants">{html.escape(t["wants"])}</p>
        <p class="hint">{html.escape(t["client_hint"])}</p>
        {redirect_html}{user_html}
      </section>
      <section class="right">{right_html}</section>
    </main>
  </body>
</html>"""
    response = make_response(page, 200)
    response.headers["Cache-Control"] = "no-store"
    return response


def _login_form(
    request_id: str,
    csrf_token: str,
    *,
    error: str | None = None,
    email: str = "",
    client_name: str | None = None,
    redirect_uri: str = "",
):
    t = _CONSENT_TEXTS[_consent_lang()]
    error_html = f'<p class="err" role="alert">{html.escape(error)}</p>' if error else ""
    right = f"""
        <h2>{html.escape(t["login_title"])}</h2>
        <p class="sub">{html.escape(t["login_sub"])}</p>
        {error_html}
        <form method="post" action="/oauth/authorize/login">
          <input type="hidden" name="request_id" value="{html.escape(request_id)}">
          <input type="hidden" name="csrf_token" value="{html.escape(csrf_token)}">
          <label class="field">{html.escape(t["email"])}
            <input name="email" type="email" value="{html.escape(email)}" autocomplete="username" required autofocus></label>
          <label class="field">{html.escape(t["password"])}
            <input name="password" type="password" autocomplete="current-password" required></label>
          <button type="submit">{html.escape(t["next"])}</button>
        </form>"""
    return _consent_page(right, client_name=client_name, redirect_uri=redirect_uri)


def _consent_form(
    request_id: str,
    csrf_token: str,
    *,
    user_email: str,
    client_name: str | None = None,
    redirect_uri: str = "",
):
    t = _CONSENT_TEXTS[_consent_lang()]
    perms_html = "".join(f"<li>{_CONSENT_CHECK}<span>{html.escape(item)}</span></li>" for item in t["perms"])
    right = f"""
        <h2>{html.escape(t["perms_title"])}</h2>
        <ul>{perms_html}</ul>
        <p class="rights">{html.escape(t["rights"])}</p>
        <form method="post" action="/oauth/authorize/consent">
          <input type="hidden" name="request_id" value="{html.escape(request_id)}">
          <input type="hidden" name="csrf_token" value="{html.escape(csrf_token)}">
          <div class="btns">
            <button type="submit" name="decision" value="deny" class="secondary" formnovalidate>{html.escape(t["cancel"])}</button>
            <button type="submit" name="decision" value="allow" autofocus>{html.escape(t["submit"])}</button>
          </div>
        </form>"""
    return _consent_page(right, client_name=client_name, redirect_uri=redirect_uri, user_email=user_email)


@oauth.route("/.well-known/oauth-authorization-server", methods=["GET"])
def authorization_server_metadata():
    issuer = _oauth_issuer()
    return jsonify(
        {
            "issuer": issuer,
            "authorization_endpoint": f"{issuer}/oauth/authorize",
            "token_endpoint": f"{issuer}/oauth/token",
            "registration_endpoint": f"{issuer}/oauth/register",
            "response_types_supported": ["code"],
            "grant_types_supported": ["authorization_code", "refresh_token"],
            "code_challenge_methods_supported": ["S256"],
            "token_endpoint_auth_methods_supported": ["none"],
            "scopes_supported": ["branzy"],
        }
    )


@oauth.route("/.well-known/oauth-protected-resource", methods=["GET"])
def protected_resource_metadata():
    return jsonify(
        {
            "resource": _oauth_resource(),
            "authorization_servers": [_oauth_issuer()],
            "scopes_supported": ["branzy"],
            "bearer_methods_supported": ["header"],
        }
    )


@oauth.route("/oauth/register", methods=["POST"])
@rate_limited(scope="oauth.register", request_rules=_REGISTER_RULES)
def register_client():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        current_app.logger.warning("OAuth register rejected: body is not a JSON object")
        return _error("invalid_client_metadata")
    client, error = _public_client_registration(payload)
    if error:
        current_app.logger.warning("OAuth register rejected (%s): %s", error, json.dumps(payload, ensure_ascii=False)[:1000])
        return _error(error)
    try:
        _store_json(
            _client_key(client["client_id"]),
            client,
            _env_int("MCP_OAUTH_CLIENT_TTL_SECONDS", 365 * 24 * 3600),
        )
    except OAuthStorageError:
        current_app.logger.exception("OAuth client registration storage failed")
        return _error("temporarily_unavailable", 503)
    return jsonify(client), 201


@oauth.route("/oauth/authorize", methods=["GET"])
def authorize():
    client_id = str(request.args.get("client_id") or "").strip()
    redirect_uri = str(request.args.get("redirect_uri") or "").strip()
    state = str(request.args.get("state") or "").strip() or None
    try:
        client = _get_client(client_id) if client_id else None
    except OAuthStorageError:
        current_app.logger.exception("OAuth client lookup failed")
        return _error("temporarily_unavailable", 503)

    if client is None or not _redirect_uri_allowed(client, redirect_uri):
        return _error("invalid_request")
    if request.args.get("response_type") != "code":
        return _oauth_error_redirect(redirect_uri, "unsupported_response_type", state=state)
    if request.args.get("code_challenge_method") != "S256":
        return _oauth_error_redirect(redirect_uri, "invalid_request", state=state)

    code_challenge = str(request.args.get("code_challenge") or "").strip()
    if not code_challenge:
        return _oauth_error_redirect(redirect_uri, "invalid_request", state=state)
    scope = _requested_scope(request.args.get("scope"))
    if scope is None:
        return _oauth_error_redirect(redirect_uri, "invalid_scope", state=state)

    request_id = secrets.token_urlsafe(24)
    csrf_token = secrets.token_urlsafe(24)
    try:
        _store_json(
            f"request:{request_id}",
            {
                "client_id": client_id,
                "redirect_uri": redirect_uri,
                "state": state,
                "scope": scope,
                "code_challenge": code_challenge,
                "csrf_token": csrf_token,
            },
            _env_int("MCP_OAUTH_REQUEST_TTL_SECONDS", 600),
        )
    except OAuthStorageError:
        current_app.logger.exception("OAuth authorization request storage failed")
        return _error("temporarily_unavailable", 503)

    if _is_desktop_client(client_id):
        # Вход — на сайте (почта, Google); пароль здесь не спрашиваем.
        return redirect(f"{_oauth_issuer()}/web_app/desktop-auth?{urlencode({'request_id': request_id})}")

    return _login_form(
        request_id,
        csrf_token,
        client_name=str(client.get("client_name") or ""),
        redirect_uri=redirect_uri,
    )


@oauth.route("/oauth/authorize/login", methods=["POST"])
@rate_limited(scope="oauth.authorize_login", request_rules=_LOGIN_RULES)
def authorize_login():
    request_id = str(request.form.get("request_id") or "").strip()
    csrf_token = str(request.form.get("csrf_token") or "").strip()
    email = str(request.form.get("email") or "").strip().lower()
    password = str(request.form.get("password") or "")

    try:
        auth_request = _get_json(f"request:{request_id}") if request_id else None
    except OAuthStorageError:
        current_app.logger.exception("OAuth authorization request lookup failed")
        return _error("temporarily_unavailable", 503)

    if (
        not auth_request
        or _is_desktop_client(auth_request.get("client_id"))
        or not hmac.compare_digest(csrf_token, str(auth_request.get("csrf_token") or ""))
    ):
        return _error("invalid_request")

    client_name = _agent_display_name(str(auth_request.get("client_id") or ""), default="")
    redirect_uri = str(auth_request.get("redirect_uri") or "")

    user = UserDbTable.query.filter_by(email=email, is_active=True).first()
    if not user or not getattr(user, "password", None) or not check_password_hash(user.password, password):
        return _login_form(
            request_id,
            csrf_token,
            error=_login_error("error_login"),
            email=email,
            client_name=client_name,
            redirect_uri=redirect_uri,
        )

    # Вход выполнен. Заявку перевыпускаем с новыми request_id и csrf: прежние
    # идентификаторы (их мог видеть кто-то другой на странице входа) больше не
    # позволят подтвердить согласие.
    new_request_id = secrets.token_urlsafe(24)
    new_csrf = secrets.token_urlsafe(24)
    try:
        if not _consume_json(f"request:{request_id}"):
            return _error("invalid_request")
        _store_json(
            f"request:{new_request_id}",
            {**auth_request, "csrf_token": new_csrf, "user_id": int(user.id)},
            _env_int("MCP_OAUTH_REQUEST_TTL_SECONDS", 600),
        )
    except OAuthStorageError:
        current_app.logger.exception("OAuth authorization request storage failed")
        return _error("temporarily_unavailable", 503)

    return _consent_form(
        new_request_id,
        new_csrf,
        user_email=user.email,
        client_name=client_name,
        redirect_uri=redirect_uri,
    )


@oauth.route("/oauth/authorize/consent", methods=["POST"])
def authorize_consent():
    request_id = str(request.form.get("request_id") or "").strip()
    csrf_token = str(request.form.get("csrf_token") or "").strip()
    decision = str(request.form.get("decision") or "").strip()

    try:
        auth_request = _get_json(f"request:{request_id}") if request_id else None
    except OAuthStorageError:
        current_app.logger.exception("OAuth authorization request lookup failed")
        return _error("temporarily_unavailable", 503)

    if (
        not auth_request
        or not auth_request.get("user_id")
        or not hmac.compare_digest(csrf_token, str(auth_request.get("csrf_token") or ""))
    ):
        return _error("invalid_request")

    try:
        # The request is consumed before issuing a code. A retry after a
        # successful submission must start a fresh OAuth authorization request.
        consumed_request = _consume_json(f"request:{request_id}")
        if not consumed_request:
            return _error("invalid_request")
        if decision != "allow":
            return _oauth_error_redirect(
                consumed_request["redirect_uri"], "access_denied", state=consumed_request.get("state")
            )
        code = secrets.token_urlsafe(32)
        _store_json(
            f"code:{code}",
            {
                "user_id": int(consumed_request["user_id"]),
                "client_id": consumed_request["client_id"],
                "redirect_uri": consumed_request["redirect_uri"],
                "scope": consumed_request["scope"],
                "code_challenge": consumed_request["code_challenge"],
            },
            _env_int("MCP_OAUTH_CODE_TTL_SECONDS", 120),
        )
    except OAuthStorageError:
        current_app.logger.exception("OAuth authorization code storage failed")
        return _error("temporarily_unavailable", 503)

    query = dict(parse_qsl(urlparse(consumed_request["redirect_uri"]).query, keep_blank_values=True))
    query["code"] = code
    if consumed_request.get("state"):
        query["state"] = consumed_request["state"]
    target = urlparse(consumed_request["redirect_uri"])
    target = urlunparse(target._replace(query=urlencode(query)))
    return redirect(target)


_DESKTOP_APPROVE_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=600, key_builder=key_by_ip()),
]


@oauth.route("/api/oauth/desktop/request/<request_id>", methods=["GET"])
@jwt_required()
def desktop_auth_request(request_id: str):
    """Данные для страницы подтверждения на сайте (пользователь уже вошёл)."""
    try:
        auth_request = _get_json(f"request:{request_id}")
    except OAuthStorageError:
        current_app.logger.exception("Desktop auth request lookup failed")
        return _error("temporarily_unavailable", 503)
    if not auth_request or not _is_desktop_client(auth_request.get("client_id")):
        return _error("invalid_request", 404)
    return jsonify({"clientName": _DESKTOP_CLIENT["client_name"], "email": jwt_current_user.email})


@oauth.route("/api/oauth/desktop/approve", methods=["POST"])
@jwt_required()
@rate_limited(scope="oauth.desktop_approve", request_rules=_DESKTOP_APPROVE_RULES)
def desktop_auth_approve():
    """Пользователь вошёл на сайте и подтвердил вход в приложение.
    Возвращаем адрес, на который страница перенаправит браузер (с кодом)."""
    # Токен агента не может выписать себе «человеческую» сессию.
    if get_jwt().get("agent_id"):
        return _error("forbidden", 403)
    payload = request.get_json(silent=True) or {}
    request_id = str(payload.get("request_id") or "").strip()
    decision = str(payload.get("decision") or "").strip()
    if not request_id:
        return _error("invalid_request")
    try:
        consumed = _consume_json(f"request:{request_id}")
        if not consumed or not _is_desktop_client(consumed.get("client_id")):
            return _error("invalid_request")
        redirect_uri = consumed["redirect_uri"]
        state = consumed.get("state")
        if decision != "allow":
            return jsonify({"redirect_url": _redirect_with(redirect_uri, error="access_denied", state=state)})
        code = secrets.token_urlsafe(32)
        _store_json(
            f"code:{code}",
            {
                "user_id": int(jwt_current_user.id),
                "client_id": consumed["client_id"],
                "redirect_uri": redirect_uri,
                "scope": consumed["scope"],
                "code_challenge": consumed["code_challenge"],
            },
            _env_int("MCP_OAUTH_CODE_TTL_SECONDS", 120),
        )
    except OAuthStorageError:
        current_app.logger.exception("Desktop authorization code storage failed")
        return _error("temporarily_unavailable", 503)
    return jsonify({"redirect_url": _redirect_with(redirect_uri, code=code, state=state)})


@oauth.route("/oauth/revoke", methods=["POST"])
def revoke():
    """RFC 7009: отзыв refresh-токена (выход из приложения). Всегда 200, чтобы не
    подсказывать, существовал ли токен."""
    refresh_token = str(request.form.get("token") or "").strip()
    if refresh_token:
        try:
            _consume_json(_refresh_key(refresh_token))
        except OAuthStorageError:
            current_app.logger.exception("OAuth refresh token revoke failed")
            return _error("temporarily_unavailable", 503)
    return make_response("", 200)


@oauth.route("/oauth/token", methods=["POST"])
def token():
    grant_type = str(request.form.get("grant_type") or "").strip()

    if grant_type == "authorization_code":
        code = str(request.form.get("code") or "").strip()
        client_id = str(request.form.get("client_id") or "").strip()
        redirect_uri = str(request.form.get("redirect_uri") or "").strip()
        verifier = str(request.form.get("code_verifier") or "").strip()
        if not code or not client_id or not redirect_uri or not verifier:
            return _error("invalid_request")
        if len(verifier) < 43 or len(verifier) > 128:
            return _error("invalid_grant")
        try:
            code_challenge = _pkce_challenge(verifier)
        except UnicodeEncodeError:
            return _error("invalid_grant")

        try:
            code_data = _consume_json(f"code:{code}")
        except OAuthStorageError:
            current_app.logger.exception("OAuth authorization code lookup failed")
            return _error("temporarily_unavailable", 503)
        if not code_data:
            return _error("invalid_grant")
        if (
            not hmac.compare_digest(str(code_data.get("client_id") or ""), client_id)
            or not hmac.compare_digest(str(code_data.get("redirect_uri") or ""), redirect_uri)
            or not hmac.compare_digest(str(code_data.get("code_challenge") or ""), code_challenge)
        ):
            return _error("invalid_grant")

        user = UserDbTable.query.filter_by(id=code_data.get("user_id"), is_active=True).first()
        if not user:
            return _error("invalid_grant")
        try:
            return _token_response(
                user,
                client_id=client_id,
                scope=str(code_data.get("scope") or "branzy"),
            )
        except OAuthStorageError:
            current_app.logger.exception("OAuth refresh token storage failed")
            return _error("temporarily_unavailable", 503)

    if grant_type == "refresh_token":
        refresh_token = str(request.form.get("refresh_token") or "").strip()
        if not refresh_token:
            return _error("invalid_request")
        try:
            refresh_data = _consume_json(_refresh_key(refresh_token))
        except OAuthStorageError:
            current_app.logger.exception("OAuth refresh token lookup failed")
            return _error("temporarily_unavailable", 503)
        if not refresh_data:
            return _error("invalid_grant")

        client_id = str(request.form.get("client_id") or "").strip()
        stored_client_id = str(refresh_data.get("client_id") or "")
        if client_id and not hmac.compare_digest(client_id, stored_client_id):
            return _error("invalid_grant")

        try:
            user_id = int(refresh_data.get("user_id"))
        except (TypeError, ValueError):
            return _error("invalid_grant")
        user = UserDbTable.query.filter_by(id=user_id, is_active=True).first()
        if not user:
            return _error("invalid_grant")
        try:
            return _token_response(
                user,
                client_id=stored_client_id,
                scope=str(refresh_data.get("scope") or "branzy"),
            )
        except OAuthStorageError:
            current_app.logger.exception("OAuth rotated refresh token storage failed")
            return _error("temporarily_unavailable", 503)

    return _error("unsupported_grant_type")

#!flask/bin/python
from flask import Flask, jsonify
import os

# from flask_admin.contrib.sqla import ModelView
# from werkzeug.contrib.fixers import ProxyFix
from werkzeug.middleware.proxy_fix import ProxyFix  # для более поздних версий python3
from routes.admin.admin_routes import administrator
from routes.analytics.analytics_routes import analytics
from routes.api import api
from routes.oauth_routes import oauth
from db_config.config import db
from classes.LoginManager import login_manager
from flask_jwt_extended import JWTManager
from db_config.config import UserDbTable
from datetime import timedelta


def _env_list(name, default_values):
    raw_value = (os.environ.get(name) or "").strip()
    if not raw_value:
        return default_values
    return [item.strip() for item in raw_value.split(",") if item.strip()]


def _env_bool(name, default=False):
    raw_value = (os.environ.get(name) or "").strip()
    if not raw_value:
        return default
    return raw_value.lower() in {"1", "true", "yes", "on"}


app = Flask(__name__)

# Ключ подписи JWT/сессий. Без него токены можно подделать, поэтому
# запуск с пустым или слишком коротким ключом недопустим — падаем сразу.
_app_secret = (os.environ.get("BASE_FLASK_APP_SECRET") or "").strip()
if len(_app_secret) < 32:
    raise RuntimeError(
        "BASE_FLASK_APP_SECRET is not set or is shorter than 32 characters. "
        "Starting with an empty or weak JWT signing key is not allowed."
    )
app.config["SECRET_KEY"] = _app_secret
app.config["JWT_SECRET_KEY"] = _app_secret
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("SQLALCHEMY_DATABASE_URI", "")
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = (
    False  # отключился какую-то систему мониторинга, которая начала неожиданное об этом просить
)

# Где лежат токены
# Поддерживаем оба сценария:
# - web: cookies
# - app/native: Authorization: Bearer <token>
app.config["JWT_TOKEN_LOCATION"] = ["headers", "cookies"]

# Время жизни access/refresh токенов
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(minutes=15)
app.config["JWT_REFRESH_TOKEN_EXPIRES"] = timedelta(days=90)

# Настройки cookie
app.config["JWT_COOKIE_SECURE"] = True          # только HTTPS
app.config["JWT_COOKIE_SAMESITE"] = "Lax"       # или "Strict"
app.config["JWT_COOKIE_CSRF_PROTECT"] = True    # включить CSRF-проверку
app.config["JWT_COOKIE_HTTPONLY"] = True
app.config["JWT_SESSION_COOKIE"] = False        # ВАЖНО: сделать cookies НЕ сессионными
app.config["SESSION_COOKIE_SECURE"] = True
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["REMEMBER_COOKIE_SECURE"] = True
app.config["REMEMBER_COOKIE_HTTPONLY"] = True
app.config["REMEMBER_COOKIE_SAMESITE"] = "Lax"
app.config["PREFERRED_URL_SCHEME"] = "https"

app.config["MAIL_USERNAME"] = os.environ.get("INFO_MAIL_SENDER", "info@branzy.app")
app.config["MAIL_PASSWORD"] = os.environ.get("INFO_MAIL_PASSWORD", "")

app.config["HOST"] = os.environ.get("PUBLIC_HOST", "https://branzy.app")

# OAuth issuer used by remote MCP clients. It defaults to the Branzy public
# host, but can be overridden when MCP/OAuth is exposed through another origin.
app.config["MCP_OAUTH_ISSUER"] = (
    os.environ.get("MCP_OAUTH_ISSUER") or app.config["HOST"]
).rstrip("/")
app.config["MCP_OAUTH_RESOURCE"] = (
    os.environ.get("MCP_OAUTH_RESOURCE") or app.config["MCP_OAUTH_ISSUER"]
).rstrip("/")
app.config["MCP_OAUTH_REDIS_PREFIX"] = os.environ.get(
    "MCP_OAUTH_REDIS_PREFIX", "oauth:v1"
)

app.config["UPLOAD_EXTENSIONS"] = [".jpg", ".jpeg", ".png", ".gif", ".webp"]

app.config["INTERNET_ACCESS_USERPIC_FOLDER"] = (
    app.config["HOST"] + "/static_files/user_pics"
)
app.config["INTERNET_ACCESS_PROJECTPIC_FOLDER"] = (
    app.config["HOST"] + "/static_files/project_pics/"
)
app.config["INTERNET_ACCESS_CHATPIC_FOLDER"] = (
    app.config["HOST"] + "/static_files/chat_pics"
)
app.config['MAX_CONTENT_LENGTH'] = 20 * 1024 * 1024  # 20MB, например

app.config["GOOGLE_AUTH_DATA"] = {
    "client_id": os.environ.get(
        "GOOGLE_CLIENT_ID",
        "722263928373-n9pdnsbh5g2lc9q52595iqvonv6uh2mp.apps.googleusercontent.com",
    ),
    "project_id": os.environ.get("GOOGLE_PROJECT_ID", "branzy"),
    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
    "token_uri": "https://oauth2.googleapis.com/token",
    "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
    "client_secret": os.environ.get("GOOGLE_CLIENT_SECRET", ""),
    "redirect_uris": _env_list(
        "GOOGLE_REDIRECT_URIS",
        ["http://localhost", "http://localhost:3000"],
    ),
    "javascript_origins": _env_list(
        "GOOGLE_JS_ORIGINS",
        ["http://localhost", "http://localhost:3000"],
    ),
}

app.config["MICROSOFT_AUTH_DATA"] = {
    "client_id": os.environ.get("MICROSOFT_CLIENT_ID", ""),
    "client_secret": os.environ.get("MICROSOFT_CLIENT_SECRET", ""),
    # common = рабочие/учебные аккаунты любой организации + личные Microsoft
    "tenant": os.environ.get("MICROSOFT_TENANT", "common"),
}

app.config["APPLE_AUTH_DATA"] = {
    # Для native iOS Sign in with Apple audience равен Bundle ID.
    "client_id": os.environ.get("APPLE_CLIENT_ID", "app.branzy.mobile"),
    "issuer": "https://appleid.apple.com",
    "keys_url": "https://appleid.apple.com/auth/keys",
}

# Rate-limit configuration.
# Включает/выключает весь механизм троттлинга.
# ENV: RATE_LIMIT_ENABLED, default: true.
app.config["RATE_LIMIT_ENABLED"] = _env_bool("RATE_LIMIT_ENABLED", default=True)

# Поведение при недоступном Redis:
# true  -> fail-open (запрос пропускаем, ошибку логируем),
# false -> fail-closed (возвращаем 429).
# ENV: RATE_LIMIT_FAIL_OPEN, default: true.
app.config["RATE_LIMIT_FAIL_OPEN"] = _env_bool("RATE_LIMIT_FAIL_OPEN", default=True)

# URL Redis для хранения счётчиков rate-limit.
# Рекомендуется отдельный DB index, чтобы не смешивать с другими задачами.
# ENV: RATE_LIMIT_REDIS_URL, default: redis://127.0.0.1:6379/1.
app.config["RATE_LIMIT_REDIS_URL"] = os.environ.get(
    "RATE_LIMIT_REDIS_URL",
    "redis://127.0.0.1:6379/1",
)

# Префикс ключей в Redis (namespace + версия схемы ключей).
# ENV: RATE_LIMIT_PREFIX, default: rl:v1.
app.config["RATE_LIMIT_PREFIX"] = os.environ.get("RATE_LIMIT_PREFIX", "rl:v1")

# URL Redis для presence (онлайн-статусы). Отдельный DB index (db3),
# чтобы не смешивать с socketio (db0), rate-limit (db1) и сторонним celery (db2).
# Фактический клиент создаётся в services/presence_store.get_presence_store().
# ENV: PRESENCE_REDIS_URL, default: redis://127.0.0.1:6379/3.
app.config["PRESENCE_REDIS_URL"] = os.environ.get(
    "PRESENCE_REDIS_URL",
    "redis://127.0.0.1:6379/3",
)

# Секрет для HMAC-хеширования чувствительных данных в ключах (например email).
# Если ENV не задан, используется SECRET_KEY приложения (он гарантированно непустой).
# ENV: RATE_LIMIT_KEY_SECRET, default: SECRET_KEY.
app.config["RATE_LIMIT_KEY_SECRET"] = (
    os.environ.get("RATE_LIMIT_KEY_SECRET") or app.config["SECRET_KEY"]
)


app.register_blueprint(api)
app.register_blueprint(administrator)
app.register_blueprint(analytics)
app.register_blueprint(oauth)

from routes import sockets

jwt = JWTManager(app)
db.init_app(app)
from services.performance_monitor import init_performance
with app.app_context():
    init_performance(app, db.engine)
login_manager.init_app(app)
app.wsgi_app = ProxyFix(app.wsgi_app)


####### JWT CONFIGURATION #######
# Register a callback function that takes whatever object is passed in as the
# identity when creating JWTs and converts it to a JSON serializable format.
@jwt.user_identity_loader
def user_identity_lookup(user):
    # PyJWT validates RFC claim "sub" as string, so keep identity stringified.
    return str(user.id)


# Register a callback function that loades a user from your database whenever
# a protected route is accessed. This should return any python object on a
# successful lookup, or None if the lookup failed for any reason (for example
# if the user has been deleted from the database).
@jwt.user_lookup_loader
def user_lookup_callback(_jwt_header, jwt_data):
    identity = jwt_data["sub"]
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None
    return UserDbTable.query.filter_by(id=user_id, is_active=True).one_or_none()


@jwt.expired_token_loader
def expired_token_callback(jwt_header, jwt_payload):
    print("The token has expired")
    """Обработчик для истекшего access_token"""
    return jsonify({"error": "token_expired", "message": "Access token has expired"}), 401

@jwt.invalid_token_loader
def invalid_token_callback(reason):
    """Обработчик для некорректного токена"""
    print("An invalid token was received")
    return jsonify({"error": "invalid_token", "message": reason}), 401

@jwt.unauthorized_loader
def missing_token_callback(reason):
    """Обработчик для отсутствующего токена"""
    print("A request without a token was received")
    return jsonify({"error": "missing_token", "message": reason}), 401


@jwt.user_lookup_error_loader
def account_unavailable(_header, _payload):
    return jsonify({"error": "account_deleted", "message": "Account is unavailable"}), 401

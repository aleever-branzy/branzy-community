import os

# eventlet greendns pulls in trio/httpcore in some envs, which breaks after monkey patching
os.environ.setdefault("EVENTLET_NO_GREENDNS", "yes")

import eventlet

eventlet.monkey_patch()

from flask_cors import CORS

from app_paths import apply_storage_paths
from routes import app
from routes.sockets.sockets import socketio


def _to_bool(value, default=False):
    if value is None:
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _parse_origins(default_values):
    raw_value = (os.environ.get("CORS_ALLOWED_ORIGINS") or "").strip()
    if not raw_value:
        return default_values
    return [item.strip() for item in raw_value.split(",") if item.strip()]


app_mode = os.environ.get("APP_MODE", "debug")

if app_mode == "production":
    app.config["PRODUCTION_SERVER"] = True
    apply_storage_paths(app, production=True)
    app.config["HOST"] = os.environ.get("PUBLIC_HOST", "https://branzy.app")
    app.config["PUBLIC_HOST"] = os.environ.get("PUBLIC_HOST", "https://branzy.app") # используется для коммерческих платежей
    # Secure-cookie требует HTTPS. При самостоятельном развёртывании по http
    # (PUBLIC_HOST=http://localhost:8080) их нужно выключить, иначе вход не сохранится.
    _cookie_secure = app.config["PUBLIC_HOST"].lower().startswith("https://")
    app.config["JWT_COOKIE_SECURE"] = _cookie_secure
    app.config["SESSION_COOKIE_SECURE"] = _cookie_secure
    app.config["REMEMBER_COOKIE_SECURE"] = _cookie_secure
    app.config["DEBUG_MODE"] = _to_bool(os.environ.get("DEBUG_MODE"), default=False)
    # app://branzy — локальный интерфейс десктопного приложения (Electron).
    # При самостоятельном развёртывании задайте CORS_ALLOWED_ORIGINS (по умолчанию — PUBLIC_HOST).
    allowed_origins = _parse_origins(
        ["https://branzy.app", "https://www.branzy.app", "app://branzy"]
        if app.config["PUBLIC_HOST"] == "https://branzy.app"
        else [app.config["PUBLIC_HOST"], "app://branzy"]
    )
else:
    app.config["PRODUCTION_SERVER"] = False
    apply_storage_paths(app, production=False)
    app.config["HOST"] = os.environ.get("PUBLIC_HOST", "https://localhost:8000")
    app.config["PUBLIC_HOST"] = os.environ.get("PUBLIC_HOST", "https://branzy.app") # используется для коммерческих платежей
    app.config["JWT_COOKIE_SECURE"] = False
    app.config["SESSION_COOKIE_SECURE"] = False
    app.config["REMEMBER_COOKIE_SECURE"] = False
    app.config["DEBUG_MODE"] = _to_bool(os.environ.get("DEBUG_MODE"), default=True)
    allowed_origins = _parse_origins(
        [
            "http://localhost",
            "https://localhost",
            "http://localhost:5173",
            "https://localhost:5173",
            "http://localhost:4173",
            "https://localhost:4173",
            "http://localhost:5174",
            "https://localhost:5174",
            "http://localhost:4174",
            "https://localhost:4174",
            "app://branzy",
            "capacitor://localhost",
            "ionic://localhost",
        ]
    )

if not app.config["PRODUCTION_SERVER"]:
    # На проде /static_files/ раздаёт nginx; локально его нет, и ссылки на
    # аватары/картинки каналов (HOST + /static_files/...) отдавали бы 404.
    from flask import send_from_directory

    @app.route("/static_files/<path:filename>")
    def dev_static_files(filename):
        return send_from_directory(app.config["LOCAL_ACCESS_FILES"], filename)

app.config["PORT"] = int(os.environ.get("BASE_FLASK_APP_PORT", "8000"))

# Создаю socketio для flask приложения
# ограничиваю доступ к socketio только для доменов allowed_origins

# Разрешаю доступ ко всем путям после / для всех доменов
# актуально только для локально машины, на боевом релизе работает без этой настройки
CORS(app, resources={r"/*": {"origins": allowed_origins}}, supports_credentials=True)
socketio.init_app(
    app,
    path="/socket.io",
    message_queue=os.environ.get("SOCKETIO_REDIS_URL", "redis://127.0.0.1:6379/0"),
    ping_interval=25,
    ping_timeout=60,
    manage_session=False,
    cors_allowed_origins=allowed_origins,
)

print("CORS allowed origins:", allowed_origins)

##################ЗАПУСК#########################
if __name__ == "__main__":
    socketio.run(
        app,
        host=os.environ.get("FLASK_BIND_HOST", "127.0.0.1"),
        port=app.config["PORT"],
        debug=app.config["DEBUG_MODE"],
    )

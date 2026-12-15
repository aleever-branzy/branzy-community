"""Пути к файловым хранилищам приложения.

Блок жил только в run.py, поэтому процесс, который поднимает Flask-приложение
мимо run.py (фоновые сервисы), оставался без CHAT_FILES
и падал в get_source_storage на первом же вложении. Теперь и run.py, и сервисы
зовут apply_storage_paths — источник правды один.

Прод и дев отличаются только корнем; сами относительные пути общие, а любой
ключ по-прежнему переопределяется одноимённой переменной окружения.
"""
import os

PRODUCTION_ROOT = "/home/aleever/Branzy"
DEBUG_ROOT = "/Users/aleever/Desktop/Branzy"

# (ключ конфига, путь относительно корня). Порядок — как в run.py до выноса.
_STORAGE_PATHS = (
    ("PROJECTPIC_FOLDER", "static_files/project_pics"),
    ("USERPIC_FOLDER", "static_files/user_pics"),
    ("CHATPIC_FOLDER", "static_files/chat_pics"),
    ("TASK_FILES", "secure_files/task_files"),
    ("TASK_THUMBS", "secure_files/task_thumbs"),
    # Задания импорта задач: пишет API, читает и удаляет ImporterKafka.
    ("IMPORT_FILES", "secure_files/import_files"),
    ("MEETING_FILES", "secure_files/meeting_files"),
    ("MEETING_THUMBS", "secure_files/meeting_thumbs"),
    ("CHAT_FILES", "secure_files/chat_files"),
    ("CHAT_THUMBS", "secure_files/chat_thumbs"),
    ("PROJECT_FILES", "secure_files/project_files"),
    ("PROJECT_THUMBS", "secure_files/project_thumbs"),
    ("DOCUMENT_THUMBS", "secure_files/document_thumbs"),
    ("DOCUMENT_CONTEXT_FILES", "secure_files/document_context_files"),
    ("DOCUMENT_FILES", "secure_files/document_files"),
    ("GENERATED_IMAGES_FOLDER", "generated_images"),
    ("GENERATED_IMAGES_REUSE_FOLDER", "generated_images_reuse"),
    # Дорожки записи звонков (их пишет LiveKit Egress) и сведённый звук с
    # кусками живой записи (пишет бэкенд/воркер). Второй — рядом с первым.
    ("CALL_RECORDINGS_DIR", "docker/livekit/recordings"),
    ("CALL_MIXED_DIR", "docker/livekit/recordings_mixed"),
    # Слэш на конце значим: сюда доклеивают "stickers/<pack>/<file>".
    ("LOCAL_ACCESS_FILES", "static_files/"),
)


def storage_root(production):
    # BRANZY_DATA_ROOT — корень хранилищ при самостоятельном развёртывании (Docker: /data).
    override = (os.environ.get("BRANZY_DATA_ROOT") or "").strip()
    if override:
        return override
    return PRODUCTION_ROOT if production else DEBUG_ROOT


def apply_storage_paths(app, production):
    """Проставляет в app.config пути к файлам и соседние с ними настройки."""
    root = storage_root(production)
    for key, relative_path in _STORAGE_PATHS:
        app.config[key] = os.environ.get(key) or os.path.join(root, relative_path)

    app.config["GENERATED_IMAGES_REUSE_DATABASE_URL"] = os.environ.get(
        "GENERATED_IMAGES_REUSE_DATABASE_URL", ""
    )
    app.config["SENTANCE_TRANSFORMER_HOST"] = os.environ.get(
        "SENTANCE_TRANSFORMER_HOST", "localhost:5021"
    )

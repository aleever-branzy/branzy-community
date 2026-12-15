FILES_PERMISSION_DICT = {
    ".xls": "excel.png",
    ".xlsx": "excel.png",
    ".ppt": "powerpoint.png",
    ".pptx": "powerpoint.png",
    ".doc": "word.png",
    ".docx": "word.png",
    ".txt": "txt.png",
    ".pdf": "pdf.png",
    ".csv": "csv.png",
    ".png": "image.png",
    ".jpg": "image.png",
    ".jpeg": "image.png",
    ".heic": "image.png",
    ".heif": "image.png",
    ".gif": "image.png",
    ".webp": "image.png",
    ".eml": "eml.png",
    ".msg": "eml.png",
    ".rar": "rar.png",
    ".zip": "zip.png",
    ".json": "json.png",
    ".drawio": "drawio.png",
    ".mp4": "mp4.png",
    ".mov": "mp4.png",
    ".m4v": "mp4.png",
    ".3gp": "mp4.png",
    ".m4a": "mp4.png",
    # Браузерный MediaRecorder (веб-версия голосовых сообщений в чате) почти
    # везде, кроме Safari, пишет только в webm/ogg — без этих записей
    # /api/add_file отвечает 400 "This file type is not available for upload".
    ".webm": "mp4.png",
    ".ogg": "mp4.png",
}

SORT_OPTIONS = [
    "id_asc",
    "id_desc",
    "dateTo_desc",
    "dateTo_asc",
    "files_asc",
    "files_desc",
    "label_asc",
    "label_desc",
]

# ─────────────────────────────────────────────────────────────────────────────
# Priority categories
# ─────────────────────────────────────────────────────────────────────────────
from services.task_priority import (
    PRIORITY_TEXT_TO_INT, PRIORITY_INT_TO_TEXT, PRIORITY_LABELS_RU, VALID_PRIORITY_INTS,
)

# Общий набор прав участника проекта (single source of truth)
PERMISSION_FIELDS = {
    "p_create_task",
    "p_create_channels",
    "p_update_dates",
    "p_update_column",
    "p_update_priority",
    "p_update_label",
    "p_project_settings_entrance",
}

MESSAGING_OPTIONS = {
    "invite_to_project_template": {
        "mail": {
            "title": "Приглашение в проект",
            "body": """{inviter_name} пригласил вас в проект «{project_name}». Войдите в Branzy, чтобы принять приглашение: https://branzy.app""",
        },
    },
    "invite_to_branzy_template": {
        "mail": {
            "title": "Приглашение в Branzy.app",
            "body": """Пользователь {user_name} пригласил вас в проект на Branzy.app. Зарегистрируйтесь, чтобы принять приглашение: https://branzy.app""",
        },
    },
}

STRING_TEMPLATES = {
    "reminder": '<li><a href="https://branzy.app/web_app/project/{project_id}/task/{task_id}">{task_name}</a></li>'
}

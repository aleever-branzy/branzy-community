"""Локализованные тексты, которые бэкенд сам кладёт в данные пользователя
при создании системного проекта «Мои задачи» (название, колонки, стартовые задачи).

Язык берётся из UserDbTable.language (en/ru); всё неизвестное — русский,
как и до появления локализации."""
from __future__ import annotations

SUPPORTED_LANGUAGES = ("en", "ru")
DEFAULT_LANGUAGE = "ru"

_TEXTS = {
    "ru": {
        "my_tasks_project": "Мои задачи",
        "column_todo": "Задачи",
        "column_done": "Готово",
        "column_declined": "Отменено",
    },
    "en": {
        "my_tasks_project": "My tasks",
        "column_todo": "Tasks",
        "column_done": "Done",
        "column_declined": "Canceled",
    },
}


def resolve_language(language) -> str:
    value = str(language or "").strip().lower()
    return value if value in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE


def text(key: str, language=None):
    return _TEXTS[resolve_language(language)][key]

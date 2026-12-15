"""Ссылка на звонок: комната Branzy (/call/<room_key>) или внешняя ссылка.

Отдельный модуль без зависимостей от роутов, чтобы им могли пользоваться и
календарные интеграции, и .ics, и сериализация."""
import re

from flask import current_app

_ROOM_URL_RE = re.compile(r"/call/([A-Za-z0-9_-]{4,64})/?$")


def room_key_from_url(value):
    """Ключ комнаты из внутренней ссылки Branzy или None."""
    match = _ROOM_URL_RE.search(str(value or "").strip())
    return match.group(1) if match else None


def room_url(room_key):
    host = (current_app.config.get("PUBLIC_HOST") or "").rstrip("/")
    return f"{host}/call/{room_key}"


def join_url(call):
    """Куда вести «Присоединиться»: комната Branzy, иначе внешняя ссылка."""
    if getattr(call, "room_key", None):
        return room_url(call.room_key)
    return getattr(call, "conference_url", None)

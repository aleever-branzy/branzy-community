"""Что приносят совята: настройки проекта и правила напоминаний.

Есть срок — смотрим только на просрочку. Нет срока — на то, как давно задача не
двигалась между колонками.
"""
from datetime import datetime

CLOSED_COLUMN_TYPES = ("finish", "finished", "decline")
FREQUENCIES = ("hour", "4h", "day", "3days", "week", "off")
MAX_STALE_DAYS = 365
DEFAULTS = {
    "frequency": "day",
    "overdue": True,
    "stale": True,
    "staleDays": 14,
    # Храним исключения, а не выбранное: новая колонка сразу под присмотром.
    "mutedColumnIds": [],
}


def normalize_settings(raw, changes=None):
    """Сохранённые настройки поверх значений по умолчанию; мусор отбрасывается."""
    result = dict(DEFAULTS)
    for source in (raw or {}, changes or {}):
        if source.get("frequency") in FREQUENCIES:
            result["frequency"] = source["frequency"]
        for key in ("overdue", "stale"):
            if isinstance(source.get(key), bool):
                result[key] = source[key]
        days = source.get("staleDays")
        if type(days) is int and 1 <= days <= MAX_STALE_DAYS:
            result["staleDays"] = days
        muted = source.get("mutedColumnIds")
        if isinstance(muted, list):
            result["mutedColumnIds"] = sorted({i for i in muted if type(i) is int})
    return result


def own_tasks(links, user_id):
    """Чьи напоминания. links — (task_id, user_id, is_responsible) по задачам.

    Есть ответственный — напоминаем только ему, нет — всем участникам.
    """
    members, responsible = {}, {}
    for task_id, member_id, is_responsible in links:
        members.setdefault(task_id, set()).add(member_id)
        if is_responsible:
            responsible[task_id] = member_id
    return {
        task_id for task_id, ids in members.items()
        if (responsible[task_id] == user_id if task_id in responsible else user_id in ids)
    }


def classify(due, last_shift, created, column_id, today, settings):
    """Повод напомнить: ("overdue" | "stale", дней) или None."""
    if column_id in settings["mutedColumnIds"]:
        return None
    if due is not None:
        if settings["overdue"] and due < today:
            return "overdue", (today - due).days
        return None
    moved = last_shift or created
    if moved is None or not settings["stale"]:
        return None
    if isinstance(moved, datetime):
        moved = moved.date()
    days = (today - moved).days
    return ("stale", days) if days > settings["staleDays"] else None

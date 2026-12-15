"""Функция новостей голосового агента: «поставка переносится на 24-е» → предложение правок.

Чистая часть (разбор ответа модели, расчёт сдвига, текст сообщения) не зависит от базы и покрыта
тестами. Часть с базой и поиском — find_candidates / load_dependents. Агент ничего не меняет:
он собирает действия со значениями «было → стало», а применяет их services/voice_apply.py
после подтверждения пользователя.
"""

import json
from datetime import datetime

ACTION_SET_DUE = "set_due_date"
ACTION_MESSAGE = "send_message"
ACTION_WARNING = "warning"


EXTRACT_PROMPT = """Ты разбираешь фразу пользователя трекера задач, которая сообщает новость о работе.
Сегодня {today}. Фраза могла быть распознана с ошибками.
Ответь JSON:
{{"change": "due_date" | "update",
  "subject": "что искать: название задачи или предмет, 2–6 слов, без дат",
  "new_date": "YYYY-MM-DD или null (для due_date)",
  "reason": "причина, если названа, иначе пустая строка",
  "note": "для update: суть новости одним-двумя предложениями в безличной форме, без «я» и без слов «пользователь», «говорящий» («Решено не генерировать…», «Дизайн не соответствует концепции»)",
  "status": "для update: название статуса, ТОЛЬКО если прямо сказано, что задача сделана, отменена или переходит в этап; иначе пусто"}}
change=due_date, если сказано, что срок, поставка, сдача или дедлайн чего-то переносится, сдвигается или меняется на конкретную дату.
Даты вроде «24-е» без месяца относятся к ближайшему такому числу, не раньше сегодня.
change=update для любой другой новости о работе: решение, смена планов, замечание, результат, факт («передумал генерировать стартовый набор», «не соответствует концепции»)."""

def parse_extraction(raw, today):
    """Разбирает ответ модели. Возвращает {change, subject, new_date, reason} или None, если ответ негодный."""
    try:
        data = json.loads(str(raw or "").strip())
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    change = data.get("change") if data.get("change") in ("due_date", "update") else "update"
    subject = " ".join(str(data.get("subject") or "").split())[:120]
    reason = " ".join(str(data.get("reason") or "").split())[:300]
    new_date = None
    raw_date = data.get("new_date")
    if raw_date:
        try:
            new_date = datetime.strptime(str(raw_date), "%Y-%m-%d").date()
        except ValueError:
            new_date = None
    # Дата в прошлом — почти наверняка ошибка разбора («24-е» не того месяца), такой перенос не предлагаем.
    if new_date is not None and new_date < today:
        new_date = None
    note = " ".join(str(data.get("note") or "").split())[:500]
    status = " ".join(str(data.get("status") or "").split())[:80]
    if change == "due_date" and (new_date is None or not subject):
        # Срок не разобрался — это всё равно новость: записываем её как заметку к задаче.
        change = "update"
        note = note or reason
    if change == "update" and (not subject or not note):
        change = "other"
    return {"change": change, "subject": subject, "new_date": new_date, "reason": reason, "note": note, "status": status}


def plan_dependents(old_due, new_due, dependents):
    """Какие зависимые задачи придётся сдвинуть вслед за блокирующей.

    dependents — [{"id", "name", "date_to"}] задачи, которые ждут перенесённую. Сдвигаем только те,
    у кого срок не позже нового срока блокирующей: иначе они и так заканчиваются после неё.
    Сдвиг на ту же разницу в днях сохраняет зазор между задачами. Задачи без срока не трогаем.
    """
    delta = new_due - old_due
    # Раньше закончили — ждущим задачам ничто не мешает, двигать их назад без просьбы не нужно.
    if delta.days <= 0:
        return []
    result = []
    for item in dependents:
        due = item.get("date_to")
        if due is None or due > new_due:
            continue
        result.append({**item, "new_date_to": due + delta})
    return result


def message_text(task_name, old_due, new_due, reason):
    """Черновик сообщения коллегам в чат задачи (обычный текст, пользователь видит его до отправки)."""
    old = old_due.strftime("%d.%m") if old_due else None
    new = new_due.strftime("%d.%m")
    line = f"Срок по задаче «{task_name}» переносится"
    line += f" с {old} на {new}." if old else f" на {new}."
    if reason:
        line += f" Причина: {reason.rstrip('.')}."
    return line


def note_text(note):
    """Заметка в чат задачи: что стало известно (обычный текст, пользователь видит его до отправки)."""
    return f"Заметка: {note.rstrip('.')}."


def update_actions(task, note, chat_id, status_action=None):
    """Действия для новости без срока: заметка в чат задачи и, если названо, смена статуса.

    chat_id может быть None: чата у задачи ещё нет, его заведёт API при применении (после подтверждения).
    """
    actions = [{
        "id": "note", "type": ACTION_MESSAGE, "selected": True, "status": "pending",
        "taskId": task["id"], "chatId": chat_id, "taskName": task["name"], "text": note_text(note),
    }]
    if status_action is not None:
        actions.append({**status_action, "id": "status"})
    return actions


def build_actions(task, old_due, new_due, reason, shifted, chat_id):
    """Список действий для карточки: срок, сдвиги зависимых, сообщение в чат, предупреждения.

    task — {"id", "projectId", "name"}; shifted — результат plan_dependents; chat_id — чат задачи
    или None (тогда сообщения не предлагаем).
    """
    iso = lambda value: value.isoformat() if value else None  # noqa: E731
    actions = [{
        "id": "due", "type": ACTION_SET_DUE, "selected": True, "status": "pending",
        "taskId": task["id"], "projectId": task["projectId"], "taskName": task["name"],
        "from": iso(old_due), "to": iso(new_due),
    }]
    for index, item in enumerate(shifted):
        actions.append({
            "id": f"dep{index}", "type": ACTION_SET_DUE, "selected": True, "status": "pending",
            "taskId": item["id"], "projectId": item["projectId"], "taskName": item["name"],
            "from": iso(item["date_to"]), "to": iso(item["new_date_to"]),
        })
    if chat_id:
        actions.append({
            "id": "msg", "type": ACTION_MESSAGE, "selected": True, "status": "pending",
            "taskId": task["id"], "chatId": chat_id, "taskName": task["name"],
            "text": message_text(task["name"], old_due, new_due, reason),
        })
    return actions


# ------------------------------------------------------------ база и поиск


def load_dependents(task_id):
    """Открытые задачи, которые ждут эту (blocker → blocked), с их сроками."""
    from db_config.config import TaskDbTable, TaskDependencyDbTable
    from support_functions import is_task_in_finished_column

    blocked_ids = [
        row.blocked_task_id
        for row in TaskDependencyDbTable.query.filter_by(blocker_task_id=task_id).all()
    ]
    if not blocked_ids:
        return []
    result = []
    for task in TaskDbTable.query.filter(TaskDbTable.id.in_(blocked_ids), TaskDbTable.deleted.is_(False)).all():
        if is_task_in_finished_column(task):
            continue
        result.append({"id": int(task.id), "projectId": int(task.project_id), "name": task.name or "", "date_to": task.date_to})
    return result


def task_chat_id(task_id):
    """Внутренний чат задачи, если он уже есть. Агент чаты не создаёт: нет чата — сообщение не предлагаем."""
    from routes.api.chat_helpers import get_task_internal_chat

    chat = get_task_internal_chat(task_id)
    return int(chat.id) if chat is not None else None


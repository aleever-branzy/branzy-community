"""Применение предложений голосового агента после подтверждения пользователя.

Агент (VoiceAgentKafka) только предлагает действия; здесь они выполняются от имени пользователя
теми же средствами, что и обычные правки: срок — set_task_due_date (история, уведомления, сокет),
сообщение — штатный /api/add_message. Каждое действие применяется независимо: сбой одного
не отменяет остальные, статус каждого записывается в реакцию.
"""

import html
from datetime import datetime

STATUS_PENDING = "pending"
STATUS_APPLIED = "applied"
STATUS_FAILED = "failed"
STATUS_CONFLICT = "conflict"  # задачу изменили после предложения: молча не перезаписываем
STATUS_SKIPPED = "skipped"


def select_actions(actions, action_ids):
    """Выбранные пользователем действия, ещё не применённые. Чужие и неизвестные id игнорируются."""
    wanted = {str(value) for value in (action_ids or [])}
    return [
        action for action in actions
        if str(action.get("id")) in wanted and action.get("status", STATUS_PENDING) == STATUS_PENDING
    ]


def message_html(text):
    """Обычный текст как абзацы чата."""
    parts = [part.strip() for part in str(text or "").split("\n") if part.strip()]
    return "".join(f"<p>{html.escape(part)}</p>" for part in parts)


def apply_due_date(action, user_id, setter, load_due):
    """Меняет срок. load_due(task_id) возвращает текущий срок задачи (date или None)."""
    try:
        new_due = datetime.strptime(str(action["to"]), "%Y-%m-%d").date()
        expected = datetime.strptime(str(action["from"]), "%Y-%m-%d").date() if action.get("from") else None
        task_id, project_id = int(action["taskId"]), int(action["projectId"])
    except (KeyError, TypeError, ValueError):
        return STATUS_FAILED
    if load_due(task_id) != expected:
        return STATUS_CONFLICT
    try:
        setter(project_id=project_id, task_id=task_id, user_id=user_id, date_to=new_due)
    except Exception:  # TaskDateError: нет прав, задачи нет, сбой базы
        return STATUS_FAILED
    return STATUS_APPLIED


def apply_status(action, post, load_column):
    """Переносит задачу в другой статус штатным роутом. Если задачу уже двигали после предложения — conflict."""
    try:
        task_id, project_id, column_id = int(action["taskId"]), int(action["projectId"]), int(action["columnId"])
        expected = action.get("fromColumnId")
        expected = int(expected) if expected is not None else None
    except (KeyError, TypeError, ValueError):
        return STATUS_FAILED
    if load_column(task_id) != expected:
        return STATUS_CONFLICT
    payload = {
        "projectId": project_id, "taskId": task_id, "targetColumnId": column_id,
        "destinationPosition": 0, "currentColumnId": expected,
    }
    return STATUS_APPLIED if post("/api/update_task_column", payload) else STATUS_FAILED


def apply_assign(action, post):
    """Назначает ответственного штатным роутом (повторное назначение безвредно)."""
    try:
        payload = {
            "projectId": int(action["projectId"]), "taskId": int(action["taskId"]),
            "userId": int(action["userId"]), "isResponsible": True,
        }
    except (KeyError, TypeError, ValueError):
        return STATUS_FAILED
    return STATUS_APPLIED if post("/api/assign_task_responsible", payload) else STATUS_FAILED


def apply_create(action, post):
    """Создаёт задачу штатным роутом."""
    try:
        task = {"name": str(action["taskName"])}
        project_id = int(action["projectId"])
    except (KeyError, TypeError, ValueError):
        return STATUS_FAILED
    if action.get("to"):
        task["dateTo"] = action["to"]
    if action.get("userId"):
        task["assigneeId"] = int(action["userId"])
    if action.get("description"):
        from services.voice_draft import description_html

        task["description"] = description_html(action["description"])
    body = post("/api/add_task", {"projectId": project_id, "taskObj": task})
    if not body:
        return STATUS_FAILED
    created = (body.get("taskData") or {}) if isinstance(body, dict) else {}
    created_id = created.get("id") or created.get("taskId")
    if created_id:
        action["resultTaskId"] = int(created_id)  # по нему приложение открывает новую задачу
    return STATUS_APPLIED


def apply_actions(actions, selected_ids, user_id, *, setter, load_due, send_message, post=None, load_column=None):
    """Применяет выбранные действия; возвращает копию списка с обновлёнными статусами.

    Сообщение уходит только если срок главной задачи не провалился: иначе в чат попало бы
    «срок переносится», которого на деле нет.
    """
    result = [dict(action) for action in actions]
    chosen = {str(action["id"]) for action in select_actions(result, selected_ids)}
    due_failed = False
    for action in result:
        if str(action["id"]) not in chosen or action.get("type") != "set_due_date":
            continue
        action["status"] = apply_due_date(action, user_id, setter, load_due)
        if action["id"] == "due" and action["status"] != STATUS_APPLIED:
            due_failed = True
    for action in result:
        if str(action["id"]) not in chosen:
            continue
        if action.get("type") == "set_status" and post and load_column:
            action["status"] = apply_status(action, post, load_column)
        elif action.get("type") == "create_task" and post:
            action["status"] = apply_create(action, post)
        elif action.get("type") == "assign" and post:
            action["status"] = apply_assign(action, post)
    for action in result:
        if str(action["id"]) not in chosen or action.get("type") != "send_message":
            continue
        if due_failed:
            action["status"] = STATUS_SKIPPED
            continue
        action["status"] = STATUS_APPLIED if send_message(action) else STATUS_FAILED
    return result

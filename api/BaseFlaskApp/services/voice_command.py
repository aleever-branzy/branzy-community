"""Функция команды голосового агента: «перенеси задачу в готово», «назначь Ивана», «срок на пятницу».

Агент только предлагает действие со значением «было → стало»; выполняет его API после нажатия
пользователя (services/voice_apply.py). Названия статусов и людей сопоставляются кодом, а не
моделью: при неоднозначности агент переспрашивает, а не угадывает.
"""

import difflib
from datetime import datetime

from services.voice_tasks import parse_json_object

OP_STATUS = "set_status"
OP_DUE = "set_due_date"
OP_ASSIGN = "assign"
OP_CREATE = "create_task"
ACTION_STATUS = "set_status"
ACTION_ASSIGN = "assign"
ACTION_CREATE = "create_task"
FUZZY_CUTOFF = 0.75

EXTRACT_PROMPT = """Ты разбираешь прямую просьбу пользователя трекера задач. Сегодня {today}.
Фраза могла быть распознана с ошибками. Ответь JSON:
{{"op": "create_task" | "set_status" | "set_due_date" | "assign" | "other",
  "title": "название новой задачи, для create_task: коротко, как её назвал бы человек",
  "project": "в каком проекте завести, если сказано, иначе пусто",
  "description": "подробности новой задачи, если были, иначе пусто",
  "subject": "какая задача: название или предмет, 2–6 слов, без статуса, даты и имени",
  "status": "название статуса (колонки), для set_status",
  "date": "YYYY-MM-DD, для set_due_date и create_task; «в пятницу», «завтра» считай от сегодняшней даты",
  "person": "имя человека, для assign и create_task (кому поручить), иначе пусто"}}
create_task: «заведи задачу позвонить подрядчику до пятницы», «создай задачу проверить договор для Ивана».
set_status: «перенеси задачу в готово», «поставь в разработку».
set_due_date: «срок по договору на пятницу».
assign: «назначь Ивана на задачу».
Всё остальное — other."""


def parse_command(raw, today):
    """Разбор ответа модели; None, если ответ негодный или не хватает данных для операции."""
    data = parse_json_object(raw)
    if data is None:
        return None
    op = data.get("op") if data.get("op") in (OP_STATUS, OP_DUE, OP_ASSIGN) else "other"
    clean = lambda key, limit: " ".join(str(data.get(key) or "").split())[:limit]  # noqa: E731
    op = OP_CREATE if data.get("op") == OP_CREATE else op
    result = {
        "op": op, "subject": clean("subject", 120), "status": clean("status", 80), "person": clean("person", 80), "date": None,
        "title": clean("title", 199), "project": clean("project", 120), "description": clean("description", 2000),
    }
    if op in (OP_DUE, OP_CREATE):
        try:
            result["date"] = datetime.strptime(str(data.get("date")), "%Y-%m-%d").date()
        except ValueError:
            result["date"] = None
        if result["date"] is not None and result["date"] < today:
            result["date"] = None
    if op == OP_CREATE:
        if not result["title"]:
            result["op"] = "other"
        return result
    needed = {OP_STATUS: result["status"], OP_DUE: result["date"], OP_ASSIGN: result["person"]}.get(op)
    if op != "other" and (not result["subject"] or not needed):
        result["op"] = "other"
    return result


def resolve_column(name, columns):
    """Статус по названию: точное совпадение, затем вхождение, затем похожее. -> (колонка, None) или (None, причина)."""
    wanted = " ".join(str(name or "").casefold().split())
    if not wanted:
        return None, "no_name"
    named = [(column, str(column["name"]).casefold()) for column in columns]
    exact = [column for column, title in named if title == wanted]
    if len(exact) == 1:
        return exact[0], None
    contains = [column for column, title in named if wanted in title or title in wanted]
    if len(contains) == 1:
        return contains[0], None
    if len(contains) > 1:
        return None, "ambiguous"
    scored = sorted(
        ((difflib.SequenceMatcher(None, wanted, title).ratio(), column) for column, title in named),
        key=lambda pair: -pair[0],
    )
    if scored and scored[0][0] >= FUZZY_CUTOFF and (len(scored) == 1 or scored[1][0] < scored[0][0] - 0.1):
        return scored[0][1], None
    return None, "not_found"


def _token_matches(query, token):
    return (
        token.startswith(query)
        or (len(query) >= 4 and token.startswith(query[:-1]))
        or (len(query) >= 5 and token.startswith(query[:-2]))
    )


def resolve_person(name, people):
    """Человек из состава проекта по имени (падежи терпимы: «Ивана» → Иван). -> (человек, None) или (None, причина)."""
    queries = str(name or "").casefold().split()
    if not queries:
        return None, "no_name"
    found = [
        person for person in people
        if all(any(_token_matches(query, token) for token in str(person["name"]).casefold().split()) for query in queries)
    ]
    if len(found) == 1:
        return found[0], None
    return (None, "ambiguous") if found else (None, "not_found")


def _action(action_id, action_type, task, **fields):
    return {
        "id": action_id, "type": action_type, "selected": True, "status": "pending",
        "taskId": task["id"], "projectId": task["projectId"], "taskName": task["name"], **fields,
    }


def status_action(task, column):
    return _action("cmd", ACTION_STATUS, task, columnId=column["id"], fromColumnId=task.get("columnId"),
                   **{"from": task.get("column") or None, "to": column["name"]})


def due_action(task, new_due):
    old = task.get("date_to")
    return _action("cmd", OP_DUE, task, **{"from": old.isoformat() if old else None, "to": new_due.isoformat()})


def assign_action(task, person):
    return _action("cmd", ACTION_ASSIGN, task, userId=person["id"], userName=person["name"])


def create_action(project, title, new_due, person, description, related=None):
    """Новая задача. Название проекта хранится в действии, чтобы карточка показала, куда она попадёт."""
    return {
        "id": "cmd", "type": ACTION_CREATE, "selected": True, "status": "pending",
        "projectId": project["id"], "projectName": project["name"], "taskName": title,
        "to": new_due.isoformat() if new_due else None, "description": description or None,
        "userId": person["id"] if person else None, "userName": person["name"] if person else None,
        "related": related or [],
    }


# ------------------------------------------------------------ база


def project_columns(project_id):
    from db_config.config import ColumnDbTable

    rows = ColumnDbTable.query.filter(ColumnDbTable.project_id == project_id, ColumnDbTable.is_deleted.isnot(True)).order_by(ColumnDbTable.order_id).all()
    return [{"id": int(row.id), "name": row.name or ""} for row in rows]


def project_people(project_id):
    from db_config.config import UserDbTable, UserProjectLinkDbTable, db

    rows = (
        db.session.query(UserDbTable.id, UserDbTable.first_name, UserDbTable.second_name)
        .join(UserProjectLinkDbTable, UserProjectLinkDbTable.user_id == UserDbTable.id)
        .filter(UserProjectLinkDbTable.project_id == project_id, UserDbTable.is_active.isnot(False))
        .all()
    )
    return [{"id": int(row[0]), "name": " ".join(part for part in row[1:] if part)} for row in rows]


def user_projects(user_id):
    """Проекты пользователя: недавно открытые первыми (по ним выбираем проект, если он не назван)."""
    from db_config.config import ProjectDbTable, UserProjectLinkDbTable, db

    rows = (
        db.session.query(ProjectDbTable.id, ProjectDbTable.name)
        .join(UserProjectLinkDbTable, UserProjectLinkDbTable.project_id == ProjectDbTable.id)
        .filter(UserProjectLinkDbTable.user_id == user_id, ProjectDbTable.deleted.is_(False))
        .order_by(UserProjectLinkDbTable.last_visit_date.desc().nullslast())
        .all()
    )
    return [{"id": int(row[0]), "name": row[1] or ""} for row in rows]

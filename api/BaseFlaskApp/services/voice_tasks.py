"""Общее для функций голосового агента: поиск задач по смыслу, выбор одной из кандидатов, факты о задачах.

Диспетчер ничего из этого не знает: каждая функция (новости, анализ, команда) берёт то, что ей нужно.
Чистые функции (разбор ответа модели, чистка HTML, оформление фактов) покрыты тестами.
"""

import json
import os
import re
from html import unescape

MAX_CANDIDATES = 8
MIN_CONFIDENCE = 0.6
SEARCH_TIMEOUT_SECONDS = 5
MESSAGES_PER_TASK = 8
MESSAGE_CHARS = 300
DESCRIPTION_CHARS = 500

PICK_PROMPT = """Пользователь сообщил: «{text}». Предмет новости: «{subject}».
Ниже задачи-кандидаты. Выбери ту, о которой речь. Ответь JSON:
{{"task_id": число или null, "confidence": число от 0 до 1}}
Если ни одна явно не подходит или подходят две и больше разных, верни task_id=null."""


def parse_pick(raw, candidate_ids):
    """Выбор задачи из ответа модели: id или None (не уверена, нет в списке, уверенность мала)."""
    try:
        data = json.loads(str(raw or "").strip())
        task_id = data.get("task_id")
        confidence = float(data.get("confidence") or 0)
    except (ValueError, AttributeError, TypeError):
        return None
    if task_id is None or confidence < MIN_CONFIDENCE:
        return None
    try:
        task_id = int(task_id)
    except (TypeError, ValueError):
        return None
    return task_id if task_id in set(candidate_ids) else None


def user_project_ids(user_id):
    from db_config.config import ProjectDbTable, UserProjectLinkDbTable, db

    rows = (
        db.session.query(UserProjectLinkDbTable.project_id)
        .join(ProjectDbTable, ProjectDbTable.id == UserProjectLinkDbTable.project_id)
        .filter(UserProjectLinkDbTable.user_id == user_id, ProjectDbTable.deleted.is_(False))
        .all()
    )
    return sorted({int(row[0]) for row in rows})


# Глаголы и слова-пустышки: по ним в названиях совпадает половина задач, смысла в таком поиске нет.
GENERIC_STEMS = ("добав", "сдела", "созда", "завес", "задач", "нужн", "надо", "подготов", "провер", "нов")


def search_stems(subject, min_length=3):
    """Основы слов запроса для поиска по названию: без окончаний, чтобы «поставке» находило «Поставка»."""
    stems = []
    for word in re.findall(r"[\w-]+", str(subject or "").casefold()):
        if len(word) < min_length:
            continue
        stem = word[:-2] if len(word) >= 6 else word[:-1] if len(word) >= 4 else word
        if stem.startswith(GENERIC_STEMS):
            continue
        if stem not in stems:
            stems.append(stem)
    return stems


def rank_by_stems(names_by_id, stems):
    """id задач по убыванию числа совпавших основ; задачи без совпадений отбрасываются."""
    scored = []
    for task_id, name in names_by_id.items():
        lowered = str(name or "").casefold()
        hits = sum(1 for stem in stems if stem in lowered)
        if hits:
            scored.append((-hits, task_id))
    return [task_id for _, task_id in sorted(scored)]


def search_ids_in_database(project_ids, subject):
    """Запасной поиск по названиям, когда сервис поиска по смыслу недоступен."""
    from sqlalchemy import or_

    from db_config.config import TaskDbTable, db

    stems = search_stems(subject)
    if not stems:
        return []
    rows = (
        db.session.query(TaskDbTable.id, TaskDbTable.name)
        .filter(
            TaskDbTable.project_id.in_(project_ids),
            TaskDbTable.deleted.is_(False),
            or_(*[TaskDbTable.name.ilike(f"%{stem}%") for stem in stems]),
        )
        .limit(200)
        .all()
    )
    return rank_by_stems({task_id: name for task_id, name in rows}, stems)[:MAX_CANDIDATES]


def search_ids(project_ids, subject):
    """id подходящих задач: поиск по смыслу, а если сервис не отвечает — по названиям из базы."""
    import logging

    import requests

    url = os.environ.get("KNOWLEDGE_SEARCH_SERVICE_URL", "http://localhost:5078").rstrip("/")
    try:
        response = requests.post(
            f"{url}/find_tasks",
            json={"q": subject, "project_ids": project_ids, "offset": 0, "limit": MAX_CANDIDATES},
            timeout=SEARCH_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        items = response.json().get("tasks", [])
    except (requests.RequestException, ValueError):
        logging.getLogger("voice_agent").warning("knowledge search unavailable, falling back to task names")
        return search_ids_in_database(project_ids, subject)
    ids = []
    for item in items:
        try:
            ids.append(int(item.get("id")))
        except (TypeError, ValueError):
            continue
    return ids


def find_candidates(user_id, subject):
    """Задачи пользователя, подходящие под предмет новости: поиск, затем данные из базы."""
    from db_config.config import ColumnDbTable, ProjectDbTable, TaskDbTable, db
    from support_functions import is_task_in_finished_column

    project_ids = user_project_ids(user_id)
    if not project_ids or not subject:
        return []
    ids = search_ids(project_ids, subject)
    if not ids:
        return []
    rows = (
        db.session.query(TaskDbTable, ProjectDbTable.name, ColumnDbTable.name)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(TaskDbTable.id.in_(ids), TaskDbTable.deleted.is_(False))
        .all()
    )
    by_id = {task.id: (task, project, column) for task, project, column in rows}
    result = []
    for task_id in ids:
        if task_id not in by_id:
            continue
        task, project, column = by_id[task_id]
        result.append({
            "id": int(task.id),
            "projectId": int(task.project_id),
            "name": task.name or "",
            "project": project or "",
            "column": column or "",
            "columnId": int(task.column_id) if task.column_id is not None else None,
            "phase": task.phase.name if task.phase else "",
            "date_to": task.date_to,
            "finished": bool(is_task_in_finished_column(task)),
        })
    return result




# ------------------------------------------------------------ факты о задачах


def strip_html(value):
    """Текст сообщения или описания без разметки, одной строкой."""
    text = re.sub(r"<[^>]+>", " ", str(value or ""))
    return " ".join(unescape(text).split())


def shorten(value, limit):
    text = strip_html(value)
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def format_facts(task, owners, messages, description=""):
    """Карточка задачи для модели: только то, что лежит в базе. Пустое честно помечено."""
    due = task["date_to"].strftime("%d.%m.%Y") if task.get("date_to") else "нет"
    lines = [
        f"Задача {task['id']}: «{task['name']}»",
        f"Проект: {task['project'] or '—'}; этап: {task.get('phase') or '—'}; статус: {task.get('column') or '—'}",
        f"Срок: {due}",
        *([f"Завершена: {'да' if task['finished'] else 'нет'}"] if "finished" in task else []),
        f"Отвечают: {', '.join(owners) if owners else 'никто не назначен'}",
        f"Описание: {shorten(description, DESCRIPTION_CHARS) or 'пусто'}",
    ]
    if messages:
        lines.append("Последние сообщения в чате задачи (старые сверху):")
        lines.extend(f"- {item['author']}, {item['date']}: {shorten(item['text'], MESSAGE_CHARS)}" for item in messages)
    else:
        lines.append("Сообщений в чате задачи нет")
    return "\n".join(lines)


def parse_json_object(raw):
    try:
        data = json.loads(str(raw or "").strip())
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def load_facts(task_ids):
    """По id задачи: (ответственные, последние сообщения чата, текст описания)."""
    from db_config.config import MessagesDbTable, TaskDbTable, UserDbTable, UserTaskLinkDbTable, db
    from services.task_documents import get_main_document

    result = {}
    for task_id in task_ids:
        task = db.session.get(TaskDbTable, int(task_id))
        if task is None or task.deleted:
            continue
        owner_rows = (
            db.session.query(UserDbTable.first_name, UserDbTable.second_name)
            .join(UserTaskLinkDbTable, UserTaskLinkDbTable.user_id == UserDbTable.id)
            .filter(UserTaskLinkDbTable.task_id == task.id, UserTaskLinkDbTable.is_responsible.is_(True))
            .all()
        )
        owners = [" ".join(part for part in row if part) for row in owner_rows]
        message_rows = (
            db.session.query(MessagesDbTable, UserDbTable.first_name)
            .outerjoin(UserDbTable, UserDbTable.id == MessagesDbTable.user_id)
            .filter(MessagesDbTable.task_id == task.id, MessagesDbTable.kind == "message")
            .order_by(MessagesDbTable.registration_datetime.desc())
            .limit(MESSAGES_PER_TASK)
            .all()
        )
        messages = [
            {
                "author": name or "—",
                "date": row.registration_datetime.strftime("%d.%m") if row.registration_datetime else "",
                "text": row.message,
            }
            for row, name in reversed(message_rows)
        ]
        main = get_main_document(task.id)
        result[int(task.id)] = (owners, messages, (main.description if main is not None else "") or "")
    return result


def open_tasks_due_by(user_id, last_day):
    """Открытые задачи, где пользователь отвечает, со сроком не позже last_day (включая просроченные)."""
    from db_config.config import ColumnDbTable, ProjectDbTable, TaskDbTable, UserTaskLinkDbTable, db
    from support_functions import is_task_in_finished_column

    rows = (
        db.session.query(TaskDbTable, ProjectDbTable.name, ColumnDbTable.name)
        .join(UserTaskLinkDbTable, UserTaskLinkDbTable.task_id == TaskDbTable.id)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(
            UserTaskLinkDbTable.user_id == user_id,
            UserTaskLinkDbTable.is_responsible.is_(True),
            TaskDbTable.deleted.is_(False),
            TaskDbTable.date_to.isnot(None),
            TaskDbTable.date_to <= last_day,
        )
        .order_by(TaskDbTable.date_to.asc())
        .limit(30)
        .all()
    )
    return [
        {"id": int(task.id), "projectId": int(task.project_id), "name": task.name or "", "project": project or "",
         "column": column or "", "phase": "", "date_to": task.date_to}
        for task, project, column in rows
        if not is_task_in_finished_column(task)
    ]

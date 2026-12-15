"""Функция команды: разбирает прямую просьбу и предлагает одно действие. Меняет данные только API после подтверждения."""

from datetime import date

import logging

from llm import ask, choose_task, reply
from services import voice_command as command
from services import voice_draft as draft
from services import voice_tasks as tasks_lib


log = logging.getLogger("voice_agent")


def run(user_id, text):
    today = date.today()
    parsed = command.parse_command(ask(command.EXTRACT_PROMPT.format(today=today.isoformat()), text), today)
    if parsed is None or parsed["op"] == "other":
        return reply("Такую команду пока не умею: могу завести задачу, сменить статус, срок или ответственного.")

    if parsed["op"] == command.OP_CREATE:
        return create(user_id, text, parsed)

    task, clarification = choose_task(text, parsed["subject"], tasks_lib.find_candidates(user_id, parsed["subject"]))
    if clarification is not None:
        return clarification
    label = f"«{task['name']}» ({task['project']})"

    if parsed["op"] == command.OP_STATUS:
        column, reason = command.resolve_column(parsed["status"], command.project_columns(task["projectId"]))
        if column is None:
            names = ", ".join(f"«{item['name']}»" for item in command.project_columns(task["projectId"]))
            return reply(f"В проекте нет однозначного статуса «{parsed['status']}». Есть: {names}." if reason == "not_found"
                         else f"Под «{parsed['status']}» подходит несколько статусов: {names}. Назовите точнее.")
        if column["id"] == task.get("columnId"):
            return reply(f"Задача {label} уже в статусе «{column['name']}».")
        return reply(f"Задача {label}: статус «{task['column'] or '—'}» → «{column['name']}».", [command.status_action(task, column)])

    if parsed["op"] == command.OP_DUE:
        if task["date_to"] == parsed["date"]:
            return reply(f"У задачи {label} срок уже {parsed['date'].strftime('%d.%m.%Y')}.")
        old = f"с {task['date_to'].strftime('%d.%m')} " if task["date_to"] else ""
        return reply(f"Задача {label}: срок {old}на {parsed['date'].strftime('%d.%m')}.", [command.due_action(task, parsed["date"])])

    person, reason = command.resolve_person(parsed["person"], command.project_people(task["projectId"]))
    if person is None:
        return reply(f"В проекте задачи нет человека «{parsed['person']}»." if reason == "not_found"
                     else f"Под «{parsed['person']}» подходит несколько человек. Назовите имя и фамилию.")
    return reply(f"Задача {label}: назначить ответственным — {person['name']}.", [command.assign_action(task, person)])


def create(user_id, text, parsed):
    """Новая задача: проект называет пользователь, иначе берём тот, что открывали последним."""
    projects = command.user_projects(user_id)
    if not projects:
        return reply("У вас нет проектов, в которых можно завести задачу.")
    if parsed["project"]:
        project, reason = command.resolve_column(parsed["project"], projects)
        if project is None:
            names = ", ".join(f"«{item['name']}»" for item in projects[:6])
            return reply(f"Не нашёл проект «{parsed['project']}». Ваши проекты: {names}." if reason == "not_found"
                         else f"Под «{parsed['project']}» подходит несколько проектов. Назовите точнее.")
    else:
        project = projects[0]

    person = None
    if parsed["person"]:
        person, reason = command.resolve_person(parsed["person"], command.project_people(project["id"]))
        if person is None:
            return reply(f"В проекте «{project['name']}» нет человека «{parsed['person']}»." if reason == "not_found"
                         else f"Под «{parsed['person']}» подходит несколько человек. Назовите имя и фамилию.")

    title, description, related = draft_text(user_id, text, parsed, project)
    parts = [f"Черновик задачи «{title}» в проекте «{project['name']}»"]
    if parsed["date"]:
        parts.append(f"срок {parsed['date'].strftime('%d.%m')}")
    if person:
        parts.append(f"ответственный {person['name']}")
    summary = ", ".join(parts) + "."
    if not parsed["project"]:
        summary += " Проект выбран по последнему открытому."
    if related:
        summary += " Описание составлено по похожим задачам."
    summary += " Прочитайте и скажите, что поправить."
    return reply(summary, [command.create_action(project, title, parsed["date"], person, description, related)])


def draft_text(user_id, text, parsed, project):
    """Название и описание: смотрим похожие задачи (что готово, что решали) и пишем описание по ним.

    Если модель не ответила по делу, остаётся то, что сказал пользователь.
    """
    fallback = (parsed["title"], parsed["description"], [])
    try:
        related = tasks_lib.find_candidates(user_id, parsed["title"])[: draft.RELATED_TASKS]
        loaded = tasks_lib.load_facts([item["id"] for item in related])
        facts = "\n\n".join(
            tasks_lib.format_facts(item, *loaded[item["id"]]) for item in related if item["id"] in loaded
        ) or "Похожих задач не нашлось."
        result = draft.parse_draft(ask(draft.DRAFT_PROMPT.format(text=text, project=project["name"], facts=facts), "Составь черновик."))
    except Exception:
        log.exception("voice agent: drafting failed, keeping the dictated text")
        return fallback
    if result is None:
        return fallback
    return result["title"], result["description"], draft.related_summary(related)

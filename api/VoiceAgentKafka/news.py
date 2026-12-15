"""Функция новостей: находит задачу, о которой сообщил пользователь, и предлагает правки.

Сейчас понимает перенос срока («поставка переносится на 24-е»). Другие новости получают честный
ответ «пока не умею», ничего не теряется: ввод остаётся в ленте.
"""

from datetime import date

from llm import ask, choose_task, reply
from services import voice_command as command
from services import voice_news as news
from services import voice_tasks as tasks_lib


def run(user_id, text):
    today = date.today()
    extracted = news.parse_extraction(ask(news.EXTRACT_PROMPT.format(today=today.isoformat()), text), today)
    if extracted is None or extracted["change"] == "other":
        return reply("Это новость, но я не понял, к какой работе она относится. Назовите задачу или проект.")

    candidates = tasks_lib.find_candidates(user_id, extracted["subject"])
    task, clarification = choose_task(text, extracted["subject"], candidates)
    if clarification is not None:
        return clarification

    if extracted["change"] == "update":
        return update(task, extracted)

    new_due = extracted["new_date"]
    old_due = task["date_to"]
    if old_due == new_due:
        return reply(f"У задачи «{task['name']}» срок уже {new_due.strftime('%d.%m.%Y')}.")

    shifted = news.plan_dependents(old_due, new_due, news.load_dependents(task['id'])) if old_due else []
    actions = news.build_actions(task, old_due, new_due, extracted["reason"], shifted, news.task_chat_id(task['id']))
    when = f"с {old_due.strftime('%d.%m')} на {new_due.strftime('%d.%m')}" if old_due else f"на {new_due.strftime('%d.%m')}"
    summary = f"Задача «{task['name']}» ({task['project']}): срок {when}."
    if shifted:
        summary += f" Ждут её и попадают под сдвиг: {len(shifted)}."
    return reply(summary, actions)


def update(task, extracted):
    """Новость без срока: заметка в чат задачи, а если из фразы ясно, что задача сделана или отменена, и смена статуса."""
    status_action = None
    if extracted["status"]:
        column, _ = command.resolve_column(extracted["status"], command.project_columns(task["projectId"]))
        if column is not None and column["id"] != task.get("columnId"):
            status_action = command.status_action(task, column)
    actions = news.update_actions(task, extracted["note"], news.task_chat_id(task["id"]), status_action)
    summary = f"Задача «{task['name']}» ({task['project']}): записать новость в чат задачи."
    if status_action is not None:
        summary += f" Статус «{task['column'] or '—'}» → «{status_action['to']}»."
    return reply(summary, actions)

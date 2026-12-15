"""Правка черновика новой задачи голосом: «добавь про тесты», «назови иначе», «срок на пятницу».

Черновик остаётся одним: прежняя карточка скрывается, вместо неё появляется обновлённая.
Задача по-прежнему создаётся только после «Применить».
"""

from datetime import date

from llm import ask, reply
from services import voice_command as command
from services import voice_draft as draft
from services import voice_inputs as voice


def run(user_id, text, source):
    action = voice.draft_action(source.reply)
    if action is None:
        return reply("Черновика для правки не осталось. Скажите, какую задачу завести.")
    today = date.today()
    current_due = action.get("to")
    prompt = draft.REVISE_PROMPT.format(
        today=today.isoformat(), title=action["taskName"], project=action.get("projectName") or "—",
        person=action.get("userName") or "не назначен", date=current_due or "нет",
        description=action.get("description") or "пусто", instruction=text,
    )
    revised = draft.parse_revision(ask(prompt, "Обнови черновик."), today)
    if revised is None:
        return reply("Не получилось применить правку. Скажите, что изменить, ещё раз.")

    project = {"id": action["projectId"], "name": action.get("projectName") or ""}
    if revised["project"]:
        found, _ = command.resolve_column(revised["project"], command.user_projects(user_id))
        if found is None:
            return reply(f"Не нашёл проект «{revised['project']}», черновик оставил как был.")
        project = found
    person = {"id": action["userId"], "name": action.get("userName") or ""} if action.get("userId") else None
    if revised["person"]:
        person, _ = command.resolve_person(revised["person"], command.project_people(project["id"]))
        if person is None:
            return reply(f"В проекте «{project['name']}» нет человека «{revised['person']}», черновик оставил как был.")
    new_due = None if revised["clear_date"] else revised["date"] or (date.fromisoformat(current_due) if current_due else None)

    source.dismissed = True  # старый черновик заменён новым, в окошке остаётся один
    summary = f"Обновил черновик «{revised['title']}». Прочитайте и скажите, что ещё поправить."
    return reply(summary, [command.create_action(project, revised["title"], new_due, person, revised["description"], action.get("related"))])

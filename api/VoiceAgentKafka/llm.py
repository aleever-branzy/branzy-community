"""Один вызов модели с ответом-JSON: общий для функций агента."""

from services.openai_client import GPT_MODEL
from services.openai_tracked_client import tracked_client


def ask(system, user):
    completion = tracked_client.chat_completions_create(
        model=GPT_MODEL,
        response_format={"type": "json_object"},
        reasoning_effort="low",
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
    )
    return completion.choices[0].message.content


def reply(summary, actions=None):
    """Реакция агента: текст и список предлагаемых действий."""
    return {"summary": summary, "actions": actions or []}


def choose_task(text, subject, candidates):
    """Выбор одной задачи из кандидатов. Возвращает (задача, None) или (None, реакция с уточнением)."""
    from services import voice_tasks as tasks_lib

    if not candidates:
        return None, reply(f"Не нашёл задачу по запросу «{subject}». Назовите проект или задачу точнее.")
    listing = "\n".join(
        f"- id {item['id']}: «{item['name']}» (проект «{item['project']}», этап «{item['phase'] or '—'}», "
        f"статус «{item['column'] or '—'}», срок {item['date_to'] or 'нет'})"
        for item in candidates
    )
    task_id = tasks_lib.parse_pick(
        ask(tasks_lib.PICK_PROMPT.format(text=text, subject=subject), listing),
        [item["id"] for item in candidates],
    )
    if task_id is None:
        names = "; ".join(f"«{item['name']}» ({item['project']})" for item in candidates[:3])
        return None, reply(f"Не уверен, о какой задаче речь. Похожие: {names}. Назовите точнее.")
    return next(item for item in candidates if item["id"] == task_id), None

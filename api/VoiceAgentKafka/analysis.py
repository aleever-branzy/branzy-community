"""Функция анализа: отвечает на вопрос по данным Branzy. Ничего не меняет, подтверждение не нужно."""

from llm import ask, reply
from services import voice_analysis as analysis
from services import voice_tasks as tasks_lib


def run(user_id, text):
    extracted = analysis.parse_extraction(ask(analysis.EXTRACT_PROMPT, text))
    if extracted is None:
        return reply("Не понял, о чём вопрос. Назовите задачу или проект.")

    today = analysis.today()
    if extracted["mode"] == analysis.MODE_DEADLINES:
        tasks = tasks_lib.open_tasks_due_by(user_id, analysis.last_day(today, extracted["days"]))
        return reply(analysis.deadlines_summary(tasks, today, extracted["days"]))

    candidates = tasks_lib.find_candidates(user_id, extracted["subject"])[: analysis.FACT_TASKS]
    if not candidates:
        return reply(f"Не нашёл в ваших проектах ничего по запросу «{extracted['subject']}».")
    loaded = tasks_lib.load_facts([item["id"] for item in candidates])
    facts = "\n\n".join(
        tasks_lib.format_facts(item, *loaded[item["id"]]) for item in candidates if item["id"] in loaded
    )
    answer = analysis.parse_answer(ask(analysis.ANSWER_PROMPT.format(text=text, facts=facts), "Ответь по фактам."))
    return reply(answer or "Нашёл задачи, но не смог сформулировать ответ. Откройте их в проекте.")

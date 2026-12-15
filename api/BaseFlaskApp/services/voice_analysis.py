"""Функция анализа голосового агента: вопрос о состоянии работы → ответ по данным Branzy.

Только чтение: ничего не меняется и подтверждение не нужно. Ответ строится из фактов базы
(статус, срок, ответственные, описание, последние сообщения чата), модель ничего не додумывает.
Вопросы о сроках («что горит на этой неделе») считает код без модели.
"""

from datetime import date, timedelta

from services.voice_tasks import parse_json_object

MODE_TASK = "task"
MODE_DEADLINES = "deadlines"
DEFAULT_DAYS = 7
MAX_DAYS = 31
FACT_TASKS = 3
LISTED_TASKS = 12

EXTRACT_PROMPT = """Пользователь трекера задач задаёт вопрос о состоянии работы. Фраза могла быть распознана с ошибками.
Ответь JSON:
{"mode": "task" | "deadlines",
 "subject": "о чём спрашивают: название задачи или предмет, 2–6 слов (для task)",
 "days": число дней вперёд (для deadlines)}
mode=deadlines, если спрашивают, что горит, что просрочено или какие сроки близко у самого пользователя.
mode=task, если спрашивают о конкретной работе, договорённости или результате («сделало ли агентство баннер для КИОН?»)."""

ANSWER_PROMPT = """Ответь на вопрос пользователя только по фактам ниже. Ничего не придумывай.
Если фактов не хватает для ответа, так и скажи и назови, чего не хватает.
Отвечай по-русски, 1–4 предложения, с датами и именами из фактов. Если уместно, назови задачу.
Ответь JSON {{"answer": "..."}}.

Вопрос: «{text}»

Факты:
{facts}"""


def parse_extraction(raw):
    data = parse_json_object(raw)
    if data is None:
        return None
    mode = MODE_DEADLINES if data.get("mode") == MODE_DEADLINES else MODE_TASK
    subject = " ".join(str(data.get("subject") or "").split())[:120]
    try:
        days = int(data.get("days") or DEFAULT_DAYS)
    except (TypeError, ValueError):
        days = DEFAULT_DAYS
    days = min(max(days, 0), MAX_DAYS)
    if mode == MODE_TASK and not subject:
        return None
    return {"mode": mode, "subject": subject, "days": days}


def parse_answer(raw):
    data = parse_json_object(raw)
    answer = " ".join(str((data or {}).get("answer") or "").split())
    return answer[:1200] or None


def last_day(today, days):
    return today + timedelta(days=days)


def deadlines_summary(tasks, today, days):
    """Ответ про сроки: просроченные и ближайшие, считает код."""
    if not tasks:
        return f"Просроченных задач нет, и на ближайшие {days} дн. сроков тоже нет."
    overdue = [item for item in tasks if item["date_to"] < today]
    upcoming = [item for item in tasks if item["date_to"] >= today]

    def line(item):
        delta = (item["date_to"] - today).days
        when = "сегодня" if delta == 0 else f"просрочено на {-delta} дн." if delta < 0 else item["date_to"].strftime("%d.%m")
        return f"«{item['name']}» ({item['project']}) — {when}"

    parts = []
    if overdue:
        parts.append(f"Просрочено {len(overdue)}: " + "; ".join(line(item) for item in overdue[:LISTED_TASKS]) + ".")
    if upcoming:
        parts.append(f"Ближайшие {days} дн., {len(upcoming)}: " + "; ".join(line(item) for item in upcoming[:LISTED_TASKS]) + ".")
    return " ".join(parts)


def today():
    return date.today()

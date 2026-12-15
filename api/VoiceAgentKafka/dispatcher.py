"""Агент-диспетчер: определяет вид ввода и передаёт его нужной функции.

Функции (новости, анализ, команда) лежат в functions/ и подключаются в FUNCTIONS.
Каждая получает пользователя и текст и возвращает реакцию {"summary": str, "actions": [...]}.
Диспетчер и функции сами ничего не меняют: правки вносит API после подтверждения.
"""

import logging

from services import voice_inputs as voice

log = logging.getLogger("voice_agent")

SYSTEM_PROMPT = """Ты определяешь, чем является фраза пользователя трекера задач.
Ответь JSON {"kind": "..."} с одним из значений:
- news: пользователь сообщает, что что-то произошло или изменилось (перенос срока, задержка, решение, новый факт);
- analysis: пользователь спрашивает о состоянии работы или данных («сделало ли агентство баннер?», «что горит на этой неделе?»);
- command: пользователь прямо просит что-то сделать («перенеси задачу в готово», «заведи задачу», «назначь Ивана»);
- unclear: из фразы невозможно понять, что нужно.
Если фраза и сообщает факт, и просит действие, выбери command. Фраза может содержать ошибки распознавания речи."""


REVISE_LINE = """
- revise: пользователь поправляет черновик новой задачи «{title}», который сейчас на экране: уточняет, добавляет или убирает пункты, просит назвать иначе, сменить срок, проект или ответственного. Если фраза просит завести другую задачу или относится к другому делу, это не revise."""


def classify(text, draft_title=None):
    """Вид ввода по тексту; при сбое модели возвращает unclear. draft_title добавляет вид revise, пока на экране черновик."""
    from services.openai_client import GPT_ROUTER_MODEL
    from services.openai_tracked_client import tracked_client

    completion = tracked_client.chat_completions_create(
        model=GPT_ROUTER_MODEL,
        response_format={"type": "json_object"},
        reasoning_effort="low",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT + (REVISE_LINE.format(title=draft_title) if draft_title else "")},
            {"role": "user", "content": text},
        ],
    )
    return voice.parse_kind(completion.choices[0].message.content)


def not_ready(kind):
    """Реакция для вида ввода без функции: непонятную фразу честно возвращаем, остальное ждёт своей функции."""
    if kind == "unclear":
        return {"summary": "Не понял, что нужно сделать. Скажите, что произошло, о чём спросить или что поменять.", "actions": []}
    return {"summary": "", "actions": [], "pending_function": kind}


def run(user_id, text, functions, draft=None):
    """Определяет вид ввода и запускает функцию. Возвращает (kind, reply).

    draft — строка ввода с неприменённым черновиком задачи: пока он есть, фраза может быть его правкой.
    """
    action = voice.draft_action(draft.reply) if draft is not None else None
    kind = classify(text, action["taskName"] if action else None)
    if kind == voice.KIND_REVISE and action is None:
        kind = voice.KIND_UNCLEAR
    function = functions.get(kind)
    if function is None:
        return kind, not_ready(kind)
    if kind == voice.KIND_REVISE:
        return kind, function(user_id, text, draft)
    return kind, function(user_id, text)

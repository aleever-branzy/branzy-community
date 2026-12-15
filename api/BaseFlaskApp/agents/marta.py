"""Марта — агент, отвечающий на вопросы об одной записи (встрече).

Скиллов и роутера нет: на вход приходит запись, вопрос и история диалога,
контекст ответа — протокол и расшифровка этой записи.
"""
from services.openai_client import GPT_MODEL
from services.openai_tracked_client import tracked_client

MARTA_NAME = "Марта"

# Сколько реплик диалога и символов расшифровки отдаём модели.
HISTORY_LIMIT = 12
QUESTION_MAX = 2000
TRANSCRIPT_MAX_CHARS = 120_000

_SYSTEM_PROMPT = """\
Ты Марта — ИИ-ассистент Branzy. Отвечаешь на вопросы об одной конкретной встрече \
(звонке или записи разговора), используя только её протокол и расшифровку ниже.
Правила:
- Отвечай кратко и по делу, на языке вопроса.
- Не выдумывай. Если ответа нет в материалах встречи, так и скажи.
- Называй говорящих по именам, когда это важно. Время реплики можно указать как мм:сс.
- Вопросы не о встрече вежливо верни к теме встречи.

Название встречи: {title}

{protocol_block}Расшифровка:
{transcript_block}"""


def _fmt_time(sec) -> str:
    try:
        total = int(float(sec))
    except (TypeError, ValueError):
        return ""
    return f"{total // 60:02d}:{total % 60:02d}"


def _protocol_block(protocol: dict | None) -> str:
    protocol = protocol or {}
    parts = []
    summary = (protocol.get("summary") or "").strip()
    if summary:
        parts.append(f"Резюме:\n{summary}")
    for key, label in (("facts", "Факты"), ("decisions", "Решения")):
        points = [d for d in (protocol.get(key) or []) if isinstance(d, dict) and d.get("text")]
        if points:
            lines = [
                f"- [{_fmt_time(d.get('at_sec'))}] {d['text']}" if d.get("at_sec") is not None else f"- {d['text']}"
                for d in points
            ]
            parts.append(f"{label}:\n" + "\n".join(lines))
    return ("\n\n".join(parts) + "\n\n") if parts else ""


def _transcript_block(transcript: dict | None, speaker_names: dict[str, str]) -> str:
    doc = transcript or {}
    lines = []
    for seg in doc.get("segments") or []:
        if not isinstance(seg, dict):
            continue
        text = str(seg.get("text") or "").strip()
        if not text:
            continue
        if seg.get("type") == "chat":
            who = speaker_names.get(f"u{seg.get('user_id')}") or "Чат"
            lines.append(f"[{_fmt_time(seg.get('at'))}] {who} (сообщение в чате): {text}")
            continue
        names = [speaker_names.get(str(s)) or "Говорящий" for s in (seg.get("speakers") or [])]
        who = ", ".join(dict.fromkeys(names)) or "Говорящий"
        lines.append(f"[{_fmt_time(seg.get('start'))}] {who}: {text}")
    result = "\n".join(lines)
    if len(result) > TRANSCRIPT_MAX_CHARS:
        result = result[:TRANSCRIPT_MAX_CHARS] + "\n[расшифровка обрезана]"
    return result or "(расшифровка пуста)"


def _clean_history(history) -> list[dict]:
    cleaned = []
    for item in (history or [])[-HISTORY_LIMIT:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = str(item.get("content") or "").strip()[:QUESTION_MAX]
        if role in ("user", "assistant") and content:
            cleaned.append({"role": role, "content": content})
    return cleaned


def answer_about_record(
    *,
    title: str,
    protocol: dict | None,
    transcript: dict | None,
    speaker_names: dict[str, str],
    question: str,
    history: list | None = None,
) -> str:
    """Ответ Марты на вопрос о записи. Исключения LLM пробрасываются вызывающему."""
    system = _SYSTEM_PROMPT.format(
        title=title or "без названия",
        protocol_block=_protocol_block(protocol),
        transcript_block=_transcript_block(transcript, speaker_names),
    )
    messages = [
        {"role": "system", "content": system},
        *_clean_history(history),
        {"role": "user", "content": question[:QUESTION_MAX]},
    ]
    completion = tracked_client.chat_completions_create(
        model=GPT_MODEL, messages=messages, reasoning_effort="low"
    )
    return str(completion.choices[0].message.content or "").strip()

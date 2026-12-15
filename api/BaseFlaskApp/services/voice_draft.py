"""Черновик новой задачи для голосового агента: название и описание, написанные по похожим задачам.

Агент не просто записывает сказанную фразу: он смотрит, что уже сделано рядом, и предлагает описание.
Пользователь читает черновик и правит его голосом; задача создаётся только после «Применить».
Чистые функции (разбор ответов модели, Markdown → HTML) покрыты тестами.
"""

import html
import importlib.util
import os
import re
from datetime import datetime

from services.voice_tasks import parse_json_object

RELATED_TASKS = 4
MAX_TITLE = 199
MAX_DESCRIPTION = 6000

DRAFT_PROMPT = """Ты помогаешь завести задачу в трекере. Пользователь сказал короткую фразу, её мало для хорошего описания.
Ниже его фраза и факты о похожих задачах из его проектов (что уже сделано, что в работе, что решали и как).
Напиши название и описание новой задачи. Ответь JSON {{"title": "...", "description": "..."}}.

Правила:
- Название: коротко и по делу, как назвал бы человек; сохрани смысл фразы.
- Описание в Markdown: «## Цель» (зачем и что должно получиться), «## Контекст» (что уже сделано или решено по похожим задачам, со ссылкой на них по названию), «## Что сделать» (чек-лист «- [ ] …»), «## Готово, когда» (проверяемые критерии). Если раздел нечем наполнить, опусти его.
- Опирайся только на факты ниже и на фразу пользователя. Не выдумывай сроки, имена, цифры и решения. Чего не знаешь, вынеси в раздел «## Уточнить» вопросами.
- Если похожие задачи уже закрывают то, о чём просит пользователь, скажи об этом в «Контексте» (возможно, дубль).
- Описание не длиннее 1500 символов.

Фраза пользователя: «{text}»
Проект новой задачи: «{project}»

Похожие задачи:
{facts}"""

REVISE_PROMPT = """Пользователь правит черновик новой задачи голосом. Учти его правку и верни обновлённый черновик целиком.
Ответь JSON:
{{"title": "название",
  "description": "описание в Markdown, целиком, с учётом правки",
  "project": "название проекта, ТОЛЬКО если просят перенести в другой, иначе пусто",
  "person": "имя ответственного, ТОЛЬКО если просят назначить или сменить, иначе пусто",
  "date": "YYYY-MM-DD, ТОЛЬКО если просят срок, иначе пусто; «clear», если срок просят убрать"}}
Сегодня {today}. Меняй только то, о чём просят; остальной текст сохрани как есть. Не добавляй выдуманных фактов.

Черновик сейчас:
Название: {title}
Проект: {project}
Ответственный: {person}
Срок: {date}
Описание:
{description}

Правка пользователя: «{instruction}»"""


def parse_draft(raw):
    """{title, description} из ответа модели или None, если названия нет."""
    data = parse_json_object(raw)
    if data is None:
        return None
    title = " ".join(str(data.get("title") or "").split())[:MAX_TITLE]
    description = str(data.get("description") or "").strip()[:MAX_DESCRIPTION]
    return {"title": title, "description": description} if title else None


def parse_revision(raw, today):
    """Обновлённый черновик: title/description всегда, project/person/date только если их просили сменить."""
    data = parse_json_object(raw)
    draft = parse_draft(raw) if data is not None else None
    if draft is None:
        return None
    draft["project"] = " ".join(str(data.get("project") or "").split())[:120]
    draft["person"] = " ".join(str(data.get("person") or "").split())[:80]
    raw_date = str(data.get("date") or "").strip()
    draft["clear_date"] = raw_date.lower() == "clear"
    draft["date"] = None
    if raw_date and not draft["clear_date"]:
        try:
            parsed = datetime.strptime(raw_date, "%Y-%m-%d").date()
            draft["date"] = parsed if parsed >= today else None
        except ValueError:
            draft["date"] = None
    return draft


def related_summary(tasks):
    """Короткий список «на что опирались» для карточки: id и название."""
    return [{"id": int(item["id"]), "name": str(item["name"])[:120]} for item in tasks]


# ------------------------------------------------------------ Markdown → HTML описания

_converter = None


def _load_converter():
    """Конвертер MCP-сервера (тот же Markdown, что понимает редактор). None, если файла нет."""
    global _converter
    if _converter is None:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "MCPServer", "rich_text.py")
        try:
            spec = importlib.util.spec_from_file_location("voice_rich_text", path)
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            _converter = module.markdown_to_description
        except Exception:
            _converter = False
    return _converter or None


def plain_markdown_to_html(source):
    """Запасной вариант без конвертера: абзацы, заголовки и списки самым простым образом."""
    parts = []
    for line in str(source or "").splitlines():
        line = line.rstrip()
        if not line.strip():
            continue
        heading = re.match(r"^(#{1,3})\s+(.*)$", line)
        item = re.match(r"^\s*[-*]\s+(?:\[[ xX]\]\s+)?(.*)$", line)
        if heading:
            level = len(heading.group(1)) + 1
            parts.append(f"<h{level}>{html.escape(heading.group(2))}</h{level}>")
        elif item:
            parts.append(f"<p>• {html.escape(item.group(1))}</p>")
        else:
            parts.append(f"<p>{html.escape(line)}</p>")
    return "".join(parts)


def description_html(markdown):
    convert = _load_converter()
    if convert is not None:
        try:
            return convert(str(markdown))[0]
        except Exception:
            pass
    return plain_markdown_to_html(markdown)

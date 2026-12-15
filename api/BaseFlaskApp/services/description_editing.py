import json
import re
from datetime import datetime


# Разумный потолок размера JSON-документа описания (защита от мусора/DoS).
MAX_CONTENT_JSON_BYTES = 2 * 1024 * 1024  # 2 MB


def normalize_incoming_content_json(raw):
    """
    Валидирует входящий JSON RichDocument от клиента и возвращает компактную
    JSON-строку для хранения, либо None (тогда источником остаётся HTML).
    Мы не доверяем содержимому: проверяем разбор, структуру и размер.
    Инлайн-санитизация текста не нужна — рендер на клиенте экранирует текст,
    а параллельный HTML прогоняется через sanitize_task_description_html.
    """
    if raw is None:
        return None

    text = raw if isinstance(raw, str) else None
    if text is None:
        # клиент прислал уже объект — сериализуем сами
        try:
            text = json.dumps(raw, ensure_ascii=False)
        except Exception:
            return None

    text = text.strip()
    if not text:
        return None
    if len(text.encode("utf-8")) > MAX_CONTENT_JSON_BYTES:
        return None

    try:
        parsed = json.loads(text)
    except Exception:
        return None

    if not isinstance(parsed, dict) or not isinstance(parsed.get("blocks"), list):
        return None

    # компактная каноничная форма
    try:
        return json.dumps(parsed, ensure_ascii=False, separators=(",", ":"))
    except Exception:
        return None


VALID_DESCRIPTION_EDITING_METHODS = {"auto", "manual"}
DEFAULT_FAVOURITE_EDITING_METHOD = "auto"

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_HTML_BREAK_RE = re.compile(r"<br\s*/?>", re.IGNORECASE)
_HTML_BLOCK_CLOSE_RE = re.compile(r"</(p|div|li|h[1-6])>", re.IGNORECASE)

def utcnow():
    return datetime.now()


def normalize_description_editing_method(value, fallback=None):
    raw = str(value or "").strip().lower()
    if raw in VALID_DESCRIPTION_EDITING_METHODS:
        return raw
    return fallback


def normalize_favourite_editing_method(value):
    return normalize_description_editing_method(
        value,
        fallback=DEFAULT_FAVOURITE_EDITING_METHOD,
    )


def has_meaningful_description_content(content):
    if not isinstance(content, str):
        return False

    normalized = _HTML_BREAK_RE.sub("\n", content)
    normalized = _HTML_BLOCK_CLOSE_RE.sub("\n", normalized)
    normalized = _HTML_TAG_RE.sub("", normalized)
    normalized = normalized.replace("&nbsp;", " ").strip()
    return len(normalized) > 0


def resolve_persisted_description_editing_method(
    existing_value,
    *,
    previous_content,
    next_content,
    requested_method,
):
    normalized_existing = normalize_description_editing_method(
        existing_value,
        fallback=None,
    )
    if normalized_existing is not None:
        return normalized_existing

    normalized_requested = normalize_description_editing_method(
        requested_method,
        fallback=None,
    )
    if normalized_requested is None:
        return None

    if has_meaningful_description_content(next_content) and not has_meaningful_description_content(previous_content):
        return normalized_requested

    return None


def serialize_description_obj(item):
    """Документ задачи в формате клиента. Версий нет: правится на месте."""
    return {
        "id": item.id if item else 0,
        "taskId": item.task_id if item else None,
        "title": getattr(item, "title", None) if item else None,
        "isMain": bool(getattr(item, "is_main", True)) if item else True,
        "position": int(getattr(item, "position", 0) or 0) if item else 0,
        "content": item.description if item else "",
        "contentJson": getattr(item, "content_json", None) if item else None,
        "editable": True,
        "isStructured": bool(item.is_structured) if item else False,
        "editing_method": normalize_description_editing_method(
            getattr(item, "editing_method", None),
            fallback=None,
        ),
    }

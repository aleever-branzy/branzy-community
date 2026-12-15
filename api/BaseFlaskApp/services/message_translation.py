"""Перевод сообщений чата на язык читателя.

Схема. Каждый участник сам включает в чате «читать на языке X»
(UserChatLinkDbTable.translate_to). Оригинал сообщения хранится один, переводы —
в MessagesDbTable.translations по языкам:

    {"en": {"status": "pending"},
     "ru": {"status": "done", "message": "<html перевода>"},
     "de": {"status": "same"}}          # текст уже на этом языке

Решение «переводить ли» принимается синхронно при отправке, до обращения к OpenAI:
корзина языков = distinct translate_to участников чата без языка автора. В 99%
чатов она пуста — тогда ни Kafka, ни OpenAI, ни записи в translations. Если
корзина не пуста, строка вставляется сразу со статусом pending (клиенты рисуют
«переводится…»), а перевод одним запросом на все языки делается в фоне.
"""
import html
import json
import logging
import re
from datetime import datetime

from db_config.config import MessagesDbTable, UserChatLinkDbTable, db

log = logging.getLogger(__name__)

STATUS_PENDING = "pending"
STATUS_DONE = "done"
STATUS_SAME = "same"
STATUS_FAILED = "failed"

# pending старше этого срока считается упавшим: воркер мог умереть вместе с процессом.
PENDING_TTL_SECONDS = 120
OPENAI_TIMEOUT_SECONDS = 45
CONTEXT_MESSAGES = 3

LANGUAGE_NAMES = {
    "en": "English", "ru": "Russian", "ka": "Georgian", "es": "Spanish",
    "de": "German", "fr": "French", "it": "Italian", "pt": "Portuguese",
    "uk": "Ukrainian", "be": "Belarusian", "kk": "Kazakh", "uz": "Uzbek",
    "az": "Azerbaijani", "hy": "Armenian", "tr": "Turkish", "pl": "Polish",
    "cs": "Czech", "sk": "Slovak", "bg": "Bulgarian", "ro": "Romanian",
    "hu": "Hungarian", "el": "Greek", "sr": "Serbian", "hr": "Croatian",
    "sl": "Slovenian", "lt": "Lithuanian", "lv": "Latvian", "et": "Estonian",
    "fi": "Finnish", "sv": "Swedish", "no": "Norwegian", "da": "Danish",
    "nl": "Dutch", "zh": "Chinese", "ja": "Japanese", "ko": "Korean",
    "vi": "Vietnamese", "th": "Thai", "id": "Indonesian", "ms": "Malay",
    "hi": "Hindi", "bn": "Bengali", "ar": "Arabic", "he": "Hebrew",
    "fa": "Persian", "ur": "Urdu", "ky": "Kyrgyz", "tg": "Tajik",
    "tk": "Turkmen", "mn": "Mongolian",
}

_TAG_RE = re.compile(r"<[^>]+>")
_LETTER_RE = re.compile(r"[^\W\d_]")


def normalize_language(value):
    """'RU', 'ru-RU' -> 'ru'; неизвестный или пустой язык -> None."""
    code = str(value or "").strip().lower().replace("_", "-").split("-")[0]
    return code if code in LANGUAGE_NAMES else None


def _plain_text(html_text):
    return html.unescape(_TAG_RE.sub(" ", html_text or "")).strip()


def has_translatable_text(html_text):
    """Есть ли в сообщении хоть одна буква: эмодзи, числа и ссылки-одиночки не переводим."""
    plain = _plain_text(html_text)
    if not plain:
        return False
    # Голая ссылка/почта без слов — переводить нечего.
    stripped = re.sub(r"https?://\S+|\S+@\S+", " ", plain)
    return bool(_LETTER_RE.search(stripped))


def compute_translation_basket(chat_id, author_user_id=None, written_lang=None):
    """Языки, на которые нужно перевести новое сообщение. Пусто — переводить некому.

    Язык автора вычёркивается целиком: остальные читатели на этом языке и так
    читают оригинал. Если у автора язык не задан (переводчик выключен), в корзину
    попадают все языки, а модель вернёт null для того, на котором текст уже написан.
    written_lang — язык, на котором текст точно написан (после исходящего перевода):
    его тоже вычёркиваем, чтобы не звать модель ради заведомого same.
    """
    rows = (
        db.session.query(UserChatLinkDbTable.translate_to)
        .filter(
            UserChatLinkDbTable.chat_id == int(chat_id),
            UserChatLinkDbTable.translate_to.isnot(None),
            UserChatLinkDbTable.active == True,  # noqa: E712
        )
        .distinct()
        .all()
    )
    langs = {row[0] for row in rows if row[0]}
    langs.discard(written_lang)
    if not langs:
        return []
    if author_user_id:
        author_lang = (
            db.session.query(UserChatLinkDbTable.translate_to)
            .filter(
                UserChatLinkDbTable.chat_id == int(chat_id),
                UserChatLinkDbTable.user_id == int(author_user_id),
            )
            .scalar()
        )
        langs.discard(author_lang)
    return sorted(langs)


def plan_translation(chat_id, author_user_id, message_html, written_lang=None):
    """Возвращает (langs, translations) для вставки строки сообщения.

    translations — готовый JSONB со статусами pending или None, если корзина пуста.
    """
    if not has_translatable_text(message_html):
        return [], None
    langs = compute_translation_basket(chat_id, author_user_id, written_lang)
    if not langs:
        return [], None
    # `at` — когда поставили в очередь: по нему зависший pending читается как failed.
    now = datetime.utcnow().isoformat()
    return langs, {lang: {"status": STATUS_PENDING, "at": now} for lang in langs}


def plan_translation_for_language(message_html, lang):
    """pending-запись для перевода одного сообщения на один язык по запросу читателя."""
    if not lang or not has_translatable_text(message_html):
        return [], None
    return [lang], {lang: {"status": STATUS_PENDING, "at": datetime.utcnow().isoformat()}}


def visible_translations(translations, viewer_lang):
    """Срез translations для читателя: только его язык, зависший pending — как failed."""
    if not translations or not viewer_lang:
        return None
    entry = translations.get(viewer_lang)
    if not isinstance(entry, dict):
        return None
    status = entry.get("status")
    if status == STATUS_PENDING:
        try:
            age = (datetime.utcnow() - datetime.fromisoformat(entry.get("at"))).total_seconds()
        except (TypeError, ValueError):
            age = PENDING_TTL_SECONDS + 1
        if age > PENDING_TTL_SECONDS:
            status = STATUS_FAILED
    out = {"status": status}
    if status == STATUS_DONE:
        out["message"] = entry.get("message") or ""
    return {viewer_lang: out}


def schedule_translation(message_id, langs, source_lang=None):
    """Запускает перевод в фоне; к моменту вызова строка уже закоммичена.

    source_lang — необязательная подсказка «с какого языка», выбранная читателем.
    """
    if not langs:
        return
    from flask import current_app
    from routes.sockets import socketio

    app = current_app._get_current_object()
    socketio.start_background_task(
        _run_translation, app, int(message_id), list(langs), normalize_language(source_lang)
    )


def _build_context(message):
    return _chat_context(message.chat_id, before_id=message.id)


def _chat_context(chat_id, before_id=None):
    query = MessagesDbTable.query.filter(
        MessagesDbTable.chat_id == int(chat_id),
        MessagesDbTable.deleted.is_(False),
        MessagesDbTable.kind == "message",
    )
    if before_id is not None:
        query = query.filter(MessagesDbTable.id < before_id)
    rows = query.order_by(MessagesDbTable.id.desc()).limit(CONTEXT_MESSAGES).all()
    context = []
    for row in reversed(rows):
        plain = _plain_text(row.message)
        if plain:
            context.append(plain[:400])
    return context


_SYSTEM_PROMPT = (
    "You are a translation engine inside a team chat. The user message is a JSON object "
    "with `message` (an HTML fragment written by a chat user), `target_languages` "
    "(ISO 639-1 codes) and optional `previous_messages` (plain text, ONLY to resolve "
    "pronouns, tone and gender — never translate them).\n"
    "Translate `message` into every target language.\n"
    "Rules:\n"
    "- Keep ALL HTML tags and attributes exactly as they are, including mention spans, "
    "links, line breaks and emoji. Translate only the visible text between tags.\n"
    "- Do not translate people's names, @mentions, code, URLs, e-mail addresses.\n"
    "- Keep the tone and register of the original; chat messages are informal.\n"
    "- If `source_language` is present, the message is written in that language; "
    "use it to disambiguate short or mixed-language text.\n"
    "- If the message is already written in a target language, or contains nothing "
    "to translate, return null for that language.\n"
    "- Output only the JSON required by the schema, no commentary."
)


def _call_openai(message_html, langs, context, source_lang=None):
    from services.openai_client import GPT_ROUTER_MODEL
    from services.openai_tracked_client import tracked_client

    schema = {
        "type": "object",
        "properties": {
            lang: {"type": ["string", "null"]} for lang in langs
        },
        "required": list(langs),
        "additionalProperties": False,
    }
    payload = {
        "message": message_html,
        "target_languages": [
            "{} ({})".format(lang, LANGUAGE_NAMES.get(lang, lang)) for lang in langs
        ],
        "previous_messages": context,
    }
    if source_lang:
        payload["source_language"] = "{} ({})".format(source_lang, LANGUAGE_NAMES.get(source_lang, source_lang))
    completion = tracked_client.chat_completions_create(
        model=GPT_ROUTER_MODEL,
        messages=[
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ],
        response_format={
            "type": "json_schema",
            "json_schema": {"name": "translations", "strict": True, "schema": schema},
        },
        reasoning_effort="low",
        timeout=OPENAI_TIMEOUT_SECONDS,
    )
    return json.loads(completion.choices[0].message.content or "{}")


def _merge_patch(message_id, patch, expected_message):
    """Атомарно дописывает языки в translations.

    Пишем только если текст сообщения не менялся за время перевода: правка уже
    запустила новый перевод, и устаревший ответ не должен его затереть.
    """
    from sqlalchemy import text

    result = db.session.execute(
        text(
            "UPDATE messages_db_table "
            "SET translations = COALESCE(translations, '{}'::jsonb) || CAST(:patch AS jsonb) "
            "WHERE id = :id AND message IS NOT DISTINCT FROM :msg AND deleted IS NOT TRUE"
        ),
        {"patch": json.dumps(patch, ensure_ascii=False), "id": message_id, "msg": expected_message},
    )
    db.session.commit()
    return result.rowcount > 0


def _emit_results(message, patch):
    from routes.sockets import socketio

    for lang, entry in patch.items():
        rows = (
            db.session.query(UserChatLinkDbTable.user_id)
            .filter(
                UserChatLinkDbTable.chat_id == message.chat_id,
                UserChatLinkDbTable.translate_to == lang,
                UserChatLinkDbTable.active == True,  # noqa: E712
            )
            .all()
        )
        payload = {
            "id": int(message.id),
            "chatId": int(message.chat_id),
            "lang": lang,
            "status": entry["status"],
            "message": entry.get("message"),
        }
        for (user_id,) in rows:
            try:
                socketio.emit("message_translated", payload, room=f"user_{int(user_id)}")
            except Exception:
                log.exception("Failed to emit message_translated to user %s", user_id)


def _run_translation(app, message_id, langs, source_lang=None):
    with app.app_context():
        try:
            message = MessagesDbTable.query.filter_by(id=message_id).first()
            if message is None or message.deleted:
                return
            original = message.message or ""
            patch = {}
            try:
                result = _call_openai(original, langs, _build_context(message), source_lang)
                for lang in langs:
                    value = result.get(lang)
                    if value is None or not str(value).strip() or str(value).strip() == original.strip():
                        patch[lang] = {"status": STATUS_SAME}
                    else:
                        patch[lang] = {"status": STATUS_DONE, "message": str(value)}
            except Exception:
                log.exception("Translation of message %s to %s failed", message_id, langs)
                patch = {lang: {"status": STATUS_FAILED} for lang in langs}

            if _merge_patch(message_id, patch, original):
                _emit_results(message, patch)
        except Exception:
            db.session.rollback()
            log.exception("Translation worker crashed for message %s", message_id)
        finally:
            db.session.remove()


# --- Исходящий перевод и определение языка собеседника ---------------------------------

OUTGOING_TIMEOUT_SECONDS = 15
DETECT_TIMEOUT_SECONDS = 10
DETECT_SAMPLE_MESSAGES = 20
DETECT_MIN_LETTERS = 30
DETECT_MIN_SHARE = 0.7

_OUTGOING_PROMPT = (
    "You are a translation engine inside a team chat. The user message is a JSON object "
    "with `message` (an HTML fragment the chat user is about to send), `target_language` "
    "(ISO 639-1 code), optional `source_language` and optional `previous_messages` "
    "(plain text, ONLY to resolve pronouns, tone and gender — never translate them).\n"
    "Translate `message` into the target language so that it reads as if written by a "
    "native speaker in an informal work chat.\n"
    "Rules:\n"
    "- Keep ALL HTML tags and attributes exactly as they are, including mention spans, "
    "links, line breaks and emoji. Translate only the visible text between tags.\n"
    "- Do not translate people's names, @mentions, code, URLs, e-mail addresses.\n"
    "- Keep the tone, register and meaning; do not add or remove information.\n"
    "- If the message is already written in the target language, or contains nothing "
    "to translate, return null.\n"
    "- Output only the JSON required by the schema, no commentary."
)

_DETECT_PROMPT = (
    "You identify the main language a chat partner writes in. The user message is a JSON "
    "object with `messages`: recent chat messages written by other people (plain text).\n"
    "Return the ISO 639-1 code of the dominant language of the conversation and `share`: "
    "the fraction (0..1) of the text written in it. Ignore borrowed words, anglicisms, "
    "names, code and URLs: they do not change the main language. If there is no clear "
    "main language, return null as `language`."
)


def outgoing_target_language(link, message_html):
    """Язык, на который нужно перевести исходящее сообщение, или None.

    Переводим, только если у автора включён переводчик чата, известен язык собеседника,
    он отличается от языка автора и в тексте есть что переводить. Слэш-команды не трогаем.
    """
    if link is None or not getattr(link, "translate_write", True):
        return None
    target = normalize_language(getattr(link, "translate_from", None))
    mine = normalize_language(getattr(link, "translate_to", None))
    if not target or not mine or target == mine:
        return None
    if not has_translatable_text(message_html):
        return None
    if _plain_text(message_html).lstrip().startswith("/"):
        return None
    return target


def translate_outgoing(chat_id, message_html, target_lang, source_lang=None):
    """Переводит сообщение автора. Возвращает HTML перевода или None, если текст
    уже на целевом языке. Исключение — перевод не удался: отправку блокирует вызывающий."""
    from services.openai_client import GPT_ROUTER_MODEL
    from services.openai_tracked_client import tracked_client

    payload = {
        "message": message_html,
        "target_language": "{} ({})".format(target_lang, LANGUAGE_NAMES.get(target_lang, target_lang)),
        "previous_messages": _chat_context(chat_id),
    }
    if source_lang:
        payload["source_language"] = "{} ({})".format(source_lang, LANGUAGE_NAMES.get(source_lang, source_lang))
    schema = {
        "type": "object",
        "properties": {"translated": {"type": ["string", "null"]}},
        "required": ["translated"],
        "additionalProperties": False,
    }
    completion = tracked_client.chat_completions_create(
        model=GPT_ROUTER_MODEL,
        messages=[
            {"role": "system", "content": _OUTGOING_PROMPT},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ],
        response_format={
            "type": "json_schema",
            "json_schema": {"name": "outgoing_translation", "strict": True, "schema": schema},
        },
        reasoning_effort="none",
        timeout=OUTGOING_TIMEOUT_SECONDS,
    )
    value = json.loads(completion.choices[0].message.content or "{}").get("translated")
    value = str(value).strip() if value is not None else ""
    if not value or value == (message_html or "").strip():
        return None
    return value


def detect_peer_language(chat_id, viewer_user_id):
    """Основной язык, на котором в чате пишут другие участники. None — определить не удалось.

    Вызывается один раз при включении переводчика. Смотрит последние чужие сообщения,
    заимствования и англицизмы не считает. Мало текста или смесь языков — None, и
    пользователь выбирает язык вручную.
    """
    rows = (
        MessagesDbTable.query.filter(
            MessagesDbTable.chat_id == int(chat_id),
            MessagesDbTable.deleted.is_(False),
            MessagesDbTable.kind == "message",
            MessagesDbTable.user_id != int(viewer_user_id),
        )
        .order_by(MessagesDbTable.id.desc())
        .limit(DETECT_SAMPLE_MESSAGES * 2)
        .all()
    )
    texts = []
    for row in rows:
        if not has_translatable_text(row.message):
            continue
        texts.append(_plain_text(row.message)[:500])
        if len(texts) >= DETECT_SAMPLE_MESSAGES:
            break
    if sum(len(_LETTER_RE.findall(t)) for t in texts) < DETECT_MIN_LETTERS:
        return None
    texts.reverse()

    from services.openai_client import GPT_ROUTER_MODEL
    from services.openai_tracked_client import tracked_client

    schema = {
        "type": "object",
        "properties": {
            "language": {"type": ["string", "null"]},
            "share": {"type": "number"},
        },
        "required": ["language", "share"],
        "additionalProperties": False,
    }
    try:
        completion = tracked_client.chat_completions_create(
            model=GPT_ROUTER_MODEL,
            messages=[
                {"role": "system", "content": _DETECT_PROMPT},
                {"role": "user", "content": json.dumps({"messages": texts}, ensure_ascii=False)},
            ],
            response_format={
                "type": "json_schema",
                "json_schema": {"name": "peer_language", "strict": True, "schema": schema},
            },
            reasoning_effort="none",
            timeout=DETECT_TIMEOUT_SECONDS,
        )
        data = json.loads(completion.choices[0].message.content or "{}")
    except Exception:
        log.exception("Peer language detection failed for chat %s", chat_id)
        return None
    language = normalize_language(data.get("language"))
    try:
        share = float(data.get("share") or 0)
    except (TypeError, ValueError):
        share = 0.0
    if not language or share < DETECT_MIN_SHARE:
        return None
    return language

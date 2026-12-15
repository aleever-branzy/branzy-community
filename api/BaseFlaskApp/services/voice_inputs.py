"""Ввод для голосового агента: всё, что нужно API и воркеру VoiceAgentKafka.

Пользователь говорит или пишет фразу; Soniox превращает речь в текст на устройстве,
сервер получает уже текст. Воркер определяет вид ввода (новость, анализ, команда)
и готовит реакцию. Агент сам ничего не меняет: правки вносит API после нажатия
пользователя, поэтому здесь только чтение и запись самого ввода.

Чистые функции (parse_kind, trim_vocabulary, serialize) не зависят от базы и покрыты тестами.
"""

import json
import logging
import os
from datetime import datetime, timedelta

KAFKA_TOPIC = "voice-inputs"

KIND_NEWS = "news"
KIND_ANALYSIS = "analysis"
KIND_COMMAND = "command"
KIND_UNCLEAR = "unclear"
KIND_REVISE = "revise"  # правка черновика новой задачи, который сейчас на экране
KINDS = (KIND_NEWS, KIND_ANALYSIS, KIND_COMMAND, KIND_REVISE, KIND_UNCLEAR)

STATUS_QUEUED = "queued"
STATUS_DONE = "done"
STATUS_FAILED = "failed"
# Ввод, который воркер не разобрал за это время, считается упавшим.
STALE_AFTER = timedelta(minutes=5)

SOURCES = ("voice", "text")
MAX_TEXT_LENGTH = 4000
FEED_LIMIT = 20
FEED_WINDOW = timedelta(days=3)

# Сколько слов подсказки отдаём распознаванию: больше — медленнее и шумнее.
VOCABULARY_LIMIT = 150
VOCABULARY_ITEM_LENGTH = 60

SONIOX_TEMP_KEY_URL = "https://api.soniox.com/v1/auth/temporary-api-key"
SONIOX_KEY_TTL_SECONDS = 60  # сколько ключом можно открыть поток
SONIOX_SESSION_SECONDS = 120  # самая длинная фраза
SONIOX_WS_URL = "wss://stt-rt.soniox.com/transcribe-websocket"
SONIOX_MODEL = "stt-rt-v6"


class VoiceUnavailableError(Exception):
    """Распознавание не настроено (нет ключа) или Soniox не ответил."""


def clean_text(value):
    """Текст ввода без лишних пробелов и не длиннее предела; пустая строка — значит ввода нет."""
    text = " ".join(str(value or "").split())
    return text[:MAX_TEXT_LENGTH]


def trim_vocabulary(groups, limit=VOCABULARY_LIMIT):
    """Склеивает группы слов (по важности) в один список без повторов и с пределом длины.

    groups — списки строк, самые нужные первыми: сначала проекты, потом этапы и люди.
    """
    result, seen = [], set()
    for group in groups:
        for item in group:
            term = " ".join(str(item or "").split())[:VOCABULARY_ITEM_LENGTH]
            key = term.casefold()
            if len(term) < 2 or key in seen:
                continue
            seen.add(key)
            result.append(term)
            if len(result) >= limit:
                return result
    return result


def parse_kind(raw):
    """Вид ввода из ответа модели: строка или JSON {"kind": ...}. Непонятное — unclear."""
    text = str(raw or "").strip()
    if text.startswith("{"):
        try:
            text = str(json.loads(text).get("kind") or "")
        except (ValueError, AttributeError):
            text = ""
    text = text.strip().strip("\"'`.").lower()
    return text if text in KINDS else KIND_UNCLEAR


def serialize(row):
    reply = row.reply or {}
    return {
        "id": int(row.id),
        "source": row.source,
        "text": row.text,
        "kind": row.kind,
        "status": row.status,
        "summary": reply.get("summary") or "",
        "actions": reply.get("actions") or [],
        "createdAt": row.created_at.isoformat() if row.created_at else None,
    }


def is_stale(row, now=None):
    now = now or datetime.now()
    return row.status == STATUS_QUEUED and row.updated_at is not None and now - row.updated_at > STALE_AFTER


# --------------------------------------------------------------- база


def user_vocabulary(user_id):
    """Названия проектов, этапов и имена коллег пользователя: подсказка для распознавания речи."""
    from db_config.config import (
        ProjectDbTable,
        ProjectPhaseDbTable,
        UserDbTable,
        UserProjectLinkDbTable,
        db,
    )

    from .user_name import compose_display_name

    project_rows = (
        db.session.query(ProjectDbTable.id, ProjectDbTable.name)
        .join(UserProjectLinkDbTable, UserProjectLinkDbTable.project_id == ProjectDbTable.id)
        .filter(UserProjectLinkDbTable.user_id == user_id, ProjectDbTable.deleted.is_(False))
        .order_by(UserProjectLinkDbTable.last_activity.desc())
        .limit(60)
        .all()
    )
    project_ids = [row.id for row in project_rows]
    phases, people = [], []
    if project_ids:
        phases = [
            row.name
            for row in db.session.query(ProjectPhaseDbTable.name)
            .filter(ProjectPhaseDbTable.project_id.in_(project_ids))
            .limit(200)
            .all()
        ]
        people = [
            compose_display_name(row.first_name, row.second_name)
            for row in db.session.query(UserDbTable.first_name, UserDbTable.second_name)
            .join(UserProjectLinkDbTable, UserProjectLinkDbTable.user_id == UserDbTable.id)
            .filter(UserProjectLinkDbTable.project_id.in_(project_ids), UserDbTable.is_active.is_(True))
            .limit(300)
            .all()
        ]
    return trim_vocabulary([[row.name for row in project_rows], people, phases])


def recent_for_user(user_id, now=None):
    """Недавние неубранные вводы пользователя, новые первыми; застрявшие помечаются упавшими."""
    from db_config.config import VoiceInputDbTable, db

    now = now or datetime.now()
    rows = (
        VoiceInputDbTable.query.filter(
            VoiceInputDbTable.user_id == user_id,
            VoiceInputDbTable.dismissed.is_(False),
            VoiceInputDbTable.created_at >= now - FEED_WINDOW,
        )
        .order_by(VoiceInputDbTable.created_at.desc(), VoiceInputDbTable.id.desc())
        .limit(FEED_LIMIT)
        .all()
    )
    changed = False
    for row in rows:
        if is_stale(row, now):
            row.status = STATUS_FAILED
            changed = True
    if changed:
        db.session.commit()
    return rows


def draft_action(reply):
    """Ожидающее подтверждения действие «создать задачу» в реакции, либо None."""
    for action in (reply or {}).get("actions") or []:
        if action.get("type") == "create_task" and action.get("status", "pending") == "pending":
            return action
    return None


def pending_draft(user_id, exclude_id=None, now=None):
    """Свежий черновик новой задачи, который пользователь ещё не применил: его можно править голосом."""
    from db_config.config import VoiceInputDbTable

    now = now or datetime.now()
    rows = (
        VoiceInputDbTable.query.filter(
            VoiceInputDbTable.user_id == user_id,
            VoiceInputDbTable.dismissed.is_(False),
            VoiceInputDbTable.status == STATUS_DONE,
            VoiceInputDbTable.created_at >= now - FEED_WINDOW,
        )
        .order_by(VoiceInputDbTable.id.desc())
        .limit(FEED_LIMIT)
        .all()
    )
    return next((row for row in rows if row.id != exclude_id and draft_action(row.reply)), None)


def create_input(user_id, text, source):
    from db_config.config import VoiceInputDbTable, db

    row = VoiceInputDbTable(user_id=user_id, text=text, source=source, status=STATUS_QUEUED, reply={})
    db.session.add(row)
    db.session.commit()
    return row


# --------------------------------------------------------------- Soniox


def stream_config(vocabulary):
    """Часть стартового сообщения Soniox: модель, язык и подсказка из названий пользователя."""
    return {
        "model": SONIOX_MODEL,
        "language_hints": ["ru", "en"],
        "context": {
            "general": [
                {"key": "domain", "value": "Project and task management"},
                {"key": "topic", "value": "Work updates, deadlines, task commands and questions about projects"},
            ],
            "terms": list(vocabulary),
        },
        "enable_endpoint_detection": False,
    }


def issue_temporary_key(user_id):
    """Короткоживущий разовый ключ для прямого подключения приложения к Soniox.

    Основной ключ остаётся в окружении сервера. Возвращает (ключ, срок действия).
    """
    import requests

    api_key = (os.environ.get("SONIOX_API_KEY") or "").strip()
    if not api_key:
        raise VoiceUnavailableError("SONIOX_API_KEY is not configured")
    try:
        response = requests.post(
            SONIOX_TEMP_KEY_URL,
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "usage_type": "transcribe_websocket",
                "expires_in_seconds": SONIOX_KEY_TTL_SECONDS,
                "single_use": True,
                "max_session_duration_seconds": SONIOX_SESSION_SECONDS,
                "client_reference_id": f"user_{int(user_id)}",
            },
            timeout=5,
        )
        response.raise_for_status()
        payload = response.json()
    except (requests.RequestException, ValueError) as error:
        # Причина нужна в логе: приложению всё это приходит одним 503 «голос недоступен».
        status = getattr(getattr(error, "response", None), "status_code", None)
        logging.getLogger(__name__).warning("Soniox temporary key request failed: status=%s error=%s", status, type(error).__name__)
        raise VoiceUnavailableError("soniox_unreachable") from error
    key = payload.get("api_key")
    if not key:
        raise VoiceUnavailableError("soniox_bad_response")
    return key, payload.get("expires_at")

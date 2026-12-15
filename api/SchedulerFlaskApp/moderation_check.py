"""Автопроверка подозрительных пользователей (App Store 1.2).

Пользователь попадает в suspicious_user_db_table, когда его заблокировали или на
него пожаловались (это делает BaseFlaskApp в момент запроса, см.
services/suspicious_users.py). Ночью шедулер проверяет тех, чей срок
``next_check_at`` наступил: первый раз — на ближайшую ночь после попадания,
дальше раз в 7 дней.

Проверка: до 50 последних новых сообщений пользователя (плюс сообщения, на
которые пожаловались) уходят одной пачкой в OpenAI moderation. Подтверждённым
нарушением считается сообщение, где категория из белого списка пробила свой
(высокий) порог — «похожее на оскорбление» не считается.

Коэффициент (0..1) и растёт, и затухает:

* нарушений нет  -> коэффициент делится на 2; стал меньше 0.1 — убираем из очереди;
* нарушения есть -> +0.1 за каждое подтверждённое; >= 1 — аккаунт блокируется.

Контент автоматически не скрывается и не удаляется. Работа ведётся сырым SQL по
колонкам (как purge.py), без зависимости от копии моделей: нужные таблицы —
suspicious_user_db_table, messages_db_table, content_report_db_table,
user_db_table, tokens_db_table, user_licence_db_table, company_management_db_table.

Окружение шедулера (schedular_app.env): OPENAI_API_KEY (или OPENAI_PROXY_*).
Модераторам об автоматических решениях ничего не отправляется: их разбор нужен
только для ручных сигналов (блок, жалоба), уведомления о них шлёт BaseFlaskApp.

Ручные действия (вычеркнуть из подозрительных, аварийный бан) —
BaseFlaskApp/moderation.py; калибровка порогов — moderation_dry_run.py рядом.
"""
import html
import json
import os
import re
from datetime import datetime, timedelta

from sqlalchemy import text

from db_config.config import db
from extensions import log

MODERATION_MODEL = "omni-moderation-latest"
BATCH_SIZE = 50
RECHECK_INTERVAL = timedelta(days=7)
VIOLATION_STEP = 0.1
CLEAR_BELOW = 0.1
BAN_SCORE = 1.0
MAX_MESSAGE_CHARS = 4000
MAX_REPORTED_PER_CHECK = 10
MAX_USERS_PER_RUN = 500

# Строго то, что Apple считает objectionable в UGC: оскорбления и травля,
# угрозы, ненависть, сексуальный контент с несовершеннолетними, жестокость.
# Брань, мошенничество и самоповреждение сюда намеренно не входят.
# Пороги высокие: считаем «настоящие» нарушения. Откалибровать:
# python moderation_dry_run.py
CATEGORY_THRESHOLDS = {
    "harassment": 0.85,
    "harassment_threatening": 0.7,
    "hate": 0.7,
    "hate_threatening": 0.7,
    "sexual_minors": 0.5,
    "violence_graphic": 0.8,
}

_TAG_RE = re.compile(r"<[^>]+>")
_TRUE_VALUES = {"1", "true", "yes", "on"}


# --------------------------------------------------------------------------
# OpenAI moderation
# --------------------------------------------------------------------------

def _openai_client():
    from openai import OpenAI

    proxy_active = (os.environ.get("OPENAI_PROXY_ACTIVE") or "").strip().lower() in _TRUE_VALUES
    proxy_url = (os.environ.get("OPENAI_PROXY_URL") or "").strip()
    proxy_key = (os.environ.get("OPENAI_PROXY_KEY") or "").strip()
    if proxy_active and proxy_url and proxy_key:
        if not proxy_url.startswith(("http://", "https://")):
            proxy_url = "https://" + proxy_url
        if not proxy_url.rstrip("/").endswith("/v1"):
            proxy_url = proxy_url.rstrip("/") + "/v1"
        return OpenAI(api_key=proxy_key, base_url=proxy_url)
    return OpenAI(api_key=(os.environ.get("OPENAI_API_KEY") or "").strip())


def _moderate(texts):
    response = _openai_client().moderations.create(model=MODERATION_MODEL, input=texts)
    return response.results


def _category_key(name):
    return str(name).replace("/", "_").replace("-", "_")


def _as_dict(value):
    if hasattr(value, "model_dump"):
        return value.model_dump()
    return dict(value)


def confirmed_categories(result):
    """Категории из белого списка, пробившие порог в одном результате модерации."""
    scores = {_category_key(k): float(v or 0.0) for k, v in _as_dict(result.category_scores).items()}
    return {
        name: scores[name]
        for name, threshold in CATEGORY_THRESHOLDS.items()
        if scores.get(name, 0.0) >= threshold
    }


def count_violations(results):
    """Число подтверждённых нарушений в пачке и сводка для строки очереди."""
    categories = set()
    confirmed = 0
    top = 0.0
    for result in results:
        hit = confirmed_categories(result)
        if hit:
            confirmed += 1
            categories.update(hit)
            top = max(top, max(hit.values()))
    return confirmed, {
        "checked": len(results),
        "confirmed": confirmed,
        "maxScore": round(top, 3),
        "categories": sorted(categories),
    }


def _plain_text(value):
    cleaned = html.unescape(_TAG_RE.sub(" ", value or ""))
    return " ".join(cleaned.split())[:MAX_MESSAGE_CHARS]


# --------------------------------------------------------------------------
# Доступ к данным (сырой SQL)
# --------------------------------------------------------------------------

def _due_entries(now, limit):
    rows = db.session.execute(
        text(
            "SELECT id, user_id, score, last_checked_message_id "
            "FROM suspicious_user_db_table "
            "WHERE status = 'pending' AND next_check_at <= :now "
            "ORDER BY next_check_at ASC LIMIT :limit"
        ),
        {"now": now, "limit": limit},
    ).mappings().all()
    return [dict(row) for row in rows]


def _latest_new_messages(user_id, cursor):
    rows = db.session.execute(
        text(
            "SELECT id, message FROM messages_db_table "
            "WHERE user_id = :user_id AND id > :cursor "
            "AND COALESCE(deleted, false) = false AND kind = 'message' "
            "ORDER BY id DESC LIMIT :limit"
        ),
        {"user_id": user_id, "cursor": int(cursor or 0), "limit": BATCH_SIZE},
    ).mappings().all()
    return [dict(row) for row in rows]


def _reported_messages(user_id):
    """Сообщения пользователя, на которые жаловались (даже старые)."""
    rows = db.session.execute(
        text(
            "SELECT DISTINCT m.id, m.message FROM messages_db_table m "
            "JOIN content_report_db_table r "
            "  ON r.target_type = 'message' AND r.target_id = m.id "
            "WHERE m.user_id = :user_id AND COALESCE(m.deleted, false) = false "
            "ORDER BY m.id DESC LIMIT :limit"
        ),
        {"user_id": user_id, "limit": MAX_REPORTED_PER_CHECK},
    ).mappings().all()
    return [dict(row) for row in rows]


def _save_entry(entry_id, *, score, cursor, now, next_check_at, summary):
    db.session.execute(
        text(
            "UPDATE suspicious_user_db_table SET score = :score, "
            "last_checked_message_id = :cursor, last_checked_at = :now, "
            "next_check_at = :next_check_at, "
            "last_check_summary = CAST(:summary AS jsonb), updated_at = :now "
            "WHERE id = :id"
        ),
        {
            "id": entry_id, "score": score, "cursor": cursor, "now": now,
            "next_check_at": next_check_at, "summary": json.dumps(summary),
        },
    )
    db.session.commit()


def _delete_entry(entry_id):
    db.session.execute(
        text("DELETE FROM suspicious_user_db_table WHERE id = :id"), {"id": entry_id},
    )
    db.session.commit()


# --------------------------------------------------------------------------
# Бан аккаунта
# --------------------------------------------------------------------------

def _ban_user(user_id, now):
    """Деактивировать аккаунт (причина 'moderation') и освободить его места.

    Зеркало BaseFlaskApp/services/account_blocking.block_user: тот же is_active
    + deactivated_reason, удаление токенов, освобождение мест лицензий (кроме
    места владельца), защита последнего администратора компании. Меняя одно,
    сверяйте другое: тем же кодом блокирует SCIM.
    Возвращает True, если аккаунт заблокирован, False — если отказано.
    """
    user = db.session.execute(
        text("SELECT is_active, company_id FROM user_db_table WHERE id = :id FOR UPDATE"),
        {"id": user_id},
    ).mappings().first()
    if user is None or not user["is_active"]:
        db.session.rollback()
        return False

    last_admin = db.session.execute(text(
        "SELECT 1 FROM company_management_db_table own "
        "WHERE own.user_id = :u AND NOT EXISTS ("
        "SELECT 1 FROM company_management_db_table other "
        "JOIN user_db_table member ON member.id = other.user_id "
        "WHERE other.company_id = own.company_id AND other.user_id <> :u AND member.is_active IS TRUE) LIMIT 1"
    ), {"u": user_id}).first()
    if last_admin:
        db.session.rollback()
        log.warning("%s: auto-ban of user %s refused: last company admin", now, user_id)
        return False

    db.session.execute(
        text(
            "UPDATE user_db_table SET is_active = false, "
            "deactivated_reason = 'moderation', deactivated_at = :now WHERE id = :id"
        ),
        {"id": user_id, "now": now},
    )
    db.session.execute(text("DELETE FROM tokens_db_table WHERE user_id = :id"), {"id": user_id})
    db.session.execute(
        text(
            "UPDATE user_licence_db_table SET user_id = NULL, status = 'available', "
            "assigned_by_user_id = NULL, assigned_at = NULL, released_at = :now "
            "WHERE user_id = :id AND status = 'assigned' AND is_owner_seat = false"
        ),
        {"id": user_id, "now": now},
    )
    db.session.commit()
    return True


def _mark_banned(entry_id):
    db.session.execute(
        text("UPDATE suspicious_user_db_table SET status = 'banned', updated_at = now() WHERE id = :id"),
        {"id": entry_id},
    )
    db.session.commit()


def _disconnect_user(user_id):
    """Клиенты разлогиниваются по событию; сами сокеты и так проверяют is_active."""
    from flask_socketio import SocketIO

    emitter = SocketIO(message_queue=os.environ.get("SOCKETIO_REDIS_URL", "redis://127.0.0.1:6379/0"), async_mode="threading")
    emitter.emit("account_deleted", {"userId": user_id}, room=f"user_{user_id}")


# --------------------------------------------------------------------------
# Проверка
# --------------------------------------------------------------------------

def check_user(entry, now):
    """Проверить одного. Возвращает 'cleared'|'decayed'|'raised'|'banned'."""
    user_id = int(entry["user_id"])
    score = float(entry["score"] or 0.0)
    cursor = int(entry["last_checked_message_id"] or 0)

    batch = _latest_new_messages(user_id, cursor)
    seen = {int(m["id"]) for m in batch}
    messages = batch + [m for m in _reported_messages(user_id) if int(m["id"]) not in seen]
    texts = [t for t in (_plain_text(m["message"]) for m in messages) if t]

    if batch:
        cursor = max(int(m["id"]) for m in batch)
    if texts:
        confirmed, summary = count_violations(_moderate(texts))
    else:
        confirmed, summary = 0, {"checked": 0, "confirmed": 0, "maxScore": 0.0, "categories": []}
    next_check_at = now + RECHECK_INTERVAL

    if confirmed == 0:
        # Нет новых сообщений тоже считается чистой неделей.
        score /= 2
        if score < CLEAR_BELOW:
            _delete_entry(entry["id"])
            return "cleared"
        _save_entry(entry["id"], score=score, cursor=cursor, now=now,
                    next_check_at=next_check_at, summary=summary)
        return "decayed"

    score = min(BAN_SCORE, score + VIOLATION_STEP * confirmed)
    _save_entry(entry["id"], score=score, cursor=cursor, now=now,
                next_check_at=next_check_at, summary=summary)
    if score >= BAN_SCORE and _ban_user(user_id, now):
        _mark_banned(entry["id"])
        try:
            _disconnect_user(user_id)
        except Exception:
            log.exception("%s: failed to emit logout for banned user %s", now, user_id)
        return "banned"
    return "raised"


def run_moderation_check():
    """Ночной проход. Ошибка одного пользователя не валит остальных."""
    now = datetime.utcnow()
    stats = {"cleared": 0, "decayed": 0, "raised": 0, "banned": 0, "failed": 0}
    for entry in _due_entries(now, MAX_USERS_PER_RUN):
        try:
            stats[check_user(entry, now)] += 1
        except Exception:
            db.session.rollback()
            stats["failed"] += 1
            log.exception("%s: moderation check failed for user %s", now, entry.get("user_id"))
    return stats

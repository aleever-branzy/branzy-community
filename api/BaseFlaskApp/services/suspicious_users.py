"""Постановка в очередь подозрительных пользователей (App Store 1.2).

Здесь только то, что происходит в момент запроса: блок и жалоба кладут автора в
suspicious_user_db_table и назначают проверку на ближайшую ночь. Сама проверка
(OpenAI moderation, затухание коэффициента, автобан) живёт в шедулере:
SchedulerFlaskApp/moderation_check.py, расписание — SchedulerFlaskApp/tasks.py.
"""

import logging
from datetime import datetime

from db_config.config import SuspiciousUserDbTable, UserDbTable, db

log = logging.getLogger(__name__)

# Блоки и жалобы сами по себе не банят: потолок стартового коэффициента.
PRE_CHECK_SCORE_CAP = 0.5
BLOCK_SCORE_STEP = 0.1
REPORT_SCORE_STEP = 0.1


def _get_or_create(user_id, now):
    row = SuspiciousUserDbTable.query.filter_by(user_id=int(user_id)).with_for_update().first()
    if row is None:
        row = SuspiciousUserDbTable(
            user_id=int(user_id), score=0.0, status="pending", next_check_at=now,
        )
        db.session.add(row)
    return row


def register_block(blocked_id, blocker_id):
    """Блокировка — слабый сигнал: 0.1 за каждого блокирующего; проверка — в ближайшую ночь."""
    try:
        now = datetime.utcnow()
        user = db.session.get(UserDbTable, int(blocked_id))
        count = len(user.blocked_by_user_ids or []) if user is not None else 0
        row = _get_or_create(blocked_id, now)
        if row.status == "pending":
            row.score = max(row.score or 0.0, min(PRE_CHECK_SCORE_CAP, BLOCK_SCORE_STEP * max(count, 1)))
            row.next_check_at = min(row.next_check_at or now, now)
        db.session.commit()
    except Exception:
        db.session.rollback()
        log.exception("Failed to register suspicious user %s after block", blocked_id)


def register_report(author_id, reporter_id):
    """Жалоба на автора контента: +0.1 (до потолка) и проверка в ближайшую ночь."""
    try:
        if author_id is None or int(author_id) == int(reporter_id):
            return
        now = datetime.utcnow()
        row = _get_or_create(author_id, now)
        if row.status == "pending":
            current = row.score or 0.0
            if current < PRE_CHECK_SCORE_CAP:
                # Потолок только поднимает: рейтинг выше него (после проверок) не трогаем.
                row.score = min(PRE_CHECK_SCORE_CAP, current + REPORT_SCORE_STEP)
            row.next_check_at = min(row.next_check_at or now, now)
        db.session.commit()
    except Exception:
        db.session.rollback()
        log.exception("Failed to register suspicious user %s after report", author_id)


def clear_suspicion(user_id):
    """Модератор вычёркивает пользователя; автобан снимается. True, если что-то изменилось."""
    from services.account_blocking import BlockingError, unblock_user

    changed = False
    row = SuspiciousUserDbTable.query.filter_by(user_id=int(user_id)).first()
    if row is not None:
        db.session.delete(row)
        changed = True
    user = db.session.get(UserDbTable, int(user_id))
    if user is not None and not user.is_active and user.deactivated_reason == "moderation":
        try:
            unblock_user(user, "moderation")
            changed = True
        except BlockingError:
            log.warning("Unblock of user %s refused", user_id)
    db.session.commit()
    return changed

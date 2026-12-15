"""Блокировки пользователей (UGC-модерация, App Store 1.2).

Состояние живёт в двух зеркальных списках на ``user_db_table``:
``blocked_user_ids`` (кого заблокировал я) и ``blocked_by_user_ids`` (кто
заблокировал меня). ``current_user`` уже загружен в каждом запросе, поэтому
фильтр ленты и пропуск получателей не требуют ни Redis, ни дополнительных
запросов. Оба списка пишутся только здесь и только парой, в одной транзакции.
"""

from db_config.config import UserDbTable, db

MAX_BLOCKED_USERS = 100

BLOCKED = "blocked"
ALREADY_BLOCKED = "already_blocked"
LIMIT_REACHED = "limit_reached"
SELF_BLOCK = "self_block"
USER_NOT_FOUND = "user_not_found"


def _ids(value):
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        try:
            out.append(int(item))
        except (TypeError, ValueError):
            continue
    return out


def blocked_ids(user):
    """Id тех, кого заблокировал ``user`` (их сообщения ему не показываем)."""
    return set(_ids(getattr(user, "blocked_user_ids", None)))


def blocked_by_ids(user):
    """Id тех, кто заблокировал ``user`` (им его сообщения не доставляем)."""
    return set(_ids(getattr(user, "blocked_by_user_ids", None)))


def is_blocked_between(user_a, user_b):
    """Есть ли блок между двумя загруженными пользователями в любую сторону."""
    return (
        int(user_b.id) in blocked_ids(user_a)
        or int(user_a.id) in blocked_ids(user_b)
    )


def _locked_pair(first_id, second_id):
    # Порядок по id — единый для всех транзакций, иначе возможен deadlock.
    rows = (
        UserDbTable.query
        .filter(UserDbTable.id.in_([int(first_id), int(second_id)]))
        .order_by(UserDbTable.id.asc())
        .with_for_update()
        .all()
    )
    by_id = {int(row.id): row for row in rows}
    return by_id.get(int(first_id)), by_id.get(int(second_id))


def block_user_pair(blocker_id, blocked_id):
    """Заблокировать. Возвращает один из статусов модуля; коммитит сам."""
    blocker_id, blocked_id = int(blocker_id), int(blocked_id)
    if blocker_id == blocked_id:
        return SELF_BLOCK
    blocker, blocked = _locked_pair(blocker_id, blocked_id)
    if blocker is None or blocked is None:
        db.session.rollback()
        return USER_NOT_FOUND

    out_ids = _ids(blocker.blocked_user_ids)
    if blocked_id in out_ids:
        db.session.rollback()
        return ALREADY_BLOCKED
    if len(out_ids) >= MAX_BLOCKED_USERS:
        db.session.rollback()
        return LIMIT_REACHED

    blocker.blocked_user_ids = [*out_ids, blocked_id]
    in_ids = _ids(blocked.blocked_by_user_ids)
    if blocker_id not in in_ids:
        blocked.blocked_by_user_ids = [*in_ids, blocker_id]
    db.session.commit()
    return BLOCKED


def unblock_user_pair(blocker_id, blocked_id):
    """Снять блок. Идемпотентно; возвращает True, если блок существовал."""
    blocker_id, blocked_id = int(blocker_id), int(blocked_id)
    blocker, blocked = _locked_pair(blocker_id, blocked_id)
    if blocker is None:
        db.session.rollback()
        return False
    out_ids = _ids(blocker.blocked_user_ids)
    existed = blocked_id in out_ids
    blocker.blocked_user_ids = [i for i in out_ids if i != blocked_id]
    if blocked is not None:
        blocked.blocked_by_user_ids = [
            i for i in _ids(blocked.blocked_by_user_ids) if i != blocker_id
        ]
    db.session.commit()
    return existed


def blocked_by_socket_ids(user):
    """Sid активных сессий тех, кто заблокировал ``user``: им не шлём new_message."""
    ids = blocked_by_ids(user)
    if not ids:
        return []
    try:
        from services.presence_store import get_presence_store

        store = get_presence_store()
        if store is None:
            return []
        sids = []
        for uid in ids:
            sids.extend(store.user_session_ids(uid) or [])
        return sids
    except Exception:
        return []


def merge_skip_sids(client_socket_id, user):
    """skip_sid для emit: сокет отправителя + сессии заблокировавших его."""
    sids = blocked_by_socket_ids(user)
    if client_socket_id:
        sids.append(client_socket_id)
    if not sids:
        return None
    return sids[0] if len(sids) == 1 else sids

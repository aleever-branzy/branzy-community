"""Per-recipient language for push notifications.

send_app_push() sends one title/body to every token it is given, so a push
whose text depends on the language has to be sent once per language group.
"""
import logging

from config import UserDbTable
from i18n_setup import resolve_locale, DEFAULT_LOCALE
from senders.push_sender import send_app_push

log = logging.getLogger("notifier")


def user_locales(session, user_ids):
    """{user_id: locale} for the given ids (unknown users get DEFAULT_LOCALE)."""
    ids = [int(uid) for uid in user_ids]
    if not ids:
        return {}
    rows = (
        session.query(UserDbTable.id, UserDbTable.language)
        .filter(UserDbTable.id.in_(ids))
        .all()
    )
    found = {uid: resolve_locale(language) for uid, language in rows}
    return {uid: found.get(uid, DEFAULT_LOCALE) for uid in ids}


def user_locale(session, user_id):
    return user_locales(session, [user_id]).get(int(user_id), DEFAULT_LOCALE)


def send_localized_push(
    session,
    push_targets,
    build,
    data_payload,
    badge_by_user=None,
    async_mode=True,
    **kwargs,
):
    """build(locale) -> (title, body[, subtitle]); data_payload is a dict or a
    callable(locale) -> dict. Sends one push per language group; with
    async_mode=False returns the summed {"success", "failure"}."""
    if not push_targets:
        return {"success": 0, "failure": 0, "invalid_tokens": []}
    locales = user_locales(session, push_targets.keys())
    groups = {}
    for user_id, targets in push_targets.items():
        groups.setdefault(locales.get(int(user_id), DEFAULT_LOCALE), {})[user_id] = targets

    total = {"success": 0, "failure": 0, "invalid_tokens": []}
    for locale, targets in groups.items():
        built = build(locale)
        title, body = built[0], built[1]
        payload = data_payload(locale) if callable(data_payload) else data_payload
        extra = dict(kwargs)
        if len(built) > 2 and built[2]:
            extra["subtitle"] = built[2]
        result = send_app_push(
            targets,
            title,
            body,
            payload,
            async_mode=async_mode,
            badge_by_user=(
                {uid: badge_by_user[uid] for uid in targets if uid in badge_by_user}
                if badge_by_user
                else None
            ),
            **extra,
        )
        if isinstance(result, dict):
            total["success"] += result.get("success", 0)
            total["failure"] += result.get("failure", 0)
            total["invalid_tokens"].extend(result.get("invalid_tokens", []))
    return total

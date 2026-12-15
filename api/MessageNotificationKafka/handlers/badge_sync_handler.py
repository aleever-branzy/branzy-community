"""Synchronize the iOS icon badge after an unread count is changed elsewhere."""

import logging

from sqlalchemy import func, or_

from config import ChatDbTable, TokensDbTable, UserChatLinkDbTable
from db import Session
from senders.push_sender import send_app_push

log = logging.getLogger("notifier")

# Keep this aligned with BaseFlaskApp.routes.api.message_routes: only chat
# kinds included by /api/chat/unread_overview belong in the app icon count.
_BADGE_CHAT_TYPES = ("direct", "group", "task", "client")


def load_unread_badges(session, user_ids):
    """Return ``{user_id: unread_total}`` in one grouped database query."""
    ids = {int(user_id) for user_id in (user_ids or []) if user_id is not None}
    if not ids:
        return {}

    rows = (
        session.query(
            UserChatLinkDbTable.user_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id.in_(ids),
            UserChatLinkDbTable.active == True,  # noqa: E712
            ChatDbTable.chat_kind.in_(_BADGE_CHAT_TYPES),
        )
        .group_by(UserChatLinkDbTable.user_id)
        .all()
    )
    badges = {user_id: 0 for user_id in ids}
    for user_id, unread_count in rows:
        badges[int(user_id)] = max(0, int(unread_count or 0))
    return badges


def _ios_push_targets(session, user_id):
    rows = (
        session.query(
            TokensDbTable.token_value,
            TokensDbTable.platform,
            TokensDbTable.provider,
        )
        .filter(
            TokensDbTable.user_id == user_id,
            TokensDbTable.token_type == "app",
            TokensDbTable.is_active == True,  # noqa: E712
            or_(TokensDbTable.platform == "ios", TokensDbTable.provider == "apns"),
        )
        .all()
    )
    targets = []
    for token, platform, provider in rows:
        token = str(token or "").strip()
        if not token:
            continue
        target = {
            "token": token,
            "platform": str(platform or "ios").strip().lower(),
            "provider": str(provider or "apns").strip().lower(),
        }
        if target not in targets:
            targets.append(target)
    return {int(user_id): targets} if targets else {}


def handle_badge_sync_event(consumer):
    """Send a background-only APNs notification with the current badge."""
    for message in consumer:
        session = None
        try:
            event = message.value or {}
            user_id = int(event.get("user_id") or 0)
            if user_id <= 0:
                log.warning("Badge sync skipped: missing user_id in %r", event)
                continue

            session = Session()
            targets = _ios_push_targets(session, user_id)
            if not targets:
                continue
            badges = load_unread_badges(session, targets.keys())
            send_app_push(
                targets,
                "",
                "",
                {"payloadVersion": 1, "type": "badge_sync"},
                badge_by_user=badges,
                apns_silent=True,
            )
        except Exception:
            log.exception("Failed to synchronize iOS badge")
        finally:
            if session:
                try:
                    session.close()
                except Exception:
                    pass

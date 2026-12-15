"""
Resolves notification recipients and splits them by channel (mail / app push)
based on each user's notification preferences.

Two preference scopes exist on UserDbTable:
  mail_notification / push_notifications                  — work (tasks, meetings, calls)
  private_mail_notification / private_push_notifications   — private (direct + group chats)

Entry points:
  get_chat_receivers  — for message events (UserChatLinkDbTable), private scope
  get_task_receivers  — for task-status events (UserTaskLinkDbTable), work scope
  get_user_channels   — for single-addressee events (subscriber add/remove/role), work scope

mail_targets is a list of {"email": str, "language": "en"|"ru"|None} dicts —
see senders/mail_sender.py, which groups them by language before rendering.
"""

from config import (
    UserDbTable,
    UserChatLinkDbTable,
    ChatDbTable,
    UserTaskLinkDbTable,
    TokensDbTable,
)


def _build_targets_from_rows(items, session):
    """
    items: list of (user_id, email, mail_notification, push_notifications, email_verified, language)
    Returns (mail_targets, app_push_targets)
    """
    receiver_ids = []
    mail_targets = []
    seen_emails = set()
    app_push_enabled = set()

    # Blocked / deleted accounts never receive notifications.
    candidate_ids = {row[0] for row in items}
    inactive_ids = set()
    if candidate_ids:
        inactive_ids = {
            uid
            for (uid,) in session.query(UserDbTable.id)
            .filter(UserDbTable.id.in_(candidate_ids))
            .filter(UserDbTable.is_active == False)  # noqa: E712
            .all()
        }

    for user_id, email, mail_notif, push_notif, email_verified, language in items:
        if user_id in inactive_ids:
            continue
        if user_id not in receiver_ids:
            receiver_ids.append(user_id)
        if mail_notif and email_verified and email and email not in seen_emails:
            seen_emails.add(email)
            mail_targets.append({"email": email, "language": language})
        if push_notif:
            app_push_enabled.add(user_id)

    app_push_targets = {}

    if receiver_ids:
        token_rows = (
            session.query(
                TokensDbTable.user_id,
                TokensDbTable.token_value,
                TokensDbTable.platform,
                TokensDbTable.provider,
            )
            .filter(TokensDbTable.user_id.in_(receiver_ids))
            .filter(TokensDbTable.is_active == True)
            .filter(TokensDbTable.token_type == "app")
            .all()
        )
        for uid, token_value, platform, provider in token_rows:
            if uid in app_push_enabled:
                token = str(token_value or "").strip()
                if token:
                    app_push_targets.setdefault(uid, [])
                    target = {
                        "token": token,
                        "platform": str(platform or "unknown").strip().lower(),
                        "provider": str(provider or "unknown").strip().lower(),
                    }
                    if target not in app_push_targets[uid]:
                        app_push_targets[uid].append(target)

    return mail_targets, app_push_targets


def _extend_with_extra_users(
    items,
    sender_id,
    extra_user_ids,
    session,
    excluded_user_ids=None,
    mail_column=UserDbTable.mail_notification,
    push_column=UserDbTable.push_notifications,
):
    try:
        safe_sender_id = int(sender_id)
    except Exception:
        safe_sender_id = 0

    excluded_ids = {int(uid) for uid in (excluded_user_ids or [])}
    if not extra_user_ids:
        return list(items)

    existing_ids = {row[0] for row in items}
    extra_ids = [
        int(uid)
        for uid in extra_user_ids
        if uid not in existing_ids
        and int(uid) != safe_sender_id
        and int(uid) not in excluded_ids
    ]
    if not extra_ids:
        return list(items)

    extra = (
        session.query(
            UserDbTable.id,
            UserDbTable.email,
            mail_column,
            push_column,
            UserDbTable.email_verified,
            UserDbTable.language,
        )
        .filter(UserDbTable.id.in_(extra_ids))
        .all()
    )
    return list(items) + list(extra)


def get_chat_receivers(
    chat_id,
    sender_id,
    session,
    tagged_user_ids=None,
    excluded_user_ids=None,
):
    """
    Resolves recipients for a message event via UserChatLinkDbTable.
    Direct and group chats alike use the private notification preferences.
    tagged_user_ids: extra user IDs from @mentions (may overlap with chat members).
    """
    excluded_ids = {int(uid) for uid in (excluded_user_ids or [])}
    # An archived chat is a per-user setting.  Exclude those users both from
    # the ordinary chat-member query and from the extra @mention recipients
    # appended below, otherwise a mention would accidentally bypass archive.
    archived_ids = {
        int(user_id)
        for (user_id,) in (
            session.query(UserChatLinkDbTable.user_id)
            .filter(
                UserChatLinkDbTable.chat_id == int(chat_id),
                UserChatLinkDbTable.active == True,  # noqa: E712
                UserChatLinkDbTable.archived == True,  # noqa: E712
            )
            .all()
        )
    }
    excluded_ids.update(archived_ids)
    # Получатели, заблокировавшие отправителя, не получают ни почту, ни пуш,
    # даже если их упомянули (_extend_with_extra_users берёт excluded_ids).
    blocked_by_raw = (
        session.query(UserDbTable.blocked_by_user_ids)
        .filter(UserDbTable.id == int(sender_id))
        .scalar()
        if sender_id
        else None
    )
    excluded_ids.update(int(i) for i in (blocked_by_raw or []) if str(i).lstrip("-").isdigit())
    query = (
        session.query(
            UserDbTable.id,
            UserDbTable.email,
            UserDbTable.private_mail_notification,
            UserDbTable.private_push_notifications,
            UserDbTable.email_verified,
            UserDbTable.language,
        )
        .join(UserChatLinkDbTable, UserChatLinkDbTable.user_id == UserDbTable.id)
        .filter(UserChatLinkDbTable.chat_id == chat_id)
        .filter(UserChatLinkDbTable.active == True)
        .filter(UserChatLinkDbTable.archived == False)  # noqa: E712
        .filter(UserChatLinkDbTable.user_id != sender_id)
    )
    if excluded_ids:
        query = query.filter(~UserChatLinkDbTable.user_id.in_(excluded_ids))
    items = query.all()

    items = _extend_with_extra_users(
        items,
        sender_id,
        tagged_user_ids,
        session,
        excluded_user_ids=excluded_ids,
        mail_column=UserDbTable.private_mail_notification,
        push_column=UserDbTable.private_push_notifications,
    )
    return _build_targets_from_rows(items, session)


def get_task_receivers(task_id, sender_id, session):
    """
    Resolves recipients for a task-status event via UserTaskLinkDbTable.
    """
    items = (
        session.query(
            UserDbTable.id,
            UserDbTable.email,
            UserDbTable.mail_notification,
            UserDbTable.push_notifications,
            UserDbTable.email_verified,
            UserDbTable.language,
        )
        .join(UserTaskLinkDbTable, UserTaskLinkDbTable.user_id == UserDbTable.id)
        .filter(UserTaskLinkDbTable.task_id == task_id)
        .filter(UserTaskLinkDbTable.active == True)
        .filter(UserTaskLinkDbTable.user_id != sender_id)
        .all()
    )
    return _build_targets_from_rows(items, session)


def get_task_chat_receivers(task_id, sender_id, session, tagged_user_ids=None):
    """
    Resolves recipients for a task-message event via UserTaskLinkDbTable,
    optionally extending the audience with explicitly @mentioned users.
    """
    items = (
        session.query(
            UserDbTable.id,
            UserDbTable.email,
            UserDbTable.mail_notification,
            UserDbTable.push_notifications,
            UserDbTable.email_verified,
            UserDbTable.language,
        )
        .join(UserTaskLinkDbTable, UserTaskLinkDbTable.user_id == UserDbTable.id)
        .filter(UserTaskLinkDbTable.task_id == task_id)
        .filter(UserTaskLinkDbTable.active == True)
        .filter(UserTaskLinkDbTable.user_id != sender_id)
        .all()
    )
    items = _extend_with_extra_users(items, sender_id, tagged_user_ids, session)
    return _build_targets_from_rows(items, session)


def get_task_chat_receiver_ids(task_id, sender_id, session, tagged_user_ids=None):
    """
    Returns user IDs for task-message events using task subscribers as the base
    audience and optionally adding explicitly @mentioned users.
    """
    try:
        safe_sender_id = int(sender_id)
    except Exception:
        safe_sender_id = 0

    rows = (
        session.query(UserTaskLinkDbTable.user_id)
        .filter(UserTaskLinkDbTable.task_id == task_id)
        .filter(UserTaskLinkDbTable.active == True)
        .filter(UserTaskLinkDbTable.user_id != sender_id)
        .all()
    )
    receiver_ids = {
        int(row[0]) for row in rows if row and row[0] is not None
    }
    for uid in tagged_user_ids or []:
        try:
            safe_uid = int(uid)
        except Exception:
            continue
        if safe_uid != safe_sender_id:
            receiver_ids.add(safe_uid)
    return list(receiver_ids)


def get_user_channels(user_id, session):
    """
    Returns notification channels for a single user (addressee events).
    """
    user = (
        session.query(
            UserDbTable.id,
            UserDbTable.email,
            UserDbTable.mail_notification,
            UserDbTable.push_notifications,
            UserDbTable.email_verified,
            UserDbTable.language,
        )
        .filter(UserDbTable.id == user_id)
        .first()
    )
    if not user:
        return [], {}
    return _build_targets_from_rows([user], session)

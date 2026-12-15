"""People available for invitations: colleagues and existing direct contacts."""
from sqlalchemy import and_, or_

from db_config.config import ChatDbTable, UserChatLinkDbTable, UserCompanyLinkDbTable, UserDbTable, db
from services.user_blocks import blocked_ids


def can_invite_people(actor, user_ids):
    ids = {int(user_id) for user_id in user_ids} - {int(actor.id)}
    if not ids:
        return True
    users = UserDbTable.query.filter(UserDbTable.id.in_(ids), UserDbTable.is_active.is_(True)).all()
    if len(users) != len(ids):
        return False
    blocked = set(blocked_ids(actor))
    if ids & blocked:
        return False
    company_ids = db.session.query(UserCompanyLinkDbTable.company_id).filter_by(user_id=actor.id)
    colleague_ids = {row.user_id for row in UserCompanyLinkDbTable.query.filter(
        UserCompanyLinkDbTable.user_id.in_(ids), UserCompanyLinkDbTable.company_id.in_(company_ids)).all()}
    other_ids = ids - colleague_ids
    if not other_ids:
        return True
    chats = (db.session.query(ChatDbTable.direct_user_low_id, ChatDbTable.direct_user_high_id)
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatDbTable.id)
        .filter(UserChatLinkDbTable.user_id == actor.id, UserChatLinkDbTable.active.is_(True),
                ChatDbTable.chat_kind == "direct", ChatDbTable.channel_type == "internal",
                ChatDbTable.deleted.is_(False),
                or_(and_(ChatDbTable.direct_user_low_id == actor.id, ChatDbTable.direct_user_high_id.in_(other_ids)),
                    and_(ChatDbTable.direct_user_high_id == actor.id, ChatDbTable.direct_user_low_id.in_(other_ids))))
        .all())
    contacts = {high if low == actor.id else low for low, high in chats}
    return other_ids <= contacts

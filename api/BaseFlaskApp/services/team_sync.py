"""Синхронизация состава проектов и групповых чатов с привязанными командами.

Пока команда привязана к проекту, добавленный в неё человек добавляется в проект,
а убранный — удаляется, если не состоит в другой команде, привязанной к тому же
проекту. Как человек попал в проект раньше, не важно. Удалённого из проекта
вручную синхронизация сама не возвращает: она реагирует только на изменения
состава команды. Отвязка и удаление команды никого из проекта не убирают.
Владельца проекта синхронизация не удаляет.

С группами так же; вместо владельца защищён последний админ группы, чтобы она не
осталась без управления.

Вызывающий владеет транзакцией; здесь ничего не коммитится. Что изменилось,
копится в db.session.info — после коммита маршрут забирает это pop_changes()
и рассылает сокет-события.
"""

from datetime import datetime

from sqlalchemy import func

from db_config.config import (
    ChatDbTable,
    ProjectDbTable,
    ProjectInvitationDbTable,
    TeamDbTable,
    TeamLinkDbTable,
    TeamMemberDbTable,
    UserChatLinkDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)

CHANGES_KEY = "team_sync_changes"


def _note(change):
    db.session.info.setdefault(CHANGES_KEY, []).append(change)


def pop_changes():
    """Изменения участников проектов и групп, накопленные с прошлого вызова."""
    return db.session.info.pop(CHANGES_KEY, [])


def _project_links_of_team(team_id):
    """[(привязка, проект)] — только живые проекты."""
    return (
        db.session.query(TeamLinkDbTable, ProjectDbTable)
        .join(ProjectDbTable, ProjectDbTable.id == TeamLinkDbTable.project_id)
        .filter(TeamLinkDbTable.team_id == team_id, ProjectDbTable.deleted.is_(False))
        .all()
    )


def _is_in_linked_team(user_id, project_id):
    """Состоит ли человек хотя бы в одной команде, привязанной к проекту."""
    return (
        db.session.query(TeamMemberDbTable.id)
        .join(TeamLinkDbTable, TeamLinkDbTable.team_id == TeamMemberDbTable.team_id)
        .filter(TeamLinkDbTable.project_id == project_id, TeamMemberDbTable.user_id == user_id)
        .first()
        is not None
    )


def _revoke_pending_invitations(user, project_id):
    """Человек уже в проекте — висящее приглашение туда больше не нужно."""
    email = str(user.email or "").strip().lower()
    if not email:
        return
    rows = ProjectInvitationDbTable.query.filter(
        ProjectInvitationDbTable.project_id == project_id,
        func.lower(ProjectInvitationDbTable.email) == email,
        ProjectInvitationDbTable.revoked.is_(False),
        ProjectInvitationDbTable.accepted_at.is_(None),
        ProjectInvitationDbTable.expires_at > datetime.utcnow(),
    ).all()
    for row in rows:
        row.revoked = True
        _note({"action": "invitation_revoked", "userId": user.id, "invitationId": row.id})


def _add_to_project(user, project_id, permissions):
    """True, если человек добавлен; False — уже в проекте или аккаунт выключен."""
    if not user.is_active:
        return False
    if UserProjectLinkDbTable.query.filter_by(user_id=user.id, project_id=project_id).first():
        return False
    link = UserProjectLinkDbTable(user_id=user.id, project_id=project_id)
    # Без сохранённых прав остаются значения по умолчанию из модели.
    for attr, value in (permissions or {}).items():
        setattr(link, attr, bool(value))
    db.session.add(link)
    db.session.flush()
    _revoke_pending_invitations(user, project_id)
    _note({"action": "added", "userId": user.id, "projectId": project_id})
    return True


def _remove_from_project(user_id, project):
    if project.owner_id == user_id:
        return
    removed = UserProjectLinkDbTable.query.filter_by(user_id=user_id, project_id=project.id).delete()
    if not removed:
        return
    UserTaskLinkDbTable.query.filter_by(project_id=project.id, user_id=user_id).update({"active": False})
    _note({"action": "removed", "userId": user_id, "projectId": project.id})


def _chat_links_of_team(team_id):
    """[(привязка, группа)] — только живые группы."""
    return (
        db.session.query(TeamLinkDbTable, ChatDbTable)
        .join(ChatDbTable, ChatDbTable.id == TeamLinkDbTable.chat_id)
        .filter(
            TeamLinkDbTable.team_id == team_id,
            ChatDbTable.chat_kind == "group",
            ChatDbTable.deleted.is_(False),
        )
        .all()
    )


def linked_chats(team_id, user_id):
    """Группы команды, где человек активный участник: чужие названия не показываем."""
    return [
        chat
        for _link, chat in _chat_links_of_team(team_id)
        if UserChatLinkDbTable.query.filter_by(user_id=user_id, chat_id=chat.id, active=True).first()
    ]


def _is_in_chat_team(user_id, chat_id):
    return (
        db.session.query(TeamMemberDbTable.id)
        .join(TeamLinkDbTable, TeamLinkDbTable.team_id == TeamMemberDbTable.team_id)
        .filter(TeamLinkDbTable.chat_id == chat_id, TeamMemberDbTable.user_id == user_id)
        .first()
        is not None
    )


def _add_to_chat(user, chat_id):
    """True, если человек добавлен; False — уже в группе или аккаунт выключен."""
    if not user.is_active:
        return False
    # Ленивый импорт: routes.api при загрузке сам тянет этот модуль.
    from routes.api.chat_helpers import ensure_user_chat_link

    _link, created, reactivated = ensure_user_chat_link(user_id=user.id, chat_id=chat_id)
    if not created and not reactivated:
        return False
    db.session.flush()
    _note({"action": "chat_added", "userId": user.id, "chatId": chat_id,
           "userName": user.first_name or "", "userPic": user.user_pic or ""})
    return True


def _has_other_admin(chat_id, user_id):
    return (
        UserChatLinkDbTable.query.filter(
            UserChatLinkDbTable.chat_id == chat_id,
            UserChatLinkDbTable.user_id != user_id,
            UserChatLinkDbTable.channel_role == "admin",
        ).first()
        is not None
    )


def _remove_from_chat(user_id, chat_id):
    link = UserChatLinkDbTable.query.filter_by(user_id=user_id, chat_id=chat_id).first()
    if link is None or (link.channel_role == "admin" and not _has_other_admin(chat_id, user_id)):
        return
    db.session.delete(link)
    db.session.flush()
    _note({"action": "chat_removed", "userId": user_id, "chatId": chat_id})


def on_member_added(team_id, user):
    for link, project in _project_links_of_team(team_id):
        _add_to_project(user, project.id, link.permissions)
    for _link, chat in _chat_links_of_team(team_id):
        _add_to_chat(user, chat.id)


def on_member_removed(team_id, user_id):
    """Вызывать после того, как строка участника команды уже удалена."""
    for _link, project in _project_links_of_team(team_id):
        if not _is_in_linked_team(user_id, project.id):
            _remove_from_project(user_id, project)
    for _link, chat in _chat_links_of_team(team_id):
        if not _is_in_chat_team(user_id, chat.id):
            _remove_from_chat(user_id, chat.id)


def _team_users(team_id):
    return (
        UserDbTable.query.join(TeamMemberDbTable, TeamMemberDbTable.user_id == UserDbTable.id)
        .filter(TeamMemberDbTable.team_id == team_id)
        .all()
    )


def link_chat(team_id, chat_id, *, created_by_user_id):
    """Привязывает команду к группе и добавляет недостающих. Возвращает добавленных."""
    if chat_link(team_id, chat_id) is None:
        db.session.add(
            TeamLinkDbTable(team_id=team_id, chat_id=chat_id, created_by_user_id=created_by_user_id)
        )
        db.session.flush()
    return [user for user in _team_users(team_id) if _add_to_chat(user, chat_id)]


def chat_link(team_id, chat_id):
    return TeamLinkDbTable.query.filter_by(team_id=team_id, chat_id=chat_id).first()


def unlink_chat(team_id, chat_id):
    """Перестаёт следить за командой; участники группы остаются."""
    return bool(TeamLinkDbTable.query.filter_by(team_id=team_id, chat_id=chat_id).delete())


def teams_of_chat(chat_id):
    return (
        TeamDbTable.query.join(TeamLinkDbTable, TeamLinkDbTable.team_id == TeamDbTable.id)
        .filter(TeamLinkDbTable.chat_id == chat_id)
        .order_by(func.lower(TeamDbTable.name))
        .all()
    )


def link_project(team_id, project_id, *, permissions, created_by_user_id):
    """Привязывает команду и добавляет недостающих участников. Повторный вызов
    обновляет права привязки и возвращает тех, кого в проекте не хватает.
    Возвращает число добавленных."""
    link = TeamLinkDbTable.query.filter_by(team_id=team_id, project_id=project_id).first()
    if link is None:
        link = TeamLinkDbTable(
            team_id=team_id, project_id=project_id, created_by_user_id=created_by_user_id
        )
        db.session.add(link)
    if permissions is not None:
        link.permissions = permissions
    db.session.flush()
    members = _team_users(team_id)
    return sum(1 for user in members if _add_to_project(user, project_id, link.permissions))


def unlink_project(team_id, project_id):
    """Перестаёт следить за командой; участники проекта остаются."""
    return bool(TeamLinkDbTable.query.filter_by(team_id=team_id, project_id=project_id).delete())


def linked_projects(team_id, viewer_id):
    """Проекты команды, в которых состоит сам зритель."""
    return (
        ProjectDbTable.query.join(TeamLinkDbTable, TeamLinkDbTable.project_id == ProjectDbTable.id)
        .join(UserProjectLinkDbTable, UserProjectLinkDbTable.project_id == ProjectDbTable.id)
        .filter(
            TeamLinkDbTable.team_id == team_id,
            UserProjectLinkDbTable.user_id == viewer_id,
            ProjectDbTable.deleted.is_(False),
        )
        .order_by(func.lower(ProjectDbTable.name))
        .all()
    )


def teams_of_project(project_id):
    """[(привязка, команда)] — команды, подключённые к проекту, по названию."""
    return (
        db.session.query(TeamLinkDbTable, TeamDbTable)
        .join(TeamDbTable, TeamDbTable.id == TeamLinkDbTable.team_id)
        .filter(TeamLinkDbTable.project_id == project_id)
        .order_by(func.lower(TeamDbTable.name))
        .all()
    )


def project_link(team_id, project_id):
    return TeamLinkDbTable.query.filter_by(team_id=team_id, project_id=project_id).first()


def set_link_permissions(link, permissions, *, owner_id):
    """Меняет права привязки и перезаписывает ими права всех участников команды,
    уже состоящих в проекте. Права владельца проекта не трогает."""
    link.permissions = permissions
    members = db.session.query(TeamMemberDbTable.user_id).filter(TeamMemberDbTable.team_id == link.team_id)
    rows = UserProjectLinkDbTable.query.filter(
        UserProjectLinkDbTable.project_id == link.project_id,
        UserProjectLinkDbTable.user_id.in_(members.scalar_subquery()),
    ).all()
    for row in rows:
        if row.user_id == owner_id:
            continue
        for attr, value in permissions.items():
            setattr(row, attr, bool(value))
    db.session.flush()

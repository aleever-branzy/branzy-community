"""Команды внутри компании.

Команда принадлежит одной компании; человек может состоять в нескольких
командах. Управляют командой её администраторы и администраторы компании.
Команду видят только её участники и администраторы компании; вступить самому
нельзя, участников добавляет администратор. Изменения состава повторяются в
привязанных проектах (services/team_sync.py).

Вызывающий владеет транзакцией; здесь ничего не коммитится.
"""

from sqlalchemy import func

from db_config.config import (
    CompanyManagementDbTable,
    TeamDbTable,
    TeamMemberDbTable,
    UserDbTable,
    db,
)
from services.companies import CompanyStateError, is_company_admin, is_company_member
from services.team_sync import on_member_added, on_member_removed

ROLES = ("admin", "member")
NAME_LIMIT = 100
DESCRIPTION_LIMIT = 5000
COVER_LIMIT = 255


class TeamError(CompanyStateError):
    """Команду нельзя изменить так, как просили; status — HTTP-код ответа."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _clean_name(value):
    name = " ".join(str(value or "").split())
    if not name:
        raise TeamError("Team name is required")
    if len(name) > NAME_LIMIT:
        raise TeamError("Team name is too long")
    return name


def _clean_description(value):
    text = str(value or "").strip()
    if len(text) > DESCRIPTION_LIMIT:
        raise TeamError("Team description is too long")
    return text or None


def _clean_cover(value):
    text = str(value or "").strip()
    if len(text) > COVER_LIMIT:
        raise TeamError("Team cover is too long")
    return text or None


def _ensure_name_free(company_id, name, *, excluding_team_id=None):
    query = TeamDbTable.query.filter(
        TeamDbTable.company_id == company_id,
        func.lower(TeamDbTable.name) == name.lower(),
    )
    if excluding_team_id is not None:
        query = query.filter(TeamDbTable.id != excluding_team_id)
    if query.first() is not None:
        raise TeamError("A team with this name already exists", 409)


def membership(team_id, user_id):
    return TeamMemberDbTable.query.filter_by(team_id=team_id, user_id=user_id).first()


def team_role(team_id, user_id):
    row = membership(team_id, user_id)
    return row.role if row else None


def can_see_team(team, user):
    """Команду видят её участники и администраторы компании."""
    if not is_company_member(user.id, team.company_id):
        return False
    return is_company_admin(user.id, team.company_id) or membership(team.id, user.id) is not None


def can_manage_team(team, user):
    if not is_company_member(user.id, team.company_id):
        return False
    return is_company_admin(user.id, team.company_id) or team_role(team.id, user.id) == "admin"


def get_visible_team(team_id, user):
    """Команда или None: чужую и недоступную не отличить от несуществующей."""
    team = db.session.get(TeamDbTable, team_id)
    if team is None or not can_see_team(team, user):
        return None
    return team


def list_visible_teams(user):
    """Команды компании пользователя, которые ему видны, по названию."""
    if not user.company_id:
        return []
    query = TeamDbTable.query.filter(TeamDbTable.company_id == user.company_id)
    if not is_company_admin(user.id, user.company_id):
        mine = db.session.query(TeamMemberDbTable.team_id).filter(TeamMemberDbTable.user_id == user.id)
        query = query.filter(TeamDbTable.id.in_(mine.scalar_subquery()))
    return query.order_by(func.lower(TeamDbTable.name)).all()


def member_counts(team_ids):
    if not team_ids:
        return {}
    rows = (
        db.session.query(TeamMemberDbTable.team_id, func.count(TeamMemberDbTable.id))
        .filter(TeamMemberDbTable.team_id.in_(team_ids))
        .group_by(TeamMemberDbTable.team_id)
        .all()
    )
    return {team_id: count for team_id, count in rows}


def my_roles(user_id, team_ids):
    if not team_ids:
        return {}
    rows = TeamMemberDbTable.query.filter(
        TeamMemberDbTable.user_id == user_id, TeamMemberDbTable.team_id.in_(team_ids)
    ).all()
    return {row.team_id: row.role for row in rows}


def team_members(team_id):
    """[(user, role)] в порядке вступления."""
    return (
        db.session.query(UserDbTable, TeamMemberDbTable.role)
        .join(TeamMemberDbTable, TeamMemberDbTable.user_id == UserDbTable.id)
        .filter(TeamMemberDbTable.team_id == team_id)
        .order_by(TeamMemberDbTable.id)
        .all()
    )


def audience_user_ids(team):
    """Кому показывать изменения: участникам команды и администраторам компании."""
    members = {row.user_id for row in TeamMemberDbTable.query.filter_by(team_id=team.id).all()}
    admins = {
        row.user_id for row in CompanyManagementDbTable.query.filter_by(company_id=team.company_id).all()
    }
    return members | admins


def create_team(user, *, name, description=None, cover=None):
    if not user.company_id:
        raise TeamError("Join or create a company first", 403)
    name = _clean_name(name)
    _ensure_name_free(user.company_id, name)
    team = TeamDbTable(
        company_id=user.company_id,
        name=name,
        description=_clean_description(description),
        cover=_clean_cover(cover),
        created_by_user_id=user.id,
    )
    db.session.add(team)
    db.session.flush()
    db.session.add(TeamMemberDbTable(team_id=team.id, user_id=user.id, role="admin"))
    db.session.flush()
    return team


def update_team(team, fields):
    """Меняет только присланные поля: name, description, cover."""
    if "name" in fields:
        name = _clean_name(fields["name"])
        _ensure_name_free(team.company_id, name, excluding_team_id=team.id)
        team.name = name
    if "description" in fields:
        team.description = _clean_description(fields["description"])
    if "cover" in fields:
        team.cover = _clean_cover(fields["cover"])
    db.session.flush()
    return team


def delete_team(team):
    TeamMemberDbTable.query.filter_by(team_id=team.id).delete(synchronize_session=False)
    db.session.delete(team)
    db.session.flush()


def add_member(team, user_id, role="member"):
    """Добавляет участника компании; человек из другой компании — 400."""
    if role not in ROLES:
        raise TeamError("Unknown team role")
    user = db.session.get(UserDbTable, user_id)
    if user is None or not is_company_member(user.id, team.company_id):
        raise TeamError("The person must be a member of the company")
    existing = membership(team.id, user.id)
    if existing is not None:
        raise TeamError("Already a member of this team", 409)
    row = TeamMemberDbTable(team_id=team.id, user_id=user.id, role=role)
    db.session.add(row)
    db.session.flush()
    on_member_added(team.id, user)
    return row


def _admin_count(team_id):
    return TeamMemberDbTable.query.filter_by(team_id=team_id, role="admin").count()


def set_member_role(team, user_id, role):
    if role not in ROLES:
        raise TeamError("Unknown team role")
    row = membership(team.id, user_id)
    if row is None:
        raise TeamError("Not a member of this team", 404)
    if row.role == "admin" and role != "admin" and _admin_count(team.id) <= 1:
        raise TeamError("A team must keep at least one administrator")
    row.role = role
    db.session.flush()
    return row


def remove_member(team, user_id):
    """Убирает участника (или выходит сам). Последнего администратора — нельзя,
    пока в команде есть другие люди: сначала назначьте нового."""
    row = membership(team.id, user_id)
    if row is None:
        raise TeamError("Not a member of this team", 404)
    if row.role == "admin" and _admin_count(team.id) <= 1:
        others = TeamMemberDbTable.query.filter(
            TeamMemberDbTable.team_id == team.id, TeamMemberDbTable.user_id != user_id
        ).count()
        if others:
            raise TeamError("Make another member an administrator first")
        raise TeamError("The last member cannot leave; delete the team instead")
    db.session.delete(row)
    db.session.flush()
    on_member_removed(team.id, user_id)


def leave_all_teams(company_id, user_id):
    """Человека убрали из компании: он выходит из всех её команд. Команда без
    администратора передаётся самому раннему участнику."""
    rows = (
        TeamMemberDbTable.query.join(TeamDbTable, TeamDbTable.id == TeamMemberDbTable.team_id)
        .filter(TeamDbTable.company_id == company_id, TeamMemberDbTable.user_id == user_id)
        .all()
    )
    team_ids = [row.team_id for row in rows]
    for row in rows:
        db.session.delete(row)
    db.session.flush()
    for team_id in team_ids:
        on_member_removed(team_id, user_id)
        if _admin_count(team_id) == 0:
            heir = (
                TeamMemberDbTable.query.filter_by(team_id=team_id)
                .order_by(TeamMemberDbTable.id)
                .first()
            )
            if heir is not None:
                heir.role = "admin"
    db.session.flush()
    return team_ids


def teams_by_user(viewer):
    """{user_id: [{id, name}]} — в каких командах состоят люди компании зрителя,
    только среди команд, которые виден самому зрителю."""
    teams = list_visible_teams(viewer)
    if not teams:
        return {}
    names = {team.id: team.name for team in teams}
    rows = TeamMemberDbTable.query.filter(TeamMemberDbTable.team_id.in_(list(names))).all()
    result = {}
    for row in rows:
        result.setdefault(row.user_id, []).append({"id": row.team_id, "name": names[row.team_id]})
    for items in result.values():
        items.sort(key=lambda item: item["name"].lower())
    return result

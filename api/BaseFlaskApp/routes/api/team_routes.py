from .api_routes import *
from .group_routes import _get_group_or_none, _is_group_admin, _is_group_member
from .project_routes import _normalize_permissions_from_request

import logging

from list_categories import PERMISSION_FIELDS
from db_config.config import ProjectDbTable, TeamDbTable, UserProjectLinkDbTable, db

from ..sockets import socketio
from services.teams import (
    TeamError,
    add_member,
    audience_user_ids,
    can_manage_team,
    create_team,
    delete_team,
    get_visible_team,
    list_visible_teams,
    member_counts,
    membership,
    my_roles,
    remove_member,
    set_member_role,
    team_members,
    update_team,
)
from services.team_sync import (
    link_chat,
    link_project,
    linked_chats,
    linked_projects,
    pop_changes,
    project_link,
    set_link_permissions,
    teams_of_chat,
    teams_of_project,
    unlink_chat,
    unlink_project,
)

"""Команды внутри компании: каталог, состав, роли.

Команда — не групповой чат (chat_kind='group'). Видимость и права описаны в
services/teams.py. Изменения уходят сокет-событием "team" в личные комнаты
затронутых людей; клиент по нему перечитывает список или состав.
"""

log = logging.getLogger(__name__)


def _team_error(message, status_code=400, code="invalid_request"):
    return make_response(jsonify({"error": code, "message": message}), status_code)


def _not_found():
    return _team_error("Team not found", 404, "team_not_found")


def _member_payload(user, role):
    return {
        "id": user.id,
        "email": user.email,
        "firstName": user.first_name,
        "secondName": user.second_name,
        "userPic": user.user_pic,
        "role": role,
    }


def _team_payload(team, user, *, counts=None, roles=None):
    counts = counts if counts is not None else member_counts([team.id])
    roles = roles if roles is not None else my_roles(user.id, [team.id])
    return {
        "id": team.id,
        "companyId": team.company_id,
        "name": team.name,
        "description": team.description or "",
        "cover": team.cover or "",
        "createdByUserId": team.created_by_user_id,
        "createdAt": team.created_at.isoformat() if team.created_at else None,
        "memberCount": counts.get(team.id, 0),
        "myRole": roles.get(team.id),
        "canManage": can_manage_team(team, user),
    }


def _detail_payload(team, user):
    payload = _team_payload(team, user)
    payload["members"] = [_member_payload(member, role) for member, role in team_members(team.id)]
    return payload


def _emit_team(team_id, company_id, audience, action, extra_user_ids=()):
    """Сообщить затронутым людям; extra_user_ids — те, кто уже вышел из команды."""
    try:
        for user_id in set(audience) | set(extra_user_ids):
            socketio.emit(
                "team",
                {"action": action, "teamId": team_id, "companyId": company_id},
                room=f"user_{user_id}",
            )
    except Exception:
        log.exception("Failed to emit team event")


def emit_project_membership():
    """Вызывать после коммита: сообщить об изменениях в проектах и группах."""
    try:
        for change in pop_changes():
            room = f"user_{change['userId']}"
            if change["action"] in ("chat_added", "chat_removed"):
                added = change["action"] == "chat_added"
                socketio.emit(
                    "add_subscriber_to_group" if added else "remove_subscriber_from_group",
                    {
                        "chatId": change["chatId"],
                        "action": "add" if added else "remove",
                        "userId": change["userId"],
                        "userName": change.get("userName", ""),
                        "userPic": change.get("userPic", ""),
                    },
                    room=f"chat_{change['chatId']}",
                )
            elif change["action"] == "invitation_revoked":
                socketio.emit(
                    "project_invitation",
                    {"action": "revoked", "id": change["invitationId"]},
                    room=room,
                )
            else:
                socketio.emit(
                    "project_membership",
                    {"action": change["action"], "projectId": change["projectId"]},
                    room=room,
                )
    except Exception:
        log.exception("Failed to emit project membership events")


def _visible_or_404(team_id):
    team = get_visible_team(team_id, api_current_user)
    return (team, None) if team else (None, _not_found())


def _manageable_or_error(team_id):
    team, error = _visible_or_404(team_id)
    if error:
        return None, error
    if not can_manage_team(team, api_current_user):
        return None, _team_error("Only team administrators can do this", 403, "not_team_admin")
    return team, None


@api.route("/api/teams", methods=["GET"])
@jwt_required()
@api_safe_route
def list_teams():
    teams = list_visible_teams(api_current_user)
    ids = [team.id for team in teams]
    counts = member_counts(ids)
    roles = my_roles(api_current_user.id, ids)
    return jsonify({"teams": [_team_payload(team, api_current_user, counts=counts, roles=roles) for team in teams]})


@api.route("/api/teams", methods=["POST"])
@jwt_required()
@api_safe_route
def create_team_route():
    payload = request.get_json(silent=True) or {}
    try:
        team = create_team(
            api_current_user,
            name=payload.get("name"),
            description=payload.get("description"),
            cover=payload.get("cover"),
        )
        for member_id in payload.get("memberIds") or []:
            if isinstance(member_id, int) and member_id != api_current_user.id:
                add_member(team, member_id)
    except TeamError as error:
        db.session.rollback()
        return _team_error(str(error), error.status, "team_error")
    db.session.commit()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "created")
    return make_response(jsonify({"team": _detail_payload(team, api_current_user)}), 201)


@api.route("/api/teams/<int:team_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_team(team_id):
    team, error = _visible_or_404(team_id)
    if error:
        return error
    return jsonify({"team": _detail_payload(team, api_current_user)})


@api.route("/api/teams/<int:team_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def update_team_route(team_id):
    team, error = _manageable_or_error(team_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        update_team(team, payload)
    except TeamError as error:
        db.session.rollback()
        return _team_error(str(error), error.status, "team_error")
    db.session.commit()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "updated")
    return jsonify({"team": _detail_payload(team, api_current_user)})


@api.route("/api/teams/<int:team_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def delete_team_route(team_id):
    team, error = _manageable_or_error(team_id)
    if error:
        return error
    audience = audience_user_ids(team)
    team_id_value, company_id = team.id, team.company_id
    delete_team(team)
    db.session.commit()
    _emit_team(team_id_value, company_id, audience, "deleted")
    return jsonify({"deleted": team_id_value})


@api.route("/api/teams/<int:team_id>/members", methods=["POST"])
@jwt_required()
@api_safe_route
def add_team_member(team_id):
    team, error = _manageable_or_error(team_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    user_id = payload.get("userId")
    if not isinstance(user_id, int):
        return _team_error("userId is required", 400, "invalid_request")
    try:
        add_member(team, user_id, payload.get("role") or "member")
    except TeamError as error:
        db.session.rollback()
        return _team_error(str(error), error.status, "team_error")
    db.session.commit()
    emit_project_membership()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "members")
    return make_response(jsonify({"team": _detail_payload(team, api_current_user)}), 201)


@api.route("/api/teams/<int:team_id>/members/<int:user_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def update_team_member(team_id, user_id):
    team, error = _manageable_or_error(team_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        set_member_role(team, user_id, payload.get("role"))
    except TeamError as error:
        db.session.rollback()
        return _team_error(str(error), error.status, "team_error")
    db.session.commit()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "members")
    return jsonify({"team": _detail_payload(team, api_current_user)})


@api.route("/api/teams/<int:team_id>/members/<int:user_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def remove_team_member(team_id, user_id):
    """Администратор убирает участника; любой участник может убрать себя (выйти)."""
    team, error = _visible_or_404(team_id)
    if error:
        return error
    is_self = user_id == api_current_user.id
    if not is_self and not can_manage_team(team, api_current_user):
        return _team_error("Only team administrators can do this", 403, "not_team_admin")
    if is_self and membership(team.id, user_id) is None:
        return _team_error("Not a member of this team", 404, "team_error")
    try:
        remove_member(team, user_id)
    except TeamError as error:
        db.session.rollback()
        return _team_error(str(error), error.status, "team_error")
    db.session.commit()
    emit_project_membership()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "members", extra_user_ids=(user_id,))
    still_visible = get_visible_team(team_id, api_current_user)
    return jsonify({"team": _detail_payload(team, api_current_user) if still_visible else None, "removed": user_id})


def _linkable_team_or_error(team_id):
    """Проекты привязывают и отвязывают участники команды и те, кто ей управляет."""
    team, error = _visible_or_404(team_id)
    if error:
        return None, error
    if membership(team.id, api_current_user.id) is None and not can_manage_team(team, api_current_user):
        return None, _team_error("Only team members can do this", 403, "not_team_member")
    return team, None


@api.route("/api/teams/<int:team_id>/projects", methods=["GET"])
@jwt_required()
@api_safe_route
def list_team_projects(team_id):
    team, error = _visible_or_404(team_id)
    if error:
        return error
    return jsonify({
        "projects": [
            {"id": project.id, "name": project.name, "projectPic": project.project_pic}
            for project in linked_projects(team.id, api_current_user.id)
        ]
    })


@api.route("/api/teams/<int:team_id>/chats", methods=["GET"])
@jwt_required()
@api_safe_route
def list_team_chats(team_id):
    """Группы команды, в которых состоит сам спрашивающий."""
    team, error = _visible_or_404(team_id)
    if error:
        return error
    return jsonify({
        "chats": [
            {"chatId": chat.id, "title": chat.title or ""}
            for chat in linked_chats(team.id, api_current_user.id)
        ]
    })


@api.route("/api/teams/<int:team_id>/projects", methods=["POST"])
@jwt_required()
@api_safe_route
def link_team_project(team_id):
    """Привязывает команду к своему проекту: участники добавляются сразу."""
    team, error = _linkable_team_or_error(team_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        project_id = int(payload["projectId"])
        raw_permissions = payload.get("permissions")
        permissions = (
            None if raw_permissions is None else _normalize_permissions_from_request(raw_permissions)
        )
    except Exception:
        return _team_error("Input data Error")

    project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).first()
    if project is None or project_id not in user_projects(api_current_user):
        return _team_error("Project not found", 404, "project_not_found")
    if project.is_my_tasks:
        return _team_error("The personal project cannot be shared", 403, "forbidden")

    from services.paywall import check_invite_paywall

    paywall_error = check_invite_paywall(project_id, api_current_user.id)
    if paywall_error:
        return make_response(jsonify(paywall_error), 402)

    added = link_project(
        team.id, project_id, permissions=permissions, created_by_user_id=api_current_user.id
    )
    db.session.commit()
    emit_project_membership()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "projects")
    return make_response(jsonify({"added": added}), 201)


@api.route("/api/teams/<int:team_id>/projects/<int:project_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def unlink_team_project(team_id, project_id):
    team, error = _linkable_team_or_error(team_id)
    if error:
        return error
    if project_id not in user_projects(api_current_user) or not unlink_project(team.id, project_id):
        return _team_error("Project not found", 404, "project_not_found")
    db.session.commit()
    _emit_team(team.id, team.company_id, audience_user_ids(team), "projects")
    return jsonify({"removed": project_id})


# Те же команды со стороны проекта (вкладка «Команда» в настройках). Здесь
# решает доступ к настройкам проекта, а не участие в самой команде.


def _permissions_payload(permissions):
    """camelCase для клиента; без сохранённых прав действуют значения модели (всё включено)."""
    result = {}
    for field in PERMISSION_FIELDS:
        head, *rest = field.split("_")
        result[head + "".join(part.title() for part in rest)] = bool((permissions or {}).get(field, True))
    return result


def _managed_project_or_error(project_id):
    project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).first()
    member = UserProjectLinkDbTable.query.filter_by(
        user_id=api_current_user.id, project_id=project_id
    ).first()
    if project is None or member is None:
        return None, _team_error("Project not found", 404, "project_not_found")
    if not member.p_project_settings_entrance:
        return None, _team_error("Permission denied", 403, "forbidden")
    return project, None


@api.route("/api/projects/<int:project_id>/teams", methods=["GET"])
@jwt_required()
@api_safe_route
def list_project_teams(project_id):
    _project, error = _managed_project_or_error(project_id)
    if error:
        return error
    rows = teams_of_project(project_id)
    counts = member_counts([team.id for _link, team in rows])
    return jsonify({
        "teams": [
            {
                "id": team.id,
                "name": team.name,
                "memberCount": counts.get(team.id, 0),
                "permissions": _permissions_payload(link.permissions),
            }
            for link, team in rows
        ]
    })


@api.route("/api/projects/<int:project_id>/teams/<int:team_id>", methods=["PATCH"])
@jwt_required()
@api_safe_route
def update_project_team(project_id, team_id):
    project, error = _managed_project_or_error(project_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        permissions = _normalize_permissions_from_request(payload["permissions"])
    except Exception:
        return _team_error("Input data Error")
    link = project_link(team_id, project_id)
    if link is None:
        return _team_error("Team not found", 404, "team_not_found")
    set_link_permissions(link, permissions, owner_id=project.owner_id)
    db.session.commit()
    return jsonify({"permissions": _permissions_payload(link.permissions)})


@api.route("/api/projects/<int:project_id>/teams/<int:team_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def disconnect_project_team(project_id, team_id):
    """Отключает команду: синхронизация прекращается, люди остаются в проекте."""
    _project, error = _managed_project_or_error(project_id)
    if error:
        return error
    if not unlink_project(team_id, project_id):
        return _team_error("Team not found", 404, "team_not_found")
    db.session.commit()
    team = db.session.get(TeamDbTable, team_id)
    _emit_team(team.id, team.company_id, audience_user_ids(team), "projects")
    return jsonify({"removed": team_id})


# Команды в групповых чатах. Подключить может участник группы (как и пригласить
# человека), отключить — админ группы (как и убрать человека).


def _my_group_or_error(chat_id):
    chat = _get_group_or_none(chat_id)
    if chat is None or not _is_group_member(api_current_user.id, chat_id):
        return None, _team_error("Group not found", 404, "group_not_found")
    return chat, None


@api.route("/api/chats/<int:chat_id>/teams", methods=["GET"])
@jwt_required()
@api_safe_route
def list_chat_teams(chat_id):
    _chat, error = _my_group_or_error(chat_id)
    if error:
        return error
    teams = teams_of_chat(chat_id)
    counts = member_counts([team.id for team in teams])
    return jsonify({
        "teams": [
            {"id": team.id, "name": team.name, "memberCount": counts.get(team.id, 0)}
            for team in teams
        ],
        "canDisconnect": _is_group_admin(api_current_user.id, chat_id),
    })


@api.route("/api/chats/<int:chat_id>/teams", methods=["POST"])
@jwt_required()
@api_safe_route
def link_chat_team(chat_id):
    _chat, error = _my_group_or_error(chat_id)
    if error:
        return error
    team_id = (request.get_json(silent=True) or {}).get("teamId")
    if not isinstance(team_id, int):
        return _team_error("teamId is required")
    team, error = _linkable_team_or_error(team_id)
    if error:
        return error
    added = link_chat(team.id, chat_id, created_by_user_id=api_current_user.id)
    members = [
        {"userId": user.id, "userName": user.first_name or "", "userPic": user.user_pic or ""}
        for user in added
    ]
    db.session.commit()
    emit_project_membership()
    return make_response(jsonify({"added": members}), 201)


@api.route("/api/chats/<int:chat_id>/teams/<int:team_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def unlink_chat_team(chat_id, team_id):
    _chat, error = _my_group_or_error(chat_id)
    if error:
        return error
    if not _is_group_admin(api_current_user.id, chat_id):
        return _team_error("Only group admins can do this", 403, "forbidden")
    if not unlink_chat(team_id, chat_id):
        return _team_error("Team not found", 404, "team_not_found")
    db.session.commit()
    return jsonify({"removed": team_id})

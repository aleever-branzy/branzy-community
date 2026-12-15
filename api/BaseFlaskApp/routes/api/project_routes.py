from .api_routes import *
from services.column_colors import COLUMN_COLORS, next_column_color
from sqlalchemy.orm.attributes import flag_modified
from services.project_kind import get_project_kind, set_project_kind, project_kind_storage_ready
from services.soft_delete import (
    publish_project_deletion_events,
    soft_delete_column,
    soft_delete_project,
)
from support_functions import (
    _check_project_access,
    check_user_access_to_project,
    _parse_bool,
    touch_board,
)
from services.description_editing import (
    normalize_description_editing_method,
    normalize_favourite_editing_method,
)
from services.invite_people import can_invite_people
from ..rate_limit import (
    RateLimitRule,
    key_by_ip,
    key_by_ip_and_json_string,
    key_by_json_email,
    key_by_json_string,
    key_by_view_arg_string,
    key_by_jwt_user_and_json_email,
    key_by_jwt_user_project_and_email,
    rate_limited,
)
from uuid import uuid4
from datetime import timedelta
import os


KNOWLEDGE_SEARCH_SERVICE_URL = os.environ.get(
    "KNOWLEDGE_SEARCH_SERVICE_URL", "http://localhost:5078"
).rstrip("/")


# Порядок проектов задаёт сам пользователь (drag-n-drop в левой колонке):
# user_project_link.sort_order. Проекты без значения (новые) идут в конце.
PROJECT_ORDER = (
    UserProjectLinkDbTable.sort_order.asc().nullslast(),
    UserProjectLinkDbTable.id.asc(),
)
PROJECT_TASK_VIEWS = ("board", "table", "gantt", "calendar")


SEND_PROJECT_INVITATION_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=100, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(
        name="target_email",
        limit=20,
        window_seconds=3600,
        key_builder=key_by_json_email("userEmail"),
    ),
    RateLimitRule(
        name="inviter_target",
        limit=12,
        window_seconds=3600,
        key_builder=key_by_jwt_user_and_json_email("userEmail"),
    ),
    RateLimitRule(
        name="inviter_project_target",
        limit=8,
        window_seconds=3600,
        key_builder=key_by_jwt_user_project_and_email(
            project_field="projectId",
            email_field="userEmail",
        ),
    ),
]

PROJECT_INVITATION_ACTION_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=120, window_seconds=600, key_builder=key_by_ip()),
]

ACCESS_PROJECT_WITH_LINK_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=100, window_seconds=600, key_builder=key_by_ip()),
    RateLimitRule(
        name="link_key",
        limit=25,
        window_seconds=900,
        key_builder=key_by_json_string("key"),
    ),
    RateLimitRule(
        name="ip_link_key",
        limit=12,
        window_seconds=900,
        key_builder=key_by_ip_and_json_string("key"),
    ),
]


@api.route("/api/load_project_list", methods=["GET"])
@jwt_required()
@api_safe_route
def load_project_list():
    # изменения по задачам — из task-link (change_ntfc); непрочитанные сообщения
    # по проекту — из chat-link (единый источник, покрывает task-чаты).
    changes_ntfc_dict = {}
    for project_id_val, change_sum in (
        db.session.query(
            UserTaskLinkDbTable.project_id,
            func.sum(UserTaskLinkDbTable.change_ntfc),
        )
        .filter_by(user_id=api_current_user.id)
        .group_by(UserTaskLinkDbTable.project_id)
        .all()
    ):
        changes_ntfc_dict[project_id_val] = change_sum  # кол-во непросмотренных изменений

    msg_ntfc_dict = {}
    for project_id_val, msg_sum in (
        db.session.query(
            ChatDbTable.project_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            ChatDbTable.project_id.isnot(None),
        )
        .group_by(ChatDbTable.project_id)
        .all()
    ):
        msg_ntfc_dict[project_id_val] = int(msg_sum or 0)  # кол-во непрочитанных сообщений

    # Список проектов
    limit_param = request.args.get("limit", type=int)
    accepted_only = _parse_bool(request.args.get("accepted_only"))
    query = (
        db.session.query(UserProjectLinkDbTable)
        .join(
            ProjectDbTable,
            ProjectDbTable.id == UserProjectLinkDbTable.project_id,
        )
        .filter(
            UserProjectLinkDbTable.user_id == api_current_user.id,
            ProjectDbTable.deleted.is_(False),
        )
        .order_by(*PROJECT_ORDER)
    )
    if limit_param and limit_param > 0:
        query = query.limit(limit_param)

    projects = query.all()
    result = []
    for p in projects:
        project = p.project_info
        if project is None:
            continue
        result.append(
            {
                "id": project.id,
                "name": project.name,
                "imgUrl": project.project_pic,
                "isMyTasks": bool(project.is_my_tasks),
                "currency": project.currency,
                "msgNtfc": msg_ntfc_dict.get(project.id, 0),
                "changesNtfc": changes_ntfc_dict.get(project.id, 0),
        
            }
        )
    return make_response(jsonify(result), 200)

@api.route("/api/reorder_projects", methods=["POST"])
@jwt_required()
@api_safe_route
def reorder_projects():
    """Сохраняет ручной порядок проектов пользователя (drag-n-drop слева).

    Тело: {"projectIds": [id, ...]} — полный или частичный список в нужном
    порядке. Чужие и повторяющиеся id игнорируются; проекты, не попавшие в
    список, остаются после переданных в прежнем относительном порядке.
    """
    rqst = request.json or {}
    raw_ids = rqst.get("projectIds")
    if not isinstance(raw_ids, list):
        return make_response("projectIds required", 400)

    ordered = []
    for raw in raw_ids:
        try:
            pid = int(raw)
        except (TypeError, ValueError):
            continue
        if pid not in ordered:
            ordered.append(pid)

    links = (
        UserProjectLinkDbTable.query.filter_by(user_id=api_current_user.id)
        .order_by(*PROJECT_ORDER)
        .all()
    )
    by_project = {l.project_id: l for l in links}
    final = [by_project[pid] for pid in ordered if pid in by_project]
    seen = {l.project_id for l in final}
    final += [l for l in links if l.project_id not in seen]
    for idx, link in enumerate(final):
        link.sort_order = idx
    db.session.commit()
    return make_response(jsonify({"ok": True}), 200)


@api.route("/api/load_project_list_minified", methods=["GET"])
@jwt_required()
@api_safe_route
def load_project_list_minified():
    # Список проектов
    query = (
        db.session.query(
            ProjectDbTable.id,
            ProjectDbTable.name,
            ProjectDbTable.project_pic,
            UserProjectLinkDbTable.p_create_task,
        )
        .select_from(UserProjectLinkDbTable)
        .join(ProjectDbTable, ProjectDbTable.id == UserProjectLinkDbTable.project_id)
        .filter(
            UserProjectLinkDbTable.user_id == api_current_user.id,
            ProjectDbTable.deleted.is_(False),
        )
        .order_by(*PROJECT_ORDER)
    )
    projects = query.all()
    if projects == None:
        return make_response("No projects", 400)
    result = []
    for p in projects:
        result.append({"id": p[0], "name": p[1], "pic": p[2], "canCreateTask": bool(p[3])})

    return make_response(jsonify(result), 200)


@api.route("/api/load_project_meta/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_project_meta(project_id):
    """
    Возвращает только мета-информацию о проекте и его настройки:
    projectName, projectPic, userRole, activeSessions, settings
    """
    lap1 = datetime.now()

    my_project_link, error_resp = _check_project_access(project_id, api_current_user)
    if error_resp:
        return error_resp

    project = ProjectDbTable.query.filter_by(id=project_id).first()
    if not project:
        return make_response("Project not found", 404)

    columns = ColumnDbTable.query.with_entities(ColumnDbTable.id, ColumnDbTable.name, ColumnDbTable.color, ColumnDbTable.column_type).filter_by(project_id=project_id, is_deleted=False).order_by(ColumnDbTable.order_id).all()
    if not columns:
        return make_response("Project has no columns", 400)

    columns_meta = [
        {"id": c.id, "name": c.name, "color": c.color, "type": c.column_type}
        for c in columns
    ]
    # Единственный источник: active_column_ids (JSONB)
    default_column_id = int(columns[0].id) if columns else None
    saved_ids = getattr(my_project_link, "active_column_ids", None)
    existing_ids = {int(c.id) for c in columns}

    normalized_ids = []
    if isinstance(saved_ids, list) and saved_ids:
        for cid in saved_ids:
            try:
                cid_int = int(cid)
            except Exception:
                continue
            if cid_int in existing_ids and cid_int not in normalized_ids:
                normalized_ids.append(cid_int)

    if not normalized_ids and default_column_id is not None:
        normalized_ids = [default_column_id]

    # Активные сессии по проекту (target_type == 1)
    project_sessions_query = ActiveSessionDbTable.query.filter_by(
        target_type=1, target_id=project_id
    ).all()
    project_sessions = [
        {
            "userId": s.user_id,
            "userPic": s.user_pic,
            "userName": s.user_name,
            "userSessionId": s.user_session_id,
        }
        for s in project_sessions_query
    ]

    my_project_link.last_visit_date = datetime.now()
    db.session.commit()

    # Есть ли новые изменения (только чужие) по задачам пользователя,
    # после последнего открытия колокольчика.
    try:
        last_seen = (
            getattr(my_project_link, "last_changes_view_at", None)
            or datetime(1970, 1, 1)
        )
        latest_other_change = (
            db.session.query(func.max(ChangesDbTable.registration_datetime))
            .join(TaskDbTable, TaskDbTable.id == ChangesDbTable.task_id)
            .join(
                UserTaskLinkDbTable,
                UserTaskLinkDbTable.task_id == ChangesDbTable.task_id,
            )
            .filter(
                TaskDbTable.project_id == project_id,
                TaskDbTable.deleted.is_(False),
                ChangesDbTable.user_id != api_current_user.id,
                UserTaskLinkDbTable.user_id == api_current_user.id,
                UserTaskLinkDbTable.project_id == project_id,
            )
            .scalar()
        )
        has_new_changes = (
            latest_other_change is not None and latest_other_change > last_seen
        )
    except Exception:
        has_new_changes = False

    lap2 = datetime.now()

    favourite_editing_method = normalize_favourite_editing_method(
        getattr(my_project_link, "favourite_editing_method", None)
    )
    
    return make_response(
        jsonify(
            {
                "projectName": project.name,
                "projectKind": get_project_kind(project_id),
                "isMyTasks": bool(project.is_my_tasks),
                "projectPic": project.project_pic,
                ### поле role под удаление ###
                "role": "viewer",

                "activeSessions": project_sessions,
                "columnsMeta": columns_meta,
                "activeColumnIds": normalized_ids,
                "hasNewChanges": has_new_changes,
                "favouriteEditingMethod": favourite_editing_method,
                "showMyTasks": bool(getattr(my_project_link, "show_my_tasks", False)),
                "boardView": getattr(my_project_link, "board_view", None) or "board",
                "enabledViews": project.enabled_views,
                "taskFilter": getattr(my_project_link, "task_filter", None) or "",
                "panelsSettings": (my_project_link.panels_settings or {}),
                "projectKnowledgeEnabled": bool(
                    getattr(project, "project_knowlendge", False)
                ),
                "permissions": {
                    "createTask": my_project_link.p_create_task,
                    "createChannels": my_project_link.p_create_channels,
                    "updateDates": my_project_link.p_update_dates,
                    "updateColumn": my_project_link.p_update_column,
                    "updatePriority": my_project_link.p_update_priority,
                    "updateLabel": my_project_link.p_update_label,
                    "projectSettingsEntrance": my_project_link.p_project_settings_entrance,
                },
                
            }
        ),
        200,
    )

@api.route("/api/load_project_profile/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_project_profile(project_id):
    if project_id in user_projects(api_current_user):
        my_project_link = UserProjectLinkDbTable.query.filter(
            UserProjectLinkDbTable.project_id == project_id,
            UserProjectLinkDbTable.user_id == api_current_user.id,
        ).first()
        if my_project_link:
            project = ProjectDbTable.query.filter_by(id=project_id).first()

            if project:
                if getattr(project, "deleted", False):
                    return make_response("Project not found", 404)
                return make_response(
                    jsonify(
                        {
                            "projectName": project.name,
                            "projectPic": project.project_pic,
                            "currency": project.currency,
                            "registrationDate": project.registration_date,
                            # PROJECT OPTIONS
                            "informAboutExpiredTasks": my_project_link.inform_about_expired_tasks,
                            "informAboutUpcomingTasks": my_project_link.inform_about_upcoming_tasks,
                            "informAboutTodaysTasks": my_project_link.inform_about_todays_tasks,
                            "projectKnowledgeEnabled": bool(
                                getattr(project, "project_knowlendge", False)
                            ),
                            # PUBLIC ACCESS
                            "publicAccessUserKey": {
                                "status": project.public_access_user_flag,
                                "key": project.public_access_user_key,
                            },
                            "publicAccessReadonlyKey": {
                                "status": project.public_access_readonly_flag,
                                "key": project.public_access_readonly_key,
                            },
                            "isProjectOwner": int(project.owner_id or 0)
                            == int(api_current_user.id),
                        }
                    ),
                    200,
                )
    return make_response("Restricted access", 400)

@api.route("/api/load_columns/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_column(project_id):
    try:
        project_id = int(project_id)
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        columns = (
            db.session.query(ColumnDbTable.id, ColumnDbTable.name)
            .filter(ColumnDbTable.project_id == project_id, ColumnDbTable.is_deleted == False)
            .order_by(ColumnDbTable.order_id)
            .all()
        )
        columns_list = [{"id": col[0], "name": col[1], "active": ""} for col in columns]
        return make_response(jsonify(columns_list), 200)
    else:
        return make_response("Restricted access", 400)

@api.route("/api/load_project_users/<int:project_id>")
@jwt_required()
@api_safe_route
def load_project_users(project_id):
    # project_id уже int из параметра роутера, доп. каст не нужен

    # Проверяем, что пользователь вообще имеет доступ к проекту
    if project_id not in user_projects(api_current_user):
        return make_response("Restricted access", 403)

    # Загружаем сам проект
    project = ProjectDbTable.query.filter_by(id=project_id).first()
    if project is None:
        return make_response("Project not found", 404)

    # Все связи пользователь-проект с сортировкой по дате визита
    user_links = (
        UserProjectLinkDbTable.query.filter_by(project_id=project_id)
        .order_by(UserProjectLinkDbTable.last_visit_date.desc())
        .all()
    )

    team = []
    team_ids = []

    for link in user_links:
        user = link.user_info
        # Удалённые аккаунты в списке команды не показываем.
        if user is None or not user.is_active:
            continue

        # Собираем все данные по пользователю в проекте
        team.append(
            {
                "id": user.id,
                "userName": user.first_name,
                "userPic": user.user_pic,
                "email": user.email,
                # старая логика роли, если всё ещё используется где-то
                "lastVisit": link.last_visit_date.strftime("%d.%m.%Y %H:%M"),
                # новые функциональные разрешения (camelCase под фронт)
                "pCreateTask": bool(link.p_create_task),
                "pCreateChannels": bool(link.p_create_channels),
                "pUpdateDates": bool(link.p_update_dates),
                "pUpdateColumn": bool(link.p_update_column),
                "pUpdatePriority": bool(link.p_update_priority),
                "pUpdateLabel": bool(link.p_update_label),
                "pProjectSettingsEntrance": bool(
                    link.p_project_settings_entrance
                ),
            }
        )
        team_ids.append(user.id)

    return make_response(
        jsonify(
            {
                "team": team,
                "projectName": project.name,
                "projectPic": project.project_pic,
            }
        ),
        200,
    )

@api.route("/api/get_labels_list/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_labels_list(project_id):
    if project_id in user_projects(api_current_user):
        items = (
            LabelsDbTable.query.filter_by(project_id=project_id)
            .order_by(LabelsDbTable.name)
            .all()
        )

        labels = []
        for i in items:
            labels.append(
                {"id": i.id, "name": i.name, "color": i.color, "selected": "", "visible": i.visible is not False}
            )
        return make_response(jsonify({"labels": labels}), 200)
    return make_response("Restricted access", 400)

##########################################################
########################## POST ##########################
##########################################################

def _normalized_email(value):
    """Инвайты живут по email, а адреса приходят из разных мест (форма, Google,
    Apple) с разным регистром. Сравниваем всегда нормализованно."""
    return str(value or "").strip().lower()


@api.route("/api/project_invitations/pending", methods=["GET"])
@jwt_required()
@api_safe_route
def get_pending_project_invitations():
    from datetime import datetime as _dt
    invites = ProjectInvitationDbTable.query.filter_by(
        revoked=False,
    ).filter(
        func.lower(ProjectInvitationDbTable.email)
        == _normalized_email(api_current_user.email),
        ProjectInvitationDbTable.accepted_at.is_(None),
        ProjectInvitationDbTable.expires_at > _dt.utcnow(),
    ).all()

    result = []
    for inv in invites:
        project = ProjectDbTable.query.filter_by(id=inv.project_id, deleted=False).first()
        if project is None:
            continue
        inviter = UserDbTable.query.get(inv.invited_by_user_id)
        result.append({
            "id": inv.id,
            "projectId": inv.project_id,
            "projectName": project.name,
            "projectPic": project.project_pic,
            "inviterName": inviter.first_name if inviter else "",
        })
    return make_response(jsonify(result), 200)


@api.route("/api/project_invitations/<int:invitation_id>/accept", methods=["POST"])
@jwt_required()
@rate_limited(
    scope="api.project_invitations.accept",
    request_rules=PROJECT_INVITATION_ACTION_REQUEST_RULES,
)
@api_safe_route
def accept_project_invitation_by_id(invitation_id):
    from datetime import datetime as _dt
    inv = ProjectInvitationDbTable.query.filter_by(
        id=invitation_id, revoked=False
    ).first()
    if inv is None or inv.accepted_at is not None:
        return make_response(jsonify({"status": "error", "message": "Invitation not found or has already been used"}), 404)
    if inv.expires_at < _dt.utcnow():
        return make_response(jsonify({"status": "error", "message": "Invitation has expired"}), 410)
    if _normalized_email(inv.email) != _normalized_email(api_current_user.email):
        return make_response(jsonify({"status": "error", "message": "Invitation is intended for another user"}), 403)

    existing = UserProjectLinkDbTable.query.filter_by(
        user_id=api_current_user.id, project_id=inv.project_id
    ).first()
    if existing is None:

        link = UserProjectLinkDbTable(
            user_id=api_current_user.id,
            project_id=inv.project_id,
        )
        # Права, выбранные пригласившим в модалке. Пустой словарь — инвайт
        # старше колонки permissions: оставляем дефолты модели, иначе разом
        # выключили бы всё тем, кто приглашён, но ещё не принял.
        for attr, value in (inv.permissions or {}).items():
            if attr in PERMISSION_FIELDS:
                setattr(link, attr, bool(value))
        db.session.add(link)
        # The relationship is established on accepting an invite, not when it
        # is sent. Add the new member to every current teammate's history.

    inv.accepted_at = _dt.utcnow()
    db.session.commit()
    return make_response(jsonify({"status": "ok", "projectId": inv.project_id}), 200)


@api.route("/api/project_invitations/<int:invitation_id>/decline", methods=["POST"])
@jwt_required()
@rate_limited(
    scope="api.project_invitations.decline",
    request_rules=PROJECT_INVITATION_ACTION_REQUEST_RULES,
)
@api_safe_route
def decline_project_invitation_by_id(invitation_id):
    inv = ProjectInvitationDbTable.query.filter_by(
        id=invitation_id, revoked=False
    ).first()
    if inv is None or inv.accepted_at is not None:
        return make_response(jsonify({"status": "error", "message": "Invitation not found"}), 404)
    if _normalized_email(inv.email) != _normalized_email(api_current_user.email):
        return make_response(jsonify({"status": "error", "message": "Invitation is intended for another user"}), 403)

    inv.revoked = True
    db.session.commit()
    return make_response(jsonify({"status": "ok"}), 200)

@api.route("/api/add_column", methods=["POST"])
@jwt_required()
@api_safe_route
def add_column():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
        project_name = str(rqst["name"]).strip()
        if len(project_name) < 1:
            raise ValueError("Column name is too short")
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        max_order_of_columns = (
            db.session.query(func.max(ColumnDbTable.order_id))
            .filter(ColumnDbTable.project_id == project_id, ColumnDbTable.is_deleted == False)
            .all()[0][0]
        )
        next_order_id = 0 if max_order_of_columns == None else max_order_of_columns + 1

        existing_columns = ColumnDbTable.query.filter_by(project_id=project_id, is_deleted=False).all()
        item = ColumnDbTable(
            name=project_name, order_id=next_order_id, project_id=project_id,
            color=next_column_color(existing_columns),
        )
        db.session.add(item)
        touch_board(project_id)
        db.session.commit()
        return make_response(jsonify({"id": item.id, "color": item.color}), 200)
    else:
        return make_response("Restricted access", 400)

@api.route("/api/remove_column", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_column():
    rqst = request.json
    try:
        column_id = int(rqst["columnId"])
    except:
        return make_response("Input data Error", 400)

    column = ColumnDbTable.query.filter_by(id=column_id).first()
    if column:
        if column.column_type in ("finish", "decline"):
            return make_response("This column cannot be deleted", 400)

        if column.project_id in user_projects(api_current_user):
            project_id = column.project_id
            if column.is_deleted:
                return make_response(jsonify({"status": "OK"}), 200)

            # Колонку с задачами не удаляем: сначала их нужно перенести или
            # удалить. Проверка серверная — клиент видит только загруженную
            # страницу (а при фильтре доски и вовсе часть задач).
            live_tasks = TaskDbTable.query.filter_by(
                column_id=column_id, deleted=False
            ).count()
            if live_tasks:
                return make_response(
                    jsonify(
                        {
                            "error": "column_not_empty",
                            "message": "A column that contains tasks cannot be deleted",
                            "tasksCount": live_tasks,
                        }
                    ),
                    400,
                )

            try:
                soft_delete_column(column, api_current_user.id)
                touch_board(project_id)
                db.session.commit()
            except Exception:
                db.session.rollback()
                return make_response("Internal error", 500)

            return make_response(jsonify({"status": "OK"}), 200)
    return make_response("Restricted access", 400)

@api.route("/api/update_column_name", methods=["POST"])
@jwt_required()
@api_safe_route
def update_column_name():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
        column_id = int(rqst["columnId"])
        name = str(rqst["name"]).strip()
        if len(name) < 1:
            raise ValueError("Column name is too short")
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        ColumnDbTable.query.filter_by(id=column_id, project_id=project_id).update(
            {ColumnDbTable.name: name}
        )

        touch_board(project_id)
        db.session.commit()
        return make_response(jsonify({"status": "OK"}), 200)
    else:
        return make_response("Restricted access", 400)


# определяет последователеьность колонок между собой
# а не последовательность задач внутри колонки

@api.route("/api/update_column_seq", methods=["POST"])
@jwt_required()
@api_safe_route
def update_column_seq():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        for key, val in rqst["newColumnSeq"].items():
            try:
                column_id = int(key)
                order_id = int(val)
                ColumnDbTable.query.filter_by(
                    project_id=project_id, id=column_id
                ).update({ColumnDbTable.order_id: order_id})
            except:
                return make_response("Input data Error", 400)
        touch_board(project_id)
        db.session.commit()
    return make_response("Порядок колонок обновлен", 200)


def sort_tasks_in_column(sort_array, sort_order):
    # т.к список последовательность задач (sort_array) в колонке хранится в виде строки, делаю сначала из нее список
    if type(sort_array) is str and len(sort_array.strip()) > 0:
        input_list = list(map(int, sort_array.split()))
    else:
        return ""  # <-- раньше ты возвращал [], но у тебя хранится строкой

    try:
        sort_params = sort_order.split("_")
        sort_name = sort_params[0]
        sort_direction = sort_params[1]
    except:
        sort_name = "id"
        sort_direction = "desc"

    # Собираю запрос на массив состоящий из tuple (id, element_to_sort), чтобы потом его отсортировать
    select = db.session

    if sort_name == "id":
        select = select.query(TaskDbTable.id, TaskDbTable.id)
    elif sort_name == "dateTo":
        select = select.query(TaskDbTable.id, TaskDbTable.date_to)
    elif sort_name == "label":
        # по нескольким тегам сортируем по наименьшему id тега задачи
        select = select.query(
            TaskDbTable.id, db.func.min(TaskLabelLinkDbTable.label_id)
        ).outerjoin(TaskLabelLinkDbTable, TaskLabelLinkDbTable.task_id == TaskDbTable.id)
    elif sort_name == "files":
        select = select.query(TaskDbTable.id, TaskDbTable.count_files)
    elif sort_name == "priority":  # ✅ NEW
        select = select.query(TaskDbTable.id, TaskDbTable.priority)
    else:
        select = select.query(TaskDbTable.id, TaskDbTable.id)

    select = select.filter(TaskDbTable.id.in_(input_list))
    if sort_name == "label":
        select = select.group_by(TaskDbTable.id)
    items = select.all()

    # у задачи может не быть тегов — заменяю None на 0
    if sort_name == "label":
        items = [(i[0], 0) if i[1] is None else i for i in items]

    # priority тоже может быть None — заменяю None на 0 (не приоритетные вниз)
    if sort_name == "priority":
        items = [(i[0], 0) if i[1] is None else i for i in items]

    # files тоже может быть None — заменяю None на 0
    if sort_name == "files":
        items = [(i[0], 0) if i[1] is None else i for i in items]

    if sort_direction == "asc":
        reverse = False
        def sort_key(task):
            val = task[1]
            if val is None:
                if sort_name == "dateTo":
                    return date.min if reverse else date.max
                return 0
            return val

        sorted_list_of_tupels = sorted(items, key=sort_key, reverse=reverse)
    else:
        reverse = True
        def sort_key(task):
            val = task[1]
            if val is None:
                if sort_name == "dateTo":
                    return date.min if reverse else date.max
                return 0
            return val

        sorted_list_of_tupels = sorted(items, key=sort_key, reverse=reverse)

    sorted_list = list(map(lambda el: el[0], sorted_list_of_tupels))
    return " ".join(map(str, sorted_list))


# ------------------------------
# COLUMN SETTINGS UPDATE
# ------------------------------
SORT_OPTIONS = [
    "id_asc", "id_desc",
    "dateTo_asc", "dateTo_desc",
    "label_asc", "label_desc",
    "files_asc", "files_desc",
    "priority_asc", "priority_desc",  # ✅ NEW
]

@api.route("/api/update_column_settings", methods=["POST"])
@jwt_required()
@api_safe_route
def update_column_settings():
    rqst = request.json or {}
    try:
        project_id = int(rqst["projectId"])
        column_id = int(rqst["columnId"])
        sort_order = rqst.get("sortOrder")
    except Exception:
        return make_response("Input data Error", 400)
    # Без sortOrder (web) меняется только цвет: порядок задач не трогаем.
    if sort_order is not None and sort_order not in SORT_OPTIONS:
        return make_response("Input data Error", 400)

    if project_id not in user_projects(api_current_user):
        return make_response("Restricted access", 400)

    column = ColumnDbTable.query.filter_by(
        id=column_id,
        project_id=project_id
    ).first()

    if not column:
        return make_response("Column not found", 404)

    if "color" in rqst:
        if column.column_type in ("finish", "finished", "decline") or rqst["color"] not in COLUMN_COLORS:
            return make_response("Invalid column color", 400)
        column.color = rqst["color"]

    if sort_order is not None:
        column.sort_array = sort_tasks_in_column(
            column.sort_array,
            sort_order=sort_order
        )
        column.sort_order = sort_order

    touch_board(project_id)
    db.session.commit()
    return make_response("Настройки колонки обновлены", 200)

@api.route("/api/add_label", methods=["POST"])
@jwt_required()
@api_safe_route
def add_label():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
        name = str(rqst["labelName"])
        color = str(rqst["labelColor"])
    except:
        return make_response("Input data Error", 400)
    if project_id in user_projects(api_current_user):
        item = LabelsDbTable(project_id=project_id, name=name, color=color)
        db.session.add(item)
        db.session.commit()
        return make_response(jsonify({"id": item.id}), 200)
    return make_response("Restricted access", 400)

@api.route("/api/update_label", methods=["POST"])
@jwt_required()
@api_safe_route
def update_label():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
        label_id = int(rqst["labelId"])
        name = str(rqst["labelName"])
        color = str(rqst["labelColor"])
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        values = {"name": name, "color": color}
        if "visible" in rqst:
            values["visible"] = bool(rqst["visible"])
        LabelsDbTable.query.filter_by(project_id=project_id, id=label_id).update(values)
        touch_board(project_id)
        db.session.commit()
        return make_response(jsonify({"status": "OK"}), 200)
    return make_response("Restricted access", 400)

@api.route("/api/remove_label", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_label():
    rqst = request.json
    try:
        project_id = int(rqst["projectId"])
        label_id = int(rqst["labelId"])
    except:
        return make_response("Input data Error", 400)
    if project_id in user_projects(api_current_user):
        label = LabelsDbTable.query.filter_by(project_id=project_id, id=label_id).first()
        if label is not None:
            TaskLabelLinkDbTable.query.filter_by(label_id=label_id).delete()
            db.session.delete(label)
        touch_board(project_id)
        db.session.commit()
        return make_response(jsonify({"status": "OK"}), 200)
    return make_response("Restricted access", 400)

@api.route("/api/update_project_pic", methods=["POST"])
@jwt_required()
@api_safe_route
def update_project_pic():
    if "projectPic" not in request.files:
        return make_response("Failed to update image", 400)

    project_id = int(request.form["projectId"])
    project_pic = request.files["projectPic"]
    print(1)
    if project_pic.filename == "":
        return make_response("Failed to update image", 400)

    if project_id in user_projects(api_current_user):
        file_ext = os.path.splitext(secure_filename(project_pic.filename))[1]
        project_pic_id = str(uuid.uuid4())
        final_project_pic_name = project_pic_id + file_ext

        # Normalize to a square thumbnail-like image for consistent UI.
        cropped_pil_image = crop_image(project_pic, 400)
        cropped_pil_image.save(
            os.path.join(
                current_app.config["PROJECTPIC_FOLDER"], final_project_pic_name
            )
        )
        base = current_app.config.get("INTERNET_ACCESS_PROJECTPIC_FOLDER") or (
            current_app.config["HOST"].rstrip("/") + "/static_files/project_pics/"
        )
        if not base.endswith("/"):
            base = base + "/"
        internet_path = base + final_project_pic_name
        ProjectDbTable.query.filter_by(id=project_id).update(
            {ProjectDbTable.project_pic: internet_path}
        )
        db.session.commit()
        return make_response(
            jsonify(
                {
                    "message": "Картинка загружена",
                    "imgPath": internet_path,
                }
            ),
            200,
        )
    return make_response("Restricted access", 400)

@api.route("/api/update_project_info", methods=["POST"])
@jwt_required()
@api_safe_route
def update_project_info():
    rqst = request.json
    try:
        project_name = str(rqst["newProjectName"]).strip()
        project_id = int(rqst["projectId"])
    except:
        return make_response("Input data Error", 400)
    if project_id in user_projects(api_current_user):
        ProjectDbTable.query.filter_by(id=project_id).update(
            {ProjectDbTable.name: project_name}
        )
        db.session.commit()

        return make_response("Информация обновлена", 200)
    return make_response("Restricted access", 400)

@api.route("/api/update_project_kind", methods=["POST"])
@jwt_required()
@api_safe_route
def update_project_kind():
    data = request.get_json(silent=True) or {}
    try:
        project_id = int(data.get("projectId"))
    except (TypeError, ValueError):
        return make_response(jsonify({"error": "bad_request"}), 400)
    kind = data.get("projectKind")
    if kind not in ("manual", "track"):
        return make_response(jsonify({"error": "bad_request", "message": "Invalid project kind"}), 400)
    if not check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, permission="p_project_settings_entrance", require_write=True):
        return make_response(jsonify({"error": "access_denied"}), 403)
    project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).first()
    if not project:
        return make_response(jsonify({"error": "not_found"}), 404)
    if project.is_my_tasks and kind != "manual":
        return make_response(jsonify({"error": "personal_project", "message": "Personal tasks project must remain manual"}), 400)
    if not project_kind_storage_ready():
        return make_response(jsonify({"error": "migration_required", "message": "Project type storage is not installed"}), 503)
    set_project_kind(project_id, kind)
    db.session.commit()
    try:
        socketio.emit("project_kind_updated", {"projectId": project_id, "projectKind": kind}, room=f"project_{project_id}")
    except Exception:
        log.exception("Failed to broadcast project kind change for project %s", project_id)
    return make_response(jsonify({"status": "ok", "projectKind": kind}), 200)


@api.route("/api/update_project_settings", methods=["POST"])
@jwt_required()
@api_safe_route
def update_project_settings():
    rqst = request.json
    print(rqst)
    try:
        attr = str(rqst["attr"])
        val = rqst["val"]
        project_id = int(rqst["projectId"])
    except:
        return make_response("Input data Error", 400)
    
    if project_id in user_projects(api_current_user):
        project_link = UserProjectLinkDbTable.query.filter_by(
            user_id=api_current_user.id,
            project_id=project_id,
        ).first()
        project = ProjectDbTable.query.filter_by(id=project_id).first()
        if project_link is None or project is None:
            return make_response("Restricted access", 400)

        if attr == "informAboutExpiredTasks": # фильтр уведомлений "Информировать о просроченных задачах"
            if type(val) is not bool:
                return make_response("Input data Error", 400)
            UserProjectLinkDbTable.query.filter_by(
                user_id=api_current_user.id, project_id=project_id
            ).update({"inform_about_expired_tasks": val})

        elif attr == "informAboutUpcomingTasks": # фильр уведомлений "Информировать о предстоящих задачах"
            if type(val) is not bool:
                return make_response("Input data Error", 400)
            UserProjectLinkDbTable.query.filter_by(
                user_id=api_current_user.id, project_id=project_id
            ).update({"inform_about_upcoming_tasks": val})

        elif attr == "informAboutTodaysTasks": # фильтр уведомлений "Информировать о задачах на сегодня"
            if type(val) is not bool:
                return make_response("Input data Error", 400)
            UserProjectLinkDbTable.query.filter_by(
                user_id=api_current_user.id, project_id=project_id
            ).update({"inform_about_todays_tasks": val})

        elif attr == "showMyTasks": # персональный фильтр «только мои задачи» на доске/гантте
            if type(val) is not bool:
                return make_response("Input data Error", 400)
            project_link.show_my_tasks = val

        elif attr == "taskFilter": # персональный фильтр задач проекта (общий для видов и устройств)
            if not isinstance(val, str) or len(val) > 2000:
                return make_response("Input data Error", 400)
            project_link.task_filter = val.strip()

        elif attr in ("addProjectView", "removeProjectView"):
            if val not in (*PROJECT_TASK_VIEWS, "chat", "results"):
                return make_response("Input data Error", 400)
            if not check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, require_write=True):
                return make_response("Restricted access", 403)
            project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).populate_existing().with_for_update().first()
            if project is None:
                return make_response("Project not found", 404)
            views = list(project.enabled_views or ["table"])
            if attr == "addProjectView" and val not in views:
                views.append(val)
                project.enabled_views = views
            elif attr == "removeProjectView" and val in views:
                remaining_views = [view for view in views if view != val]
                if not any(view in PROJECT_TASK_VIEWS for view in remaining_views):
                    db.session.rollback()
                    return make_response(jsonify({"error": "last_project_view", "enabledViews": views}), 409)
                views = remaining_views
                project.enabled_views = views
            db.session.commit()
            return make_response(jsonify({"enabledViews": views}), 200)

        elif attr == "boardView": # персональный вид проекта: доска, таблица, список или результаты
            if val not in ("board", "table", "gantt", "calendar", "list", "results"):
                return make_response("Input data Error", 400)
            project_link.board_view = val

        elif attr == "favouriteEditingMethod":
            normalized_method = normalize_description_editing_method(
                val,
                fallback=None,
            )
            if normalized_method is None:
                return make_response("Input data Error", 400)
            project_link.favourite_editing_method = normalized_method
            db.session.commit()
            return make_response(
                jsonify(
                    {
                        "status": "ok",
                        "favouriteEditingMethod": normalized_method,
                    }
                ),
                200,
            )

        db.session.commit()
        return make_response("Информация обновлена", 200)
    return make_response("Restricted access", 400)


@api.route("/api/modify_public_link", methods=["POST"])
@jwt_required()
@api_safe_route
def modify_public_link():
    rqst = request.json
    # try:
    project_id = int(rqst["projectId"])

    # выбриает, на для какой роли открывается доступ
    access_type = rqst["accessType"]
    if access_type not in ["user", "readonly"]:
        return make_response("Input data Error", 400)

    # выбирает, создается или удаляется ключ доступа
    action = rqst["action"]
    if action not in ["create", "delete"]:
        return make_response("Input data Error", 400)
    # except:
    #     return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):
        project = ProjectDbTable.query.filter_by(id=project_id).first()
        if project == None:
            return make_response("Project not found", 400)

        if action == "create":
            secret = str(uuid.uuid4())
            project_full_name = project.name + "_" + str(project.id) + "_" + secret
            key = hashlib.sha3_512(project_full_name.encode()).hexdigest()

            if access_type == "user":
                project.public_access_user_flag = True
                project.public_access_user_key = key
            elif access_type == "readonly":
                project.public_access_readonly_flag = True
                project.public_access_readonly_key = key
            db.session.commit()
            return make_response(jsonify({"projectKey": key}), 200)

        elif action == "delete":
            if access_type == "user":
                project.public_access_user_flag = False
                project.public_access_user_key = None
            elif access_type == "readonly":
                project.public_access_readonly_flag = False
                project.public_access_readonly_key = None
            db.session.commit()
            return make_response("OK", 200)
    return make_response("Restricted access", 400)


@api.route("/api/load_project_members/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_project_members(project_id):
    """
    Возвращает всех участников проекта для пикера «Ответственный за доску».
    Проще load_optional_users — без привязки к task_id.
    """
    if project_id not in user_projects(api_current_user):
        return make_response("Restricted access", 403)

    members = (
        db.session.query(UserDbTable.id, UserDbTable.first_name, UserDbTable.user_pic)
        .join(UserProjectLinkDbTable, UserProjectLinkDbTable.user_id == UserDbTable.id)
        .filter(
            UserProjectLinkDbTable.project_id == project_id,
            UserDbTable.is_active.is_(True),
        )
        .all()
    )
    return make_response(
        jsonify([{"id": u[0], "userName": u[1], "userPic": u[2]} for u in members]),
        200,
    )


# используем тот же PERMISSION_FIELDS, что и в /api/update_user_permissions

def _normalize_permissions_from_request(raw_permissions):
    """
    Принимаем permissions из тела запроса (camelCase),
    возвращаем dict со snake_case ключами, соответствующими полям модели,
    заполняя все отсутствующие флаги False.
    """
    if raw_permissions is None:
        raw_permissions = {}

    if not isinstance(raw_permissions, dict):
        raise ValueError("permissions must be an object")

    # базово все права выключены
    permissions = {field: False for field in PERMISSION_FIELDS}

    for key, raw_val in raw_permissions.items():
        # переводим camelCase в snake_case (pCreateTask -> p_create_task)
        attr = camel_to_snake(str(key))

        # игнорируем неизвестные ключи
        if attr not in PERMISSION_FIELDS:
            continue

        val = _parse_bool(raw_val)
        if val is None:
            raise ValueError(f"Invalid value for permission '{key}'")

        permissions[attr] = val

    return permissions

@api.route("/api/send_project_invitation", methods=["POST"])
@jwt_required()
@rate_limited(
    scope="api.send_project_invitation",
    request_rules=SEND_PROJECT_INVITATION_REQUEST_RULES,
)
@api_safe_route
def send_project_invitation():
    rqst = request.json or {}
    try:
        user_email = str(rqst["userEmail"]).strip().lower()
        valid_mail = re.fullmatch(regexp_email, user_email)
        if valid_mail is None:
            raise ValueError("Email not looks like email")

        project_id = int(rqst["projectId"])

        # НОВОЕ: вместо userRole ожидаем permissions (может быть не передан — тогда все False)
        raw_permissions = rqst.get("permissions", {})

        permissions = _normalize_permissions_from_request(raw_permissions)

    except Exception:
        return make_response("Input data Error", 400)

    # Проверяем, что пользователь вообще имеет доступ к проекту
    if project_id in user_projects(api_current_user):
        project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).first()
        if project is None:
            return make_response("Project not found", 404)

        from services.paywall import check_invite_paywall

        paywall_error = check_invite_paywall(project_id, api_current_user.id)
        if paywall_error:
            return make_response(jsonify(paywall_error), 402)

        user = (
            UserDbTable.query
            .filter(func.lower(UserDbTable.email) == user_email)
            .first()
        )
        if not user or not can_invite_people(api_current_user, [user.id]):
            return make_response(jsonify({"message": "Add this person to your company before inviting them to a project", "code": "person_not_available"}), 403)
        status = _invite_email_to_project(project, user_email, user, permissions)
        message = {
            "member": "Пользователь уже добавлен к проекту",
            "resent": "Приглашение отправлено повторно",
            "sent": "Приглашение пользователю отправлено",
        }[status]
        return make_response(message, 200)

    return make_response("Failed to invite user to the project", 400)


def _invite_email_to_project(project, user_email, user, permissions):
    """
    Создаёт или обновляет приглашение одного адреса в проект.
    Доступ приглашающего и paywall проверяет вызывающий.
    Возвращает "member" (уже в проекте), "resent" или "sent".
    """
    from datetime import datetime as _dt

    if user:
        already_member = UserProjectLinkDbTable.query.filter_by(
            user_id=user.id, project_id=project.id
        ).first()
        if already_member:
            return "member"

    # Проверяем, нет ли активного pending-инвайта на этот email+проект
    existing_inv = ProjectInvitationDbTable.query.filter_by(
        project_id=project.id, revoked=False
    ).filter(
        func.lower(ProjectInvitationDbTable.email) == user_email,
        ProjectInvitationDbTable.accepted_at.is_(None),
        ProjectInvitationDbTable.expires_at > _dt.utcnow(),
    ).first()

    if existing_inv:
        # Переотправляем письмо по существующему инвайту. Права берём из
        # текущей формы: пригласивший мог их поменять перед повтором.
        existing_inv.permissions = permissions
        invitation, status, action = existing_inv, "resent", "updated"
    else:
        invitation = ProjectInvitationDbTable(
            project_id=project.id,
            invited_by_user_id=api_current_user.id,
            email=user_email,
            token=str(uuid4()),
            expires_at=_dt.utcnow() + timedelta(days=7),
            permissions=permissions,
        )
        db.session.add(invitation)
        status, action = "sent", "new"
    db.session.commit()

    if user:
        _emit_project_invitation_event(
            user.id, invitation, project, api_current_user.first_name, action=action
        )

    _send_project_invite_email(user_email, project.name, api_current_user.first_name, bool(user))
    return status


def _emit_project_invitation_event(user_id, invitation, project, inviter_name, action="new"):
    """Кладём приглашение в персональную комнату пользователя — тем же путём,
    которым ходит unread_messages. Для ещё не зарегистрированного адресата
    сокета не существует: его случай закрывает загрузка pending при входе."""
    try:
        socketio.emit(
            "project_invitation",
            {
                "action": action,
                "id": invitation.id,
                "projectId": project.id,
                "projectName": project.name,
                "projectPic": project.project_pic,
                "inviterName": inviter_name or "",
            },
            room=f"user_{user_id}",
        )
    except Exception:
        log.exception("Failed to emit project_invitation event")


def _send_project_invite_email(to_email, project_name, inviter_name, user_exists):
    from support_functions import _safe_kafka_send
    _safe_kafka_send("project-invite", {
        "email": to_email,
        "project_name": project_name,
        "inviter_name": inviter_name,
        "user_exists": user_exists,
    })


@api.route("/api/access_project_with_link", methods=["POST"])
@jwt_required()
@rate_limited(
    scope="api.access_project_with_link",
    request_rules=ACCESS_PROJECT_WITH_LINK_REQUEST_RULES,
)
@api_safe_route
def access_project_with_link():
    rqst = request.json
    try:
        key = str(rqst["key"])
        access_type = str(rqst["accessType"])
        if access_type not in ["readonly", "user"]:
            raise Exception("Invalid access type")
    except:
        return make_response("Input data Error", 400)
    project_query = ProjectDbTable.query

    if access_type == "readonly":
        project_query = project_query.filter_by(
            public_access_readonly_key=key,
            deleted=False,
        )
    elif access_type == "user":
        project_query = project_query.filter_by(
            public_access_user_key=key,
            deleted=False,
        )

    project = project_query.first()
    if project:
        check_user_link = UserProjectLinkDbTable.query.filter_by(
            user_id=api_current_user.id, project_id=project.id
        ).first()

        if check_user_link:
            return make_response(jsonify({"projectId": project.id}), 200)
        else:

            user_link = UserProjectLinkDbTable(
                user_id=api_current_user.id,
                project_id=project.id,
            )
            db.session.add(user_link)
            db.session.commit()
            return make_response(jsonify({"projectId": project.id}), 200)
    return make_response("Access to the project is denied", 400)

@api.route("/api/delete_project", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_project():
    rqst = request.get_json(silent=True) or {}

    try:
        project_id = int(rqst["projectId"])
        confirm_name = str(rqst["projectName"]).strip()
    except Exception:
        return make_response("Input data Error", 400)

    project = ProjectDbTable.query.filter_by(id=project_id).first()
    if project is None or getattr(project, "deleted", False):
        return make_response("Project not found", 404)

    if getattr(project, "is_my_tasks", False):
        return make_response(
            jsonify(
                {
                    "error": "forbidden",
                    "message": "The system project cannot be deleted",
                }
            ),
            403,
        )

    if int(project.owner_id or 0) != int(api_current_user.id):
        return make_response(
            jsonify(
                {
                    "error": "forbidden",
                    "message": "Only the owner can delete the project",
                }
            ),
            403,
        )

    if confirm_name != str(project.name or "").strip():
        return make_response(
            jsonify(
                {
                    "error": "validation_error",
                    "message": "Invalid project name",
                }
            ),
            400,
        )

    try:
        # Проект, его колонки, задачи и чаты помечаются каскадом
        # (services/soft_delete.py); ниже — то, что отрезает доступ участникам.
        cascade = soft_delete_project(project, api_current_user.id)

        UserTaskLinkDbTable.query.filter_by(project_id=project_id).update(
            {"active": False},
            synchronize_session=False,
        )
        UserProjectLinkDbTable.query.filter_by(project_id=project_id).delete(
            synchronize_session=False
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response("Failed to delete project", 500)

    # Задачи проекта уходят из индексов поиска и знаний.
    try:
        publish_project_deletion_events(project_id, cascade)
    except Exception:
        current_app.logger.exception("delete_project: index cleanup events not sent")

    return make_response(
        jsonify(
            {
                "message": "Проект удален",
                "redirect": "/web_app/projects",
            }
        ),
        200,
    )


@api.route("/api/unsubscribe_user_on_project", methods=["POST"])
@jwt_required()
@api_safe_route
def unsubscribe_user_on_project():
    rqst = request.json

    try:
        user_id = int(rqst["userId"])
        project_id = int(rqst["projectId"])
    except:
        return make_response("Input data Error", 400)

    project = ProjectDbTable.query.filter_by(id=project_id).first()
    if project and getattr(project, "is_my_tasks", False):
        return make_response(
            jsonify(
                {
                    "error": "forbidden",
                    "message": "Cannot leave the 'My Tasks' project",
                }
            ),
            403,
        )

    make_redirect = False

    if user_id == api_current_user.id:
        make_redirect = True
        try:
            UserProjectLinkDbTable.query.filter_by(
                user_id=api_current_user.id, project_id=project_id
            ).delete()

            UserTaskLinkDbTable.query.filter_by(
                project_id=project_id, user_id=api_current_user.id
            ).update({"active": False})
            db.session.commit()
            return make_response(
                jsonify({"message": "Пользователь отписан", "redirect": make_redirect}),
                200,
            )
        except:
            return make_response("Failed to remove user from the project", 400)

    if project_id in user_projects(api_current_user):
        UserProjectLinkDbTable.query.filter_by(
            user_id=user_id, project_id=project_id
        ).delete()

        UserTaskLinkDbTable.query.filter_by(
            project_id=project_id, user_id=user_id
        ).update({"active": False})
        db.session.commit()

        return make_response(
            jsonify({"message": "Пользователь отписан", "redirect": make_redirect}), 200
        )

    return make_response("Restricted access", 400)

@api.route("/api/load_filter_options/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def loadFilterOptions(project_id):
    if project_id in user_projects(api_current_user):
        # Фильтр пользователей
        subquery_user_ids = db.session.query(UserProjectLinkDbTable.user_id).filter_by(
            project_id=project_id
        )
        users = (
            UserDbTable.query.filter(
                UserDbTable.id.in_(subquery_user_ids), UserDbTable.is_active.is_(True)
            )
            .order_by(UserDbTable.first_name)
            .all()
        )
        users_info = []
        for u in users:
            users_info.append(
                {
                    "id": u.id,
                    "name": u.first_name,
                    "surname": u.second_name or "",
                    "userPic": u.user_pic,
                }
            )

        # Фильтр ярылок
        labels_query = (
            LabelsDbTable.query.filter_by(project_id=project_id)
            .order_by(LabelsDbTable.name)
            .all()
        )
        labelsInfo = [
            {"id": l.id, "name": l.name, "color": l.color} for l in labels_query
        ]
        return make_response(
            jsonify(
                {
                    "usersInfo": users_info,
                    "labelsInfo": labelsInfo,
                }
            )
        )

    return make_response("Restricted access", 400)

# используется в модуле AddTaskForm.js

@api.route("/api/update_user_permissions", methods=["POST"])
@jwt_required()
@api_safe_route
def update_user_permissions():
    data = request.get_json(silent=True) or {}
    print(data)

    # --- валидация id ---
    try:
        project_id = int(data.get("projectId"))
        target_user_id = int(data.get("userId"))
    except (TypeError, ValueError):
        return make_response("Input data Error: invalid ids", 400)

    attr_raw = data.get("permissionAttr")
    raw_value = data.get("value")

    if not attr_raw:
        return make_response("Input data Error (permissionAttr missing)", 400)

    # принимаем camelCase и конвертим
    attr = camel_to_snake(str(attr_raw))

    if attr not in PERMISSION_FIELDS:
        return make_response("Input data Error (permissionAttr invalid)", 400)

    val = _parse_bool(raw_value)
    if val is None:
        return make_response("Input data Error: invalid value (must be boolean)", 400)

    # --- проверка прав текущего пользователя ---
    admin_user_link = UserProjectLinkDbTable.query.filter_by(
        user_id=api_current_user.id,
        project_id=project_id,
    ).first()

    if admin_user_link is None:
        return make_response("Input data Error (project access)", 400)

    if not admin_user_link.p_project_settings_entrance:
        return make_response("Permission denied", 403)

    if project_id not in user_projects(api_current_user):
        return make_response("Input data Error (project mismatch)", 400)

    # --- целевой пользователь в проекте? ---
    target_link = UserProjectLinkDbTable.query.filter_by(
        user_id=target_user_id,
        project_id=project_id,
    ).first()

    if target_link is None:
        return make_response("Target user is not linked to this project", 404)

    if target_user_id == api_current_user.id and attr == "p_project_settings_entrance" and not val:
        return make_response("You cannot revoke your own project settings access", 400)
    
    # здесь attr уже snake_case и совпадает с полем в модели
    setattr(target_link, attr, val)


    db.session.commit()

    return make_response({"message": "User permissions updated"}, 200)


# -----------------------------------------------------------------------------
# REST replacements for socket mutations (keep socket notifications)
# -----------------------------------------------------------------------------

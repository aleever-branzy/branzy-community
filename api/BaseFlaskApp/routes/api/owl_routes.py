"""Совята-напоминатели: настройки проекта и поводы для напоминаний.

Настраивать может тот, у кого есть доступ к настройкам проекта
(p_project_settings_entrance); читать — любой участник проекта.
"""

from datetime import date

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy import or_

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import (
    ColumnDbTable,
    ProjectOwlSettingsDbTable,
    TaskDbTable,
    UserTaskLinkDbTable,
    db,
)
from support_functions import check_user_access_to_project, user_projects
from services.task_nudges import CLOSED_COLUMN_TYPES, classify, normalize_settings, own_tasks


def _error(message, status):
    return make_response(jsonify({"status": "error", "message": message}), status)


def _can_read(project_id):
    return check_user_access_to_project(user_id=api_current_user.id, project_id=project_id)


def _can_configure(project_id):
    return bool(check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=project_id,
        permission="p_project_settings_entrance",
        require_write=True,
    ))


def _open_column():
    return or_(ColumnDbTable.column_type.is_(None), ~ColumnDbTable.column_type.in_(CLOSED_COLUMN_TYPES))


def _payload(project_id, settings):
    columns = (
        ColumnDbTable.query.filter(
            ColumnDbTable.project_id == project_id,
            ColumnDbTable.is_deleted.is_(False),
            _open_column(),
        )
        .order_by(ColumnDbTable.order_id.asc(), ColumnDbTable.id.asc())
        .all()
    )
    return {
        "settings": settings,
        "columns": [{"id": c.id, "name": c.name, "color": c.color} for c in columns],
        "canConfigure": _can_configure(project_id),
    }


@api.route("/api/owl_settings/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_owl_settings(project_id):
    if not _can_read(project_id):
        return _error("Restricted access", 403)
    row = db.session.get(ProjectOwlSettingsDbTable, project_id)
    return make_response(jsonify(_payload(project_id, normalize_settings(row.settings if row else None))), 200)


@api.route("/api/owl_settings/<int:project_id>", methods=["POST"])
@jwt_required()
@api_safe_route
def save_owl_settings(project_id):
    """Тело — только изменённые ключи; muteColumnId добавляет колонку в исключения."""
    if not _can_configure(project_id):
        return _error("Restricted access", 403)
    changes = request.get_json(silent=True) or {}
    row = db.session.get(ProjectOwlSettingsDbTable, project_id, with_for_update=True)
    if row is None:
        row = ProjectOwlSettingsDbTable(project_id=project_id, settings={})
        db.session.add(row)
    settings = normalize_settings(row.settings, changes)
    muted = changes.get("muteColumnId")
    if type(muted) is int:
        settings = normalize_settings(settings, {"mutedColumnIds": settings["mutedColumnIds"] + [muted]})
    row.settings = settings
    db.session.commit()
    return make_response(jsonify(_payload(project_id, settings)), 200)


@api.route("/api/task_nudges", methods=["POST"])
@jwt_required()
@api_safe_route
def task_nudges():
    """Поводы для напоминаний среди задач, которые сейчас на экране.

    Тело: {"taskIds": [...], "today": "YYYY-MM-DD"}. Только задачи самого
    пользователя (см. own_tasks); чужие, удалённые и закрытые молча пропускаются.
    """
    payload = request.get_json(silent=True) or {}
    task_ids = [i for i in (payload.get("taskIds") or []) if isinstance(i, int)][:500]
    try:
        today = date.fromisoformat(payload.get("today") or "")
    except (TypeError, ValueError):
        today = date.today()
    project_ids = user_projects(api_current_user)
    if not task_ids or not project_ids:
        return make_response(jsonify({"items": []}), 200)

    rows = (
        db.session.query(TaskDbTable, ColumnDbTable)
        .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(
            TaskDbTable.id.in_(task_ids),
            TaskDbTable.project_id.in_(project_ids),
            TaskDbTable.deleted.is_(False),
            TaskDbTable.column_success_status.isnot(True),
            ColumnDbTable.is_deleted.is_(False),
            _open_column(),
        )
        .all()
    )
    found_projects = {task.project_id for task, _column in rows}
    saved = {
        row.project_id: row.settings
        for row in ProjectOwlSettingsDbTable.query.filter(
            ProjectOwlSettingsDbTable.project_id.in_(found_projects or {0})
        )
    }
    settings = {pid: normalize_settings(saved.get(pid)) for pid in found_projects}
    can_configure = {pid: _can_configure(pid) for pid in found_projects}
    mine = own_tasks(
        db.session.query(
            UserTaskLinkDbTable.task_id,
            UserTaskLinkDbTable.user_id,
            UserTaskLinkDbTable.is_responsible,
        ).filter(UserTaskLinkDbTable.task_id.in_(task_ids)),
        api_current_user.id,
    )

    items = []
    for task, column in rows:
        found = classify(
            task.date_to,
            task.date_of_last_shift,
            task.registration_datetime,
            task.column_id,
            today,
            settings[task.project_id],
        )
        if found and task.id in mine:
            items.append({
                "taskId": task.id,
                "name": task.name,
                "kind": found[0],
                "days": found[1],
                "projectId": task.project_id,
                "columnId": column.id,
                "columnName": column.name,
                "frequency": settings[task.project_id]["frequency"],
                "canConfigure": can_configure[task.project_id],
            })
    items.sort(key=lambda item: -item["days"])
    return make_response(jsonify({"items": items}), 200)

"""Этапы проекта.

Создавать и менять этапы может тот, кто меняет колонки (p_update_column);
видеть — участник проекта, раскладывать задачи — участник с правом записи.
"""

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import ProjectPhaseDbTable, TaskDbTable, db
from ..sockets import socketio
from services.phases import (
    MAX_PHASES_PER_PROJECT,
    PhaseError,
    apply_phase_fields,
    assign_phase,
    load_phases_payload,
    locked_phase,
    phase_badge,
    project_phases,
    serialize_phase,
)
from services.soft_delete import soft_delete_phase
from support_functions import check_user_access_to_project, touch_board

MAX_TASKS_PER_ASSIGN = 500


def _error(message, status):
    return make_response(jsonify({"status": "error", "message": message}), status)


def _int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _can_manage(project_id):
    return check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=project_id,
        permission="p_update_column",
        require_write=True,
    )


def _emit_phases_changed(project_id, client_socket_id):
    socketio.emit(
        "phases_changed",
        {"projectId": project_id},
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )


@api.route("/api/phases/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def list_phases(project_id):
    if not check_user_access_to_project(user_id=api_current_user.id, project_id=project_id):
        return _error("Access denied", 403)
    return make_response(jsonify({"phases": load_phases_payload(project_id)}), 200)


@api.route("/api/phases/create", methods=["POST"])
@jwt_required()
@api_safe_route
def create_phase():
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    if project_id is None:
        return _error("Incorrect request", 400)
    if not _can_manage(project_id):
        return _error("Access denied", 403)
    try:
        existing = project_phases(project_id)
        if len(existing) >= MAX_PHASES_PER_PROJECT:
            raise PhaseError("Too many phases")
        phase = ProjectPhaseDbTable(
            project_id=project_id,
            created_by=api_current_user.id,
            order_id=(existing[-1].order_id + 1) if existing else 0,
        )
        apply_phase_fields(phase, {**data, "name": data.get("name")})
        db.session.add(phase)
        touch_board(project_id)
        db.session.commit()
    except PhaseError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    _emit_phases_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok", "phase": serialize_phase(phase)}), 200)


@api.route("/api/phases/update", methods=["POST"])
@jwt_required()
@api_safe_route
def update_phase():
    data = request.get_json(silent=True) or {}
    project_id, phase_id = _int(data.get("projectId")), _int(data.get("phaseId"))
    if project_id is None or phase_id is None:
        return _error("Incorrect request", 400)
    if not _can_manage(project_id):
        return _error("Access denied", 403)
    try:
        apply_phase_fields(locked_phase(project_id, phase_id), data)
        touch_board(project_id)
        db.session.commit()
    except PhaseError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    _emit_phases_changed(project_id, data.get("clientSocketId"))
    payload = next((p for p in load_phases_payload(project_id) if p["id"] == phase_id), None)
    return make_response(jsonify({"status": "ok", "phase": payload}), 200)


@api.route("/api/phases/reorder", methods=["POST"])
@jwt_required()
@api_safe_route
def reorder_phases():
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    phase_ids = data.get("phaseIds")
    if project_id is None or not isinstance(phase_ids, list):
        return _error("Incorrect request", 400)
    if not _can_manage(project_id):
        return _error("Access denied", 403)
    order = {}
    for index, raw in enumerate(phase_ids):
        value = _int(raw)
        if value is not None:
            order[value] = index
    for phase in project_phases(project_id):
        if phase.id in order:
            phase.order_id = order[phase.id]
    touch_board(project_id)
    db.session.commit()
    _emit_phases_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/phases/delete", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_phase():
    data = request.get_json(silent=True) or {}
    project_id, phase_id = _int(data.get("projectId")), _int(data.get("phaseId"))
    if project_id is None or phase_id is None:
        return _error("Incorrect request", 400)
    if not _can_manage(project_id):
        return _error("Access denied", 403)
    try:
        soft_delete_phase(locked_phase(project_id, phase_id), api_current_user.id)
        touch_board(project_id)
        db.session.commit()
    except PhaseError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    _emit_phases_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/set_task_phase", methods=["POST"])
@jwt_required()
@api_safe_route
def set_task_phase():
    """{projectId, taskIds: [...], phaseId: id | null} — одна задача или пачка."""
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    raw_ids = data.get("taskIds")
    if project_id is None or not isinstance(raw_ids, list) or "phaseId" not in data:
        return _error("Incorrect request", 400)
    task_ids = [_int(i) for i in raw_ids]
    phase_id = None if data["phaseId"] is None else _int(data["phaseId"])
    if (
        not task_ids
        or len(task_ids) > MAX_TASKS_PER_ASSIGN
        or None in task_ids
        or (data["phaseId"] is not None and phase_id is None)
    ):
        return _error("Incorrect request", 400)
    if not check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, require_write=True
    ):
        return _error("Access denied", 403)
    found = TaskDbTable.query.filter(
        TaskDbTable.id.in_(task_ids),
        TaskDbTable.project_id == project_id,
        TaskDbTable.deleted.is_(False),
    ).count()
    if found != len(set(task_ids)):
        return _error("Task not found", 404)
    try:
        changed = assign_phase(project_id, task_ids, phase_id)
        touch_board(project_id)
        db.session.commit()
    except PhaseError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    badge = phase_badge(db.session.get(ProjectPhaseDbTable, phase_id)) if phase_id else None
    socketio.emit(
        "update_task_phase",
        {"projectId": project_id, "taskIds": changed, "phase": badge},
        room=f"project_{project_id}",
        skip_sid=data.get("clientSocketId"),
    )
    return make_response(jsonify({"status": "ok", "taskIds": changed, "phase": badge}), 200)

"""Кастомные поля задач: настройка полей проекта и значения у задач.

Настраивать поля может тот, у кого есть доступ к настройкам проекта
(p_project_settings_entrance); читать и заполнять — любой участник проекта.
"""

from datetime import datetime

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import CustomFieldDbTable, TaskDbTable, db
from ..sockets import socketio
from services.custom_fields import (
    LIST_TYPES,
    MAX_FIELDS_PER_PROJECT,
    CustomFieldError,
    active_fields,
    build_config,
    apply_renames,
    load_task_values,
    normalize_name,
    normalize_type,
    serialize_field,
    set_list_mode,
    set_task_value,
)
from support_functions import check_user_access_to_project, touch_board


def _error(message, status):
    return make_response(jsonify({"status": "error", "message": message}), status)


def _int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _can_read(project_id):
    return check_user_access_to_project(user_id=api_current_user.id, project_id=project_id)


def _can_configure(project_id):
    return check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=project_id,
        permission="p_project_settings_entrance",
        require_write=True,
    )


def _locked_field(project_id, field_id):
    return (
        CustomFieldDbTable.query.filter(
            CustomFieldDbTable.id == field_id,
            CustomFieldDbTable.project_id == project_id,
            CustomFieldDbTable.deleted_at.is_(None),
        )
        .with_for_update()
        .first()
    )


def _emit_fields_changed(project_id, client_socket_id):
    socketio.emit(
        "custom_fields_changed",
        {"projectId": project_id},
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )


@api.route("/api/custom_fields/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def list_custom_fields(project_id):
    if not _can_read(project_id):
        return _error("Access denied", 403)
    return make_response(
        jsonify({"fields": [serialize_field(f) for f in active_fields(project_id)]}), 200
    )


@api.route("/api/custom_fields/create", methods=["POST"])
@jwt_required()
@api_safe_route
def create_custom_field():
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    if project_id is None:
        return _error("Incorrect request", 400)
    if not _can_configure(project_id):
        return _error("Access denied", 403)
    try:
        name = normalize_name(data.get("name"))
        field_type = normalize_type(data.get("type"))
        if field_type in LIST_TYPES:
            field_type = "multiselect" if data.get("multiple") else "select"
        config, _ = build_config(field_type, data)
        existing = active_fields(project_id)
        if len(existing) >= MAX_FIELDS_PER_PROJECT:
            raise CustomFieldError("Too many fields")
        field = CustomFieldDbTable(
            project_id=project_id, name=name, type=field_type, config=config,
            position=(existing[-1].position + 1) if existing else 0,
        )
        db.session.add(field)
        touch_board(project_id)
        db.session.commit()
    except CustomFieldError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    _emit_fields_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok", "field": serialize_field(field)}), 200)


@api.route("/api/custom_fields/update", methods=["POST"])
@jwt_required()
@api_safe_route
def update_custom_field():
    data = request.get_json(silent=True) or {}
    project_id, field_id = _int(data.get("projectId")), _int(data.get("fieldId"))
    if project_id is None or field_id is None:
        return _error("Incorrect request", 400)
    if not _can_configure(project_id):
        return _error("Access denied", 403)
    try:
        field = _locked_field(project_id, field_id)
        if field is None:
            return _error("Field not found", 404)
        if "name" in data:
            field.name = normalize_name(data.get("name"))
        # Тип после создания не меняется: значения других типов лежат в других колонках.
        if field.type in LIST_TYPES and "multiple" in data:
            set_list_mode(field, bool(data.get("multiple")))
        is_list = field.type in LIST_TYPES and "options" in data
        is_number = field.type == "number" and ("decimals" in data or "unit" in data)
        if is_list or is_number:
            config, renames = build_config(field.type, data, existing=field.config)
            field.config = config
            apply_renames(field.id, renames)
        touch_board(project_id)
        db.session.commit()
    except CustomFieldError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    _emit_fields_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok", "field": serialize_field(field)}), 200)


@api.route("/api/custom_fields/reorder", methods=["POST"])
@jwt_required()
@api_safe_route
def reorder_custom_fields():
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    field_ids = data.get("fieldIds")
    if project_id is None or not isinstance(field_ids, list):
        return _error("Incorrect request", 400)
    if not _can_configure(project_id):
        return _error("Access denied", 403)
    order = {}
    for index, raw in enumerate(field_ids):
        value = _int(raw)
        if value is not None:
            order[value] = index
    for field in active_fields(project_id):
        if field.id in order:
            field.position = order[field.id]
    touch_board(project_id)
    db.session.commit()
    _emit_fields_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/custom_fields/delete", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_custom_field():
    data = request.get_json(silent=True) or {}
    project_id, field_id = _int(data.get("projectId")), _int(data.get("fieldId"))
    if project_id is None or field_id is None:
        return _error("Incorrect request", 400)
    if not _can_configure(project_id):
        return _error("Access denied", 403)
    field = _locked_field(project_id, field_id)
    if field is None:
        return _error("Field not found", 404)
    # Мягкое удаление: значения остаются в БД, поле можно вернуть вручную.
    field.deleted_at = datetime.utcnow()
    touch_board(project_id)
    db.session.commit()
    _emit_fields_changed(project_id, data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok"}), 200)


def _task_for_project(project_id, task_id):
    return TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).first()


@api.route("/api/task_custom_fields/<int:project_id>/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_task_custom_fields(project_id, task_id):
    if not _can_read(project_id):
        return _error("Access denied", 403)
    if _task_for_project(project_id, task_id) is None:
        return _error("Task not found", 404)
    fields = active_fields(project_id)
    values = load_task_values(task_id, fields)
    return make_response(
        jsonify({
            "fields": [serialize_field(f) for f in fields],
            "values": {str(field_id): value for field_id, value in values.items()},
        }),
        200,
    )


@api.route("/api/set_task_custom_field_value", methods=["POST"])
@jwt_required()
@api_safe_route
def set_task_custom_field_value():
    data = request.get_json(silent=True) or {}
    project_id = _int(data.get("projectId"))
    task_id = _int(data.get("taskId"))
    field_id = _int(data.get("fieldId"))
    if None in (project_id, task_id, field_id):
        return _error("Incorrect request", 400)
    if not check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, require_write=True
    ):
        return _error("Access denied", 403)
    task = _task_for_project(project_id, task_id)
    if task is None:
        return _error("Task not found", 404)
    try:
        field = _locked_field(project_id, field_id)
        if field is None:
            return _error("Field not found", 404)
        value = set_task_value(task, field, data.get("value"))
        touch_board(project_id)
        db.session.commit()
    except CustomFieldError as error:
        db.session.rollback()
        return _error(error.message, error.status)
    socketio.emit(
        "update_task_custom_field",
        {"projectId": project_id, "taskId": task_id, "fieldId": field_id, "value": value},
        room=f"project_{project_id}",
        skip_sid=data.get("clientSocketId"),
    )
    return make_response(jsonify({"status": "ok", "value": value}), 200)

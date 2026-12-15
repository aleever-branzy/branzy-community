"""Документы задачи: создание, переименование, удаление вкладок.

Содержимое документа сохраняется тем же путём, что и описание
(сокет/REST update_task_description с documentId).
"""

from flask import current_app, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import db, TaskDbTable
from ..sockets import socketio
from services.description_editing import serialize_description_obj
from services.task_documents import (
    MAX_DOCUMENTS_PER_TASK,
    create_document,
    ensure_main_document,
    get_document,
    list_documents,
    normalize_title,
    serialize_documents_meta,
)
from support_functions import check_user_access_to_project, _safe_kafka_send


def _error(message, status):
    return make_response(jsonify({"status": "error", "message": message}), status)


def _writable_task(task_id, project_id):
    if not check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, require_write=True
    ):
        return None, _error("Access denied", 403)
    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).first()
    if task is None:
        return None, _error("Task not found", 404)
    return task, None


def _announce(task_id, project_id):
    documents = serialize_documents_meta(task_id)
    socketio.emit(
        "task_documents_changed",
        {"taskId": task_id, "documents": documents},
        room=f"task_{task_id}",
    )
    _safe_kafka_send(
        "knowledge-upsert",
        {"source_type": "task", "source_id": task_id, "project_id": project_id},
    )
    return documents


def _parse(data):
    try:
        return int(data.get("projectId")), int(data.get("taskId"))
    except (TypeError, ValueError):
        return None, None


@api.route("/api/create_task_document", methods=["POST"])
@jwt_required()
@api_safe_route
def create_task_document():
    data = request.get_json(silent=True) or {}
    project_id, task_id = _parse(data)
    title = normalize_title(data.get("title"))
    if project_id is None or task_id is None or title is None:
        return _error("Incorrect request", 400)

    task, error = _writable_task(task_id, project_id)
    if error is not None:
        return error

    try:
        ensure_main_document(task_id, api_current_user.id)
        if len(list_documents(task_id)) >= MAX_DOCUMENTS_PER_TASK:
            return _error("Too many documents", 409)
        entry = create_document(task_id, title, api_current_user.id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("create_task_document failed task_id=%s", task_id)
        return _error("DB error", 500)

    documents = _announce(task_id, project_id)
    return make_response(
        jsonify(
            {
                "status": "ok",
                "document": serialize_description_obj(entry),
                "documents": documents,
            }
        ),
        200,
    )


@api.route("/api/rename_task_document", methods=["POST"])
@jwt_required()
@api_safe_route
def rename_task_document():
    data = request.get_json(silent=True) or {}
    project_id, task_id = _parse(data)
    title = normalize_title(data.get("title"))
    try:
        document_id = int(data.get("documentId"))
    except (TypeError, ValueError):
        document_id = None
    if project_id is None or task_id is None or document_id is None or title is None:
        return _error("Incorrect request", 400)

    task, error = _writable_task(task_id, project_id)
    if error is not None:
        return error

    entry = get_document(task_id, document_id)
    if entry is None:
        return _error("Document not found", 404)
    if entry.is_main:
        # у главного документа имени нет: клиент всегда показывает «Описание»
        return _error("The main document cannot be renamed", 400)

    try:
        entry.title = title
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("rename_task_document failed task_id=%s", task_id)
        return _error("DB error", 500)

    documents = _announce(task_id, project_id)
    return make_response(jsonify({"status": "ok", "documents": documents}), 200)


@api.route("/api/delete_task_document", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_task_document():
    data = request.get_json(silent=True) or {}
    project_id, task_id = _parse(data)
    try:
        document_id = int(data.get("documentId"))
    except (TypeError, ValueError):
        document_id = None
    if project_id is None or task_id is None or document_id is None:
        return _error("Incorrect request", 400)

    task, error = _writable_task(task_id, project_id)
    if error is not None:
        return error

    entry = get_document(task_id, document_id)
    if entry is None:
        return _error("Document not found", 404)
    if entry.is_main:
        return _error("The main document cannot be deleted", 400)

    try:
        db.session.delete(entry)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("delete_task_document failed task_id=%s", task_id)
        return _error("DB error", 500)

    documents = _announce(task_id, project_id)
    return make_response(jsonify({"status": "ok", "documents": documents}), 200)

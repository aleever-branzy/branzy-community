from flask import request
from flask_socketio import emit
from . import socketio

from db_config.config import (
    db,
    UserTaskLinkDbTable,
    TaskDbTable,
    TaskToTaskLinkDbTable,
)
from support_functions import check_user_access_to_project, _safe_kafka_send, is_active_user
from services.task_change_i18n import make_task_change
from services.linked_task_description import add_linked_tasks_block
from services.task_documents import ensure_main_document, get_document

from .sessions import session_data
from classes.HtmlSanitizer import sanitize_task_description_html
from services.description_editing import (
    resolve_persisted_description_editing_method,
    serialize_description_obj,
    normalize_incoming_content_json,
    utcnow,
)


@socketio.on("update_task_description")
def update_task_description(data):
    """Сохранение документа задачи (по умолчанию — главного «Описания»).

    Версий нет: запись всегда правится на месте. `quickSave` оставлен только
    для совместимости клиентов — разницы между автосохранением и финальным
    сохранением больше нет.
    """
    session_id = request.sid
    session_user = session_data.get(session_id, {}).get("user")
    if not session_user:
        return {"message": "Unauthorized", "status": "error"}

    try:
        project_id = int(data["projectId"])
        task_id = int(data["TaskId"]) if "TaskId" in data else int(data["taskId"])
        raw_document_id = data.get("documentId")
        document_id = int(raw_document_id) if raw_document_id is not None else None
        content = str(data.get("descriptionObj", {}).get("content", "")).strip()
        content_json = normalize_incoming_content_json(
            data.get("descriptionObj", {}).get("contentJson", None)
        )
        created_by_task_tool = bool(data.get("createdByTaskTool", False))
    except Exception:
        return {"message": "Incorrect request", "status": "error"}

    # Server-side sanitize: never trust the client HTML.
    try:
        content = sanitize_task_description_html(content or "").strip()
    except Exception:
        content = str(content or "").strip()

    requested_editing_method = "auto" if created_by_task_tool else "manual"

    if not check_user_access_to_project(user_id=session_user["id"], project_id=project_id):
        return {"message": "Access denied", "status": "error"}

    # Membership checks are free; this socket action changes content and
    # returns its paywall error directly rather than through api_safe_route.
    from services.paywall import check_write_paywall

    paywall_error = check_write_paywall(project_id, session_user["id"])
    if paywall_error:
        return {"status": "error", **paywall_error}

    if not is_active_user(session_user["id"]):
        return {"message": "account_inactive", "error": "account_inactive", "status": "error"}

    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id).first()
    if task is None:
        return {"message": "Task not found", "status": "error"}

    if document_id is None:
        entry = ensure_main_document(task_id, session_user["id"])
    else:
        entry = get_document(task_id, document_id)
        if entry is None:
            return {"message": "Document not found", "status": "error"}

    # Блок «Связанные задачи» живёт только в главном описании.
    if entry.is_main and TaskToTaskLinkDbTable.query.filter_by(master_task_id=task_id).first():
        content, content_json = add_linked_tasks_block(content, content_json)

    previous_content = entry.description or ""
    previous_json = entry.content_json or ""
    html_changed = content != previous_content
    json_changed = content_json is not None and content_json != previous_json
    content_changed = html_changed or json_changed

    if html_changed:
        entry.description = content
    if content_json is not None:
        entry.content_json = content_json
    entry.is_structured = created_by_task_tool
    entry.editing_method = resolve_persisted_description_editing_method(
        getattr(entry, "editing_method", None),
        previous_content=previous_content,
        next_content=content,
        requested_method=requested_editing_method,
    )

    db.session.commit()

    payload = serialize_description_obj(entry)

    if content_changed:
        _safe_kafka_send(
            "knowledge-upsert",
            {"source_type": "task", "source_id": task_id, "project_id": project_id},
        )
        if entry.is_main:
            # Краткое описание в карточках задачи (task_card).
            _safe_kafka_send("update-task-card-description", {"task_id": int(task_id)})

        emit(
            "update_task_description",
            payload,
            room=f"task_{task_id}",
            include_self=False,
        )

    return {"descriptionObj": payload, "status": "ok"}

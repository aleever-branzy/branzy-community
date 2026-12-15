"""Поручение у задачи: кому она поручена за пределами проекта."""

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy.exc import IntegrityError

from db_config.config import (
    ApprovalDbTable,
    TaskDbTable,
    UserChatLinkDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from services import approval_flow as flow
from services import assignments
from services.approvals import can_read_task
from support_functions import _safe_kafka_send, check_user_access_to_project, touch_board

from . import api
from .chat_helpers import (
    ensure_task_chat,
    get_task_client_chat,
    get_task_internal_chat,
    sync_client_chat_members,
)
from .task_mutation_routes import (
    _resolve_target_column_for_new_task,
    announce_moved_tasks,
    move_task_to_project,
)
from ..safe_decorator import api_safe_route
from ..sockets import socketio

ROUTE = "/api/tasks/<int:task_id>/assignment"


def _error(code, status=400):
    return make_response(jsonify({"status": "error", "message": code}), status)


def _respond(task_id):
    data = assignments.serialize(assignments.open_assignment(task_id))
    return make_response(jsonify({"status": "ok", "assignment": data}), 200)


@api.route(ROUTE, methods=["GET", "POST", "DELETE"])
@jwt_required()
@api_safe_route
def task_assignment(task_id):
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None or getattr(task.project_info, "deleted", False):
        return _error("not_found", 404)

    if request.method == "GET":
        if not can_read_task(task, api_current_user.id):
            return _error("access_denied", 403)
        return _respond(task_id)

    if not check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=task.project_id,
        permission="p_create_task",
        require_write=True,
    ):
        return _error("access_denied", 403)

    try:
        if request.method == "DELETE":
            assignments.remove_draft(task_id)
        else:
            user_id = (request.get_json(silent=True) or {}).get("userId")
            if not isinstance(user_id, int) or isinstance(user_id, bool):
                return _error("bad_request")
            assignments.save_draft(task, api_current_user.id, user_id)
        db.session.commit()
    except assignments.AssignmentError as error:
        db.session.rollback()
        return _error(str(error), 409 if str(error) == "locked" else 400)
    except IntegrityError:
        db.session.rollback()
        return _error("locked", 409)
    return _respond(task_id)


def _leave_task(task_id, user_id):
    """Участие, выданное отправкой поручения, после возврата снимается. Без commit."""
    UserTaskLinkDbTable.query.filter_by(task_id=task_id, user_id=user_id).delete()
    internal_chat = get_task_internal_chat(task_id)
    if internal_chat is not None:
        UserChatLinkDbTable.query.filter_by(chat_id=internal_chat.id, user_id=user_id).delete()
    client_chat = get_task_client_chat(task_id)
    if client_chat is not None:
        sync_client_chat_members(int(client_chat.id), commit=False)


@api.route("/api/assignments", methods=["GET"])
@jwt_required()
@api_safe_route
def incoming_assignments():
    items = assignments.incoming(api_current_user.id)
    return make_response(jsonify({"status": "ok", "items": items}), 200)


@api.route("/api/assignments/<int:assignment_id>/return", methods=["POST"])
@jwt_required()
@api_safe_route
def return_assignment(assignment_id):
    try:
        assignment = assignments.give_back(
            assignment_id, api_current_user.id, (request.get_json(silent=True) or {}).get("comment")
        )
        task = db.session.get(TaskDbTable, assignment.task_id)
        approval = (
            db.session.get(ApprovalDbTable, assignment.approval_id) if assignment.approval_id else None
        )
        _leave_task(task.id, api_current_user.id)
        # Автор поручения и тот, кто отправил план, — обычно один человек.
        authors = {assignment.author_id} | ({approval.author_id} if approval else set())
        authors.discard(api_current_user.id)
        event = {
            "type": "assignment_returned",
            "approval_id": assignment.approval_id,
            "task_id": task.id,
            "project_id": task.project_id,
            "task_name": task.name,
            "actor_name": api_current_user.first_name or "",
            "comment": assignment.return_comment,
        }
        changed = {"approvalId": assignment.approval_id, "taskId": approval.task_id if approval else task.id}
        removed = {"projectId": task.project_id, "taskId": task.id, "userId": api_current_user.id}
        db.session.commit()
    except assignments.AssignmentError as error:
        db.session.rollback()
        status = {"not_found": 404, "not_sent": 409}.get(str(error), 400)
        return _error(str(error), status)

    for user_id in authors:
        _safe_kafka_send(flow.KAFKA_TOPIC, {**event, "user_id": user_id})
    for user_id in authors | {removed["userId"]}:
        socketio.emit("approval_changed", changed, room=f"user_{user_id}")
    socketio.emit("remove_subscriber_from_task", removed, room=f"task_{removed['taskId']}")
    socketio.emit("remove_subscriber_from_project", removed, room=f"project_{removed['projectId']}")
    _safe_kafka_send("update-task-card-people", {"task_id": removed["taskId"]})
    return make_response(jsonify({"status": "ok"}), 200)


def _move_chats(task_id, project_id):
    """Переписка переезжает вместе с задачей: отключённые из задачи её больше не видят."""
    chat = ensure_task_chat(task_id, commit=False)
    chat.project_id = project_id
    inactive = db.session.query(UserTaskLinkDbTable.user_id).filter(
        UserTaskLinkDbTable.task_id == task_id, UserTaskLinkDbTable.active.is_(False)
    )
    UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == chat.id, UserChatLinkDbTable.user_id.in_(inactive)
    ).delete(synchronize_session=False)
    client_chat = get_task_client_chat(task_id)
    if client_chat is not None:
        sync_client_chat_members(int(client_chat.id), commit=False)


@api.route("/api/assignments/<int:assignment_id>/accept", methods=["POST"])
@jwt_required()
@api_safe_route
def accept_assignment(assignment_id):
    """Исполнитель ставит порученную задачу на свою доску.

    Прав в проекте автора не нужно: основание — отправленное поручение.
    """
    data = request.get_json(silent=True) or {}
    project_id = data.get("projectId")
    responsible_id = data.get("responsibleId") or api_current_user.id
    if any(not isinstance(value, int) or isinstance(value, bool) for value in (project_id, responsible_id)):
        return _error("bad_request")
    if not check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    ):
        return _error("access_denied", 403)
    if UserProjectLinkDbTable.query.filter_by(project_id=project_id, user_id=responsible_id).first() is None:
        return _error("unknown_user")
    column = _resolve_target_column_for_new_task(project_id)
    if column is None:
        return _error("bad_request")

    try:
        assignment, tasks = assignments.accept(assignment_id, api_current_user.id)
        root = tasks[0]
        if root.project_id == project_id:
            raise assignments.AssignmentError("same_project")
        approval = (
            db.session.get(ApprovalDbTable, assignment.approval_id) if assignment.approval_id else None
        )
        # Авторы остаются участниками задачи, хотя доски исполнителя не видят.
        keep = {api_current_user.id, assignment.author_id} | ({approval.author_id} if approval else set())
        moved = [
            move_task_to_project(
                task, project_id, column, keep | ({responsible_id} if task is root else set())
            )
            for task in tasks
        ]
        db.session.flush()
        for link in UserTaskLinkDbTable.query.filter_by(task_id=root.id).all():
            link.is_responsible = link.user_id == responsible_id
        for task in tasks:
            _move_chats(task.id, project_id)
        for board_id in {item["old_project_id"] for item in moved} | {project_id}:
            touch_board(board_id)
        changed = {"approvalId": assignment.approval_id, "taskId": approval.task_id if approval else root.id}
        root_id, authors = root.id, keep - {api_current_user.id}
        db.session.commit()
    except assignments.AssignmentError as error:
        db.session.rollback()
        status = {"not_found": 404, "not_sent": 409, "same_project": 409}.get(str(error), 400)
        return _error(str(error), status)

    announce_moved_tasks(moved, project_id, column)
    for user_id in authors | {api_current_user.id}:
        socketio.emit("approval_changed", changed, room=f"user_{user_id}")
    if responsible_id != api_current_user.id:
        _safe_kafka_send(
            "assign-task-responsible",
            {
                "event_name": "assign_task_responsible",
                "project_id": project_id,
                "task_id": root_id,
                "user_initiator_id": api_current_user.id,
                "user_initiator_name": api_current_user.first_name,
                "user_addresser_id": responsible_id,
                "previous_user_id": None,
                "is_responsible": True,
            },
        )
    return make_response(jsonify({"status": "ok", "taskId": root_id, "projectId": project_id}), 200)

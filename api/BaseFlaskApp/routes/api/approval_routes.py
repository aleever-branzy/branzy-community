"""API согласований и групп согласующих.

Запустить согласование может тот, кто вправе менять задачу (p_create_task). Решать,
комментировать и расписывать дальше — участники маршрута: членство в проекте и
подписка им не нужны. Отозвать и отправить повторно — только автор.
"""

from datetime import datetime

from flask import current_app, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy.exc import IntegrityError

from . import api
from .api_routes import subscribe_user_to_task_with_notifications
from ..safe_decorator import api_safe_route
from ..sockets import socketio
from db_config.config import (
    ApprovalDbTable,
    ApprovalMemberDbTable,
    ApproverGroupDbTable,
    RequestDbTable,
    TaskDbTable,
    UserDbTable,
    db,
)
from services import approval_flow as flow
from services import approvals as store
from services import assignments
from services import company_requests
from services import request_forms
from services.companies import is_company_admin, is_company_member
from support_functions import _safe_kafka_send, check_user_access_to_project

MAX_GROUP_NAME = 100
MAX_GROUPS_PER_OWNER = 100


def _error(code, status=400):
    return make_response(jsonify({"status": "error", "message": code}), status)


def _body():
    return request.get_json(silent=True) or {}


def _int(value):
    if isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _id_list(value):
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > 200:
        raise flow.ApprovalError("bad_request")
    result = [_int(item) for item in value]
    if any(item is None for item in result):
        raise flow.ApprovalError("bad_request")
    return list(dict.fromkeys(result))


def _days(value):
    days = _int(value)
    if days is None or not 1 <= days <= flow.MAX_STAGE_DAYS:
        raise flow.ApprovalError("bad_days")
    return days


def _text(value):
    text = str(value or "").strip()
    if len(text) > store.MAX_NOTE_LENGTH:
        raise flow.ApprovalError("text_too_long")
    return text or None


def _live_task(task_id):
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None or getattr(task.project_info, "deleted", False):
        return None
    return task


def _subject(approval):
    """Что согласуют: живая задача или заявка; None — задачу удалили."""
    if approval.request_id is None:
        return _live_task(approval.task_id)
    row = db.session.get(RequestDbTable, approval.request_id)
    return store.request_subject(row) if row is not None else None


def _publish(approval, task, members, notices):
    """Вызывать после commit: уведомления и обновление открытых экранов участников."""
    for event in flow.kafka_events(approval, task, notices, api_current_user.first_name):
        # Себе о собственном действии не пишем.
        if event["user_id"] != api_current_user.id:
            _safe_kafka_send(flow.KAFKA_TOPIC, event)
    payload = {
        "approvalId": approval.id, "taskId": task.id,
        "requestId": approval.request_id, "status": approval.status,
    }
    for user_id in store.participant_ids(approval, members):
        socketio.emit("approval_changed", payload, room=f"user_{user_id}")
    if approval.request_id is not None and approval.status == flow.APPROVED:
        request_id = approval.request_id
        try:
            company_requests.materialize(request_id)
        except Exception:
            # Решение уже записано; задачу повторно создаст задание планировщика.
            db.session.rollback()
            current_app.logger.exception("Request materialize failed: request_id=%s", request_id)


def _respond(approval_id, status=200):
    approval, stages, members = store.load(approval_id)
    task = (
        db.session.get(TaskDbTable, approval.task_id)
        if approval.request_id is None
        else _subject(approval)
    )
    data = store.serialize(approval, stages, members, api_current_user.id, task)
    return make_response(jsonify({"status": "ok", "approval": data}), status)


def _change(approval_id, action):
    """Общий каркас изменения: блокировка строки, действие, commit, уведомления."""
    loaded = store.load(approval_id, lock=True)
    if loaded is None or not store.is_participant(approval_id, api_current_user.id):
        db.session.rollback()
        return _error("not_found", 404)
    approval, stages, members = loaded
    task = _subject(approval)
    if task is None:
        db.session.rollback()
        return _error("not_found", 404)
    try:
        notices, members = action(approval, stages, members, task)
        db.session.commit()
    except flow.ApprovalError as error:
        db.session.rollback()
        return _error(str(error), 409)
    except IntegrityError:
        db.session.rollback()
        return _error("conflict", 409)
    _publish(approval, task, members, notices)
    return _respond(approval_id)


@api.route("/api/approvals/start", methods=["POST"])
@jwt_required()
@api_safe_route
def start_approval():
    data = _body()
    task = _live_task(_int(data.get("taskId")))
    if task is None:
        return _error("not_found", 404)
    if not check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=task.project_id,
        permission="p_create_task",
        require_write=True,
    ):
        return _error("access_denied", 403)

    try:
        note = _text(data.get("note"))
        route = store.parse_route(data.get("stages"))
        user_ids = store.route_user_ids(route)
        if user_ids - store.addable_user_ids(api_current_user.id, task.project_id, user_ids):
            raise flow.ApprovalError("unknown_user")
        approval, notices = store.create(task, api_current_user.id, route, note)
        # Согласие получателя считается, только если он решает сам, а не даёт визу под кем-то.
        assignments.attach(
            approval, task, {node["userId"] for stage in route for node in stage["members"]}
        )
        db.session.commit()
    except flow.ApprovalError as error:
        db.session.rollback()
        return _error(str(error))
    except IntegrityError:
        db.session.rollback()
        return _error("already_active", 409)

    _, _, members = store.load(approval.id)
    _publish(approval, task, members, notices)
    return _respond(approval.id, 201)


@api.route("/api/approvals/task/<int:task_id>/assignments", methods=["GET"])
@jwt_required()
@api_safe_route
def pending_assignments(task_id):
    """Кому в задаче и подзадачах поручают и ещё не согласовали: заготовка маршрута."""
    task = _live_task(task_id)
    if task is None:
        return _error("not_found", 404)
    if not check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=task.project_id,
        permission="p_create_task",
        require_write=True,
    ):
        return _error("access_denied", 403)
    items = assignments.plan(assignments.pending(task, api_current_user.id))
    return make_response(jsonify({"status": "ok", "items": items}), 200)


@api.route("/api/approvals/task/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def task_approval(task_id):
    """Последнее согласование задачи; нет — approval: null.

    Отозванное видит только его автор: это черновик маршрута, который можно
    поправить и отправить заново.
    """
    task = _live_task(task_id)
    if task is None:
        return _error("not_found", 404)
    if not store.can_read_task(task, api_current_user.id):
        return _error("access_denied", 403)
    row = (
        ApprovalDbTable.query.filter(
            ApprovalDbTable.task_id == task_id,
            db.or_(
                ApprovalDbTable.status != flow.WITHDRAWN,
                ApprovalDbTable.author_id == api_current_user.id,
            ),
        )
        .order_by(ApprovalDbTable.id.desc())
        .first()
    )
    if row is None:
        return make_response(jsonify({"status": "ok", "approval": None}), 200)
    return _respond(row.id)


@api.route("/api/approvals", methods=["GET"])
@jwt_required()
@api_safe_route
def list_approvals():
    scope = request.args.get("scope", "pending")
    if scope not in ("pending", "mine", "done"):
        return _error("bad_request")
    return make_response(
        jsonify({
            "status": "ok",
            **store.list_for_user(
                api_current_user.id, scope,
                include_requests=request.args.get("include") == "requests",
            ),
        }), 200
    )


@api.route("/api/approvals/<int:approval_id>/decide", methods=["POST"])
@jwt_required()
@api_safe_route
def decide_approval(approval_id):
    data = _body()

    def action(approval, stages, members, task):
        comment = _text(data.get("comment"))
        decided, notices = flow.decide(
            approval, stages, members, api_current_user.id, data.get("decision"), datetime.now()
        )
        store.add_event(
            approval, decided[0].decision, user_id=api_current_user.id,
            member_user_id=api_current_user.id, text=comment,
        )
        return notices, members

    return _change(approval_id, action)


@api.route("/api/approvals/<int:approval_id>/comment", methods=["POST"])
@jwt_required()
@api_safe_route
def comment_approval(approval_id):
    data = _body()

    def action(approval, stages, members, task):
        text = _text(data.get("text"))
        if text is None:
            raise flow.ApprovalError("empty_comment")
        store.add_event(approval, "comment", user_id=api_current_user.id, text=text)
        return [], members

    return _change(approval_id, action)


@api.route("/api/approvals/<int:approval_id>/delegate", methods=["POST"])
@jwt_required()
@api_safe_route
def delegate_approval(approval_id):
    data = _body()

    def action(approval, stages, members, task):
        user_ids = _id_list(data.get("userIds"))
        days = None if data.get("days") is None else _days(data.get("days"))
        mine = flow.pending_for_user(stages, members, api_current_user.id)
        if not mine:
            raise flow.ApprovalError("not_your_turn")
        if not user_ids:
            raise flow.ApprovalError("bad_request")
        if approval.request_id is None:
            allowed = store.addable_user_ids(api_current_user.id, task.project_id, user_ids)
        else:
            # Заявку смотрят только люди её компании.
            row = db.session.get(RequestDbTable, approval.request_id)
            allowed = request_forms.company_member_ids(row.company_id, user_ids)
        if set(user_ids) - allowed:
            raise flow.ApprovalError("unknown_user")
        parent = mine[0]
        new_ids, due_at = flow.delegation_due(
            approval, stages, members, parent, user_ids, days, datetime.now()
        )
        added = [
            ApprovalMemberDbTable(
                approval_id=approval.id, stage_id=parent.stage_id, user_id=user_id,
                parent_id=parent.id, due_at=due_at,
            )
            for user_id in new_ids
        ]
        db.session.add_all(added)
        for user_id in new_ids:
            store.add_event(
                approval, "delegated", user_id=api_current_user.id,
                member_user_id=user_id, text=_text(data.get("comment")),
            )
        return [flow.Notice("assigned", user_id) for user_id in new_ids], members + added

    return _change(approval_id, action)


@api.route("/api/approvals/<int:approval_id>/resend", methods=["POST"])
@jwt_required()
@api_safe_route
def resend_approval(approval_id):
    data = _body()

    def action(approval, stages, members, task):
        if approval.author_id != api_current_user.id:
            raise flow.ApprovalError("author_only")
        notices = flow.resend(approval, stages, members, datetime.now())
        approval.fingerprint = store.task_fingerprint(task)
        if approval.request_id is None:
            assignments.attach(
                approval, task, {item.user_id for item in members if item.parent_id is None}
            )
        store.add_event(
            approval, "resent", user_id=api_current_user.id, text=_text(data.get("comment"))
        )
        return notices, members

    return _change(approval_id, action)


@api.route("/api/approvals/<int:approval_id>/send_assignments", methods=["POST"])
@jwt_required()
@api_safe_route
def send_assignments(approval_id):
    sent = []

    def action(approval, stages, members, task):
        if approval.author_id != api_current_user.id:
            raise flow.ApprovalError("author_only")
        if approval.request_id is not None:
            raise flow.ApprovalError("not_task")
        if approval.status != flow.APPROVED:
            raise flow.ApprovalError("not_approved")
        rows = assignments.send(
            approval,
            lambda project_id: check_user_access_to_project(
                user_id=api_current_user.id,
                project_id=project_id,
                permission="p_create_task",
                require_write=True,
            ),
        )
        # Значения берём до commit: после него объекты перечитываются из базы.
        sent.extend(
            {
                "type": "assignment",
                "approval_id": approval.id,
                "task_id": item_task.id,
                "project_id": item_task.project_id,
                "task_name": item_task.name,
                "user_id": assignment.user_id,
                "actor_name": api_current_user.first_name or "",
            }
            for assignment, item_task in rows
        )
        return [], members

    response = _change(approval_id, action)
    if response.status_code == 200:
        for event in sent:
            # Участие открывает исполнителю задачу и переписку по ней. Без initiator:
            # отдельное «вас добавили в задачу» рядом с поручением не нужно.
            recipient = db.session.get(UserDbTable, event["user_id"])
            subscribe_user_to_task_with_notifications(
                project_id=event["project_id"],
                task_id=event["task_id"],
                user_id=recipient.id,
                user_pic=recipient.user_pic or "",
                user_name=recipient.first_name or "",
            )
            _safe_kafka_send(flow.KAFKA_TOPIC, event)
    return response


@api.route("/api/approvals/<int:approval_id>/withdraw", methods=["POST"])
@jwt_required()
@api_safe_route
def withdraw_approval(approval_id):
    def action(approval, stages, members, task):
        if approval.author_id != api_current_user.id:
            raise flow.ApprovalError("author_only")
        flow.withdraw(approval, datetime.now())
        store.add_event(approval, "withdrawn", user_id=api_current_user.id)
        return [], members

    return _change(approval_id, action)


# --------------------------------------------------------------------------
# Группы согласующих
# --------------------------------------------------------------------------

def _can_edit_group(group):
    return group.owner_id == api_current_user.id or (
        group.company_id is not None and is_company_admin(api_current_user.id, group.company_id)
    )


def _groups_response(status=200):
    groups = (
        store.visible_groups_query(api_current_user.id)
        .order_by(db.func.lower(ApproverGroupDbTable.name), ApproverGroupDbTable.id)
        .all()
    )
    return make_response(
        jsonify({"status": "ok", "groups": store.serialize_groups(groups, _can_edit_group)}), status
    )


def _apply_group(group, data):
    """Меняет только присланные поля."""
    if "name" in data:
        name = str(data.get("name") or "").strip()
        if not name or len(name) > MAX_GROUP_NAME:
            raise flow.ApprovalError("bad_name")
        group.name = name
    if "color" in data:
        color = str(data.get("color") or "").strip()
        if not color or len(color) > 20:
            raise flow.ApprovalError("bad_color")
        group.color = color
    if "companyWide" in data:
        company_id = api_current_user.company_id
        if not data.get("companyWide"):
            group.company_id = None
        elif is_company_member(api_current_user.id, company_id):
            group.company_id = group.company_id or company_id
        else:
            raise flow.ApprovalError("no_company")
    if "stages" in data:
        route = store.parse_route(data.get("stages"))
        added = store.route_user_ids(route) - store.route_user_ids(group.route or [])
        # Участников проекта вне компании можно сохранить, только имея доступ к проекту.
        project_id = _int(data.get("projectId"))
        if project_id is not None and not check_user_access_to_project(
            user_id=api_current_user.id, project_id=project_id
        ):
            project_id = None
        if added - store.addable_user_ids(api_current_user.id, project_id, added):
            raise flow.ApprovalError("unknown_user")
        group.route = route
    db.session.add(group)


@api.route("/api/approver_groups", methods=["GET"])
@jwt_required()
@api_safe_route
def list_approver_groups():
    return _groups_response()


@api.route("/api/approver_groups", methods=["POST"])
@jwt_required()
@api_safe_route
def create_approver_group():
    data = _body()
    if (
        ApproverGroupDbTable.query.filter_by(owner_id=api_current_user.id).count()
        >= MAX_GROUPS_PER_OWNER
    ):
        return _error("too_many_groups")
    try:
        group = ApproverGroupDbTable(owner_id=api_current_user.id)
        _apply_group(group, {**data, "name": data.get("name")})
        db.session.commit()
    except flow.ApprovalError as error:
        db.session.rollback()
        return _error(str(error))
    return _groups_response(201)


@api.route("/api/approver_groups/<int:group_id>", methods=["POST", "DELETE"])
@jwt_required()
@api_safe_route
def change_approver_group(group_id):
    group = (
        store.visible_groups_query(api_current_user.id)
        .filter(ApproverGroupDbTable.id == group_id)
        .first()
    )
    if group is None:
        return _error("not_found", 404)
    if not _can_edit_group(group):
        return _error("access_denied", 403)
    try:
        if request.method == "DELETE":
            db.session.delete(group)
        else:
            _apply_group(group, _body())
        db.session.commit()
    except flow.ApprovalError as error:
        db.session.rollback()
        return _error(str(error))
    except IntegrityError:
        db.session.rollback()
        return _error("conflict", 409)
    return _groups_response()

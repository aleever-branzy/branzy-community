"""API заявок. Решения по согласованию заявки принимаются в /api/approvals/<id>/*.

Подаёт любой сотрудник компании; чужие и несуществующие заявки неразличимы (404).
"""

import hashlib
import hmac

from flask import current_app, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy.exc import IntegrityError

from . import api
from .approval_routes import _publish
from .file_routes import _delete_file_record
from ..safe_decorator import api_safe_route
from db_config.config import ApprovalDbTable, RequestDbTable, db
from services import approval_flow as flow
from services import approvals
from services import company_requests as store
from services.companies import is_company_member

INTERNAL_HEADER = "X-Internal-Token"


def _error(code, status=400):
    return make_response(jsonify({"status": "error", "error": code}), status)


def _body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _request_row(request_id, *, lock=False):
    query = RequestDbTable.query.filter_by(id=request_id)
    if lock:
        query = query.with_for_update().populate_existing()
    row = query.first()
    if row is None or not store.can_read(row, api_current_user.id):
        return None
    return row


def _respond(row, status=200):
    data = store.serialize(row, api_current_user.id)
    return make_response(jsonify({"status": "ok", "request": data}), status)


@api.route("/api/requests", methods=["GET"])
@jwt_required()
@api_safe_route
def list_requests():
    scope = request.args.get("scope", "mine")
    if scope not in ("mine", "all"):
        return _error("bad_request")
    company_id = api_current_user.company_id
    if not is_company_member(api_current_user.id, company_id):
        return make_response(jsonify({"status": "ok", "items": [], "users": {}}), 200)
    data = store.list_for_user(api_current_user.id, company_id, scope)
    return make_response(jsonify({"status": "ok", **data}), 200)


@api.route("/api/requests", methods=["POST"])
@jwt_required()
@api_safe_route
def create_request():
    """Черновик: файлы прикладываются к нему до отправки (source=request)."""
    company_id = api_current_user.company_id
    if not is_company_member(api_current_user.id, company_id):
        return _error("access_denied", 403)
    data = _body()
    try:
        form = store.available_form(data.get("formId"), company_id)
        row = RequestDbTable(form_id=form.id, company_id=company_id, author_id=api_current_user.id)
        store.apply_form(row, form)
        store.set_answers(row, form.questions, data.get("answers") or {}, complete=False)
        db.session.add(row)
        db.session.commit()
    except store.RequestError as error:
        db.session.rollback()
        return _error(str(error))
    return _respond(row, 201)


@api.route("/api/requests/<int:request_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_request(request_id):
    row = _request_row(request_id)
    if row is None:
        return _error("not_found", 404)
    return _respond(row)


@api.route("/api/requests/<int:request_id>", methods=["POST"])
@jwt_required()
@api_safe_route
def update_request(request_id):
    row = _request_row(request_id, lock=True)
    if row is None:
        db.session.rollback()
        return _error("not_found", 404)
    if not store.can_edit(row, api_current_user.id):
        db.session.rollback()
        return _error("not_editable", 409)
    try:
        questions = row.answers
        if store.status_of(row) != store.REJECTED:
            # До отправки вопросы берём из формы: её могли поправить.
            form = store.available_form(row.form_id, row.company_id)
            store.apply_form(row, form)
            questions = form.questions
        # Отклонённую отправят повторно через согласование — она должна остаться полной.
        store.set_answers(
            row, questions, _body().get("answers") or {},
            complete=store.status_of(row) == store.REJECTED,
        )
        db.session.commit()
    except store.RequestError as error:
        db.session.rollback()
        return _error(str(error))
    return _respond(row)


@api.route("/api/requests/<int:request_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def delete_request(request_id):
    row = _request_row(request_id, lock=True)
    if row is None or row.author_id != api_current_user.id:
        db.session.rollback()
        return _error("not_found", 404)
    if store.status_of(row) != store.DRAFT:
        db.session.rollback()
        return _error("not_draft", 409)
    for item in store.files_of(row):
        _delete_file_record(item)
    db.session.delete(row)
    db.session.commit()
    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/requests/<int:request_id>/submit", methods=["POST"])
@jwt_required()
@api_safe_route
def submit_request(request_id):
    row = _request_row(request_id, lock=True)
    if row is None or row.author_id != api_current_user.id:
        db.session.rollback()
        return _error("not_found", 404)
    try:
        approval, notices = store.submit(row)
        db.session.commit()
    except (store.RequestError, flow.ApprovalError) as error:
        db.session.rollback()
        if str(error) == "form_broken":
            store.report_broken_form(db.session.get(RequestDbTable, request_id))
        return _error(str(error), 409)
    except IntegrityError:
        db.session.rollback()
        return _error("already_active", 409)

    if approval is None:
        # Согласующих нет — задача создаётся сразу. Если не вышло, повторит планировщик.
        try:
            store.materialize(row.id)
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Request materialize failed: request_id=%s", request_id)
    else:
        _, _, members = approvals.load(approval.id)
        approval = db.session.get(ApprovalDbTable, approval.id)
        _publish(approval, approvals.request_subject(row), members, notices)
    return _respond(db.session.get(RequestDbTable, request_id))


def internal_token():
    """Общий секрет API и планировщика: оба читают один env с секретом приложения."""
    secret = str(current_app.config.get("SECRET_KEY") or "").encode("utf-8")
    return hmac.new(secret, b"requests-materialize", hashlib.sha256).hexdigest()


@api.route("/api/internal/requests/materialize", methods=["POST"])
@api_safe_route
def materialize_requests():
    """Планировщик: превратить в задачи согласованные заявки, у которых задачи ещё нет."""
    given = request.headers.get(INTERNAL_HEADER, "")
    if not current_app.config.get("SECRET_KEY") or not hmac.compare_digest(given, internal_token()):
        return _error("not_found", 404)
    return make_response(jsonify({"status": "ok", "created": store.materialize_pending()}), 200)

"""API форм заявок.

Настраивают формы администраторы компании, причём задачи можно направить только в
проект, где администратор сам вправе их создавать. Сотрудники видят включённые формы
своей выбранной компании.
"""

from datetime import datetime

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..safe_decorator import api_safe_route
from db_config.config import RequestFormDbTable, db
from services import request_forms as store
from services.companies import is_company_admin, is_company_member
from support_functions import check_user_access_to_project


def _error(code, status=400):
    return make_response(jsonify({"status": "error", "error": code}), status)


def _body():
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _company_forms(company_id):
    return RequestFormDbTable.query.filter(
        RequestFormDbTable.company_id == company_id, RequestFormDbTable.deleted_at.is_(None)
    ).order_by(db.func.lower(RequestFormDbTable.name), RequestFormDbTable.id)


def _admin_form(form_id):
    """Форма компании, которой пользователь управляет; чужие не отличаются от несуществующих."""
    form = RequestFormDbTable.query.filter_by(id=form_id, deleted_at=None).first()
    if form is None or not is_company_admin(api_current_user.id, form.company_id):
        return None
    return form


def _one(form, status=200):
    data = store.serialize([form])
    return make_response(
        jsonify({"status": "ok", "form": data["forms"][0], "users": data["users"], "teams": data["teams"]}),
        status,
    )


def _save(form, data, status=200):
    """Применяет изменения и фиксирует их, если у админа есть доступ к проекту формы."""
    # Выключить сломанную форму можно всегда, даже без доступа к её проекту.
    only_disabling = set(data) == {"enabled"} and not data.get("enabled")
    try:
        with db.session.no_autoflush:
            store.apply(form, data)
            if not only_disabling:
                if form.project_id is not None and not check_user_access_to_project(
                    user_id=api_current_user.id,
                    project_id=form.project_id,
                    permission="p_create_task",
                    require_write=True,
                ):
                    db.session.rollback()
                    return _error("project_access_denied", 403)
                if form.enabled:
                    store.check_ready(form)
        db.session.add(form)
        db.session.commit()
    except store.RequestFormError as error:
        db.session.rollback()
        return _error(str(error))
    return _one(form, status)


@api.route("/api/request_forms", methods=["GET"])
@jwt_required()
@api_safe_route
def list_request_forms():
    company_id = api_current_user.company_id
    if not is_company_admin(api_current_user.id, company_id):
        return _error("access_denied", 403)
    data = store.serialize(_company_forms(company_id).all())
    return make_response(jsonify({"status": "ok", **data}), 200)


@api.route("/api/request_forms/available", methods=["GET"])
@jwt_required()
@api_safe_route
def available_request_forms():
    company_id = api_current_user.company_id
    if not is_company_member(api_current_user.id, company_id):
        return make_response(jsonify({"status": "ok", "forms": []}), 200)
    forms = _company_forms(company_id).filter(
        RequestFormDbTable.enabled.is_(True), RequestFormDbTable.project_id.isnot(None)
    )
    return make_response(
        jsonify(
            {
                "status": "ok",
                "forms": [
                    store.serialize_for_filling(form)
                    for form in forms
                    if store.live_project(form.project_id) is not None
                ],
            }
        ),
        200,
    )


@api.route("/api/request_forms", methods=["POST"])
@jwt_required()
@api_safe_route
def create_request_form():
    company_id = api_current_user.company_id
    if not is_company_admin(api_current_user.id, company_id):
        return _error("access_denied", 403)
    if _company_forms(company_id).count() >= store.MAX_FORMS_PER_COMPANY:
        return _error("too_many_forms")
    data = _body()
    form = RequestFormDbTable(
        company_id=company_id,
        created_by_user_id=api_current_user.id,
        questions=[],
        route=[],
        executors={},
        enabled=False,
    )
    return _save(form, {**data, "name": data.get("name")}, 201)


@api.route("/api/request_forms/<int:form_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def get_request_form(form_id):
    form = _admin_form(form_id)
    if form is None:
        return _error("not_found", 404)
    return _one(form)


@api.route("/api/request_forms/<int:form_id>", methods=["POST"])
@jwt_required()
@api_safe_route
def update_request_form(form_id):
    form = _admin_form(form_id)
    if form is None:
        return _error("not_found", 404)
    return _save(form, _body())


@api.route("/api/request_forms/<int:form_id>", methods=["DELETE"])
@jwt_required()
@api_safe_route
def delete_request_form(form_id):
    form = _admin_form(form_id)
    if form is None:
        return _error("not_found", 404)
    form.deleted_at = datetime.now()
    form.enabled = False
    db.session.commit()
    return make_response(jsonify({"status": "ok"}), 200)

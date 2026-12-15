from . import api
from flask import (
    make_response,
    request,
    jsonify,
)
from db_config.config import (
    db,
)
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy.exc import SQLAlchemyError
from services.project_kind import set_project_kind, project_kind_storage_ready
from ..logger import log
from ..safe_decorator import api_safe_route
from services.project_creator import (
    create_project_for_user,
    my_tasks_project_name,
    normalize_business_context,
    normalize_columns_list,
)


@api.route("/api/add_project", methods=["POST"])
@jwt_required()
@api_safe_route
def add_project():
    rqst = request.json or {}

    is_my_tasks = bool(rqst.get("is_my_tasks") or rqst.get("isMyTasks"))
    project_kind = rqst.get("project_kind", "manual")
    if project_kind not in ("manual", "track") or (is_my_tasks and project_kind != "manual"):
        return make_response(jsonify({"error": "bad_request", "message": "Invalid project kind"}), 400)
    if project_kind == "track" and not project_kind_storage_ready():
        return make_response(jsonify({"error": "migration_required", "message": "Project type storage is not installed"}), 503)
    # --- 2) Валидация входа под фронт ---
    if is_my_tasks:
        name = my_tasks_project_name(getattr(api_current_user, "language", None))
        business_context = None
        columns = None
    else:
        name = rqst.get("name")
        if not isinstance(name, str) or name.strip() == "":
            return make_response(
                jsonify({"error": "bad_request", "message": "Invalid name"}),
                400,
            )
        name = name.strip()

        # Описание проекта необязательно: если его нет — берём типовые колонки.
        business_context = normalize_business_context(rqst.get("business_context"))

        try:
            columns = normalize_columns_list(rqst.get("columns"))
        except ValueError as exc:
            return make_response(
                jsonify({"error": "bad_request", "message": str(exc)}),
                400,
            )

        from services.paywall import check_project_creation_paywall

        paywall_error = check_project_creation_paywall(api_current_user.id)
        if paywall_error:
            return make_response(jsonify(paywall_error), 402)

    # --- 3) Создание проекта + колонок в транзакции ---
    try:
        project = create_project_for_user(
            user_id=api_current_user.id,
            name=name,
            business_context=business_context,
            columns=columns,
            is_my_tasks=is_my_tasks,
            language=getattr(api_current_user, "language", None),
        )
        if project_kind == "track":
            set_project_kind(project.id, project_kind)
        db.session.commit()

        return make_response(
            jsonify(
                {
                    "id": project.id,
                    "projectKind": project_kind,
                    "name": project.name,
                    "creation_date": project.registration_date,
                    "currency": project.currency,
                    "img_url": project.project_pic,
                }
            ),
            200,
        )

    except SQLAlchemyError:
        db.session.rollback()
        log.exception("DB error while creating project")
        return make_response(
            jsonify({"error": "server_error", "message": "DB error while creating project"}),
            500,
        )

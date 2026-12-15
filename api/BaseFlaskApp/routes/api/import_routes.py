"""Импорт задач из CSV и CSV-экспорта Asana.

preview и start принимают один и тот же файл и настройки. Задачи создаёт и
откатывает отдельный сервис ImporterKafka, клиент опрашивает партию.

В существующий проект импортирует тот, у кого есть и создание задач, и доступ
к настройкам проекта (импорт заводит колонки и метки).
"""

import json
from datetime import datetime

from flask import current_app, g, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from . import api
from ..rate_limit import RateLimitRule, key_by_ip, rate_limited
from ..logger import log
from ..safe_decorator import api_safe_route
from db_config.config import ImportBatchDbTable, ProjectDbTable, db
from services import import_batches as batches
from services.import_parser import MAX_FILE_BYTES, ImportFileError, key_of, parse_csv
from services.paywall import check_project_creation_paywall
from support_functions import _get_kafka_producer, check_user_access_to_project

IMPORT_REQUEST_RULES = [RateLimitRule(name="ip", limit=60, window_seconds=600, key_builder=key_by_ip())]
PREVIEW_SAMPLE_ROWS = 5


def _error(code, message, status=400):
    return make_response(jsonify({"status": "error", "error": code, "message": message}), status)


def _int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _can_import(project_id):
    return all(
        check_user_access_to_project(
            user_id=api_current_user.id, project_id=project_id,
            permission=permission, require_write=True,
        )
        for permission in ("p_create_task", "p_project_settings_entrance")
    )


def _denied():
    if getattr(g, "paywall_error", None):
        return make_response(jsonify(g.paywall_error), 402)
    return _error("access_denied", "Access denied", 403)


def _read_request():
    """(parsed, options, project, file_name, data) или (None, ответ с ошибкой)."""
    upload = request.files.get("file")
    if upload is None:
        return None, _error("no_file", "Choose a file")
    try:
        options = json.loads(request.form.get("options") or "{}")
        if not isinstance(options, dict):
            raise ValueError
    except ValueError:
        return None, _error("bad_request", "Incorrect request")

    project = None
    if options.get("projectId"):
        project_id = _int(options.get("projectId"))
        project = ProjectDbTable.query.filter_by(id=project_id, deleted=False).first()
        if project is None or not _can_import(project.id):
            return None, _denied()
    else:
        paywall_error = check_project_creation_paywall(api_current_user.id)
        if paywall_error:
            return None, make_response(jsonify(paywall_error), 402)

    mapping = options.get("mapping")
    data = upload.read(MAX_FILE_BYTES + 1)
    try:
        parsed = parse_csv(
            data,
            mapping=mapping if isinstance(mapping, dict) else None,
            delimiter=options.get("delimiter"),
            date_format=options.get("dateFormat"),
        )
    except ImportFileError as exc:
        return None, _error(exc.code, exc.message)
    return (parsed, options, project, upload.filename or "", data), None


@api.route("/api/import/preview", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.import", request_rules=IMPORT_REQUEST_RULES)
@api_safe_route
def import_preview():
    data, error = _read_request()
    if error is not None:
        return error
    parsed, _, project, _, _ = data

    users = batches.allowed_users(api_current_user, project.id if project else None)
    matched = batches.match_people(parsed.people, users)
    columns = batches.project_columns(project.id) if project else []
    by_name = {key_of(c.name): c.id for c in reversed(columns)}

    def sample(row):
        return {
            "name": row.name,
            "section": row.section,
            "dueDate": row.due_date.isoformat() if row.due_date else None,
            "parent": row.parent.name if row.parent else "",
        }

    return jsonify({
        "source": parsed.source,
        "delimiter": parsed.delimiter,
        "dateFormat": parsed.date_format,
        "headers": [h for h in dict.fromkeys(parsed.headers) if h],
        "mapping": parsed.mapping,
        "counts": {
            "tasks": len(parsed.rows),
            "subtasks": sum(1 for r in parsed.rows if r.parent),
            "completed": sum(1 for r in parsed.rows if r.completed),
            "tags": len({key_of(t) for r in parsed.rows for t in r.tags}),
        },
        "sample": [sample(r) for r in parsed.rows[:PREVIEW_SAMPLE_ROWS]],
        "sections": [{"name": s, "columnId": by_name.get(key_of(s))} for s in parsed.sections],
        "columns": [{"id": c.id, "name": c.name} for c in columns],
        "candidates": sorted(
            (batches.serialize_user(u) for u in users.values()),
            key=lambda u: (u["fullName"].casefold(), u["id"]),
        ),
        "people": [
            {
                "key": key,
                "name": person["name"],
                "email": person["email"],
                "count": person["count"],
                "userId": matched.get(key),
            }
            for key, person in parsed.people.items()
        ],
        "warnings": parsed.warnings[:batches.MAX_REPORT_WARNINGS],
        "warningsTotal": len(parsed.warnings),
    })


def _enqueue(action, batch_id):
    """Отдаёт задание воркеру. False — Kafka недоступна, задание не принято."""
    try:
        _get_kafka_producer().send(
            batches.KAFKA_TOPIC,
            value={"action": action, "batch_id": batch_id, "user_id": int(api_current_user.id)},
        ).get(timeout=5)
        return True
    except Exception:
        log.exception("import %s: cannot reach Kafka", batch_id)
        return False


def _has_running_batch(user_id):
    rows = ImportBatchDbTable.query.filter(
        ImportBatchDbTable.user_id == user_id,
        ImportBatchDbTable.status.in_(batches.BUSY_STATUSES),
    ).all()
    return any(batches.batch_status(row) in batches.BUSY_STATUSES for row in rows)


@api.route("/api/import/start", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.import", request_rules=IMPORT_REQUEST_RULES)
@api_safe_route
def import_start():
    data, error = _read_request()
    if error is not None:
        return error
    parsed, options, project, file_name, content = data
    if _has_running_batch(api_current_user.id):
        return _error("import_running", "Another import is still running", 409)

    try:
        batch, plan = batches.prepare_batch(
            api_current_user, parsed, options, project=project, file_name=file_name,
        )
        batches.write_job(current_app.config["IMPORT_FILES"], batch.id, content, parsed, plan)
        db.session.commit()
    except ImportFileError as exc:
        db.session.rollback()
        return _error(exc.code, exc.message)

    if not _enqueue(batches.ACTION_IMPORT, batch.id):
        # Проект уже создан: отдаём упавшую партию, чтобы её можно было откатить.
        batches.delete_job(current_app.config["IMPORT_FILES"], batch.id)
        batches.mark_failed(batch.id, "queue_unavailable")
    return jsonify(batches.serialize_batch(batch))


@api.route("/api/import/batches", methods=["GET"])
@jwt_required()
@api_safe_route
def import_batches():
    query = ImportBatchDbTable.query.filter_by(user_id=api_current_user.id)
    project_id = _int(request.args.get("projectId"))
    if project_id:
        query = query.filter_by(project_id=project_id)
    rows = query.order_by(ImportBatchDbTable.id.desc()).limit(10).all()
    return jsonify([batches.serialize_batch(row) for row in rows])


def _own_batch(batch_id):
    return ImportBatchDbTable.query.filter_by(id=batch_id, user_id=api_current_user.id)


@api.route("/api/import/batches/<int:batch_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def import_batch(batch_id):
    batch = _own_batch(batch_id).first()
    if batch is None:
        return _error("not_found", "Import not found", 404)
    return jsonify(batches.serialize_batch(batch))


@api.route("/api/import/batches/<int:batch_id>/rollback", methods=["POST"])
@jwt_required()
@api_safe_route
def import_rollback(batch_id):
    batch = _own_batch(batch_id).with_for_update().first()
    if batch is None:
        return _error("not_found", "Import not found", 404)
    if batches.batch_status(batch) in (*batches.BUSY_STATUSES, batches.STATUS_ROLLED_BACK):
        return _error("wrong_status", "This import cannot be undone now", 409)
    project = ProjectDbTable.query.filter_by(id=batch.project_id, deleted=False).first()
    if project is None or not _can_import(project.id):
        return _denied()

    previous = batch.status
    batch.status = batches.STATUS_ROLLING_BACK
    batch.updated_at = datetime.now()
    db.session.commit()
    if not _enqueue(batches.ACTION_ROLLBACK, batch.id):
        batch.status = previous
        db.session.commit()
        return _error("queue_unavailable", "The import service is unavailable. Try later.", 503)
    return jsonify(batches.serialize_batch(batch))

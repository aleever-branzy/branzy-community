"""Одноразовые ссылки на файлы задач для агентов (MCP).

Файл не может идти через аргументы MCP-инструмента: модели пришлось бы напечатать
его в base64. Поэтому инструмент получает короткоживущую ссылку, а агент качает и
загружает файл по ней обычным curl — без токена аккаунта.

Сами скачивание и загрузка — это /api/download_file и /api/add_file: ссылка лишь
подставляет пользователя, который её запросил, так что права проверяются повторно.
"""
import json
import os
import secrets
from datetime import timedelta

from flask import current_app, jsonify, request
from flask_jwt_extended import create_access_token, current_user as api_current_user, jwt_required
from werkzeug.datastructures import ImmutableMultiDict

from db_config.config import FileDbTable, TaskDbTable, UserDbTable
from list_categories import FILES_PERMISSION_DICT
from support_functions import user_projects

from ..safe_decorator import api_safe_route
from . import api
from .file_routes import _file_payload, _has_file_access, add_file, download_file

LINK_TTL_SECONDS = 10 * 60


def _ticket_store():
    from ..oauth_routes import _redis  # то же хранилище короткоживущих токенов

    client, prefix = _redis()
    return client, f"{prefix}:file_link:"


def _issue(payload):
    ticket = secrets.token_urlsafe(32)
    client, prefix = _ticket_store()
    client.set(prefix + ticket, json.dumps(payload), ex=LINK_TTL_SECONDS)
    return jsonify(
        url=f"{current_app.config['HOST'].rstrip('/')}/api/file_link/{ticket}",
        expiresInSeconds=LINK_TTL_SECONDS,
    )


def _consume(ticket, action):
    """Ссылка срабатывает один раз: читаем и удаляем одной транзакцией."""
    client, prefix = _ticket_store()
    pipe = client.pipeline()
    pipe.get(prefix + ticket)
    pipe.delete(prefix + ticket)
    raw = pipe.execute()[0]
    data = json.loads(raw) if raw else None
    return data if data and data.get("action") == action else None


def _act_as(user_id):
    """Подставить владельца ссылки в текущий запрос. Токен не покидает сервер."""
    user = UserDbTable.query.filter_by(id=user_id, is_active=True).one_or_none()
    if user is None:
        return False
    token = create_access_token(identity=user, expires_delta=timedelta(minutes=1))
    request.environ["HTTP_AUTHORIZATION"] = f"Bearer {token}"
    return True


def _expired():
    return jsonify(error="link_expired", message="Link is used or expired, request a new one"), 410


@api.route("/api/file_links", methods=["POST"])
@jwt_required()
@api_safe_route
def create_file_link():
    data = request.get_json(silent=True) or {}
    action = data.get("action")

    if action == "upload":
        try:
            task_id = int(data.get("taskId"))
        except (TypeError, ValueError):
            return jsonify(error="task_id_required"), 400
        file_name = os.path.basename(str(data.get("fileName") or "").replace("\\", "/")).strip()
        if FILES_PERMISSION_DICT.get(os.path.splitext(file_name)[1].lower(), "") == "":
            return jsonify(error="unsupported_file_type"), 415
        task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
        if task is None or task.project_id not in user_projects(api_current_user):
            return jsonify(error="restricted_access"), 403
        return _issue({"action": "upload", "userId": api_current_user.id,
                       "taskId": task_id, "fileName": file_name})

    if action in ("download", "info"):
        try:
            file_id = int(data.get("fileId"))
        except (TypeError, ValueError):
            return jsonify(error="file_id_required"), 400
        file_item = FileDbTable.query.filter_by(id=file_id).first()
        if file_item is None or not _has_file_access(file_item, api_current_user.id, task_guest=True):
            return jsonify(error="attachment_unavailable"), 404
        if action == "info":
            task_id = file_item.source_id if file_item.source == "task" else None
            return jsonify(**_file_payload(file_item), taskId=task_id)
        return _issue({"action": "download", "userId": api_current_user.id, "fileId": file_id})

    return jsonify(error="invalid_action"), 400


@api.route("/api/file_link/<ticket>", methods=["GET"])
@api_safe_route
def download_by_link(ticket):
    data = _consume(ticket, "download")
    if data is None or not _act_as(data["userId"]):
        return _expired()
    return download_file(file_id=data["fileId"])


@api.route("/api/file_link/<ticket>", methods=["POST"])
@api_safe_route
def upload_by_link(ticket):
    upload = request.files.get("uploadFile")
    if upload is None:
        # ссылку не тратим: агент ошибся в имени поля и может повторить
        return jsonify(error="upload_file_required", message="Send the file as form field uploadFile"), 400
    data = _consume(ticket, "upload")
    if data is None or not _act_as(data["userId"]):
        return _expired()
    # Куда класть и как назвать, решает ссылка, а не тот, кто по ней загружает.
    upload.filename = data["fileName"]
    request.__dict__["form"] = ImmutableMultiDict({"source": "task", "sourceId": str(data["taskId"])})
    return add_file()

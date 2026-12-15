"""Голосовой агент: ключ для распознавания, приём ввода, лента реакций."""

from flask import current_app, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from db_config.config import TaskDbTable, VoiceInputDbTable, db
from services import voice_apply as apply
from services import voice_inputs as voice
from support_functions import _safe_kafka_send

from . import api
from .task_mutation_routes import set_task_due_date
from ..safe_decorator import api_safe_route


def _error(code, status=400):
    return make_response(jsonify({"status": "error", "message": code}), status)


@api.route("/api/voice/token", methods=["POST"])
@jwt_required()
@api_safe_route
def voice_token():
    """Разовый ключ Soniox и настройки потока с подсказкой из названий пользователя."""
    try:
        key, expires_at = voice.issue_temporary_key(api_current_user.id)
    except voice.VoiceUnavailableError:
        return _error("voice_unavailable", 503)
    config = voice.stream_config(voice.user_vocabulary(api_current_user.id))
    return make_response(
        jsonify({
            "status": "ok",
            "apiKey": key,
            "expiresAt": expires_at,
            "url": voice.SONIOX_WS_URL,
            "config": config,
        }),
        200,
    )


@api.route("/api/voice/inputs", methods=["GET", "POST"])
@jwt_required()
@api_safe_route
def voice_inputs():
    if request.method == "GET":
        rows = voice.recent_for_user(api_current_user.id)
        return make_response(jsonify({"status": "ok", "items": [voice.serialize(row) for row in rows]}), 200)

    payload = request.get_json(silent=True) or {}
    text = voice.clean_text(payload.get("text"))
    source = payload.get("source")
    if not text:
        return _error("empty_text")
    if source not in voice.SOURCES:
        source = "text"
    row = voice.create_input(api_current_user.id, text, source)
    _safe_kafka_send(voice.KAFKA_TOPIC, {"input_id": int(row.id)})
    return make_response(jsonify({"status": "ok", "item": voice.serialize(row)}), 201)


@api.route("/api/voice/inputs/<int:input_id>/dismiss", methods=["POST"])
@jwt_required()
@api_safe_route
def voice_input_dismiss(input_id):
    row = VoiceInputDbTable.query.filter_by(id=input_id, user_id=api_current_user.id).first()
    if row is None:
        return _error("not_found", 404)
    row.dismissed = True
    db.session.commit()
    return make_response(jsonify({"status": "ok"}), 200)


def _post_internal(path, payload):
    """Штатный роут с теми же учётными данными, что у этого запроса. Возвращает тело ответа или None при ошибке.

    Так правка проходит все обычные проверки (права, история, счётчики, уведомления, сокет),
    а голосовой агент не дублирует их логику.
    """
    headers = {
        name: request.headers[name]
        for name in ("Authorization", "Cookie", "X-CSRF-TOKEN")
        if name in request.headers
    }
    try:
        response = current_app.test_client().post(path, json=payload, headers=headers)
    except Exception:
        current_app.logger.exception("voice: internal call %s failed", path)
        return None
    if response.status_code != 200:
        return None
    body = response.get_json(silent=True)
    return body if isinstance(body, dict) and body else {"status": "ok"}


def _send_chat_message(action):
    try:
        chat_id = int(action["chatId"]) if action.get("chatId") else None
        if chat_id is None:
            # Чата у задачи ещё не было: заводим его сейчас, когда пользователь подтвердил запись.
            from routes.api.chat_helpers import ensure_task_chat

            chat = ensure_task_chat(int(action["taskId"]))
            chat_id = int(chat.id) if chat is not None else None
    except (KeyError, TypeError, ValueError):
        return False
    if chat_id is None:
        return False
    return _post_internal("/api/add_message", {"chatId": chat_id, "message": apply.message_html(action.get("text"))})


def _current_column(task_id):
    task = db.session.get(TaskDbTable, task_id)
    return int(task.column_id) if task is not None and not task.deleted and task.column_id is not None else False


def _current_due(task_id):
    task = db.session.get(TaskDbTable, task_id)
    return task.date_to if task is not None and not task.deleted else False


@api.route("/api/voice/inputs/<int:input_id>/apply", methods=["POST"])
@jwt_required()
@api_safe_route
def voice_input_apply(input_id):
    """Применяет выбранные пользователем действия из реакции агента."""
    row = VoiceInputDbTable.query.filter_by(id=input_id, user_id=api_current_user.id).with_for_update().first()
    if row is None:
        return _error("not_found", 404)
    payload = request.get_json(silent=True) or {}
    actions = (row.reply or {}).get("actions") or []
    if not apply.select_actions(actions, payload.get("actionIds")):
        return _error("nothing_to_apply")

    updated = apply.apply_actions(
        actions,
        payload.get("actionIds"),
        api_current_user.id,
        setter=set_task_due_date,
        load_due=_current_due,
        send_message=_send_chat_message,
        post=_post_internal,
        load_column=_current_column,
    )
    row.reply = {**(row.reply or {}), "actions": updated}
    db.session.commit()
    return make_response(jsonify({"status": "ok", "item": voice.serialize(row)}), 200)

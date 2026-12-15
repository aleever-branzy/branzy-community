import os
from urllib.parse import urlparse
from uuid import uuid4

from flask import current_app, jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required

from classes.PIL_functions import crop_image
from db_config.config import ChatDbTable, UserChatLinkDbTable, db
from support_functions import secure_filename

from ..safe_decorator import api_safe_route
from ..sockets import socketio
from . import api
from .chat_helpers import (
    CHAT_KIND_GROUP,
    can_manage_chat,
    get_chat_kind,
    get_chat_pic,
)


ALLOWED_CHAT_PIC_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def _chat_pic_folder():
    return current_app.config.get("CHATPIC_FOLDER") or os.path.join(
        current_app.config.get("LOCAL_ACCESS_FILES", "static_files"),
        "chat_pics",
    )


def _get_supported_chat(chat_id):
    return ChatDbTable.query.filter(
        ChatDbTable.id == int(chat_id),
        ChatDbTable.chat_kind == CHAT_KIND_GROUP,
        ChatDbTable.channel_type == "internal",
    ).first()


def _public_chat_pic_base():
    base = current_app.config.get("INTERNET_ACCESS_CHATPIC_FOLDER")
    if not base:
        base = current_app.config["HOST"].rstrip("/") + "/static_files/chat_pics"
    return str(base).rstrip("/")


def _remove_local_chat_pic(url):
    """Remove only files owned by CHATPIC_FOLDER, never arbitrary URL paths."""
    raw_url = str(url or "").strip()
    if not raw_url:
        return

    filename = os.path.basename(urlparse(raw_url).path)
    if not filename or filename != os.path.basename(filename):
        return

    folder = os.path.realpath(_chat_pic_folder())
    path = os.path.realpath(os.path.join(folder, filename))
    if os.path.dirname(path) != folder:
        return
    if os.path.isfile(path):
        try:
            os.remove(path)
        except OSError:
            current_app.logger.warning("Failed to remove old chat picture: %s", path)


def _emit_chat_pic_updated(chat):
    payload = {
        "chatId": int(chat.id),
        "chatType": get_chat_kind(chat),
        "projectId": getattr(chat, "project_id", None),
        "chatPic": get_chat_pic(chat),
        "chatPicOverride": getattr(chat, "chat_pic", None),
    }
    try:
        socketio.emit("chat_pic_updated", payload, room=f"chat_{chat.id}")
        user_ids = (
            UserChatLinkDbTable.query.with_entities(UserChatLinkDbTable.user_id)
            .filter(
                UserChatLinkDbTable.chat_id == int(chat.id),
                UserChatLinkDbTable.active == True,  # noqa: E712
            )
            .all()
        )
        for (user_id,) in user_ids:
            socketio.emit("chat_pic_updated", payload, room=f"user_{user_id}")
    except Exception:
        current_app.logger.exception("Failed to emit chat_pic_updated")


@api.route("/api/update_chat_pic", methods=["POST"])
@jwt_required()
@api_safe_route
def update_chat_pic():
    try:
        chat_id = int(request.form.get("chatId") or 0)
    except (TypeError, ValueError):
        chat_id = 0

    chat = _get_supported_chat(chat_id) if chat_id else None
    if chat is None:
        return make_response(jsonify({"status": "error", "message": "Unsupported chat"}), 400)
    if not can_manage_chat(chat, api_current_user.id):
        return make_response(jsonify({"status": "error", "message": "Insufficient permissions to change the chat image"}), 403)
    if "chatPic" not in request.files:
        return make_response(jsonify({"status": "error", "message": "Image is required"}), 400)

    upload = request.files["chatPic"]
    filename = secure_filename(upload.filename or "")
    extension = os.path.splitext(filename)[1].lower()
    if not filename or extension not in ALLOWED_CHAT_PIC_EXTENSIONS:
        return make_response(jsonify({"status": "error", "message": "Unsupported image format"}), 400)

    try:
        image = crop_image(upload, 400)
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Invalid image"}), 400)

    folder = _chat_pic_folder()
    os.makedirs(folder, exist_ok=True)
    filename = f"{uuid4()}.jpg"
    local_path = os.path.join(folder, filename)
    old_url = getattr(chat, "chat_pic", None)

    try:
        image.save(local_path, format="JPEG", quality=88, optimize=True)
        chat.chat_pic = f"{_public_chat_pic_base()}/{filename}"
        db.session.commit()
    except Exception:
        db.session.rollback()
        if os.path.isfile(local_path):
            os.remove(local_path)
        current_app.logger.exception("Failed to update chat picture")
        return make_response(jsonify({"status": "error", "message": "Image update failed"}), 500)

    _remove_local_chat_pic(old_url)
    _emit_chat_pic_updated(chat)
    return make_response(
        jsonify({
            "status": "ok",
            "chatId": int(chat.id),
            "chatPic": get_chat_pic(chat),
            "chatPicOverride": getattr(chat, "chat_pic", None),
        }),
        200,
    )

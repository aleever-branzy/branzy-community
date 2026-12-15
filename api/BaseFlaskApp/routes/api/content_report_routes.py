from datetime import datetime

from flask import jsonify, make_response, request
from flask_jwt_extended import current_user as api_current_user, jwt_required
from sqlalchemy.exc import IntegrityError

from . import api
from .chat_helpers import (
    get_channel_type,
    get_chat_by_id,
    get_chat_kind,
    get_task_for_chat,
    get_reported_message_ids,
    user_has_effective_chat_access,
)
from ..rate_limit import RateLimitRule, key_by_ip, key_by_ip_and_json_string, rate_limited
from ..safe_decorator import api_safe_route
from db_config.config import (
    ContentReportDbTable,
    MessagesDbTable,
    ProjectDbTable,
    TaskDbTable,
    UserChatLinkDbTable,
    UserDbTable,
    db,
)
from services.user_name import compose_display_name
from services.task_documents import get_main_document
from services.content_report_notifications import notify_content_report
from services.suspicious_users import register_report
from support_functions import check_user_access_to_project


REPORT_TARGET_TYPES = {"task", "chat", "message"}
REPORT_REASON_CODES = {"spam", "harassment", "illegal", "scam", "other"}
REPORT_REQUEST_RULES = [
    RateLimitRule(name="ip", limit=30, window_seconds=3600, key_builder=key_by_ip()),
    RateLimitRule(
        name="target",
        limit=3,
        window_seconds=86400,
        key_builder=key_by_ip_and_json_string("targetId"),
    ),
]


def _iso(value):
    return value.isoformat() if value is not None else None


def _user_snapshot(user):
    if user is None:
        return None
    return {
        "id": int(user.id),
        "name": compose_display_name(
            getattr(user, "first_name", None),
            getattr(user, "second_name", None),
            fallback=getattr(user, "email", "") or "",
        ),
        "userPic": getattr(user, "user_pic", None),
    }


def _message_snapshot(message):
    author = getattr(message, "author", None)
    client = getattr(message, "client", None)
    return {
        "id": int(message.id),
        "userId": int(message.user_id) if message.user_id is not None else None,
        "author": _user_snapshot(author),
        "client": (
            {
                "id": int(client.id),
                "name": client.name or "",
                "userPic": client.user_pic,
                "source": client.source,
            }
            if client is not None
            else None
        ),
        "message": message.message or "",
        "kind": getattr(message, "kind", "message") or "message",
        "cardType": getattr(message, "card_type", None),
        "cardPayload": getattr(message, "card_payload", None),
        "filesMeta": getattr(message, "files_meta", None) or [],
        "createdAt": _iso(getattr(message, "registration_datetime", None)),
        "updatedAt": _iso(getattr(message, "update_datetime", None)),
        "deleted": bool(getattr(message, "deleted", False)),
    }


def _task_snapshot(task):
    description = get_main_document(task.id)
    project = ProjectDbTable.query.get(task.project_id)
    description_author = (
        UserDbTable.query.filter_by(id=description.user_id).first()
        if description is not None and description.user_id is not None
        else None
    )
    return {
        "id": int(task.id),
        "projectId": int(task.project_id) if task.project_id is not None else None,
        "projectName": project.name if project is not None else None,
        "projectOwnerId": int(project.owner_id) if project and project.owner_id else None,
        "name": task.name or "",
        "description": {
            "id": int(description.id) if description is not None else None,
            "version": int(description.version) if description and description.version is not None else None,
            "content": description.description if description is not None else "",
            "contentJson": getattr(description, "content_json", None) if description is not None else None,
            "author": _user_snapshot(description_author),
            "updatedAt": _iso(getattr(description, "registration_datetime", None)) if description is not None else None,
        },
    }


def _chat_snapshot(chat):
    task = get_task_for_chat(chat.id) if get_chat_kind(chat) == "task" else None
    links = (
        UserChatLinkDbTable.query
        .filter_by(chat_id=chat.id)
        .order_by(UserChatLinkDbTable.user_id.asc())
        .all()
    )
    participants = []
    for link in links:
        participant = getattr(link, "user_info", None)
        participants.append({
            "user": _user_snapshot(participant),
            "active": bool(getattr(link, "active", True)),
            "channelRole": getattr(link, "channel_role", None) or "member",
        })

    messages = (
        MessagesDbTable.query
        .filter(
            MessagesDbTable.chat_id == chat.id,
            MessagesDbTable.thread_id.is_(None),
            MessagesDbTable.deleted.is_(False),
        )
        .order_by(MessagesDbTable.id.desc())
        .limit(10)
        .all()
    )
    messages.reverse()
    return {
        "id": int(chat.id),
        "projectId": int(chat.project_id) if chat.project_id is not None else None,
        "taskId": int(task.id) if task is not None else None,
        "chatType": get_chat_kind(chat),
        "channelType": get_channel_type(chat),
        "title": chat.title or "",
        "participants": participants,
        "messages": [_message_snapshot(message) for message in messages],
    }


def _resolve_target(target_type, target_id):
    if target_type == "task":
        target = TaskDbTable.query.filter_by(id=target_id).first()
        if target is None or not check_user_access_to_project(
            user_id=api_current_user.id,
            project_id=target.project_id,
        ):
            return None, None
        return target, _task_snapshot(target)

    if target_type == "message":
        target = MessagesDbTable.query.filter_by(id=target_id, deleted=False).first()
        if target is None or getattr(target, "kind", "message") != "message":
            return None, None
        if target.user_id is not None and int(target.user_id) == int(api_current_user.id):
            return None, None
        chat = get_chat_by_id(getattr(target, "chat_id", None))
        if chat is None or not user_has_effective_chat_access(
            user_id=api_current_user.id,
            chat=chat,
        ):
            return None, None
        return target, _message_snapshot(target)

    chat = get_chat_by_id(target_id)
    if chat is None or not user_has_effective_chat_access(
        user_id=api_current_user.id,
        chat=chat,
    ):
        return None, None
    return chat, _chat_snapshot(chat)


@api.route("/api/content_reports", methods=["POST"])
@jwt_required()
@rate_limited(scope="api.content_reports", request_rules=REPORT_REQUEST_RULES)
@api_safe_route
def create_content_report():
    data = request.get_json(silent=True) or {}
    target_type = str(data.get("targetType") or "").strip().lower()
    reason_code = str(data.get("reasonCode") or "").strip().lower()
    try:
        target_id = int(data.get("targetId") or 0)
    except (TypeError, ValueError):
        target_id = 0
    reason_text = str(data.get("reasonText") or "").strip()[:2000] or None

    if target_type not in REPORT_TARGET_TYPES or target_id <= 0:
        return make_response(
            jsonify({"status": "error", "message": "Invalid report target"}),
            400,
        )
    if reason_code not in REPORT_REASON_CODES:
        return make_response(
            jsonify({"status": "error", "message": "Invalid report reason"}),
            400,
        )
    if reason_code == "other" and not reason_text:
        return make_response(
            jsonify({"status": "error", "message": "Please provide a reason"}),
            400,
        )

    _target, snapshot = _resolve_target(target_type, target_id)
    if snapshot is None:
        return make_response(
            jsonify({"status": "error", "message": "Content not found or inaccessible"}),
            404,
        )

    hidden_link = None
    if target_type == "message":
        message_chat_id = getattr(_target, "chat_id", None)
        hidden_link = (
            UserChatLinkDbTable.query
            .filter_by(
                user_id=api_current_user.id,
                chat_id=message_chat_id,
            )
            .with_for_update()
            .first()
        )
        if hidden_link is None:
            return make_response(
                jsonify({"status": "error", "message": "Content not found or inaccessible"}),
                404,
            )

    existing = ContentReportDbTable.query.filter_by(
        reporter_user_id=api_current_user.id,
        target_type=target_type,
        target_id=target_id,
    ).first()
    if existing is not None:
        if hidden_link is not None:
            reported_ids = get_reported_message_ids(hidden_link)
            if target_id not in reported_ids:
                hidden_link.reported_message_ids = [*reported_ids, target_id]
                db.session.commit()
        return make_response(
            jsonify({"status": "ok", "reportId": existing.id, "alreadyReported": True}),
            200,
        )

    report = ContentReportDbTable(
        reporter_user_id=api_current_user.id,
        target_type=target_type,
        target_id=target_id,
        reason_code=reason_code,
        reason_text=reason_text,
        snapshot={
            "schemaVersion": 1,
            "capturedAt": datetime.utcnow().isoformat() + "Z",
            "targetType": target_type,
            "targetId": target_id,
            "content": snapshot,
        },
    )
    db.session.add(report)
    if hidden_link is not None:
        reported_ids = get_reported_message_ids(hidden_link)
        if target_id not in reported_ids:
            hidden_link.reported_message_ids = [*reported_ids, target_id]
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        existing = ContentReportDbTable.query.filter_by(
            reporter_user_id=api_current_user.id,
            target_type=target_type,
            target_id=target_id,
        ).first()
        if existing is None:
            raise
        return make_response(
            jsonify({"status": "ok", "reportId": existing.id, "alreadyReported": True}),
            200,
        )

    notify_content_report(report)
    if target_type == "message":
        register_report(getattr(_target, "user_id", None), api_current_user.id)

    return make_response(
        jsonify({"status": "ok", "reportId": report.id, "alreadyReported": False}),
        201,
    )

from itertools import count
import math
import re
import hashlib
import json


from uuid import uuid4
from flask import (
    g,
    make_response,
    request,
    json,
    jsonify,
    current_app,
    has_request_context,
    send_file,
)

from sqlalchemy import func, or_, and_
from sqlalchemy.orm import selectinload
from db_config.config import (
    db,
    ChangesDbTable,
    ExternalUserDbTable,
    LabelsDbTable,
    TaskLabelLinkDbTable,
    MessagesDbTable,
    MessageFileLinkDbTable,
    ChatDbTable,
    ChatTaskLinkDbTable,
    UserDbTable,
    ProjectInvitationDbTable,
    UserTaskLinkDbTable,
    UserChatLinkDbTable,
    ProjectDbTable,
    UserProjectLinkDbTable,
    ColumnDbTable,
    TaskDbTable,
    FileDbTable,
    TaskToTaskLinkDbTable,
    TaskColumnHistoryDbTable,
    DescriptionDbTable,
    ActiveSessionDbTable,
    TokensDbTable,
    CompanyDbTable,
)
from datetime import datetime, date
from support_functions import (
    user_projects,
    secure_filename,
    convert_simple_list_to_item,
    intersect_list_with_tuple,
    _parse_bool, 
    camel_to_snake,
    parse_priority,
    modify_list,
    check_user_access_to_project,
    _safe_kafka_send,
    is_active_user,
    touch_board,
    serialize_task_labels,
    legacy_label_payload,
)
from flask_jwt_extended import current_user as api_current_user, jwt_required
import os
import uuid
from list_categories import (
    FILES_PERMISSION_DICT,
    MESSAGING_OPTIONS,
    SORT_OPTIONS,
    PERMISSION_FIELDS,
    VALID_PRIORITY_INTS,
    PRIORITY_LABELS_RU,
    PRIORITY_INT_TO_TEXT,
    PRIORITY_TEXT_TO_INT,
)
from classes.Mail import Mail
from classes.PIL_functions import crop_image
from classes.HtmlSanitizer import sanitize_task_description_html
from services.assignments import direct_member_ids
import requests
from urllib.parse import quote
from openai import OpenAI

from ..logger import log
from ..safe_decorator import api_safe_route


from . import api
from ..sockets import socketio


mail = Mail()

TASK_LIMIT = 10


def request_via_agent() -> bool:
    """Запрос пришёл от агента (MCP-сервер), а не от самого человека."""
    return has_request_context() and request.headers.get("X-Branzy-Via") == "mcp"


def ensure_user_task_subscription(
    *,
    user_id: int,
    project_id: int,
    task_id: int,
    timestamp: datetime | None = None,
    touch_last_visit: bool = True,
    mark_seen: bool | None = None,
):
    """
    Upsert subscription in UserTaskLinkDbTable.
    mark_seen (по умолчанию = touch_last_visit): новая связка сразу «просмотрена».
    Если человека добавил кто-то другой, last_visit остаётся пустым — задача на досках «новая».
    Returns tuple: (link, created, reactivated).
    """
    ts = timestamp or datetime.now()
    link = UserTaskLinkDbTable.query.filter_by(task_id=task_id, user_id=user_id).first()
    created = False
    reactivated = False

    if link is None:
        link = UserTaskLinkDbTable(
            user_id=user_id,
            project_id=project_id,
            task_id=task_id,
            created_at=ts,
            change_ntfc=0,
            last_change_datetime=ts,
            last_visit=ts if (touch_last_visit if mark_seen is None else mark_seen) else None,
        )
        db.session.add(link)
        created = True
    elif hasattr(link, "active") and not getattr(link, "active", True):
        link.active = True
        reactivated = True

    if touch_last_visit and hasattr(link, "last_visit"):
        link.last_visit = ts

    return link, created, reactivated


def subscribe_user_to_task_with_notifications(
    *,
    project_id: int,
    task_id: int,
    user_id: int,
    user_pic: str = "",
    user_name: str = "",
    initiator_user_id: int | None = None,
    initiator_user_name: str = "",
    client_socket_id=None,
    column_id: int | None = None,
    timestamp: datetime | None = None,
    touch_last_visit: bool = False,
):
    """
    Single place for: subscribe/reactivate user in task + emit frontend event (+ kafka for third-party add).
    Returns tuple: (changed, payload)
    """
    ts = timestamp or datetime.now()
    _, created, reactivated = ensure_user_task_subscription(
        user_id=user_id,
        project_id=project_id,
        task_id=task_id,
        timestamp=ts,
        touch_last_visit=touch_last_visit,
        mark_seen=touch_last_visit
        or (
            initiator_user_id is not None
            and int(initiator_user_id) == int(user_id)
            and not request_via_agent()
        ),
    )

    if not created and not reactivated:
        return False, None

    # Keep task-chat membership aligned with task subscription so task chats
    # appear in the chat list without requiring the user to open the chat first.
    from .chat_helpers import ensure_task_chat, get_task_client_chat, sync_client_chat_members
    ensure_task_chat(int(task_id), commit=False)

    # Если у задачи есть client-связь — новый подписчик задачи тоже получает
    # доступ к переписке с клиентом (иначе он не сможет написать клиенту по
    # задаче, на которую его назначили).
    client_chat = get_task_client_chat(int(task_id))
    if client_chat is not None:
        sync_client_chat_members(int(client_chat.id), commit=False)

    touch_board(project_id)
    db.session.commit()

    resolved_column_id = column_id
    if resolved_column_id is None:
        task_row = (
            db.session.query(TaskDbTable.column_id)
            .filter(TaskDbTable.id == task_id)
            .first()
        )
        resolved_column_id = task_row[0] if task_row else None

    payload = {
        "projectId": project_id,
        "columnId": resolved_column_id,
        "taskId": task_id,
        "userId": user_id,
        "userPic": user_pic or "",
        "userName": user_name or "",
        "action": "add",
    }

    # Состав участников в карточках задачи (task_card) — снапшот; сообщаем
    # WidgetsUpdater всегда, в том числе когда человек подписался сам.
    _safe_kafka_send("update-task-card-people", {"task_id": int(task_id)})

    if (
        initiator_user_id is not None
        and int(initiator_user_id) != int(user_id)
    ):
        _safe_kafka_send(
            "add-subscriber-to-task",
            {
                "event_name": "add-subscriber",
                "project_id": project_id,
                "task_id": task_id,
                "user_initiator_id": initiator_user_id,
                "user_initiator_name": initiator_user_name or "",
                "user_addresser_id": user_id,
            },
        )

    try:
        socketio.emit(
            "add_subscriber_to_task",
            payload,
            room=f"project_{project_id}",
            skip_sid=client_socket_id,
        )
        socketio.emit(
            "add_subscriber_to_task",
            payload,
            room=f"task_{task_id}",
            skip_sid=client_socket_id,
        )
    except Exception:
        log.exception("Failed to emit add_subscriber_to_task")

    return True, payload


def normalize_user_ids(raw):
    """int или список (int/строки с числами) -> список уникальных int, порядок сохраняется."""
    if raw is None or raw == "":
        return []
    items = raw if isinstance(raw, (list, tuple, set)) else [raw]
    result = []
    for item in items:
        try:
            value = int(item)
        except (TypeError, ValueError):
            continue
        if value > 0 and value not in result:
            result.append(value)
    return result


def add_task_members(
    *,
    project_id: int,
    task_id: int,
    user_ids,
    initiator_user_id: int,
    initiator_user_name: str = "",
    client_socket_id=None,
    column_id: int | None = None,
):
    """
    Единый путь добавления людей в задачу (одного или нескольких). Права
    инициатора (p_create_task) проверяет вызывающий роут. Напрямую добавляются
    только участники проекта (и уже участники задачи): остальным задачу
    поручают через /api/tasks/<id>/assignment.

    Каждый человек обрабатывается независимо: сбой одного не откатывает
    остальных. Возвращает {"added": [...], "already": [...], "rejected": [...],
    "needsApproval": [...]} (последние входят и в rejected).
    """
    result = {"added": [], "already": [], "rejected": [], "needsApproval": []}
    ids = normalize_user_ids(user_ids)
    if not ids:
        return result

    users = {
        u.id: u
        for u in UserDbTable.query.filter(
            UserDbTable.id.in_(ids), UserDbTable.is_active == True  # noqa: E712
        ).all()
    }
    direct_ids = direct_member_ids(project_id, task_id, ids)
    for user_id in ids:
        target = users.get(user_id)
        if target is None:
            result["rejected"].append(user_id)
            continue
        if user_id not in direct_ids:
            result["needsApproval"].append(user_id)
            result["rejected"].append(user_id)
            continue
        try:
            changed, _ = subscribe_user_to_task_with_notifications(
                project_id=project_id,
                task_id=task_id,
                user_id=user_id,
                user_pic=getattr(target, "user_pic", "") or "",
                user_name=getattr(target, "first_name", "") or "",
                initiator_user_id=initiator_user_id,
                initiator_user_name=initiator_user_name,
                client_socket_id=client_socket_id,
                column_id=column_id,
                timestamp=datetime.now(),
                touch_last_visit=False,
            )
        except Exception:
            db.session.rollback()
            log.exception("add_task_members failed (task=%s user=%s)", task_id, user_id)
            result["rejected"].append(user_id)
            continue
        result["added" if changed else "already"].append(user_id)
    return result


########################## REGEXP ##########################
regexp_email = re.compile(
    r"([-!#-'*+/-9=?A-Z^-~]+(\.[-!#-'*+/-9=?A-Z^-~]+)*|\"([]!#-[^-~ \t]|(\\[\t -~]))+\")@([-!#-'*+/-9=?A-Z^-~]+(\.[-!#-'*+/-9=?A-Z^-~]+)*|\[[\t -Z^-~]*])"
)

# --------------------------------
# Kafka date format (used for events)
# --------------------------------
kafka_date_format = "%d %b %Y %H:%M:%S"

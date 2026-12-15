from .api_routes import *
from datetime import time as dt_time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from .chat_helpers import (
    CHAT_KIND_CLIENT,
    ensure_task_chat,
    get_task_client_chat,
    get_task_internal_chat,
    link_chat_to_task,
    LINK_TYPE_CLIENT,
    LINK_TYPE_TASK_INTERNAL,
    sync_client_chat_members,
)
from support_functions import (
    _check_project_access,
    touch_board,
    _is_finished_column_type,
    _safe_kafka_send,
    is_task_in_finished_column,
    _parse_bool,
)
from db_config.config import DescriptionDbTable
from services.task_documents import ensure_main_document, get_document, get_main_document
from services.description_editing import serialize_description_obj
from services.soft_delete import new_batch_id, soft_delete_task
from services.task_change_i18n import make_task_change
from services.task_priority import normalize_task_priority
from services.assignments import SENT as SENT_ASSIGNMENT, direct_member_ids
from db_config.config import TaskAssignmentDbTable
from services.phases import PhaseError, assign_phase, locked_phase, phase_badge
from services.task_recurrence import normalize_rule, spawn_next_occurrence
from services.task_dependencies import creates_cycle, load_dependencies
from services.linked_task_description import add_linked_tasks_block, ensure_parent_linked_tasks_block
from ..rate_limit import RateLimitRule, key_by_ip, rate_limited


def _resolve_target_column_for_new_task(project_id, requested_column_id=None):
    if requested_column_id is not None:
        return ColumnDbTable.query.filter_by(id=requested_column_id, project_id=project_id).first()

    columns = (
        ColumnDbTable.query.filter_by(project_id=project_id, is_deleted=False)
        .order_by(ColumnDbTable.order_id.asc(), ColumnDbTable.id.asc())
        .all()
    )
    if not columns:
        return None

    for column in columns:
        column_type = str(getattr(column, "column_type", "") or "").strip().lower()
        if column_type not in ("finish", "finished", "decline"):
            return column

    return columns[0]


# Маркер «такой clientId уже есть, но в чужом проекте» — отличается от None,
# который означает «не найдено».
FOREIGN_PROJECT = object()


def _find_task_by_frontend_id(frontend_task_id, project_id):
    """
    Ищет задачу по клиентскому идентификатору попытки создания.

    Поиск глобальный, ровно как уникальный индекс: искать в пределах проекта
    было бы неверно — задача нашлась бы не везде, где сработает ограничение БД.
    Задачу из другого проекта не отдаём, иначе повтор с чужим идентификатором
    вернул бы данные проекта, к которому доступ не проверялся.
    """
    existing = TaskDbTable.query.filter_by(frontend_task_id=frontend_task_id).first()
    if existing is None:
        return None
    if int(existing.project_id or 0) != int(project_id):
        return FOREIGN_PROJECT
    return existing


def _existing_task_response(data, item):
    """
    Ответ на повторную отправку уже созданной задачи.

    Сокет-события, Kafka, история события и привязка мессенджера намеренно
    не повторяются: всё это отработало на первом запросе, который дошёл.
    """
    data["columnId"] = item.column_id
    if isinstance(data.get("taskObj"), dict):
        data["taskObj"].update(_task_obj_payload(item))
    else:
        data["taskObj"] = _task_obj_payload(item)
    return make_response(jsonify({"taskData": data, "status": "ok"}), 200)


def _task_obj_payload(item):
    """
    Поля созданной задачи в том виде, в каком их ждут сокет-события и ответ
    add_task. Общий хелпер, чтобы обычный ответ и ответ на повторную отправку
    не разъехались по составу полей.
    """
    return {
        "id": item.id,
        "name": item.name,
        "projectId": item.project_id,
        "date_from": item.date_from.isoformat() if item.date_from else None,
        "date_to": item.date_to.isoformat() if item.date_to else None,
        "labels": [],
        "priority": normalize_task_priority(item.priority),
        "phase": phase_badge(item.phase),
        "columnSuccessStatus": item.column_success_status,
        "columnType": item.column_info.column_type if item.column_info else None,
    }


def create_task_core(
    *,
    project_id: int,
    task_name: str,
    actor_user_id: int,
    column_id: int | None = None,
    parent_task_id: int | None = None,
    description: str | None = None,
    date_to: "date | None" = None,
    date_from: "date | None" = None,
    due_time=None,
    notify_before_minutes: int | None = None,
    priority: int | None = None,
    assignee_user_id: int | None = None,
    client_id: int | None = None,
    frontend_task_id: str | None = None,
    source_chat_id: int | None = None,
    description_content_json: str | None = None,
    phase_id: int | None = None,
    link_actor: bool = True,
    actor_seen: bool = True,
    commit: bool = True,
):
    """
    Единый обработчик создания задачи. Используется роутами создания задачи
    (add_task с JWT).
    Расширяем: добавляй новые keyword-аргументы для будущей логики.

    source_chat_id — чат, из которого вызван /task (composer передаёт chatId
    открытого чата). Бэкенд сам решает, что с ним делать: если это
    chat_kind='client', задача получает дополнительную client-связь
    (ChatTaskLink link_type='client') и Task.client_id берётся из чата, а не
    из аргумента client_id. Для любого другого chat_kind (task/direct/
    group) source_chat_id просто игнорируется — фронту в вопросе "что это за
    чат" не доверяем, см. итоговый план 2026-08-18.

    link_actor=False — автор действия не становится участником (задача из заявки).
    actor_seen=False — создал агент от имени человека: для него задача «новая», пока не откроет.
    commit=False — только flush: вызывающий дописывает задачу в той же транзакции,
    коммитит сам и зовёт announce_created_task; socketio_data тогда None.

    Возвращает (item, column_id, socketio_data) при успехе.
    Бросает исключение при ошибке (вызывающий роут делает rollback + ответ).
    """
    if not project_id:
        raise ValueError("project_id is required: the task must belong to a project")

    source_chat = None
    if source_chat_id:
        source_chat = ChatDbTable.query.filter_by(id=int(source_chat_id)).first()
        if source_chat is not None and source_chat.chat_kind == CHAT_KIND_CLIENT:
            external_link = next(
                (
                    link
                    for link in (getattr(source_chat, "external_user_links", None) or [])
                    if getattr(link, "active", True)
                    and getattr(link, "external_user_id", None)
                ),
                None,
            )
            if external_link is not None:
                client_id = int(external_link.external_user_id)
        else:
            source_chat = None
    column = _resolve_target_column_for_new_task(
        project_id=project_id,
        requested_column_id=column_id,
    )
    if column is None:
        raise ValueError("Column not found")
    resolved_column_id = int(column.id)

    if phase_id is None and parent_task_id is not None:
        # Подзадача того же проекта наследует этап главной.
        phase_id = db.session.query(TaskDbTable.phase_id).filter_by(
            id=parent_task_id, project_id=project_id, deleted=False
        ).scalar()
    if phase_id is not None:
        locked_phase(project_id, phase_id)

    item = TaskDbTable(
        name=task_name,
        date_from=date_from if date_from is not None else (date.today() if date_to is not None else None),
        registration_datetime=datetime.now(),
        project_id=project_id,
        column_id=resolved_column_id,
        phase_id=phase_id,
        date_of_last_shift=date.today(),
        description_ver=0,
        count_files=0,
        date_to=date_to,
        due_time=due_time if date_to is not None else None,
        notify_before_minutes=notify_before_minutes if date_to is not None else None,
        notify_sent_at=_notify_sent_marker(date_to, due_time, notify_before_minutes),
        priority=normalize_task_priority(priority),
        client_id=int(client_id) if client_id else None,
        frontend_task_id=frontend_task_id or None,
    )
    db.session.add(item)
    db.session.flush()  # получаем item.id до commit

    column.sort_array = modify_list(column.sort_array, item.id, action="add", position=0)

    if link_actor:
        db.session.add(
            UserTaskLinkDbTable(
                user_id=actor_user_id,
                project_id=project_id,
                task_id=item.id,
                created_at=datetime.now(),
                last_visit=datetime.now() if actor_seen else None,
                is_responsible=bool(assignee_user_id and assignee_user_id == actor_user_id),
            )
        )

    if assignee_user_id and assignee_user_id != actor_user_id:
        assignee_link = UserTaskLinkDbTable(
            user_id=assignee_user_id,
            project_id=project_id,
            task_id=item.id,
            created_at=datetime.now(),
            is_responsible=True,
        )
        db.session.add(assignee_link)

    change = make_task_change(
        user_id=actor_user_id,
        task_id=item.id,
        registration_datetime=datetime.now(),
        change_key="create",
    )
    db.session.add(change)

    if parent_task_id is not None:
        # Главная задача может быть в другом проекте; доступ к нему проверяет роут.
        parent_task = TaskDbTable.query.filter_by(id=parent_task_id, deleted=False).first()
        if parent_task:
            ensure_parent_linked_tasks_block(parent_task_id, actor_user_id)
            db.session.add(
                TaskToTaskLinkDbTable(
                    master_task_id=parent_task_id, slave_task_id=item.id
                )
            )

    # Главный документ «Описание» есть у каждой задачи, даже пустой.
    ensure_main_document(
        item.id,
        actor_user_id,
        html=description or "",
        content_json=description_content_json if description else None,
    )

    ensure_task_chat(int(item.id), commit=False)

    if source_chat is not None:
        link_chat_to_task(int(item.id), int(source_chat.id), LINK_TYPE_CLIENT)
        # Подписчики задачи (actor + assignee, уже добавлены выше) получают
        # доступ к переписке с клиентом.
        sync_client_chat_members(int(source_chat.id), commit=False)

    touch_board(project_id)
    if not commit:
        db.session.flush()
        return item, resolved_column_id, None
    db.session.commit()

    if parent_task_id is not None and parent_task:
        _emit_task_links_changed([parent_task_id, item.id])

    return item, resolved_column_id, announce_created_task(item, actor_user_id=actor_user_id)


def announce_created_task(item, *, actor_user_id):
    """Уведомления о новой задаче: только после commit. Возвращает socketio_data."""
    project_id, column_id, task_name = item.project_id, item.column_id, item.name
    socketio_data = {
        "taskObj": _task_obj_payload(item),
        "projectId": project_id,
        "columnId": column_id,
    }

    # Personal rooms deliver events while recipients view another project.
    try:
        project = db.session.get(ProjectDbTable, int(project_id))
        recipients = db.session.query(UserProjectLinkDbTable.user_id).filter_by(project_id=project_id).distinct().all()
        for (recipient_id,) in recipients:
            if recipient_id:
                socketio.emit("task_created_notification", {
                    "taskId": item.id, "taskName": item.name,
                    "projectId": project_id, "projectName": project.name if project else "",
                }, room=f"user_{int(recipient_id)}")
    except Exception:
        current_app.logger.exception("Failed to send task creation notification (task_id=%s)", item.id)

    _safe_kafka_send(
        "add-task",
        {
            "task_id": item.id,
            "project_id": project_id,
            "name": task_name,
            "column_id": column_id,
            "user_id": actor_user_id,
            "timestamp": datetime.now().strftime(kafka_date_format),
        },
    )
    _safe_kafka_send(
        "knowledge-upsert",
        {"source_type": "task", "source_id": item.id, "project_id": project_id},
    )

    return socketio_data


def _emit_task_links_changed(task_ids):
    """Связи задач меняют иерархию: уведомляем комнаты проектов (доски) и самих задач (открытый TaskView)."""
    try:
        ids = [int(i) for i in task_ids if i]
        if not ids:
            return
        rows = db.session.query(TaskDbTable.id, TaskDbTable.project_id).filter(TaskDbTable.id.in_(ids)).all()
        for project_id in {row[1] for row in rows if row[1]}:
            # Список комнат: клиент, сидящий в нескольких, получит событие один раз.
            socketio.emit(
                "update_task_links",
                {"projectId": project_id, "taskIds": ids},
                room=[f"project_{project_id}"] + [f"task_{row[0]}" for row in rows if row[1] == project_id],
            )
    except Exception:
        pass


@api.route("/api/remove_link_between_tasks", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_link_between_tasks():
    rqst = request.json
    try:
        first_task_id = int(rqst.get("firstTaskId", 0))
        second_task_id = int(rqst.get("secondTaskId", 0))
    except:
        return make_response("Input data Error", 400)

    link = TaskToTaskLinkDbTable.query.filter(
        or_(
            TaskToTaskLinkDbTable.master_task_id == first_task_id,
            TaskToTaskLinkDbTable.master_task_id == second_task_id,
        ),
        or_(
            TaskToTaskLinkDbTable.slave_task_id == first_task_id,
            TaskToTaskLinkDbTable.slave_task_id == second_task_id,
        ),
    ).first()

    if link:
        master_item_project = (
            db.session.query(TaskDbTable.project_id, TaskDbTable.name)
            .filter(TaskDbTable.id == link.master_task_id)
            .first()
        )
        if master_item_project:
            if master_item_project[0] in user_projects(api_current_user):
                db.session.delete(link)

                db.session.commit()
                _emit_task_links_changed([first_task_id, second_task_id])
                return make_response(jsonify({"status": "OK"}), 200)

    return make_response("Restricted access", 400)

@api.route("/api/update_task_name", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_name_api():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.pop("clientSocketId", None)

    if not is_active_user(api_current_user.id):
        return make_response(
            jsonify({"status": "error", "error": "account_inactive"}),
            403,
        )

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        task_name = str(data.get("taskName") or "").strip()
        if len(task_name) < 1:
            raise ValueError("Name is too short")
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id).first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    try:
        task.name = task_name
        # Чат задачи связан через ChatTaskLinkDbTable; ChatDbTable.task_id
        # больше не существует после миграции схемы чатов.
        task_chat = get_task_internal_chat(task_id)
        if task_chat is not None:
            task_chat.title = task_name

        change = make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key="change_project_name",
            change_params={"task_name": task_name},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)

        UserTaskLinkDbTable.query.filter(
            UserTaskLinkDbTable.task_id == task_id,
            UserTaskLinkDbTable.user_id != api_current_user.id,
        ).update(
            {
                "change_ntfc": UserTaskLinkDbTable.change_ntfc + 1,
                "last_change_datetime": datetime.now(),
                "change_action": "",
            }
        )
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    # Инициатор применяет то же доменное событие локально; сокет доставляет его
    # только остальным участникам проекта.
    socketio.emit(
        "update_task_name",
        data,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    _safe_kafka_send(
        "update-task-name",
        {
            "task_id": task.id,
            "project_id": project_id,
            "name": task_name,
            "column_id": task.column_id,
            "timestamp": datetime.now().strftime(kafka_date_format),
        },
    )
    _safe_kafka_send(
        "knowledge-upsert",
        {"source_type": "task", "source_id": task.id, "project_id": project_id},
    )

    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/update_task_description", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_description_api():
    """HTTP-эквивалент socket-сохранения для постоянного mobile outbox."""
    data = request.get_json(silent=True) or {}

    if not is_active_user(api_current_user.id):
        return make_response(
            jsonify({"status": "error", "error": "account_inactive"}),
            403,
        )
    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        document_id = int(data["documentId"]) if data.get("documentId") is not None else None
        content = str(data.get("content") or "")
        content_json = data.get("contentJson") if "contentJson" in data else None
        if content_json is not None and not isinstance(content_json, str):
            raise ValueError("contentJson must be a string or null")
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    if not check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, require_write=True):
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id).first()
    if task is None:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    try:
        content = sanitize_task_description_html(content).strip()
    except Exception:
        content = content.strip()

    try:
        if document_id is None:
            entry = ensure_main_document(task_id, api_current_user.id)
        else:
            entry = get_document(task_id, document_id)
            if entry is None:
                return make_response(
                    jsonify({"status": "error", "message": "Document not found"}), 404
                )
        # Блок «Связанные задачи» живёт только в главном описании.
        if entry.is_main and TaskToTaskLinkDbTable.query.filter_by(master_task_id=task_id).first():
            content, content_json = add_linked_tasks_block(content, content_json)
        entry.description = content
        entry.content_json = content_json
        entry.is_structured = bool(content_json)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("update_task_description_api failed task_id=%s", task_id)
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    payload = serialize_description_obj(entry)
    socketio.emit("update_task_description", payload, room=f"task_{task_id}")
    _safe_kafka_send(
        "knowledge-upsert",
        {"source_type": "task", "source_id": task_id, "project_id": project_id},
    )
    if entry.is_main:
        _safe_kafka_send("update-task-card-description", {"task_id": int(task_id)})
    return make_response(jsonify({"status": "ok", "descriptionObj": payload}), 200)

def _set_task_labels(data, label_ids):
    """Общая часть update_task_labels / legacy update_task_label: заменить
    набор тегов задачи на label_ids (теги обязаны принадлежать проекту задачи)."""
    try:
        task_id = int(data.get("taskId"))
        project_id = int(data.get("projectId"))
        label_ids = sorted({int(i) for i in label_ids if int(i) > 0})
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.get("clientSocketId")

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_update_label",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    task = TaskDbTable.query.filter_by(project_id=project_id, id=task_id).first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    labels = (
        LabelsDbTable.query.filter(
            LabelsDbTable.project_id == project_id, LabelsDbTable.id.in_(label_ids)
        ).all()
        if label_ids
        else []
    )
    if len(labels) != len(label_ids):
        return make_response(jsonify({"status": "error", "message": "Unknown label"}), 400)

    try:
        from db_config.config import TaskLabelLinkDbTable

        previous_label_ids = {label.id for label in task.labels}
        task.labels = labels
        db.session.flush()
        # Тег, снятый с задачи и больше нигде не используемый, удаляем.
        for orphan_id in previous_label_ids - set(label_ids):
            still_used = TaskLabelLinkDbTable.query.filter_by(label_id=orphan_id).first()
            if still_used is None:
                orphan = LabelsDbTable.query.filter_by(project_id=project_id, id=orphan_id).first()
                if orphan is not None:
                    db.session.delete(orphan)
        labels_payload = serialize_task_labels(task)

        change = make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key="change_label",
            change_params={"label_name": ", ".join(l["name"] for l in labels_payload)},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    socketio.emit(
        "update_task_labels",
        {
            "taskId": task_id,
            "projectId": project_id,
            "columnId": task.column_id,
            "labels": labels_payload,
        },
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    _safe_kafka_send(
        "update-task-label",
        {
            "task_id": task.id,
            "project_id": project_id,
            "label_ids": [l["id"] for l in labels_payload],
            "timestamp": datetime.now().strftime(kafka_date_format),
        },
    )

    return make_response(jsonify({"status": "ok", "labels": labels_payload}), 200)


@api.route("/api/update_task_labels", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_labels_api():
    data = request.get_json(silent=True) or {}
    label_ids = data.get("labelIds")
    if not isinstance(label_ids, list):
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)
    return _set_task_labels(data, label_ids)


@api.route("/api/update_task_label", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_label_api():
    """Legacy: клиенты до мультитегов ставят один тег (id 0 — снять все)."""
    data = request.get_json(silent=True) or {}
    try:
        label_id = int((data.get("label") or {}).get("id"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)
    return _set_task_labels(data, [label_id] if label_id > 0 else [])


class TaskDateError(Exception):
    """Срок нельзя сменить: нет доступа, задачи нет или сбой базы."""

    def __init__(self, message, status):
        super().__init__(message)
        self.message = message
        self.status = status


def set_task_due_date(*, project_id, task_id, user_id, date_to, due_time=None, emit_data=None, skip_sid=None):
    """Меняет срок задачи от имени user_id: проверка записи, история, счётчики, Kafka и сокет.

    Общая часть роута /api/update_task_date_to и применения предложений голосового агента.
    Возвращает данные события (dateTo, dueTime, daysTo и всё, что пришло в emit_data).
    """
    data = dict(emit_data or {})
    check = check_user_access_to_project(user_id=user_id, project_id=project_id, require_write=True)
    if not check:
        raise TaskDateError("Access denied", 403)

    try:
        task = (
            TaskDbTable.query
            .filter_by(id=task_id, project_id=project_id)
            .with_for_update()
            .first()
        )
        if task is None:
            raise TaskDateError("Task not found", 404)

        # date_from is the execution-timer baseline, not the task creation date.
        # Set it once, on the first non-empty due date, and preserve it when the
        # due date is edited or cleared later.
        if date_to is not None and task.date_from is None:
            task.date_from = date.today()
        task.date_to = date_to
        task.due_time = due_time
        task.notify_sent_at = None  # срок сдвинулся — напоминание снова актуально

        if date_to is None:
            data["daysTo"] = None
            change_action = "remove_date"
        else:
            data["daysTo"] = (date_to - date.today()).days
            change_action = "change_date"

        change = make_task_change(
            task_id=task_id,
            user_id=user_id,
            change_key=change_action,
            change_params={"date": date_to.strftime("%d.%m.%Y")} if date_to else {},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)

        UserTaskLinkDbTable.query.filter_by(task_id=task_id).filter(
            UserTaskLinkDbTable.user_id != user_id
        ).update(
            {
                "change_ntfc": UserTaskLinkDbTable.change_ntfc + 1,
                "last_change_datetime": change.registration_datetime,
                "change_action": change_action,
            }
        )

        touch_board(project_id)
        db.session.commit()
    except TaskDateError:
        db.session.rollback()
        raise
    except Exception:
        db.session.rollback()
        raise TaskDateError("DB error", 500)

    data["taskId"] = task_id
    data["projectId"] = project_id
    data["dateTo"] = None if date_to is None else date_to.strftime("%Y-%m-%d")
    data["dueTime"] = None if due_time is None else due_time.strftime("%H:%M")

    _safe_kafka_send(
        "update-task-date-to",
        {
            "task_id": task_id,
            "project_id": project_id,
            "date_to": data["dateTo"],
        },
    )

    socketio.emit(
        "update_task_date_to",
        data,
        room=f"project_{project_id}",
        skip_sid=skip_sid,
    )
    return data


@api.route("/api/update_task_date_to", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_date_to_api():
    data = request.get_json(silent=True) or {}

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    date_to_raw = data.get("dateTo", None)
    clear_due = date_to_raw in (None, "", "null")

    if not clear_due:
        try:
            date_to = datetime.strptime(date_to_raw, "%Y-%m-%d").date()
        except Exception:
            return make_response(
                jsonify({"status": "error", "message": "Incorrect date format, expected YYYY-MM-DD"}),
                400,
            )
    else:
        date_to = None

    # Время срока необязательно и живёт только вместе с датой.
    due_time_raw = data.get("dueTime", None)
    due_time = None
    if date_to is not None and due_time_raw not in (None, "", "null"):
        try:
            due_time = datetime.strptime(str(due_time_raw), "%H:%M").time()
        except Exception:
            return make_response(
                jsonify({"status": "error", "message": "Incorrect time format, expected HH:MM"}),
                400,
            )

    try:
        result = set_task_due_date(
            project_id=project_id,
            task_id=task_id,
            user_id=api_current_user.id,
            date_to=date_to,
            due_time=due_time,
            emit_data=data,
            skip_sid=client_socket_id,
        )
    except TaskDateError as error:
        return make_response(jsonify({"status": "error", "message": error.message}), error.status)

    resp = {"status": "ok"}
    resp.update(result)
    return make_response(jsonify(resp), 200)

@api.route("/api/update_task_children_collapsed", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_children_collapsed_api():
    data = request.get_json(silent=True) or {}
    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except (TypeError, ValueError):
        return make_response(jsonify({"status": "error", "message": "Invalid identifier"}), 400)
    collapsed = data.get("collapsed")
    if not isinstance(collapsed, bool):
        return make_response(jsonify({"status": "error", "message": "Invalid collapse state"}), 400)
    _, error_resp = _check_project_access(project_id, api_current_user)
    if error_resp:
        return error_resp
    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)
    task.children_collapsed = collapsed
    db.session.commit()
    socketio.emit("task_children_collapsed", {"projectId": project_id, "taskId": task_id, "collapsed": collapsed}, room=f"project_{project_id}")
    return make_response(jsonify({"status": "ok"}), 200)


@api.route("/api/update_track_period", methods=["POST"])
@jwt_required()
@api_safe_route
def update_track_period_api():
    data = request.get_json(silent=True) or {}
    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        def parse_date(key):
            value = data.get(key)
            return None if value in (None, "") else datetime.strptime(value, "%Y-%m-%d").date()
        start = parse_date("startDate")
        end = parse_date("endDate")
        expected_start = parse_date("expectedStartDate")
        expected_end = parse_date("expectedEndDate")
    except (TypeError, ValueError):
        return make_response(jsonify({"status": "error", "message": "Invalid date or identifier"}), 400)
    if "expectedStartDate" not in data or "expectedEndDate" not in data:
        return make_response(jsonify({"status": "error", "message": "Expected dates are required"}), 400)
    if start and end and start > end:
        return make_response(jsonify({"status": "error", "message": "Start date must not be after end date"}), 400)
    if not check_user_access_to_project(user_id=api_current_user.id, project_id=project_id,
                                        permission="p_update_dates", require_write=True):
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)
    try:
        task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).with_for_update().first()
        if not task:
            return make_response(jsonify({"status": "error", "message": "Track not found"}), 404)
        if task.date_from != expected_start or task.date_to != expected_end:
            return make_response(jsonify({"status": "error", "message": "Dates have changed; refresh and retry"}), 409)
        due_changed = task.date_to != end
        task.date_from = start
        task.date_to = end
        if due_changed:
            task.notify_sent_at = None
            if end is None:
                task.due_time = None
            change = make_task_change(task_id=task_id, user_id=api_current_user.id,
                change_key="change_date" if end else "remove_date",
                change_params={"date": end.strftime("%d.%m.%Y")} if end else {},
                registration_datetime=datetime.now())
            db.session.add(change)
            _safe_due_time = task.due_time.strftime("%H:%M") if task.due_time else None
        else:
            _safe_due_time = task.due_time.strftime("%H:%M") if task.due_time else None
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)
    payload = {"taskId": task_id, "projectId": project_id,
               "dateFrom": start.isoformat() if start else None,
               "dateTo": end.isoformat() if end else None, "dueTime": _safe_due_time,
               "daysTo": (end - date.today()).days if end else None}
    if due_changed:
        _safe_kafka_send("update-task-date-to", {"task_id": task_id, "project_id": project_id, "date_to": payload["dateTo"]})
    socketio.emit("update_task_date_to", payload, room=f"project_{project_id}")
    return make_response(jsonify({"status": "ok", **payload}), 200)


@api.route("/api/add_subscriber", methods=["POST"])
@jwt_required()
@api_safe_route
def add_subscriber_api():
    """Добавляет людей в задачу. userId — одно число, userIds — список
    (допустим и список в userId). Одиночный вызов отвечает как раньше,
    списочный — 200 и результатом по каждому человеку."""
    data = request.get_json(silent=True) or {}

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    raw_users = data.get("userIds") if data.get("userIds") is not None else data.get("userId")
    is_batch = isinstance(raw_users, (list, tuple))
    user_ids = normalize_user_ids(raw_users)
    if not user_ids:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.get("clientSocketId")

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).first()
    if task is None:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    result = add_task_members(
        project_id=project_id,
        task_id=task_id,
        user_ids=user_ids,
        initiator_user_id=api_current_user.id,
        initiator_user_name=getattr(api_current_user, "first_name", "") or "",
        client_socket_id=client_socket_id,
        column_id=data.get("columnId"),
    )

    if is_batch:
        return make_response(jsonify({"status": "ok", **result}), 200)

    if result["added"]:
        return make_response(jsonify({"status": "ok"}), 200)
    if result["already"]:
        return make_response(jsonify({"status": "error", "message": "User already added"}), 400)
    if result["needsApproval"]:
        return make_response(jsonify({"status": "error", "message": "needs_approval"}), 403)
    return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

@api.route("/api/remove_subscriber", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_subscriber_api():
    data = request.get_json(silent=True) or {}

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        user_id = int(data.get("userId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    permission_to_delete = False
    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if check:
        permission_to_delete = True
    elif user_id == api_current_user.id:
        permission_to_delete = True

    if not permission_to_delete:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    sent_assignment = TaskAssignmentDbTable.query.filter_by(
        task_id=task_id, user_id=user_id, status=SENT_ASSIGNMENT
    )
    if user_id == api_current_user.id and sent_assignment.first() is not None:
        # Молча выйти из порученной задачи нельзя: автор должен узнать причину.
        return make_response(jsonify({"status": "error", "message": "return_instead"}), 409)

    count_users_in_task = UserTaskLinkDbTable.query.filter_by(task_id=task_id).count()
    if count_users_in_task <= 1:
        return make_response(
            jsonify(
                {
                    "status": "error",
                    "message": "You can't remove the last user from the task",
                }
            ),
            400,
        )

    try:
        UserTaskLinkDbTable.query.filter_by(user_id=user_id, task_id=task_id).delete()
        # Убрав исполнителя из задачи, автор отменяет и отправленное ему поручение.
        sent_assignment.delete()
        # Убираем пользователя из внутреннего чата задачи: без этого линк
        # остаётся активным и чат задачи продолжает висеть в списке чатов
        # удалённого подписчика (членство чата синхронизируется только на
        # добавление). Внутренний чат — источник доступа только через
        # подписку на эту самую задачу, поэтому линк можно удалить сразу.
        internal_chat = get_task_internal_chat(task_id)
        if internal_chat is not None:
            UserChatLinkDbTable.query.filter_by(
                chat_id=internal_chat.id, user_id=user_id
            ).delete()

        # Client-чат может быть общим с другими задачами (и с каналом) — доступ
        # снимается только если у пользователя не осталось ни одного источника,
        # это решает sync_client_chat_members, а не прямое удаление линка.
        client_chat = get_task_client_chat(task_id)
        if client_chat is not None:
            sync_client_chat_members(int(client_chat.id), commit=False)

        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    _safe_kafka_send("update-task-card-people", {"task_id": int(task_id)})

    if api_current_user.id != user_id:
        _safe_kafka_send(
            "remove-subscriber-from-task",
            {
                "event_name": "remove-subscriber",
                "project_id": project_id,
                "task_id": task_id,
                "user_initiator_id": api_current_user.id,
                "user_initiator_name": api_current_user.first_name,
                "user_addresser_id": user_id,
            },
        )

    socketio.emit(
        "remove_subscriber_from_task",
        data,
        room=f"task_{task_id}",
        skip_sid=client_socket_id,
    )
    socketio.emit(
        "remove_subscriber_from_project",
        data,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    return make_response(jsonify({"status": "ok"}), 200)

@api.route("/api/assign_task_responsible", methods=["POST"])
@jwt_required()
@api_safe_route
def assign_task_responsible_api():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        user_id = int(data.get("userId"))
        is_responsible = bool(data.get("isResponsible", True))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    try:
        links = (
            UserTaskLinkDbTable.query.filter_by(
                task_id=task_id,
                project_id=project_id,
            )
            .with_for_update()
            .all()
        )
        target_link = next(
            (link for link in links if int(link.user_id) == user_id),
            None,
        )
        if is_responsible and (target_link is None or target_link.active is False):
            return make_response(
                jsonify({"status": "error", "message": "User not active in task"}),
                404,
            )

        previous_link = next(
            (link for link in links if bool(link.is_responsible)),
            None,
        )
        previous_user_id = previous_link.user_id if previous_link else None

        for link in links:
            link.is_responsible = bool(
                is_responsible and int(link.user_id) == user_id
            )

        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    event_data = {
        "projectId": project_id,
        "columnId": data.get("columnId"),
        "taskId": task_id,
        "userId": user_id,
        "previousUserId": previous_user_id,
        "responsibleUserId": user_id if is_responsible else None,
        "isResponsible": is_responsible,
    }

    _safe_kafka_send("update-task-card-people", {"task_id": int(task_id)})

    _safe_kafka_send(
        "assign-task-responsible",
        {
            "event_name": "assign_task_responsible",
            "project_id": project_id,
            "task_id": task_id,
            "user_initiator_id": api_current_user.id,
            "user_initiator_name": api_current_user.first_name,
            "user_addresser_id": user_id,
            "previous_user_id": previous_user_id,
            "is_responsible": is_responsible,
        },
    )

    socketio.emit(
        "assign_responsible_to_task",
        event_data,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    return make_response(jsonify({"status": "ok", **event_data}), 200)

def _spawn_recurring_copy(task_id, project_id, actor_user_id):
    """Закрытая повторяющаяся задача -> следующая копия + событие на доску."""
    socket_data = spawn_next_occurrence(task_id, actor_user_id)
    if socket_data is None:
        return
    # Копии подзадач могут лежать в других проектах: каждая идёт на свою доску.
    for data in [socket_data, *socket_data.get("subtasks", [])]:
        socketio.emit(
            "add_task_in_project",
            {
                "taskObj": data["taskObj"],
                "projectId": data["projectId"],
                "columnId": data["columnId"],
            },
            room=f"project_{data['projectId']}",
        )


def _cascade_subtasks_to_column(parent_id, project_id, target_column, actor_user_id):
    """Подтягивает подзадачи (рекурсивно) минимум до колонки target_column.

    Подзадача, чья колонка стоит дальше или на том же месте (order_id >= целевого),
    не трогается. Работает в рамках проекта родителя. Не коммитит.
    Возвращает список событий для сокета.
    """
    target_order = target_column.order_id
    if target_order is None:
        return []

    visited = {int(parent_id)}
    frontier = [int(parent_id)]
    descendants = []
    while frontier:
        rows = (
            db.session.query(TaskToTaskLinkDbTable.slave_task_id)
            .filter(TaskToTaskLinkDbTable.master_task_id.in_(frontier))
            .all()
        )
        frontier = []
        for (slave_id,) in rows:
            if slave_id is None or int(slave_id) in visited:
                continue
            visited.add(int(slave_id))
            frontier.append(int(slave_id))
            descendants.append(int(slave_id))
    if not descendants:
        return []

    children = (
        TaskDbTable.query.filter(
            TaskDbTable.id.in_(descendants),
            TaskDbTable.project_id == project_id,
            TaskDbTable.deleted.is_(False),
        )
        .order_by(TaskDbTable.id.asc())
        .with_for_update()
        .all()
    )
    if not children:
        return []

    columns = {
        int(c.id): c
        for c in ColumnDbTable.query.filter(ColumnDbTable.project_id == project_id)
        .order_by(ColumnDbTable.id.asc())
        .with_for_update()
        .all()
    }
    target_is_finished = _is_finished_column_type(getattr(target_column, "column_type", None))

    events = []
    for child in children:
        old_column = columns.get(int(child.column_id)) if child.column_id is not None else None
        if (
            old_column is not None
            and old_column.order_id is not None
            and old_column.order_id >= target_order
        ):
            continue
        old_column_id = int(old_column.id) if old_column is not None else None
        if old_column is not None:
            old_column.sort_array = modify_list(old_column.sort_array, child.id, action="remove")
        target_column.sort_array = modify_list(
            target_column.sort_array, child.id, action="add", position=0
        )
        child.column_id = target_column.id
        child.column_success_status = False
        child.date_of_last_shift = date.today()
        child.completed_at = (child.completed_at or datetime.now()) if target_is_finished else None
        db.session.add(
            make_task_change(
                task_id=child.id,
                user_id=actor_user_id,
                change_key="change_column",
                change_params={"column_name": target_column.name},
                registration_datetime=datetime.now(),
            )
        )
        events.append(
            {
                "projectId": project_id,
                "taskId": int(child.id),
                "targetColumnId": int(target_column.id),
                "currentColumnId": old_column_id,
                "destinationPosition": 0,
                "targetColumnName": target_column.name,
                "targetColumnType": getattr(target_column, "column_type", None),
                "prevColumnType": getattr(old_column, "column_type", None),
                "isFinished": target_is_finished,
                "moveDirection": "move_forward",
                "cascade": True,
            }
        )
    return events


@api.route("/api/update_task_column", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_column_api():
    data = request.get_json(silent=True) or {}

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
        target_column_id = int(data.get("targetColumnId"))
        destination_position = data.get("destinationPosition", 0)
        current_column_id = data.get("currentColumnId")
        if current_column_id is not None and str(current_column_id) != "":
            current_column_id = int(current_column_id)
        else:
            current_column_id = None
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_update_column",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    try:
        task = (
            TaskDbTable.query.filter_by(id=task_id, project_id=project_id)
            .with_for_update()
            .first()
        )
        if not task:
            db.session.rollback()
            return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

        source_column_id = int(task.column_id) if task.column_id is not None else None
        if source_column_id is None:
            db.session.rollback()
            return make_response(jsonify({"status": "error", "message": "Task column not found"}), 400)

        if current_column_id is not None and source_column_id != current_column_id:
            db.session.rollback()
            return make_response(
                jsonify(
                    {
                        "status": "stale",
                        "message": "Task was moved by a newer request",
                        "actualColumnId": source_column_id,
                    }
                ),
                409,
            )

        column_ids_to_lock = [target_column_id]
        if source_column_id != target_column_id:
            column_ids_to_lock.append(source_column_id)

        locked_columns = (
            ColumnDbTable.query.filter(
                ColumnDbTable.project_id == project_id,
                ColumnDbTable.id.in_(column_ids_to_lock),
            )
            .order_by(ColumnDbTable.id.asc())
            .with_for_update()
            .all()
        )
        column_map = {int(col.id): col for col in locked_columns}

        column = column_map.get(target_column_id)
        if not column:
            db.session.rollback()
            return make_response(jsonify({"status": "error", "message": "Column not found"}), 404)

        source_column = column_map.get(source_column_id)
        is_finished = _is_finished_column_type(getattr(column, "column_type", None))
        data["isFinished"] = is_finished
        if not data.get("targetColumnName"):
            data["targetColumnName"] = column.name
        data["targetColumnType"] = getattr(column, "column_type", None)
        data["prevColumnType"] = getattr(source_column, "column_type", None)

        if source_column_id != target_column_id:
            prev_column_id = source_column_id
        else:
            prev_column_id = None

        task.date_of_last_shift = date.today()
        task.column_success_status = False
        task.completed_at = (task.completed_at or datetime.now()) if is_finished else None

        if source_column_id != target_column_id:
            old_column = column_map.get(source_column_id)
            if old_column:
                old_column.sort_array = modify_list(
                    old_column.sort_array, task_id, action="remove"
                )
            column.sort_array = modify_list(
                column.sort_array, task_id, action="add", position=destination_position
            )
            task.column_id = target_column_id

            move_direction = (
                "move_forward"
                if old_column
                and old_column.order_id is not None
                and column.order_id is not None
                and old_column.order_id < column.order_id
                else "move_backward"
            )
        else:
            column.sort_array = modify_list(column.sort_array, task_id, action="remove")
            column.sort_array = modify_list(
                column.sort_array, task_id, action="add", position=destination_position
            )
            move_direction = "sort"

        cascade_events = []
        if source_column_id != target_column_id:
            cascade_events = _cascade_subtasks_to_column(
                task_id, project_id, column, api_current_user.id
            )

        # The realtime board event uses the same direction as the persisted
        # change notification and does not wait for asynchronous counter work.
        data["moveDirection"] = move_direction

        change = make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key="change_column",
            change_params={"column_name": column.name},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    socketio.emit(
        "update_task_column",
        data,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    for cascade_event in cascade_events:
        # Остальным клиентам проекта — как обычный перенос (с бейджем изменения).
        socketio.emit(
            "update_task_column",
            cascade_event,
            room=f"project_{project_id}",
            skip_sid=client_socket_id,
        )
        # Инициатору основное событие не шлётся (он двигал сам), но о подзадачах
        # он не знает: отправляем лично ему, с _local, чтобы не копить бейдж.
        if client_socket_id:
            socketio.emit(
                "update_task_column",
                dict(cascade_event, _local=True),
                room=client_socket_id,
            )

    _task_desc_row = get_main_document(task_id)
    _task_description = _task_desc_row.description if _task_desc_row else None

    update_task_column_event = {
        "project_id": project_id,
        "task_id": task_id,
        "user_id": api_current_user.id,
        "task_name": task.name,
        "task_description": _task_description,
        "contact": {
            "email": api_current_user.email,
            "name": api_current_user.full_name or api_current_user.first_name or api_current_user.email,
            "avatar": api_current_user.user_pic or "",
        },
        "prev_column_id": prev_column_id,
        "prev_column_type": getattr(source_column, "column_type", None),
        "target_column_id": target_column_id,
        "target_column_type": getattr(column, "column_type", None),
        "is_finished": is_finished,
        "column_name": column.name,
        "timestamp": datetime.now().strftime(kafka_date_format),
        "move_direction": move_direction,
    }
    print(
        "[knowledge] update-task-column payload:",
        json.dumps(update_task_column_event, ensure_ascii=False, default=str),
        flush=True,
    )
    log.info(
        "[knowledge] update-task-column payload: %s",
        json.dumps(update_task_column_event, ensure_ascii=False, default=str),
    )

    _safe_kafka_send(
        "update-task-column",
        update_task_column_event,
    )

    if is_finished and prev_column_id is not None:
        _spawn_recurring_copy(task_id, project_id, api_current_user.id)

    return make_response(
        jsonify(
            {
                "status": "ok",
                "isFinished": is_finished,
                "cascadeCount": len(cascade_events),
            }
        ),
        200,
    )

@api.route("/api/update_task_column_success_status", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_column_success_status_api():
    data = request.get_json(silent=True) or {}

    try:
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    status = _parse_bool(data.get("status"))
    if status is None:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.get("clientSocketId", None)

    # projectId is optional (we can derive it from task)
    project_id = None
    try:
        if data.get("projectId") is not None:
            project_id = int(data.get("projectId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    task_query = TaskDbTable.query.filter_by(id=task_id)
    if project_id is not None:
        task_query = task_query.filter_by(project_id=project_id)

    task = task_query.first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    project_id = int(getattr(task, "project_id", None) or project_id or 0)
    if not project_id:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_update_column",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    if bool(getattr(task, "column_success_status", False)) == bool(status):
        return make_response(jsonify({"status": "ok", "columnId": task.column_id}), 200)

    column = ColumnDbTable.query.filter_by(id=task.column_id, project_id=project_id).first()
    column_name = column.name if column else ""

    change_key = "change_column_success_status" if status else "change_column_default_status"

    try:
        task.column_success_status = status
        if status:
            task.completed_at = task.completed_at or datetime.now()
        elif not _is_finished_column_type(getattr(column, "column_type", None)):
            task.completed_at = None

        change = make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key=change_key,
            change_params={"column_name": column_name},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    socketio.emit(
        "update_task_column_success_status",
        {
            "projectId": project_id,
            "taskId": task_id,
            "columnId": task.column_id,
            "status": status,
        },
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    _safe_kafka_send(
        "update-task-column-success-status",
        {
            "project_id": project_id,
            "task_id": task_id,
            "user_id": api_current_user.id,
            "task_name": task.name,
            "column_id": task.column_id,
            "status": status,
            "timestamp": datetime.now().strftime(kafka_date_format),
        },
    )

    if status:
        _spawn_recurring_copy(task_id, project_id, api_current_user.id)

    return make_response(jsonify({"status": "ok", "columnId": task.column_id}), 200)

@api.route("/api/add_task", methods=["POST"])
@jwt_required()
@api_safe_route
def add_task():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.get("clientSocketId")

    column_id = None
    try:
        task_obj = data["taskObj"]
        project_id = int(data["projectId"])
        column_id_raw = data.get("columnId")
        if column_id_raw not in (None, "", "null"):
            column_id = int(column_id_raw)
        parent_task_id = int(data["parentTaskId"]) if data.get("parentTaskId") else None
        task_name = str(task_obj["name"]).strip()
        if len(task_name) < 1:
            raise ValueError("Task title is too short")
        if len(task_name) > 199:
            raise ValueError("Task title is too long")
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    # Optional fields
    date_to_raw = task_obj.get("dateTo") or data.get("dateTo")
    date_to_parsed = None
    if date_to_raw not in (None, "", "null"):
        try:
            date_to_parsed = datetime.strptime(str(date_to_raw), "%Y-%m-%d").date()
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Incorrect dateTo format, expected YYYY-MM-DD"}), 400)

    date_from_raw = task_obj.get("dateFrom") or data.get("dateFrom")
    date_from_parsed = None
    if date_from_raw not in (None, "", "null"):
        try:
            date_from_parsed = datetime.strptime(str(date_from_raw), "%Y-%m-%d").date()
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Incorrect dateFrom format, expected YYYY-MM-DD"}), 400)
        if date_to_parsed is not None and date_from_parsed > date_to_parsed:
            return make_response(jsonify({"status": "error", "message": "dateFrom must not be after dateTo"}), 400)

    due_time_parsed = None
    due_time_raw = task_obj.get("dueTime") or data.get("dueTime")
    if date_to_parsed is not None and due_time_raw not in (None, "", "null"):
        try:
            due_time_parsed = datetime.strptime(str(due_time_raw), "%H:%M").time()
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Incorrect dueTime format, expected HH:MM"}), 400)

    notify_raw = task_obj.get("notifyBefore", data.get("notifyBefore"))
    notify_before_parsed = None
    if date_to_parsed is not None and notify_raw not in (None, "", "null"):
        try:
            notify_before_parsed = int(notify_raw)
        except Exception:
            notify_before_parsed = None
        if notify_before_parsed not in NOTIFY_BEFORE_OPTIONS:
            notify_before_parsed = None

    priority_raw = task_obj.get("priority", data.get("priority"))
    priority_int = normalize_task_priority(priority_raw)

    assignee_id_raw = task_obj.get("assigneeId") or data.get("assigneeId")
    assignee_user_id = int(assignee_id_raw) if assignee_id_raw else None

    description_raw = task_obj.get("description") or data.get("description")
    description = str(description_raw).strip() if description_raw else None

    phase_id_raw = task_obj.get("phaseId") or data.get("phaseId")
    try:
        phase_id = int(phase_id_raw) if phase_id_raw else None
    except (TypeError, ValueError):
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    source_chat_id_raw = task_obj.get("sourceChatId") or data.get("sourceChatId")
    source_chat_id = int(source_chat_id_raw) if source_chat_id_raw else None

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    # Человеку вне проекта задачу поручают через согласование, а не назначают сразу.
    if assignee_user_id and not direct_member_ids(project_id, None, [assignee_user_id]):
        return make_response(jsonify({"status": "error", "message": "needs_approval"}), 403)

    if parent_task_id is not None:
        parent = TaskDbTable.query.filter_by(id=parent_task_id, deleted=False).first()
        if parent is None:
            return make_response(jsonify({"status": "error", "message": "Parent task not found"}), 404)
        if parent.project_id != project_id and not check_user_access_to_project(
            user_id=api_current_user.id, project_id=parent.project_id, require_write=True
        ):
            return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    # Идентификатор попытки создания от клиента. Мобильное приложение шлёт его,
    # чтобы повторная отправка задачи из офлайн-очереди не создала дубль.
    # Веб поле не отправляет — для него ветка ниже не срабатывает.
    frontend_task_id = str(data.get("clientId") or "").strip()[:120] or None

    if frontend_task_id:
        duplicate = _find_task_by_frontend_id(frontend_task_id, project_id)
        if duplicate is FOREIGN_PROJECT:
            return make_response(
                jsonify({"status": "error", "message": "clientId already used in another project"}),
                409,
            )
        if duplicate is not None:
            return _existing_task_response(data, duplicate)

    try:
        item, column_id, task_data = create_task_core(
            project_id=project_id,
            task_name=task_name,
            actor_user_id=api_current_user.id,
            column_id=column_id,
            parent_task_id=parent_task_id,
            date_to=date_to_parsed,
            date_from=date_from_parsed,
            due_time=due_time_parsed,
            notify_before_minutes=notify_before_parsed,
            priority=priority_int,
            assignee_user_id=assignee_user_id,
            description=description,
            frontend_task_id=frontend_task_id,
            source_chat_id=source_chat_id,
            phase_id=phase_id,
            actor_seen=not request_via_agent(),
        )
    except PhaseError as exc:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": exc.message}), exc.status)
    except ValueError as exc:
        return make_response(jsonify({"status": "error", "message": str(exc)}), 404)
    except IntegrityError:
        # Два повтора одной отправки обрабатывались одновременно и оба прошли
        # проверку выше — задачу создал тот, кто успел первым. Отдаём её же.
        db.session.rollback()
        duplicate = (
            _find_task_by_frontend_id(frontend_task_id, project_id)
            if frontend_task_id
            else None
        )
        if duplicate is not None and duplicate is not FOREIGN_PROJECT:
            return _existing_task_response(data, duplicate)
        current_app.logger.exception(
            "add_task integrity error (project_id=%s user_id=%s)",
            project_id,
            api_current_user.id,
        )
        return make_response(jsonify({"status": "error", "message": "DB error while creating task"}), 500)
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "add_task failed (project_id=%s column_id=%s user_id=%s)",
            project_id,
            column_id,
            api_current_user.id,
        )
        return make_response(jsonify({"status": "error", "message": "DB error while creating task"}), 500)

    # сливаем данные запроса с результатом create_task_core для socketio
    data["columnId"] = column_id
    data["taskObj"].update(task_data["taskObj"])

    socketio.emit(
        "add_task_in_project",
        data,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    if parent_task_id is not None:
        data["taskObj"]["role"] = "slave"
        socketio.emit(
            "link_task_to_task",
            data,
            room=f"task_{parent_task_id}",
            skip_sid=client_socket_id,
        )

    # Участники, выбранные при создании.
    # Сбой здесь не должен ломать уже созданную задачу.
    members_result = None
    member_ids = [
        uid
        for uid in normalize_user_ids(task_obj.get("memberIds") or data.get("memberIds"))
        if uid != api_current_user.id
    ]
    if member_ids:
        try:
            members_result = add_task_members(
                project_id=project_id,
                task_id=item.id,
                user_ids=member_ids,
                initiator_user_id=api_current_user.id,
                initiator_user_name=getattr(api_current_user, "first_name", "") or "",
                client_socket_id=client_socket_id,
                column_id=column_id,
            )
        except Exception:
            db.session.rollback()
            current_app.logger.exception("add_task members failed (task_id=%s)", item.id)

    response_body = {"taskData": data, "status": "ok"}
    if members_result is not None:
        response_body["members"] = members_result
    return make_response(jsonify(response_body), 200)

@api.route("/api/migrate_tasks", methods=["POST"])
@jwt_required()
@api_safe_route
def migrate_tasks_api():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.pop("clientSocketId", None)

    try:
        task_ids = [int(i) for i in data.get("taskIds", [])]
        target_project_id = int(data.get("targetProjectId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    if not task_ids or not target_project_id:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    tasks = TaskDbTable.query.filter(TaskDbTable.id.in_(task_ids)).all()
    if not tasks:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    source_project_ids = set(t.project_id for t in tasks)
    if target_project_id in source_project_ids:
        source_project_ids.discard(target_project_id)

    all_project_ids = source_project_ids | {target_project_id}
    access_grantee = UserProjectLinkDbTable.query.filter(
        UserProjectLinkDbTable.project_id.in_(all_project_ids),
        UserProjectLinkDbTable.user_id == api_current_user.id,
        UserProjectLinkDbTable.p_create_task == True,
    ).all()
    granted_ids = {a.project_id for a in access_grantee}
    if not all_project_ids.issubset(granted_ids):
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    # Переносим в первую рабочую колонку целевой доски (как при создании задачи).
    column = _resolve_target_column_for_new_task(target_project_id)
    if column is None:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    migrated = []
    try:
        for task in tasks:
            if task.project_id == target_project_id:
                continue
            migrated.append(
                move_task_to_project(task, target_project_id, column, {api_current_user.id})
            )

        for _pid in {int(m['old_project_id']) for m in migrated} | {int(target_project_id)}:
            touch_board(_pid)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    announce_moved_tasks(migrated, target_project_id, column, client_socket_id)
    return make_response(jsonify({"message": "ok", "status": "ok", "migratedCount": len(migrated)}), 200)


def move_task_to_project(task, target_project_id, column, keep_user_ids):
    """Переносит задачу на другую доску. Без commit.

    Участниками остаются участники нового проекта и keep_user_ids; остальных отключаем.
    """
    old_project_id = task.project_id
    source_column_id = task.column_id

    old_column = (
        ColumnDbTable.query.filter_by(id=task.column_id, project_id=old_project_id).first()
        if task.column_id
        else None
    )
    if old_column:
        old_column.sort_array = modify_list(old_column.sort_array, task.id, action="remove")

    column.sort_array = modify_list(column.sort_array, task.id, action="add", position=0)

    task.project_id = target_project_id
    task.column_id = column.id
    task.date_of_last_shift = date.today()
    task.column_success_status = False
    if not _is_finished_column_type(column.column_type):
        task.completed_at = None
    task.labels = []  # теги привязаны к проекту — при переносе сбрасываем
    task.phase_id = None  # этап тоже принадлежит проекту

    current_link_user_ids = [
        user_id
        for (user_id,) in db.session.query(UserTaskLinkDbTable.user_id)
        .filter(UserTaskLinkDbTable.task_id == task.id)
        .all()
    ]
    allowed_user_ids = [
        user_id
        for (user_id,) in db.session.query(UserProjectLinkDbTable.user_id)
        .filter(
            UserProjectLinkDbTable.project_id == target_project_id,
            UserProjectLinkDbTable.user_id.in_(current_link_user_ids),
        )
        .all()
    ]

    UserTaskLinkDbTable.query.filter(
        UserTaskLinkDbTable.task_id == task.id
    ).update({"project_id": target_project_id})

    if current_link_user_ids:
        UserTaskLinkDbTable.query.filter(
            UserTaskLinkDbTable.task_id == task.id,
            ~UserTaskLinkDbTable.user_id.in_(allowed_user_ids),
        ).update({"active": False})

    for user_id in keep_user_ids:
        link = UserTaskLinkDbTable.query.filter_by(task_id=task.id, user_id=user_id).first()
        if link:
            link.active = True
            link.project_id = target_project_id
            link.last_change_datetime = datetime.now()
        else:
            db.session.add(
                UserTaskLinkDbTable(
                    user_id=user_id,
                    project_id=target_project_id,
                    task_id=task.id,
                    created_at=datetime.now(),
                    change_ntfc=0,
                    last_change_datetime=datetime.now(),
                )
            )

    return {"task": task, "old_project_id": old_project_id, "source_column_id": source_column_id}


def announce_moved_tasks(migrated, target_project_id, column, client_socket_id=None):
    """Вызывать после commit: обе доски и карточки задач в чатах."""
    for item in migrated:
        task = item["task"]
        # Проект, статус и состав участников в карточках задачи (task_card).
        _safe_kafka_send("update-task-card-people", {"task_id": int(task.id)})
        socketio.emit(
            "delete_task_from_project",
            {"projectId": item["old_project_id"], "taskId": task.id, "columnId": item["source_column_id"]},
            room=f"project_{item['old_project_id']}",
            skip_sid=client_socket_id,
        )
        socketio.emit(
            "add_task_in_project",
            {
                "projectId": target_project_id,
                "columnId": column.id,
                "columnName": column.name,
                "taskObj": {
                    "id": task.id,
                    "name": task.name,
                    "daysTo": (task.date_to - date.today()).days if task.date_to else None,
                    "initTaskId": task.init_task_id,
                    "changeNtfc": 0,
                    "messsageNtfc": 0,
                    "countFiles": task.count_files or 0,
                    "subscribers": [],
                    "labels": [],
                    "label": {"id": None, "name": "", "color": ""},
                },
            },
            room=f"project_{target_project_id}",
            skip_sid=client_socket_id,
        )


@api.route("/api/delete_task", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_task_api():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id).first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    column_id = task.column_id
    if task.deleted:
        # Повторный запрос (двойной тап, ретрай клиента): ничего не меняем.
        return make_response(jsonify({"status": "ok", "message": "Task already deleted"}), 200)

    try:
        # Мягкое удаление: пометка, чистка sort_array колонки и запись в
        # deletion_log. Физически строки убирает шедулер (SchedulerFlaskApp/purge.py).
        task_name_snapshot = task.name
        soft_delete_task(task, api_current_user.id)
        db.session.add(make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key="delete_task",
            change_params={"task_name": task_name_snapshot},
            registration_datetime=datetime.now(),
        ))
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "delete_task_api failed user_id=%s project_id=%s task_id=%s column_id=%s task_client_id=%s",
            getattr(api_current_user, "id", None),
            project_id,
            task_id,
            column_id,
            getattr(task, "client_id", None),
        )
        return make_response(jsonify({"status": "error", "message": "Internal error"}), 500)

    socket_payload = {"projectId": project_id, "columnId": column_id, "taskId": task_id}

    socketio.emit(
        "delete_task_from_project",
        socket_payload,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    _safe_kafka_send(
        "delete-task",
        {
            "task_id": task_id,
            "project_id": project_id,
            "timestamp": datetime.now().strftime(kafka_date_format),
        },
    )
    _safe_kafka_send(
        "knowledge-delete",
        {"source_type": "task", "source_id": task_id, "project_id": project_id},
    )

    return make_response(jsonify({"status": "ok", "message": "Request to delete task was sent"}), 200)

@api.route("/api/delete_multiple_tasks", methods=["POST"])
@jwt_required()
@api_safe_route
def delete_multiple_tasks_api():
    data = request.get_json(silent=True) or {}
    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_ids = data.get("taskIds")
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    if not isinstance(task_ids, list) or not task_ids:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    try:
        task_ids = list({int(tid) for tid in task_ids})
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_create_task",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "No access to project"}), 403)

    try:
        tasks = TaskDbTable.query.filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.id.in_(task_ids),
            TaskDbTable.deleted.is_(False),
        ).all()
        if not tasks:
            return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

        # Одно нажатие «удалить выбранные» = один батч: откат вернёт все разом.
        batch_id = new_batch_id()
        task_column_map = {}
        for task in tasks:
            task_column_map[int(task.id)] = int(task.column_id) if task.column_id is not None else None
            task_name_snapshot = task.name
            soft_delete_task(task, api_current_user.id, batch_id=batch_id)
            db.session.add(make_task_change(
                task_id=task.id,
                user_id=api_current_user.id,
                change_key="delete_task",
                change_params={"task_name": task_name_snapshot},
                registration_datetime=datetime.now(),
            ))

        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "Internal error"}), 500)

    project_room_name = f"project_{project_id}"
    for task_id in task_column_map.keys():
        current_column_id = task_column_map.get(task_id)
        socketio.emit(
            "delete_task_from_project",
            {"projectId": project_id, "columnId": current_column_id, "taskId": task_id},
            room=project_room_name,
            skip_sid=client_socket_id,
        )
        _safe_kafka_send(
            "delete-task",
            {
                "task_id": task_id,
                "project_id": project_id,
                "timestamp": datetime.now().strftime(kafka_date_format),
            },
        )
        _safe_kafka_send(
            "knowledge-delete",
            {"source_type": "task", "source_id": task_id, "project_id": project_id},
        )

    return make_response(
        jsonify({"status": "ok", "message": "Request to delete tasks was sent", "deleted": len(task_ids)}),
        200,
    )

@api.route("/api/add_link_between_tasks", methods=["POST"])
@jwt_required()
@api_safe_route
def add_link_between_tasks_api():
    data = request.get_json(silent=True) or {}

    try:
        project_id = int(data.get("projectId"))
        master_task_id = int(data.get("masterTaskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    slave_ids_raw = data.get("slaveTaskIds")
    slave_ids = []

    if slave_ids_raw is not None:
        if not isinstance(slave_ids_raw, (list, tuple)):
            return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)
        try:
            slave_ids = [int(sid) for sid in slave_ids_raw]
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)
    else:
        try:
            slave_ids = [int(data.get("slaveTaskId"))]
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    slave_ids = list(dict.fromkeys(slave_ids))

    check = check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, require_write=True)
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    master = TaskDbTable.query.filter_by(project_id=project_id, id=master_task_id).first()
    if not master:
        return make_response(jsonify({"status": "error", "message": "Master task not found"}), 404)

    created_slaves_data = []

    for slave_task_id in slave_ids:
        if master_task_id == slave_task_id:
            continue

        slave = TaskDbTable.query.filter_by(id=slave_task_id).first()
        if not slave:
            continue

        slave_task_access = UserProjectLinkDbTable.query.filter_by(
            user_id=api_current_user.id, project_id=slave.project_id
        ).first()
        if not slave_task_access:
            continue

        check_for_existing_links = TaskToTaskLinkDbTable.query.filter(
            or_(
                and_(
                    TaskToTaskLinkDbTable.master_task_id == master_task_id,
                    TaskToTaskLinkDbTable.slave_task_id == slave_task_id,
                ),
                and_(
                    TaskToTaskLinkDbTable.master_task_id == slave_task_id,
                    TaskToTaskLinkDbTable.slave_task_id == master_task_id,
                ),
            )
        ).all()
        if check_for_existing_links:
            continue

        # Иерархия: проекты могут различаться, у подзадачи один родитель, без циклов.
        if TaskToTaskLinkDbTable.query.filter_by(slave_task_id=slave_task_id).first():
            continue
        ancestor_id, seen = master_task_id, set()
        creates_cycle = False
        while ancestor_id is not None and ancestor_id not in seen:
            if ancestor_id == slave_task_id:
                creates_cycle = True
                break
            seen.add(ancestor_id)
            up = TaskToTaskLinkDbTable.query.filter_by(slave_task_id=ancestor_id).first()
            ancestor_id = up.master_task_id if up else None
        if creates_cycle:
            continue

        link = TaskToTaskLinkDbTable(
            master_task_id=master_task_id, slave_task_id=slave_task_id
        )
        db.session.add(link)
        # Привязанная подзадача того же проекта переходит в этап главной.
        if master.phase_id and slave.project_id == master.project_id:
            db.session.flush()
            assign_phase(master.project_id, [slave.id], master.phase_id)
            touch_board(master.project_id)
        change = make_task_change(
            task_id=master_task_id,
            user_id=api_current_user.id,
            change_key="add_link",
            change_params={"task_name": slave.name},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)

        slave_object = {
            "projectId": slave.project_id,
            "columnId": slave.column_id,
            "columnName": slave.column_info.name,
            "role": "slave",
            "taskObj": {
                "id": slave.id,
                "name": slave.name,
                "initTaskId": slave.init_task_id,
                "daysTo": (slave.date_to - date.today()).days if slave.date_to else None,
                "countFiles": slave.count_files,
                "date_from": slave.date_from.isoformat() if slave.date_from else None,
                "date_to": slave.date_to.isoformat() if slave.date_to else None,
                "columnSuccessStatus": slave.column_success_status,
                "columnType": slave.column_info.column_type if slave.column_info else None,
                "role": "slave",
                "labels": serialize_task_labels(slave),
                "label": legacy_label_payload(serialize_task_labels(slave)),
                "subscribers": [
                    {
                        "userId": link.user_id,
                        "userPic": link.user_info.user_pic,
                        "username": link.user_info.first_name,
                        "active": link.active,
                        "isResponsible": bool(link.is_responsible),
                    }
                    for link in slave.user_links
                ],
            },
        }

        master_object = {
            "projectId": master.project_id,
            "columnId": master.column_id,
            "columnName": master.column_info.name,
            "role": "master",
            "taskObj": {
                "id": master.id,
                "name": master.name,
                "initTaskId": master.init_task_id,
                "daysTo": (master.date_to - date.today()).days if master.date_to else None,
                "countFiles": master.count_files,
                "date_from": master.date_from.isoformat() if master.date_from else None,
                "date_to": master.date_to.isoformat() if master.date_to else None,
                "columnSuccessStatus": master.column_success_status,
                "columnType": master.column_info.column_type if master.column_info else None,
                "role": "master",
                "labels": serialize_task_labels(master),
                "label": legacy_label_payload(serialize_task_labels(master)),
                "subscribers": [
                    {
                        "userId": link.user_id,
                        "userPic": link.user_info.user_pic,
                        "username": link.user_info.first_name,
                        "active": link.active,
                        "isResponsible": bool(link.is_responsible),
                    }
                    for link in master.user_links
                ],
            },
        }

        socketio.emit(
            "link_task_to_task",
            slave_object,
            room=f"task_{master_task_id}",
            skip_sid=client_socket_id,
        )
        socketio.emit(
            "link_task_to_task",
            master_object,
            room=f"task_{slave_task_id}",
            skip_sid=client_socket_id,
        )

        created_slaves_data.append(slave_object)

    if not created_slaves_data:
        return make_response(
            jsonify({"status": "error", "message": "No links added", "code": "409.3"}),
            409,
        )

    try:
        ensure_parent_linked_tasks_block(master_task_id, api_current_user.id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    _emit_task_links_changed([master_task_id] + slave_ids)

    return make_response(
        jsonify(
            {
                "message": "Link added" if len(created_slaves_data) == 1 else "Links added",
                "status": "ok",
                "code": "200",
                "data": created_slaves_data[0] if len(created_slaves_data) == 1 else created_slaves_data,
            }
        ),
        200,
    )

@api.route("/api/update_task_priority", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_priority_api():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return make_response(jsonify({"status": "error", "message": "Invalid request format"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(
            jsonify({"status": "error", "message": "Invalid project or task IDs"}),
            400,
        )

    priority_payload = data.get("priority")
    if not isinstance(priority_payload, dict) or "value" not in priority_payload:
        return make_response(jsonify({"status": "error", "message": "Task priority is required"}), 400)
    priority_value_raw = priority_payload.get("value")
    priority_value = parse_priority(priority_value_raw)

    if priority_value not in VALID_PRIORITY_INTS:
        return make_response(
            jsonify({"status": "error", "message": "Invalid task priority value"}),
            400,
        )

    has_access = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_update_priority",
        require_write=True,
    )
    if not has_access:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    try:
        task = (
            TaskDbTable.query.filter_by(id=task_id, project_id=project_id)
            .with_for_update()
            .first()
        )
        if task is None:
            return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

        if task.priority == priority_value:
            return make_response(jsonify({"status": "ok", "message": "Priority is already set"}), 200)

        task.priority = priority_value

        priority_label = PRIORITY_LABELS_RU.get(priority_value, "Не указана")
        change = make_task_change(
            task_id=task_id,
            user_id=api_current_user.id,
            change_key="change_priority",
            change_params={"priority_name": priority_label},
            registration_datetime=datetime.now(),
        )
        db.session.add(change)
        touch_board(project_id)
        db.session.commit()

    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Failed to update task priority (task_id=%s, project_id=%s)",
            task_id,
            project_id,
        )
        return make_response(
            jsonify({"status": "error", "message": "Failed to update task priority"}),
            500,
        )

    payload = {
        "projectId": project_id,
        "taskId": task_id,
        "columnId": task.column_id,
        "priority": {"value": priority_value, "text": PRIORITY_INT_TO_TEXT.get(priority_value)},
    }

    _safe_kafka_send(
        "update-task-priority",
        {
            "task_id": task_id,
            "project_id": project_id,
            "priority": priority_value,
        },
    )

    socketio.emit(
        "update_task_priority",
        payload,
        room=f"task_{task_id}",
        skip_sid=client_socket_id,
    )
    socketio.emit(
        "update_task_priority",
        payload,
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )

    return make_response(jsonify({"message": "Важность обновлена", "status": "ok"}), 200)


TASK_COLORS = ("red", "orange", "yellow", "green", "teal", "blue", "violet", "pink")


@api.route("/api/update_task_color", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_color_api():
    """Цвет задачи (простой вид): ключ из TASK_COLORS или null — убрать цвет."""
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return make_response(jsonify({"status": "error", "message": "Invalid request format"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Invalid project or task IDs"}), 400)

    color = data.get("color")
    if color in ("", "null"):
        color = None
    if color is not None and color not in TASK_COLORS:
        return make_response(jsonify({"status": "error", "message": "Invalid task color"}), 400)

    has_access = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, require_write=True,
    )
    if not has_access:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    try:
        task = (
            TaskDbTable.query.filter_by(id=task_id, project_id=project_id)
            .with_for_update()
            .first()
        )
        if task is None:
            return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)
        if task.color == color:
            return make_response(jsonify({"status": "ok", "message": "Color is already set"}), 200)
        task.color = color
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Failed to update task color (task_id=%s, project_id=%s)", task_id, project_id
        )
        return make_response(jsonify({"status": "error", "message": "Failed to update task color"}), 500)

    payload = {
        "projectId": project_id,
        "taskId": task_id,
        "columnId": task.column_id,
        "color": color,
    }
    socketio.emit("update_task_color", payload, room=f"task_{task_id}", skip_sid=client_socket_id)
    socketio.emit("update_task_color", payload, room=f"project_{project_id}", skip_sid=client_socket_id)

    return make_response(jsonify({"status": "ok"}), 200)


NOTIFY_BEFORE_OPTIONS = (0, 5, 15, 30, 60, 120, 1440)
NOTIFY_FIRE_GRACE = timedelta(minutes=1)


@api.route("/api/update_task_recurrence", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_recurrence_api():
    """Включает, меняет или выключает повтор задачи (recurrence = null)."""
    data = request.get_json(silent=True) or {}
    try:
        task_id = int(data.get("taskId"))
        project_id = int(data.get("projectId"))
        rule = normalize_rule(data.get("recurrence"))
    except ValueError as exc:
        return make_response(jsonify({"status": "error", "message": str(exc)}), 400)
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    client_socket_id = data.get("clientSocketId")

    check = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, permission="p_update_dates",
        require_write=True,
    )
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    task = TaskDbTable.query.filter_by(id=task_id, project_id=project_id, deleted=False).first()
    if not task:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

    try:
        task.recurrence = rule
        if rule is not None and task.recurrence_series_id is None:
            task.recurrence_series_id = task.id
        series_id = task.recurrence_series_id
        # Новое правило начинает отсчёт заново: прежняя копия к нему не относится.
        if rule is None or task.recurrence_next_task_id != -1:
            task.recurrence_next_task_id = None
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    socketio.emit(
        "update_task_recurrence",
        {"projectId": project_id, "taskId": task_id, "recurrence": rule, "recurrenceSeriesId": series_id},
        room=f"project_{project_id}",
        skip_sid=client_socket_id,
    )
    return make_response(jsonify({"status": "ok", "recurrence": rule, "recurrenceSeriesId": series_id}), 200)


@api.route("/api/add_task_dependency", methods=["POST"])
@jwt_required()
@api_safe_route
def add_task_dependency_api():
    """taskId ждёт blockerTaskId: связь «blocker блокирует task». Блокирующая может быть из другого проекта."""
    from db_config.config import TaskDependencyDbTable

    data = request.get_json(silent=True) or {}
    try:
        task_id = int(data.get("taskId"))
        blocker_id = int(data.get("blockerTaskId"))
        project_id = int(data.get("projectId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, require_write=True)
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    if task_id == blocker_id:
        return make_response(jsonify({"status": "error", "message": "Task cannot block itself"}), 400)
    # Блокирующая задача может быть из другого проекта, если пользователь в нём участник.
    tasks = {
        task.id: task
        for task in TaskDbTable.query.filter(
            TaskDbTable.id.in_([task_id, blocker_id]), TaskDbTable.deleted.is_(False),
        )
    }
    if len(tasks) != 2 or tasks[task_id].project_id != project_id:
        return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)
    if tasks[blocker_id].project_id not in user_projects(api_current_user):
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    if TaskDependencyDbTable.query.filter_by(blocker_task_id=blocker_id, blocked_task_id=task_id).first():
        return make_response(jsonify({"status": "ok", "dependencies": load_dependencies(task_id)}), 200)

    edges = [
        (row.blocker_task_id, row.blocked_task_id)
        for row in TaskDependencyDbTable.query.with_entities(
            TaskDependencyDbTable.blocker_task_id, TaskDependencyDbTable.blocked_task_id
        )
    ]
    if creates_cycle(edges, blocker_id, task_id):
        return make_response(jsonify({"status": "error", "message": "Dependency cycle"}), 409)

    try:
        db.session.add(TaskDependencyDbTable(
            blocker_task_id=blocker_id, blocked_task_id=task_id, created_by=api_current_user.id,
        ))
        db.session.add(make_task_change(
            task_id=task_id, user_id=api_current_user.id, change_key="add_dependency",
            change_params={"task_name": tasks[blocker_id].name}, registration_datetime=datetime.now(),
        ))
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return make_response(jsonify({"status": "error", "message": "DB error"}), 500)

    _emit_dependencies_changed(project_id, [task_id, blocker_id], data.get("clientSocketId"))
    if tasks[blocker_id].project_id != project_id:
        _emit_dependencies_changed(tasks[blocker_id].project_id, [task_id, blocker_id], data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok", "dependencies": load_dependencies(task_id)}), 200)


@api.route("/api/remove_task_dependency", methods=["POST"])
@jwt_required()
@api_safe_route
def remove_task_dependency_api():
    from db_config.config import TaskDependencyDbTable

    data = request.get_json(silent=True) or {}
    try:
        task_id = int(data.get("taskId"))
        blocker_id = int(data.get("blockerTaskId"))
        project_id = int(data.get("projectId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Incorrect request"}), 400)

    check = check_user_access_to_project(user_id=api_current_user.id, project_id=project_id, require_write=True)
    if not check:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    row = TaskDependencyDbTable.query.filter_by(blocker_task_id=blocker_id, blocked_task_id=task_id).first()
    if row is not None:
        try:
            db.session.delete(row)
            touch_board(project_id)
            db.session.commit()
        except Exception:
            db.session.rollback()
            return make_response(jsonify({"status": "error", "message": "DB error"}), 500)
        _emit_dependencies_changed(project_id, [task_id, blocker_id], data.get("clientSocketId"))
    return make_response(jsonify({"status": "ok", "dependencies": load_dependencies(task_id)}), 200)


def _emit_dependencies_changed(project_id, task_ids, skip_sid=None):
    """Обе задачи пары перечитывают свои зависимости."""
    socketio.emit(
        "update_task_dependencies",
        {"projectId": project_id, "taskIds": list(task_ids)},
        room=f"project_{project_id}",
        skip_sid=skip_sid,
    )


def _notify_sent_marker(date_to, due_time, minutes):
    """notify_sent_at для новой/изменённой задачи: если момент напоминания уже прошёл — ставим «отправлено»,
    чтобы шедулер не прислал пуш задним числом."""
    if date_to is None or minutes is None:
        return None
    due_at = datetime.combine(date_to, due_time or dt_time(12, 0))
    if due_at - timedelta(minutes=minutes) <= datetime.now() - NOTIFY_FIRE_GRACE:
        return datetime.now()
    return None


@api.route("/api/update_task_notify", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_notify_api():
    """Напоминание о сроке: minutes — за сколько минут до срока (0 — в момент срока), null — выключить."""
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return make_response(jsonify({"status": "error", "message": "Invalid request format"}), 400)

    client_socket_id = data.pop("clientSocketId", None)

    try:
        project_id = int(data.get("projectId"))
        task_id = int(data.get("taskId"))
    except Exception:
        return make_response(jsonify({"status": "error", "message": "Invalid project or task IDs"}), 400)

    minutes = data.get("minutes")
    if minutes in ("", "null"):
        minutes = None
    if minutes is not None:
        try:
            minutes = int(minutes)
        except Exception:
            return make_response(jsonify({"status": "error", "message": "Invalid minutes"}), 400)
        if minutes not in NOTIFY_BEFORE_OPTIONS:
            return make_response(jsonify({"status": "error", "message": "Invalid minutes"}), 400)

    has_access = check_user_access_to_project(
        user_id=api_current_user.id, project_id=project_id, require_write=True,
    )
    if not has_access:
        return make_response(jsonify({"status": "error", "message": "Access denied"}), 403)

    try:
        task = (
            TaskDbTable.query.filter_by(id=task_id, project_id=project_id)
            .with_for_update()
            .first()
        )
        if task is None:
            return make_response(jsonify({"status": "error", "message": "Task not found"}), 404)

        task.notify_before_minutes = minutes
        task.notify_sent_at = None
        # Момент напоминания уже прошёл — не шлём пуш задним числом.
        if minutes is not None and task.date_to is not None:
            due_at = datetime.combine(task.date_to, task.due_time or dt_time(12, 0))
            if due_at - timedelta(minutes=minutes) <= datetime.now() - NOTIFY_FIRE_GRACE:
                task.notify_sent_at = datetime.now()
        touch_board(project_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Failed to update task notify (task_id=%s, project_id=%s)", task_id, project_id
        )
        return make_response(jsonify({"status": "error", "message": "Failed to update task notify"}), 500)

    payload = {"projectId": project_id, "taskId": task_id, "columnId": task.column_id, "notifyBefore": minutes}
    socketio.emit("update_task_notify", payload, room=f"task_{task_id}", skip_sid=client_socket_id)
    socketio.emit("update_task_notify", payload, room=f"project_{project_id}", skip_sid=client_socket_id)

    return make_response(jsonify({"status": "ok"}), 200)

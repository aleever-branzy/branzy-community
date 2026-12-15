"""Откат мягких удалений по deletion_log.

Главный сценарий — «верни всё, что удалил пользователь X за период»: см.
restore_user_deletions и CLI restore_deleted.py. Откат идёт батчами (одно
действие пользователя — один batch_id), от родителей к детям:
проект → колонка → задача → запись → чат → сообщение.

Что откат НЕ возвращает намеренно: публичные ссылки на задачи
(токен стёрт при удалении, чтобы ссылка ушедшего сотрудника не ожила сама) и
письма участникам звонка (только с notify=True).

Что шедулер уже стёр физически, из журнала удалено вместе с данными — такое
откатить нельзя и найти в журнале тоже нельзя.
"""
from datetime import datetime, timedelta

from sqlalchemy import func

from db_config.config import (
    ChatDbTable,
    ColumnDbTable,
    DeletionLogDbTable,
    MessagesDbTable,
    ProjectDbTable,
    ProjectPhaseDbTable,
    TaskDbTable,
    UserChatLinkDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from services.soft_delete import (
    RESTORE_ORDER,
    STATUS_DELETED,
    STATUS_RESTORED,
    _sort_array_ids,
    load_row_values,
)
from support_functions import _safe_kafka_send, modify_list, touch_board

IN_CHUNK = 5000


class _Ctx:
    def __init__(self, restored_by, notify):
        self.restored_by = restored_by
        self.notify = notify
        # Действия наружу (Kafka, Google, письма) выполняются только после
        # commit и никогда — в dry-run.
        self.post_commit = []


def _chunks(values, size=IN_CHUNK):
    values = list(values)
    for start in range(0, len(values), size):
        yield values[start:start + size]


# --------------------------------------------------------------------------
# Обработчики по типам. Возвращают (ok, reason). ok=True с reason="already" —
# сущность уже была жива (например, восстановлена вручную): запись журнала
# всё равно закрывается.
# --------------------------------------------------------------------------

def _restore_project(row, ctx):
    project = ProjectDbTable.query.filter_by(id=row.entity_id).first()
    if project is None:
        return False, "not_found"
    if not project.deleted:
        return True, "already"

    project.deleted = False
    project.deleted_date = None
    meta = row.meta or {}

    existing_user_ids = {
        int(r[0])
        for r in db.session.query(UserProjectLinkDbTable.user_id).filter_by(project_id=project.id)
    }
    for data in meta.get("links", []):
        if data.get("user_id") is None or int(data["user_id"]) in existing_user_ids:
            continue
        db.session.add(UserProjectLinkDbTable(**load_row_values(UserProjectLinkDbTable, data)))

    for chunk in _chunks(meta.get("activeTaskLinkIds", [])):
        UserTaskLinkDbTable.query.filter(UserTaskLinkDbTable.id.in_(chunk)).update(
            {"active": True}, synchronize_session=False
        )
    return True, None


def _restore_column(row, ctx):
    column = ColumnDbTable.query.filter_by(id=row.entity_id).first()
    if column is None:
        return False, "not_found"
    project = ProjectDbTable.query.filter_by(id=column.project_id).first()
    if project is None or project.deleted:
        return False, "project_deleted"
    if not column.is_deleted:
        return True, "already"
    column.is_deleted = False
    touch_board(column.project_id)
    return True, None


def _restore_phase(row, ctx):
    phase = ProjectPhaseDbTable.query.filter_by(id=row.entity_id).first()
    if phase is None:
        return False, "not_found"
    project = ProjectDbTable.query.filter_by(id=phase.project_id).first()
    if project is None or project.deleted:
        return False, "project_deleted"
    if not phase.deleted:
        return True, "already"
    phase.deleted = False
    # Задачу, которую успели положить в другой этап или унести из проекта, не трогаем.
    for chunk in _chunks((row.meta or {}).get("taskIds", [])):
        TaskDbTable.query.filter(
            TaskDbTable.id.in_(chunk),
            TaskDbTable.project_id == phase.project_id,
            TaskDbTable.phase_id.is_(None),
        ).update({"phase_id": phase.id}, synchronize_session=False)
    touch_board(phase.project_id)
    return True, None


def _fallback_column(project_id):
    columns = (
        ColumnDbTable.query.filter_by(project_id=project_id, is_deleted=False)
        .order_by(ColumnDbTable.order_id.asc(), ColumnDbTable.id.asc())
        .all()
    )
    for column in columns:
        if str(column.column_type or "").strip().lower() not in ("finish", "finished", "decline"):
            return column
    return columns[0] if columns else None


def _restore_task(row, ctx):
    from routes.api.chat_helpers import get_task_client_chat, sync_client_chat_members

    task = TaskDbTable.query.filter_by(id=row.entity_id).first()
    if task is None:
        return False, "not_found"
    if not task.deleted:
        return True, "already"
    project = ProjectDbTable.query.filter_by(id=task.project_id).first()
    if project is None or project.deleted:
        return False, "project_deleted"

    meta = row.meta or {}
    column = None
    if meta.get("columnId"):
        column = ColumnDbTable.query.filter_by(
            id=meta["columnId"], project_id=task.project_id
        ).first()
    if column is None or column.is_deleted:
        column = _fallback_column(task.project_id)
        if column is None:
            return False, "no_column"
        task.column_id = column.id

    task.deleted = False
    ids = _sort_array_ids(column.sort_array)
    if int(task.id) not in ids:
        position = min(int(meta.get("index", 0)), len(ids))
        column.sort_array = modify_list(column.sort_array, task.id, action="add", position=position)

    client_chat = get_task_client_chat(int(task.id))
    if client_chat is not None:
        sync_client_chat_members(int(client_chat.id), commit=False)

    task_id, project_id = int(task.id), int(task.project_id)
    touch_board(project_id)

    def after_commit():
        # Не add-task: тот слушает аналитика, повторное «создание» задало бы им дубли. restore-task
        # читает только индексатор OpenSearch.
        _safe_kafka_send("restore-task", {"task_id": task_id, "project_id": project_id})
        _safe_kafka_send(
            "knowledge-upsert",
            {"source_type": "task", "source_id": task_id, "project_id": project_id},
        )

    ctx.post_commit.append(after_commit)
    return True, None




def _restore_chat(row, ctx):
    chat = ChatDbTable.query.filter_by(id=row.entity_id).first()
    if chat is None:
        return False, "not_found"
    if not chat.deleted:
        return True, "already"
    if chat.chat_kind == "direct":
        duplicate = ChatDbTable.query.filter(
            ChatDbTable.id != chat.id,
            ChatDbTable.chat_kind == "direct",
            ChatDbTable.deleted.is_(False),
            ChatDbTable.direct_user_low_id == chat.direct_user_low_id,
            ChatDbTable.direct_user_high_id == chat.direct_user_high_id,
        ).first()
        if duplicate is not None:
            return False, "direct_chat_exists"
    if row.root_type == "record":
        return False, "unsupported_root"
    root_model = {
        "task": TaskDbTable, "project": ProjectDbTable,
    }.get(row.root_type)
    if root_model is not None:
        root = root_model.query.filter_by(id=row.root_id).first()
        if root is None or root.deleted:
            return False, "root_deleted"
    chat.deleted = False
    return True, None


def _restore_message(row, ctx):
    from routes.api.message_routes import _publish_message_to_notifier, _write_link_unread

    message = MessagesDbTable.query.filter_by(id=row.entity_id).first()
    if message is None:
        return False, "not_found"
    if not message.deleted:
        return True, "already"
    chat = ChatDbTable.query.filter_by(id=message.chat_id).first()
    if chat is None or chat.deleted:
        return False, "chat_deleted"

    message.deleted = False
    db.session.flush()

    latest = (
        MessagesDbTable.query.filter_by(chat_id=chat.id, deleted=False)
        .order_by(MessagesDbTable.id.desc())
        .first()
    )
    if latest is not None:
        chat.last_message_id = latest.id
        chat.last_message_datetime = latest.registration_datetime

    # Непрочитанное пересчитываем только у тех, кто ещё не дочитал до этого id.
    for link in UserChatLinkDbTable.query.filter(
        UserChatLinkDbTable.chat_id == chat.id,
        UserChatLinkDbTable.user_id != message.user_id,
    ):
        if int(getattr(link, "last_read_message_id", 0) or 0) < int(message.id):
            _write_link_unread(link, recompute=True)

    # event_type="edit" без notify_on_success: индексатор сообщений возвращает
    # документ, а нотификатор пуш не шлёт.
    def after_commit():
        _publish_message_to_notifier(
            msg_item=message,
            chat_item=chat,
            project_id=chat.project_id or 0,
            user_name="",
            event_type="edit",
            notify_on_success=False,
        )

    ctx.post_commit.append(after_commit)
    return True, None


_HANDLERS = {
    "project": _restore_project,
    "column": _restore_column,
    "phase": _restore_phase,
    "task": _restore_task,
    "chat": _restore_chat,
    "message": _restore_message,
}


# --------------------------------------------------------------------------
# Публичный API
# --------------------------------------------------------------------------

def find_batches(user_id, date_from, date_to, entity_types=None):
    """batch_id действий пользователя за период. date_to включительно: если
    передана дата без времени, берётся весь этот день."""
    if not isinstance(date_from, datetime):
        date_from = datetime.combine(date_from, datetime.min.time())
    if not isinstance(date_to, datetime):
        date_to = datetime.combine(date_to, datetime.min.time()) + timedelta(days=1)

    query = (
        db.session.query(DeletionLogDbTable.batch_id, func.min(DeletionLogDbTable.deleted_at))
        .filter(
            DeletionLogDbTable.deleted_by == int(user_id),
            DeletionLogDbTable.status == STATUS_DELETED,
            DeletionLogDbTable.cause == "direct",
            DeletionLogDbTable.deleted_at >= date_from,
            DeletionLogDbTable.deleted_at < date_to,
        )
    )
    if entity_types:
        query = query.filter(DeletionLogDbTable.entity_type.in_(list(entity_types)))
    rows = query.group_by(DeletionLogDbTable.batch_id).order_by(
        func.min(DeletionLogDbTable.deleted_at)
    ).all()
    return [r[0] for r in rows]


def restore_batch(batch_id, restored_by=None, *, dry_run=False, notify=False):
    """Откатывает один батч в одной транзакции. dry_run выполняет всё так же,
    но в конце откатывает транзакцию и ничего не отправляет наружу."""
    order = {name: index for index, name in enumerate(RESTORE_ORDER)}
    rows = sorted(
        DeletionLogDbTable.query.filter_by(batch_id=batch_id, status=STATUS_DELETED).all(),
        key=lambda r: (order.get(r.entity_type, 99), r.id),
    )
    report = {"batchId": str(batch_id), "entries": [], "error": None}
    if not rows:
        return report

    ctx = _Ctx(restored_by, notify)
    now = datetime.utcnow()
    try:
        for row in rows:
            handler = _HANDLERS.get(row.entity_type)
            if handler is None:
                ok, reason = False, "unsupported_type"
            else:
                ok, reason = handler(row, ctx)
                db.session.flush()
            if ok:
                row.status = STATUS_RESTORED
                row.restored_at = now
                row.restored_by = restored_by
            report["entries"].append({
                "entityType": row.entity_type,
                "entityId": row.entity_id,
                "status": "restored" if ok else "skipped",
                "reason": reason,
            })
        if dry_run:
            db.session.rollback()
            return report
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        report["error"] = f"{type(exc).__name__}: {exc}"
        report["entries"] = []
        return report

    for action in ctx.post_commit:
        try:
            action()
        except Exception:
            pass
    return report


def restore_user_deletions(
    user_id, date_from, date_to, *, entity_types=None, restored_by=None,
    dry_run=False, notify=False,
):
    batches = find_batches(user_id, date_from, date_to, entity_types)
    reports = [
        restore_batch(batch_id, restored_by, dry_run=dry_run, notify=notify)
        for batch_id in batches
    ]
    entries = [entry for report in reports for entry in report["entries"]]
    return {
        "batches": len(batches),
        "restored": sum(1 for e in entries if e["status"] == "restored"),
        "skipped": sum(1 for e in entries if e["status"] == "skipped"),
        "failed_batches": [r["batchId"] for r in reports if r["error"]],
        "reports": reports,
    }

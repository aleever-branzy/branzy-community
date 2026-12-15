"""Единое мягкое удаление чатов, задач, сообщений, заметок, встреч, колонок и проектов.

Что делает удаление: ставит флаг deleted на сущности и пишет строку в
deletion_log (кто, когда, какой цепочкой, что нужно для отката). Ничего не
стирает: ни строки дочерних таблиц, ни файлы на диске — физическую чистку
делает шедулер (SchedulerFlaskApp/purge.py) по истечении PURGE_AFTER_DAYS дней,
а откат — services/deletion_restore.py.

Функции здесь не делают commit (как services/account_deletion.py): вызывающий
эндпоинт сам решает, что входит в транзакцию, и после commit шлёт сокеты и
Kafka-события.
"""
import os
from datetime import date, datetime
from uuid import uuid4

from sqlalchemy import insert, or_, select, update

from db_config.config import (
    ChatDbTable,
    ChatTaskLinkDbTable,
    ColumnDbTable,
    DeletionLogDbTable,
    ProjectDbTable,
    TaskDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from support_functions import _safe_kafka_send, modify_list

# Порядок «родители раньше детей» — по нему идёт откат.
RESTORE_ORDER = ("project", "column", "phase", "task", "record", "chat", "message")

STATUS_DELETED = "deleted"
STATUS_RESTORED = "restored"

CAUSE_DIRECT = "direct"
CAUSE_CASCADE = "cascade"


DEFAULT_PURGE_AFTER_DAYS = 90


def purge_after_days():
    """Через сколько дней шедулер физически чистит удалённое; 0 — не чистит
    никогда. Не задана — 90. Тот же ключ читает SchedulerFlaskApp/purge.py
    (свой env-файл, значения держать одинаковыми)."""
    raw = (os.environ.get("PURGE_AFTER_DAYS") or "").strip()
    if not raw:
        return DEFAULT_PURGE_AFTER_DAYS
    try:
        return max(0, int(raw))
    except ValueError:
        return 0


def new_batch_id():
    return uuid4()


def log_deletion(
    entity_type,
    entity_id,
    *,
    user_id,
    batch_id,
    project_id=None,
    cause=CAUSE_DIRECT,
    root_type=None,
    root_id=None,
    meta=None,
    when=None,
):
    row = DeletionLogDbTable(
        batch_id=batch_id,
        entity_type=entity_type,
        entity_id=int(entity_id),
        project_id=int(project_id) if project_id else None,
        deleted_by=int(user_id) if user_id else None,
        deleted_at=when or datetime.utcnow(),
        cause=cause,
        root_type=root_type,
        root_id=int(root_id) if root_id else None,
        meta=meta or None,
        status=STATUS_DELETED,
    )
    db.session.add(row)
    return row


def dump_row(obj):
    """Строка модели → JSON-совместимый словарь (для журнала удалений)."""
    data = {}
    for column in obj.__table__.columns:
        value = getattr(obj, column.key)
        if isinstance(value, (datetime, date)):
            value = value.isoformat()
        data[column.key] = value
    return data


def load_row_values(model, data):
    """Обратное к dump_row: значения колонок из JSON, без первичного ключа."""
    values = {}
    for column in model.__table__.columns:
        if column.primary_key or column.key not in data:
            continue
        value = data[column.key]
        if isinstance(value, str) and value:
            type_name = type(column.type).__name__
            if type_name == "DateTime":
                value = datetime.fromisoformat(value)
            elif type_name == "Date":
                value = date.fromisoformat(value)
        values[column.key] = value
    return values


def _sort_array_ids(sort_array):
    ids = []
    for item in str(sort_array or "").split():
        try:
            ids.append(int(item))
        except ValueError:
            continue
    return ids


def soft_delete_message(message, user_id, *, batch_id=None, project_id=None, when=None):
    """Помечает сообщение удалённым. Идемпотентно: повторный вызов ничего не пишет.

    Вложения, ответы (answer_id/thread_id) и ссылки событий не трогаем — всё это
    нужно, чтобы откат вернул сообщение таким, каким оно было. Указатели
    last_message_* пересчитывает вызывающий код (см. delete_message_api).
    """
    if message.deleted:
        return False
    message.deleted = True
    log_deletion(
        "message",
        message.id,
        user_id=user_id,
        batch_id=batch_id or new_batch_id(),
        project_id=project_id,
        meta={"chatId": message.chat_id},
        when=when,
    )
    return True


def soft_delete_chat(chat, user_id, *, batch_id=None, when=None):
    """Hide a standalone direct/group chat until Scheduler purges it."""
    if chat.deleted:
        return False
    if chat.chat_kind not in ("direct", "group") or chat.channel_type != "internal":
        return False
    chat.deleted = True
    log_deletion(
        "chat", chat.id, user_id=user_id,
        batch_id=batch_id or new_batch_id(), project_id=chat.project_id,
        when=when,
    )
    return True


def soft_delete_task(
    task,
    user_id,
    *,
    batch_id=None,
    cause=CAUSE_DIRECT,
    root_type=None,
    root_id=None,
    when=None,
):
    """Помечает задачу и её внутренний чат удалёнными.

    Из column.sort_array id убирается (иначе доска считает длину колонки и
    страницы по нему), а прежняя позиция пишется в журнал для отката.
    Client-чат задачи не трогаем: он живёт независимо и может быть общим с
    другими задачами — пересчитываем только его участников.
    Публичная ссылка гасится безвозвратно: откат её не оживляет.
    """
    from routes.api.chat_helpers import (
        LINK_TYPE_TASK_INTERNAL,
        get_task_client_chat,
        sync_client_chat_members,
    )

    if task.deleted:
        return False

    batch_id = batch_id or new_batch_id()
    when = when or datetime.utcnow()
    task_id = int(task.id)
    meta = {"columnId": task.column_id}

    if task.column_id:
        column = ColumnDbTable.query.filter_by(id=task.column_id).first()
        if column is not None:
            ids = _sort_array_ids(column.sort_array)
            if task_id in ids:
                meta["index"] = ids.index(task_id)
            column.sort_array = modify_list(column.sort_array, task_id, action="remove")

    client_chat = get_task_client_chat(task_id)

    task.deleted = True
    task.public_name = None
    log_deletion(
        "task",
        task_id,
        user_id=user_id,
        batch_id=batch_id,
        project_id=task.project_id,
        cause=cause,
        root_type=root_type,
        root_id=root_id,
        meta=meta,
        when=when,
    )

    internal_chat_ids = [
        int(row[0])
        for row in db.session.query(ChatTaskLinkDbTable.chat_id)
        .filter(
            ChatTaskLinkDbTable.task_id == task_id,
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
        )
        .all()
    ]
    for chat_id in internal_chat_ids:
        ChatDbTable.query.filter_by(id=chat_id).update({"deleted": True})
        log_deletion(
            "chat",
            chat_id,
            user_id=user_id,
            batch_id=batch_id,
            project_id=task.project_id,
            cause=CAUSE_CASCADE,
            root_type="task",
            root_id=task_id,
            when=when,
        )

    if client_chat is not None:
        # Задача перестаёт считаться источником доступа к client-чату.
        sync_client_chat_members(int(client_chat.id), commit=False)
    return True


def soft_delete_column(column, user_id, *, batch_id=None, when=None):
    """Помечает пустую колонку удалённой (is_deleted). Колонку с задачами
    эндпоинт не пропускает, поэтому каскада по задачам нет."""
    if column.is_deleted:
        return False
    column.is_deleted = True
    log_deletion(
        "column",
        column.id,
        user_id=user_id,
        batch_id=batch_id or new_batch_id(),
        project_id=column.project_id,
        when=when,
    )
    return True




def soft_delete_phase(phase, user_id, *, batch_id=None, when=None):
    """Помечает этап удалённым и вынимает из него задачи. Сами задачи остаются;
    их id пишутся в журнал, чтобы откат вернул их в этап."""
    if phase.deleted:
        return False
    task_ids = [
        int(row[0])
        for row in db.session.query(TaskDbTable.id).filter(TaskDbTable.phase_id == phase.id)
    ]
    TaskDbTable.query.filter(TaskDbTable.phase_id == phase.id).update(
        {"phase_id": None}, synchronize_session="fetch"
    )
    phase.deleted = True
    log_deletion(
        "phase",
        phase.id,
        user_id=user_id,
        batch_id=batch_id or new_batch_id(),
        project_id=phase.project_id,
        meta={"taskIds": task_ids},
        when=when,
    )
    return True


LOG_INSERT_CHUNK = 5000


def _bulk_log(rows):
    """Пачкой пишет строки журнала (у проекта их тысячи)."""
    for start in range(0, len(rows), LOG_INSERT_CHUNK):
        db.session.execute(insert(DeletionLogDbTable), rows[start:start + LOG_INSERT_CHUNK])


def soft_delete_project(project, user_id, *, batch_id=None, when=None):
    """Помечает проект удалённым и каскадом — его колонки, задачи, чаты.

    Каскад нужен, чтобы каждая сущность скрывалась своим собственным флагом, а
    места чтения не проверяли состояние родителя. Помечаем массовыми UPDATE, а
    не по одной задаче: sort_array колонок при этом не трогаем (проект скрыт
    целиком, порядок нужен неизменным для отката).

    Уже удалённое раньше (задача, которую удалил кто-то отдельно) не попадает
    ни в пометку, ни в журнал этого батча — откат проекта его не воскресит.
    Сообщения отдельно не помечаются: их скрывает удалённый чат.

    Возвращает None, если проект уже был удалён, иначе словарь с id
    затронутых задач и заметок (см. publish_project_deletion_events).

    deleted_date остаётся заполненным для совместимости; источником времени
    для шедулера служит deletion_log.deleted_at.
    """
    if project.deleted:
        return None
    when = when or datetime.utcnow()
    batch_id = batch_id or new_batch_id()
    project_id = int(project.id)

    # Эндпоинт удаления проекта после этого стирает участников и гасит
    # подписки на задачи — без снимка откат вернул бы проект без людей.
    # Снимок берём до этих действий.
    links = UserProjectLinkDbTable.query.filter_by(project_id=project_id).all()
    active_task_link_ids = [
        int(row[0])
        for row in db.session.query(UserTaskLinkDbTable.id).filter(
            UserTaskLinkDbTable.project_id == project_id,
            UserTaskLinkDbTable.active.is_(True),
        )
    ]
    meta = {
        "links": [dump_row(link) for link in links],
        "activeTaskLinkIds": active_task_link_ids,
    }

    project.deleted = True
    project.deleted_date = when
    log_deletion(
        "project", project_id, user_id=user_id, batch_id=batch_id,
        project_id=project_id, meta=meta, when=when,
    )

    def cascade_row(entity_type, entity_id, row_meta=None):
        return {
            "batch_id": batch_id, "entity_type": entity_type, "entity_id": int(entity_id),
            "project_id": project_id, "deleted_by": int(user_id) if user_id else None,
            "deleted_at": when, "cause": CAUSE_CASCADE, "root_type": "project",
            "root_id": project_id, "meta": row_meta, "status": STATUS_DELETED,
        }

    no_sync = {"synchronize_session": False}
    log_rows = []

    column_ids = [
        int(r[0]) for r in db.session.execute(
            update(ColumnDbTable)
            .where(
                ColumnDbTable.project_id == project_id,
                or_(ColumnDbTable.is_deleted.is_(False), ColumnDbTable.is_deleted.is_(None)),
            )
            .values(is_deleted=True)
            .returning(ColumnDbTable.id)
            .execution_options(**no_sync)
        )
    ]
    log_rows += [cascade_row("column", cid) for cid in column_ids]

    task_rows = db.session.execute(
        update(TaskDbTable)
        .where(TaskDbTable.project_id == project_id, TaskDbTable.deleted.is_(False))
        .values(deleted=True, public_name=None)
        .returning(TaskDbTable.id, TaskDbTable.column_id)
        .execution_options(**no_sync)
    ).all()
    task_ids = [int(r[0]) for r in task_rows]
    # column_id нужен откату: без него задача уехала бы в запасную колонку.
    log_rows += [cascade_row("task", r[0], {"columnId": r[1]}) for r in task_rows]

    internal_chats = (
        select(ChatTaskLinkDbTable.chat_id)
        .join(TaskDbTable, TaskDbTable.id == ChatTaskLinkDbTable.task_id)
        .where(
            TaskDbTable.project_id == project_id,
            ChatTaskLinkDbTable.link_type == "task_internal",
        )
    )
    chat_ids = [
        int(r[0]) for r in db.session.execute(
            update(ChatDbTable)
            .where(
                or_(ChatDbTable.project_id == project_id, ChatDbTable.id.in_(internal_chats)),
                ChatDbTable.deleted.is_(False),
            )
            .values(deleted=True)
            .returning(ChatDbTable.id)
            .execution_options(**no_sync)
        )
    ]
    log_rows += [cascade_row("chat", cid) for cid in chat_ids]

    _bulk_log(log_rows)
    return {"task_ids": task_ids}


def publish_project_deletion_events(project_id, cascade):
    """Убирает каскадно удалённые задачи из поисковых индексов.
    Вызывать после commit. По событию на сущность — как при обычном удалении."""
    if not cascade:
        return
    for task_id in cascade["task_ids"]:
        _safe_kafka_send("delete-task", {"task_id": task_id, "project_id": int(project_id)})
        _safe_kafka_send(
            "knowledge-delete",
            {"source_type": "task", "source_id": task_id, "project_id": int(project_id)},
        )

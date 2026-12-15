"""Создание и откат задач партии импорта. Вызывать внутри app_context BaseFlaskApp."""

from datetime import date, datetime

from sqlalchemy import func

from db_config.config import (
    ColumnDbTable,
    ImportBatchDbTable,
    ImportItemDbTable,
    ProjectDbTable,
    TaskDbTable,
    TaskLabelLinkDbTable,
    TaskToTaskLinkDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from routes.logger import log
from services.import_batches import STATUS_DONE, STATUS_ROLLED_BACK, mark_failed
from services.import_parser import description_html, key_of, order_parents_first
from services.soft_delete import (
    new_batch_id,
    publish_project_deletion_events,
    soft_delete_column,
    soft_delete_project,
    soft_delete_task,
)
from services.task_change_i18n import make_task_change
from services.task_documents import ensure_main_document
from support_functions import _safe_kafka_send, touch_board

CHUNK_SIZE = 50

NOTE_LABELS = {
    "ru": {"assignee": "Исполнитель в источнике", "collaborators": "Участники в источнике"},
    "en": {"assignee": "Assignee in source", "collaborators": "Collaborators in source"},
}


def _existing_items(batch, rows):
    """source_id → (task_id, column_id) задач, уже импортированных в этот проект."""
    found = {}
    ids = [row.source_id for row in rows]
    for start in range(0, len(ids), 500):
        query = (
            db.session.query(ImportItemDbTable.source_id, TaskDbTable.id, TaskDbTable.column_id)
            .join(TaskDbTable, TaskDbTable.id == ImportItemDbTable.task_id)
            .filter(
                TaskDbTable.project_id == batch.project_id,
                TaskDbTable.deleted.is_(False),
                ImportItemDbTable.source_system == batch.source,
                ImportItemDbTable.source_id.in_(ids[start:start + 500]),
            )
        )
        for source_id, task_id, column_id in query:
            found[source_id] = (int(task_id), column_id)
    return found


def _create_task(batch, plan, parsed, row, column_id):
    from routes.api.chat_helpers import ensure_task_chat

    now = datetime.now()
    task = TaskDbTable(
        name=row.name,
        project_id=batch.project_id,
        column_id=column_id,
        registration_datetime=now,
        date_of_last_shift=date.today(),
        date_from=row.start_date or row.due_date,
        date_to=row.due_date,
        priority=row.priority,
        description_ver=0,
        count_files=0,
    )
    db.session.add(task)
    db.session.flush()

    people = plan["people"]
    assignee_id = people.get(row.assignee)
    member_ids = [assignee_id] + [people.get(key) for key in row.collaborators]
    member_ids = [i for i in dict.fromkeys(member_ids) if i] or [batch.user_id]
    for user_id in member_ids:
        db.session.add(UserTaskLinkDbTable(
            user_id=user_id,
            project_id=batch.project_id,
            task_id=task.id,
            created_at=now,
            last_visit=now if user_id == batch.user_id else None,
            is_responsible=user_id == assignee_id,
        ))

    for label_id in dict.fromkeys(plan["labels"][key_of(tag)] for tag in row.tags):
        db.session.add(TaskLabelLinkDbTable(task_id=task.id, label_id=label_id))

    # Несопоставленных людей не теряем: оставляем строкой в описании.
    labels = NOTE_LABELS[plan["language"]]
    notes = []

    def title(key):
        person = parsed.people.get(key) or {}
        return " ".join(filter(None, (person.get("name"), person.get("email") and f"<{person['email']}>")))

    if row.assignee and not assignee_id:
        notes.append((labels["assignee"], title(row.assignee)))
    missing = [title(k) for k in row.collaborators if k not in people]
    if missing:
        notes.append((labels["collaborators"], ", ".join(missing)))
    if plan["keepExtra"]:
        notes.extend(row.extra)

    db.session.add(make_task_change(
        user_id=batch.user_id, task_id=task.id, registration_datetime=now, change_key="create",
    ))
    ensure_main_document(task.id, batch.user_id, html=description_html(row.description, notes))
    ensure_task_chat(int(task.id), commit=False)
    db.session.add(ImportItemDbTable(
        batch_id=batch.id, task_id=task.id, source_system=batch.source, source_id=row.source_id,
    ))
    return int(task.id)


def _append_to_columns(new_by_column):
    """Дописывает задачи в конец колонок, сохраняя порядок файла."""
    for column_id, task_ids in new_by_column.items():
        column = (
            ColumnDbTable.query.filter_by(id=column_id)
            .with_for_update()
            .populate_existing()
            .one()
        )
        column.sort_array = " ".join(
            str(column.sort_array or "").split() + [str(i) for i in task_ids]
        )


def run_batch(batch_id, parsed, plan):
    """Создаёт задачи партии пачками по CHUNK_SIZE, каждая пачка — своя транзакция.

    processed фиксируется той же транзакцией, что и задачи пачки, поэтому после
    перезапуска воркера работа продолжается с первой незаписанной строки.
    """
    try:
        batch = db.session.get(ImportBatchDbTable, batch_id)
        columns = plan["columns"]
        rows = order_parents_first(parsed.rows)
        done = _existing_items(batch, rows)
        existing_ids = set(done)

        for start in range(batch.processed, len(rows), CHUNK_SIZE):
            batch = db.session.get(ImportBatchDbTable, batch_id)
            report = dict(batch.report)
            new_by_column, events = {}, []
            for row in rows[start:start + CHUNK_SIZE]:
                if row.source_id in existing_ids:
                    report["skippedExisting"] += 1
                    continue
                parent = done.get(row.parent.source_id) if row.parent else None
                column_id = (
                    columns["sections"].get(row.section)
                    or (parent[1] if parent else None)
                    or columns["default"]
                )
                if (row.completed and plan["completedToDone"] and columns["finish"]
                        and column_id not in columns["finishIds"]):
                    column_id = columns["finish"]
                task_id = _create_task(batch, plan, parsed, row, column_id)
                done[row.source_id] = (task_id, column_id)
                new_by_column.setdefault(column_id, []).append(task_id)
                events.append((task_id, row.name, column_id))
                report["created"] += 1
                if parent:
                    db.session.add(TaskToTaskLinkDbTable(
                        master_task_id=parent[0], slave_task_id=task_id,
                    ))
                    report["subtasks"] += 1
            _append_to_columns(new_by_column)
            batch.report = report
            batch.processed = min(start + CHUNK_SIZE, len(rows))
            batch.updated_at = datetime.now()
            if batch.processed >= len(rows):
                batch.status = STATUS_DONE
            touch_board(batch.project_id)
            project_id, user_id = batch.project_id, batch.user_id
            db.session.commit()

            for task_id, name, column_id in events:
                _safe_kafka_send("add-task", {
                    "task_id": task_id, "project_id": project_id, "name": name,
                    "column_id": column_id, "user_id": user_id,
                    "timestamp": datetime.now().strftime("%d %b %Y %H:%M:%S"),
                })
                _safe_kafka_send("knowledge-upsert", {
                    "source_type": "task", "source_id": task_id, "project_id": project_id,
                })
    except Exception:
        db.session.rollback()
        log.exception("import batch %s failed", batch_id)
        mark_failed(batch_id, "import_failed")


# ------------------------------------------------------------------ откат


def run_rollback(batch_id, user_id):
    """Мягко удаляет всё созданное партией (восстановимо через restore_deleted.py)."""
    try:
        batch = db.session.get(ImportBatchDbTable, batch_id)
        project_id = batch.project_id
        deletion_id = new_batch_id()
        task_ids = [
            int(r[0]) for r in db.session.query(ImportItemDbTable.task_id)
            .filter(ImportItemDbTable.batch_id == batch_id)
        ]
        for start in range(0, len(task_ids), CHUNK_SIZE):
            removed = []
            tasks = TaskDbTable.query.filter(
                TaskDbTable.id.in_(task_ids[start:start + CHUNK_SIZE]),
                TaskDbTable.deleted.is_(False),
            ).all()
            for task in tasks:
                # Задачу могли перенести в другой проект — это всё ещё задача партии.
                if soft_delete_task(task, user_id, batch_id=deletion_id):
                    removed.append((int(task.id), int(task.project_id)))
            batch = db.session.get(ImportBatchDbTable, batch_id)
            batch.updated_at = datetime.now()
            touch_board(project_id)
            db.session.commit()
            for task_id, task_project_id in removed:
                _safe_kafka_send("delete-task", {"task_id": task_id, "project_id": task_project_id})
                _safe_kafka_send("knowledge-delete", {
                    "source_type": "task", "source_id": task_id, "project_id": task_project_id,
                })

        _cleanup_containers(batch_id, user_id, deletion_id)
    except Exception:
        db.session.rollback()
        log.exception("import rollback %s failed", batch_id)
        mark_failed(batch_id, "rollback_failed")


def _cleanup_containers(batch_id, user_id, deletion_id):
    """Убирает пустые колонки партии и созданный ею проект, если там ничего своего."""
    batch = db.session.get(ImportBatchDbTable, batch_id)
    project = db.session.get(ProjectDbTable, batch.project_id)
    cascade = None

    def task_count(*conditions):
        return db.session.query(func.count(TaskDbTable.id)).filter(
            TaskDbTable.deleted.is_(False), *conditions
        ).scalar()

    if project is not None and not project.deleted:
        if (batch.created_project and int(project.owner_id or 0) == int(user_id)
                and not task_count(TaskDbTable.project_id == project.id)):
            # Так же, как удаление проекта из настроек (project_routes).
            cascade = soft_delete_project(project, user_id, batch_id=deletion_id)
            UserTaskLinkDbTable.query.filter_by(project_id=project.id).update(
                {"active": False}, synchronize_session=False
            )
            UserProjectLinkDbTable.query.filter_by(project_id=project.id).delete(
                synchronize_session=False
            )
        else:
            for column_id in (batch.report or {}).get("createdColumnIds") or []:
                column = db.session.get(ColumnDbTable, column_id)
                if column is not None and not task_count(TaskDbTable.column_id == column_id):
                    soft_delete_column(column, user_id, batch_id=deletion_id)
            touch_board(project.id)
    batch.status = STATUS_ROLLED_BACK
    batch.report = {k: v for k, v in batch.report.items() if k != "error"}
    db.session.commit()
    if cascade:
        publish_project_deletion_events(batch.project_id, cascade)

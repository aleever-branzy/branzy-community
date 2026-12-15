"""Партии импорта: всё, что нужно API и воркеру ImporterKafka.

API разбирает файл, готовит проект (колонки, метки, партию), складывает задание
в файл и сообщает о нём в Kafka. Задачи создаёт и откатывает ImporterKafka/jobs.py.
Файл задания нужен потому, что CSV не помещается в сообщение Kafka.
"""

import base64
import json
import os
from datetime import datetime, timedelta

from sqlalchemy import or_

from db_config.config import (
    ColumnDbTable,
    ImportBatchDbTable,
    LabelsDbTable,
    ProjectDbTable,
    UserDbTable,
    UserCompanyLinkDbTable,
    UserProjectLinkDbTable,
    db,
)
from support_functions import touch_board

from .column_colors import color_for_type
from .import_parser import ImportFileError, key_of
from .project_creator import create_project_for_user
from .project_texts import text as project_text
from .user_name import compose_display_name

KAFKA_TOPIC = "import-tasks"
ACTION_IMPORT = "import"
ACTION_ROLLBACK = "rollback"

MAX_REPORT_WARNINGS = 200
LABEL_COLORS = ("blue", "green", "orange", "violet", "red", "dark-blue", "dark-green", "dark-grey")

STATUS_QUEUED = "queued"
STATUS_RUNNING = "running"
STATUS_DONE = "done"
STATUS_FAILED = "failed"
STATUS_ROLLING_BACK = "rolling_back"
STATUS_ROLLED_BACK = "rolled_back"
BUSY_STATUSES = (STATUS_QUEUED, STATUS_RUNNING, STATUS_ROLLING_BACK)
# Сколько партия может не подавать признаков жизни, прежде чем считать её упавшей.
STALE_AFTER = {
    STATUS_QUEUED: timedelta(hours=1),  # ждёт, пока воркер освободится
    STATUS_RUNNING: timedelta(minutes=10),
    STATUS_ROLLING_BACK: timedelta(minutes=10),
}


# ------------------------------------------------------------------- люди


def allowed_users(user, project_id=None):
    """Кого можно назначить при импорте: себя, коллег по компании и участников проекта.

    Поиск по всей базе по email из файла позволил бы проверять, кто
    зарегистрирован, поэтому круг тот же, что в поиске людей, плюс проект.
    """
    conditions = [UserDbTable.id == user.id]
    if getattr(user, "company_id", None):
        conditions.append(UserDbTable.id.in_(db.session.query(UserCompanyLinkDbTable.user_id).filter_by(company_id=user.company_id)))
    if project_id:
        conditions.append(UserDbTable.id.in_(
            db.session.query(UserProjectLinkDbTable.user_id)
            .filter(UserProjectLinkDbTable.project_id == project_id)
        ))
    rows = UserDbTable.query.filter(UserDbTable.is_active.is_(True), or_(*conditions)).all()
    return {int(row.id): row for row in rows}


def serialize_user(user):
    return {
        "id": int(user.id),
        "fullName": compose_display_name(user.first_name, user.second_name),
        "email": user.email or "",
        "userPic": user.user_pic or None,
    }


def match_people(people, users):
    """ключ человека из файла → user_id: по email, затем по однозначному полному имени."""
    by_email, by_name = {}, {}
    for user_id, user in users.items():
        if user.email:
            by_email[user.email.strip().lower()] = user_id
        full = key_of(compose_display_name(user.first_name, user.second_name))
        if full:
            by_name.setdefault(full, []).append(user_id)
    matched = {}
    for key, person in people.items():
        user_id = by_email.get(person["email"]) if person["email"] else None
        if user_id is None and not person["email"]:
            candidates = by_name.get(key_of(person["name"]), [])
            user_id = candidates[0] if len(candidates) == 1 else None
        if user_id:
            matched[key] = user_id
    return matched


# --------------------------------------------------------------- колонки


def project_columns(project_id):
    return (
        ColumnDbTable.query.filter(
            ColumnDbTable.project_id == project_id,
            or_(ColumnDbTable.is_deleted.is_(False), ColumnDbTable.is_deleted.is_(None)),
        )
        .order_by(ColumnDbTable.order_id, ColumnDbTable.id)
        .all()
    )


def _is_finish(column):
    return column.column_type in ("finish", "finished")


def _section_choice(options, section):
    sections = options.get("sections")
    choice = sections.get(section) if isinstance(sections, dict) else None
    if not isinstance(choice, dict):
        return {}
    column_id = choice.get("columnId")
    return {
        "columnId": column_id if isinstance(column_id, int) else None,
        "finished": bool(choice.get("finished")),
    }


def _new_project(user, parsed, options):
    language = getattr(user, "language", None)
    name = " ".join(str(options.get("projectName") or "").split())[:200]
    if not name:
        raise ImportFileError("no_project_name", "Enter a project name")

    ordinary, finished = [], []
    for section in parsed.sections:
        choice = _section_choice(options, section)
        (finished if choice.get("finished") else ordinary).append(section)
    if not ordinary or any(not row.section and row.parent is None for row in parsed.rows):
        todo = project_text("column_todo", language)
        if key_of(todo) not in {key_of(s) for s in parsed.sections}:
            ordinary.insert(0, todo)
    if not finished:
        done = project_text("column_done", language)
        existing = next((s for s in ordinary if key_of(s) == key_of(done)), None)
        if existing:
            ordinary.remove(existing)
        finished = [existing or done]

    project = create_project_for_user(
        user_id=user.id, name=name, columns=ordinary + finished, language=language,
    )
    db.session.flush()
    columns = project_columns(project.id)
    finished_keys = {key_of(s) for s in finished}
    for column in columns:
        if key_of(column.name) in finished_keys:
            column.column_type = "finish"
            column.color = color_for_type("finish", columns)
            column.show_date_to = False
    db.session.flush()
    return project, columns, []


def _extend_project(user, project, parsed, options):
    """Колонки существующего проекта: совпавшие по имени берём, недостающие создаём."""
    columns = project_columns(project.id)
    by_id = {int(c.id): c for c in columns}
    by_name = {key_of(c.name): c for c in reversed(columns)}
    created = []
    for section in parsed.sections:
        choice = _section_choice(options, section)
        if choice.get("columnId") in by_id:
            continue
        if key_of(section) in by_name:
            continue
        column_type = "finish" if choice.get("finished") else None
        column = ColumnDbTable(
            project_id=project.id,
            name=section,
            column_type=column_type,
            color=color_for_type(column_type, columns + created),
            order_id=0,
            show_date_to=column_type != "finish",
        )
        db.session.add(column)
        created.append(column)
        by_name[key_of(section)] = column
    if created:
        # Новые колонки — перед первой служебной, порядок остальных не меняется.
        position = next(
            (i for i, c in enumerate(columns) if _is_finish(c) or c.column_type == "decline"),
            len(columns),
        )
        columns = columns[:position] + created + columns[position:]
        for index, column in enumerate(columns):
            column.order_id = index
    db.session.flush()
    return columns, [int(c.id) for c in created]


def _column_plan(parsed, options, columns):
    by_id = {int(c.id): c for c in columns}
    by_name = {key_of(c.name): c for c in reversed(columns)}
    sections = {}
    for section in parsed.sections:
        choice = _section_choice(options, section)
        column = by_id.get(choice.get("columnId")) or by_name.get(key_of(section))
        sections[section] = int(column.id) if column else None
    default = next(
        (c for c in columns if not _is_finish(c) and c.column_type != "decline"), columns[0]
    )
    finish = next((c for c in columns if _is_finish(c)), None)
    return {
        "sections": sections,
        "default": int(default.id),
        "finish": int(finish.id) if finish else None,
        "finishIds": {int(c.id) for c in columns if _is_finish(c)},
    }


def _ensure_labels(project_id, rows):
    existing = {}
    for label in LabelsDbTable.query.filter_by(project_id=project_id).order_by(LabelsDbTable.id):
        existing.setdefault(key_of(label.name), label)
    created = 0
    for row in rows:
        for tag in row.tags:
            if key_of(tag) in existing:
                continue
            label = LabelsDbTable(
                project_id=project_id, name=tag, color=LABEL_COLORS[created % len(LABEL_COLORS)],
            )
            db.session.add(label)
            existing[key_of(tag)] = label
            created += 1
    db.session.flush()
    return {key: int(label.id) for key, label in existing.items()}, created


# ----------------------------------------------------------------- запуск


def prepare_batch(user, parsed, options, *, project=None, file_name=""):
    """Создаёт проект/колонки/метки и партию. Commit делает вызывающий.

    Возвращает (batch, plan): plan передаётся в run_batch.
    """
    if not parsed.rows:
        raise ImportFileError("no_rows", "There is nothing to import")
    created_project = project is None
    if created_project:
        project, columns, created_column_ids = _new_project(user, parsed, options)
    else:
        columns, created_column_ids = _extend_project(user, project, parsed, options)

    users = allowed_users(user, project.id)
    chosen = options.get("people")
    if isinstance(chosen, dict):
        people = {
            k: v for k, v in chosen.items()
            if k in parsed.people and isinstance(v, int) and v in users
        }
    else:
        people = match_people(parsed.people, users)

    labels, labels_created = _ensure_labels(project.id, parsed.rows)
    member_ids = {
        int(r[0]) for r in db.session.query(UserProjectLinkDbTable.user_id)
        .filter(UserProjectLinkDbTable.project_id == project.id)
    }
    used = set(people.values())
    report = {
        "created": 0,
        "subtasks": 0,
        "skippedExisting": 0,
        "columnsCreated": len(columns) if created_project else len(created_column_ids),
        "createdColumnIds": created_column_ids,
        "labelsCreated": labels_created,
        "unmatchedPeople": [p for k, p in parsed.people.items() if k not in people],
        "nonMembers": [serialize_user(users[i]) for i in sorted(used - member_ids)],
        "warnings": parsed.warnings[:MAX_REPORT_WARNINGS],
        "warningsTotal": len(parsed.warnings),
    }
    batch = ImportBatchDbTable(
        user_id=user.id,
        project_id=project.id,
        source=parsed.source,
        file_name=str(file_name or "")[:255],
        status=STATUS_QUEUED,
        created_project=created_project,
        total=len(parsed.rows),
        report=report,
    )
    db.session.add(batch)
    db.session.flush()
    touch_board(project.id)

    plan = {
        "columns": _column_plan(parsed, options, columns),
        "people": people,
        "labels": labels,
        "completedToDone": options.get("completedToDone", True) is not False,
        "keepExtra": options.get("keepExtra", True) is not False,
        "language": "ru" if getattr(user, "language", None) == "ru" else "en",
    }
    return batch, plan


# ---------------------------------------------------------------- задание


def _job_path(folder, batch_id):
    return os.path.join(folder, f"{int(batch_id)}.json")


def write_job(folder, batch_id, data, parsed, plan):
    """Сохраняет CSV и решения мастера. Разбор в воркере повторяется теми же настройками."""
    os.makedirs(folder, exist_ok=True)
    payload = {
        "file": base64.b64encode(data).decode("ascii"),
        "parse": {"mapping": parsed.mapping, "delimiter": parsed.delimiter, "date_format": parsed.date_format},
        "plan": {**plan, "columns": {**plan["columns"], "finishIds": sorted(plan["columns"]["finishIds"])}},
    }
    path = _job_path(folder, batch_id)
    with open(path + ".tmp", "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False)
    os.replace(path + ".tmp", path)


def read_job(folder, batch_id):
    """(байты CSV, настройки разбора, plan)."""
    with open(_job_path(folder, batch_id), encoding="utf-8") as handle:
        payload = json.load(handle)
    plan = payload["plan"]
    plan["columns"]["finishIds"] = set(plan["columns"]["finishIds"])
    return base64.b64decode(payload["file"]), payload["parse"], plan


def delete_job(folder, batch_id):
    try:
        os.remove(_job_path(folder, batch_id))
    except FileNotFoundError:
        pass


# ---------------------------------------------------------------- статус


def mark_failed(batch_id, error):
    batch = db.session.get(ImportBatchDbTable, batch_id)
    if batch is None:
        return
    batch.status = STATUS_FAILED
    batch.report = {**batch.report, "error": error}
    db.session.commit()


def batch_status(batch):
    """Партия, которую воркер давно не двигает, показывается упавшей."""
    if batch.status in BUSY_STATUSES and datetime.now() - batch.updated_at > STALE_AFTER[batch.status]:
        return STATUS_FAILED
    return batch.status


def serialize_batch(batch):
    project = db.session.get(ProjectDbTable, batch.project_id)
    report = dict(batch.report or {})
    report.pop("createdColumnIds", None)
    return {
        "id": batch.id,
        "projectId": batch.project_id,
        "projectName": project.name if project else "",
        "projectDeleted": bool(project is None or project.deleted),
        "createdProject": batch.created_project,
        "source": batch.source,
        "fileName": batch.file_name,
        "status": batch_status(batch),
        "total": batch.total,
        "processed": batch.processed,
        "createdAt": batch.created_at.isoformat(),
        "report": report,
    }

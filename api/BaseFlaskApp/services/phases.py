"""Этапы проекта: группа задач внутри проекта со своими сроками и прогрессом.

Задача состоит не более чем в одном этапе своего проекта. Подзадачи того же
проекта следуют за главной задачей; подзадачи из других проектов этап не получают.
Функции не делают commit — это дело вызывающего.
"""
import re
from datetime import datetime

from sqlalchemy import func

from db_config.config import (
    ColumnDbTable,
    ProjectPhaseDbTable,
    TaskDbTable,
    TaskToTaskLinkDbTable,
    db,
)

PHASE_STATUSES = ("active", "done", "archived")
MAX_PHASES_PER_PROJECT = 200
MAX_DESCRIPTION_LENGTH = 20000
DEFAULT_COLOR = "#3B82F6"

_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


class PhaseError(ValueError):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


def _parse_date(value):
    if value in (None, "", "null"):
        return None
    try:
        return datetime.strptime(str(value), "%Y-%m-%d").date()
    except ValueError:
        raise PhaseError("Incorrect date format, expected YYYY-MM-DD")


def apply_phase_fields(phase, data):
    """Переносит в этап только те поля, что пришли в запросе."""
    if "name" in data:
        name = str(data.get("name") or "").strip()
        if not name:
            raise PhaseError("Name is required")
        if len(name) > 200:
            raise PhaseError("Name is too long")
        phase.name = name
    if "description" in data:
        description = str(data.get("description") or "").strip()
        if len(description) > MAX_DESCRIPTION_LENGTH:
            raise PhaseError("Description is too long")
        phase.description = description or None
    if "color" in data:
        color = str(data.get("color") or "").strip() or DEFAULT_COLOR
        if not _COLOR_RE.match(color):
            raise PhaseError("Incorrect color")
        phase.color = color
    if "status" in data:
        if data.get("status") not in PHASE_STATUSES:
            raise PhaseError("Incorrect status")
        phase.status = data["status"]
    if "dateFrom" in data:
        phase.date_from = _parse_date(data.get("dateFrom"))
    if "dateTo" in data:
        phase.date_to = _parse_date(data.get("dateTo"))
    if phase.date_from and phase.date_to and phase.date_from > phase.date_to:
        raise PhaseError("dateFrom must not be after dateTo")


def project_phases(project_id):
    return (
        ProjectPhaseDbTable.query.filter_by(project_id=project_id, deleted=False)
        .order_by(ProjectPhaseDbTable.order_id.asc(), ProjectPhaseDbTable.id.asc())
        .all()
    )


def locked_phase(project_id, phase_id):
    """Живой этап этого проекта под блокировкой строки: пока задачу кладут в
    этап, параллельное удаление этапа ждёт."""
    phase = (
        ProjectPhaseDbTable.query.filter_by(id=phase_id, project_id=project_id, deleted=False)
        .with_for_update()
        .first()
    )
    if phase is None:
        raise PhaseError("Phase not found", 404)
    return phase


def phase_badge(phase):
    if phase is None or phase.deleted:
        return None
    return {"id": phase.id, "name": phase.name, "color": phase.color}


def _phase_stats(project_id):
    """{phase_id: (всего, готово, первая дата, последняя дата)} одним запросом.
    Отменённые задачи в прогресс не входят."""
    column_type = func.coalesce(ColumnDbTable.column_type, "")
    rows = (
        db.session.query(
            TaskDbTable.phase_id,
            func.count(TaskDbTable.id).filter(column_type != "decline"),
            func.count(TaskDbTable.id).filter(column_type.in_(("finish", "finished"))),
            func.min(func.coalesce(TaskDbTable.date_from, TaskDbTable.date_to)),
            func.max(func.coalesce(TaskDbTable.date_to, TaskDbTable.date_from)),
        )
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.phase_id.isnot(None),
            TaskDbTable.deleted.is_(False),
        )
        .group_by(TaskDbTable.phase_id)
        .all()
    )
    return {row[0]: tuple(row[1:]) for row in rows}


def _iso(value):
    return value.isoformat() if value else None


def serialize_phase(phase, stats=None):
    total, done, first, last = stats or (0, 0, None, None)
    return {
        "id": phase.id,
        "projectId": phase.project_id,
        "name": phase.name,
        "description": phase.description or "",
        "color": phase.color,
        "status": phase.status,
        "order": phase.order_id,
        "dateFrom": _iso(phase.date_from),
        "dateTo": _iso(phase.date_to),
        # Если сроки этапа не заданы, клиент показывает крайние даты задач.
        "tasksDateFrom": _iso(first),
        "tasksDateTo": _iso(last),
        "totalTasks": total,
        "doneTasks": done,
    }


def load_phases_payload(project_id):
    phases = project_phases(project_id)
    stats = _phase_stats(project_id) if phases else {}
    return [serialize_phase(p, stats.get(p.id)) for p in phases]


def with_subtasks(task_ids, project_id):
    """Задачи и все их подзадачи того же проекта. Ветка, ушедшая в другой
    проект, дальше не обходится."""
    result = {int(i) for i in task_ids}
    frontier = list(result)
    while frontier:
        rows = (
            db.session.query(TaskDbTable.id)
            .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == TaskDbTable.id)
            .filter(
                TaskToTaskLinkDbTable.master_task_id.in_(frontier),
                TaskDbTable.project_id == project_id,
                TaskDbTable.deleted.is_(False),
            )
            .all()
        )
        frontier = [row[0] for row in rows if row[0] not in result]
        result.update(frontier)
    return result


def assign_phase(project_id, task_ids, phase_id):
    """Кладёт задачи вместе с подзадачами в этап (None — вынимает).
    Возвращает id задач, у которых этап действительно изменился."""
    if phase_id is not None:
        locked_phase(project_id, phase_id)
    ids = with_subtasks(task_ids, project_id)
    tasks = TaskDbTable.query.filter(
        TaskDbTable.id.in_(ids),
        TaskDbTable.project_id == project_id,
        TaskDbTable.deleted.is_(False),
    ).all()
    changed = []
    for task in tasks:
        if task.phase_id != phase_id:
            task.phase_id = phase_id
            changed.append(task.id)
    return sorted(changed)

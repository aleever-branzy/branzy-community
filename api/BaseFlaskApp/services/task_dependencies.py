"""Зависимости между задачами: «blocker блокирует blocked».

Чистая часть (creates_cycle) не зависит от БД и покрыта тестами. Остальное читает
TaskDependencyDbTable. Зависимость только предупреждает: колонки и даты она не запрещает.
"""


def creates_cycle(edges, blocker_id, blocked_id):
    """True, если связь blocker -> blocked замкнёт цепочку (в том числе на саму себя).

    edges — пары (blocker_id, blocked_id) уже существующих зависимостей.
    Цикл возникает, когда blocker уже достижим из blocked по цепочке «блокирует».
    """
    if blocker_id == blocked_id:
        return True
    graph = {}
    for left, right in edges:
        graph.setdefault(left, []).append(right)
    stack, seen = [blocked_id], set()
    while stack:
        node = stack.pop()
        if node == blocker_id:
            return True
        if node in seen:
            continue
        seen.add(node)
        stack.extend(graph.get(node, ()))
    return False


def load_dependencies(task_id):
    """Что блокирует задачу и что блокирует она сама; удалённые задачи пропускаются.

    Возвращает {"blockedBy": [...], "blocks": [...]}; элемент — id, имя, проект и признак
    «завершена» (по нему интерфейс решает, ещё ли задача ждёт).
    """
    from db_config.config import TaskDependencyDbTable, TaskDbTable
    from support_functions import is_task_in_finished_column

    from routes.api.task_query_routes import _serialize_linked_task

    def serialize(task):
        # те же поля, что у подзадач (статус, срок, участники, метки), плюс признак «завершена»
        data = _serialize_linked_task(task, "dependency")
        data["isFinished"] = bool(is_task_in_finished_column(task))
        return data

    def fetch(own_column, other_column):
        rows = TaskDependencyDbTable.query.filter(own_column == task_id).order_by(
            TaskDependencyDbTable.id.asc()
        ).all()
        ids = [getattr(row, other_column.key) for row in rows]
        if not ids:
            return []
        tasks = {
            task.id: task
            for task in TaskDbTable.query.filter(TaskDbTable.id.in_(ids), TaskDbTable.deleted.is_(False))
        }
        return [serialize(tasks[i]) for i in ids if i in tasks]

    return {
        "blockedBy": fetch(TaskDependencyDbTable.blocked_task_id, TaskDependencyDbTable.blocker_task_id),
        "blocks": fetch(TaskDependencyDbTable.blocker_task_id, TaskDependencyDbTable.blocked_task_id),
    }


def load_schedule_blockers(task_ids, accessible_project_ids, visible_task_ids=()):
    """Для Ганта: пары «задача -> блокирующая её задача» с данными блокирующей.

    Блокирующая задача может лежать в другом проекте, поэтому отдаём её целиком вместе с именем
    проекта. Задачи из проектов, к которым у пользователя нет доступа, и удалённые пропускаются.
    visible_task_ids — задачи, которые пользователь и так видит в этом списке (подзадачи плана):
    они остаются блокирующими, даже если лежат в чужом для него проекте.
    """
    from datetime import date

    from sqlalchemy import or_

    from db_config.config import ProjectDbTable, TaskDbTable, TaskDependencyDbTable
    from routes.api.task_query_routes import _serialize_linked_task
    from support_functions import is_task_in_finished_column

    if not task_ids:
        return []
    rows = (
        TaskDependencyDbTable.query.filter(TaskDependencyDbTable.blocked_task_id.in_(task_ids))
        .order_by(TaskDependencyDbTable.id.asc())
        .all()
    )
    blockers = {
        task.id: task
        for task in TaskDbTable.query.filter(
            TaskDbTable.id.in_({row.blocker_task_id for row in rows} or {0}),
            TaskDbTable.deleted.is_(False),
            or_(
                TaskDbTable.project_id.in_(list(accessible_project_ids) or [0]),
                TaskDbTable.id.in_(list(visible_task_ids) or [0]),
            ),
        )
    }
    projects = dict(
        ProjectDbTable.query.with_entities(ProjectDbTable.id, ProjectDbTable.name).filter(
            ProjectDbTable.id.in_({task.project_id for task in blockers.values()} or {0})
        )
    )
    result = []
    for row in rows:
        task = blockers.get(row.blocker_task_id)
        if task is None:
            continue
        data = _serialize_linked_task(task, "dependency")
        data["projectName"] = projects.get(task.project_id) or ""
        data["createdAt"] = task.registration_datetime.date().isoformat() if task.registration_datetime else None
        data["isFinished"] = bool(is_task_in_finished_column(task))
        result.append({"blockedId": row.blocked_task_id, "blocker": data})
    return result

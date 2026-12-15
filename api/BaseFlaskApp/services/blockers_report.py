"""Отчёт «Что держит»: что задерживает закрытие, по скольким задачам и за кем ход.

Задача ждёт другую, если у неё есть незавершённая блокирующая задача или
незавершённая подзадача. Причина задержки — задача, которая сама никого не ждёт
(или стоит на согласовании). Кто лишь ждёт, в виновные не попадает:

* идёт согласование — ход за теми, кто не ответил на текущем этапе;
* иначе — за ответственным причины; нет его — «без ответственного».

Причина попадает в отчёт, если она просрочена, стоит на согласовании или из-за
неё ждёт просроченная задача. Чистая часть (analyze) не зависит от БД.
"""

from datetime import date

CLOSED_COLUMNS = ("finish", "finished", "decline")


def analyze(tasks, waits, approvals, today):
    """Считает отчёт.

    tasks: {id: {"due": date|None, "responsible": user_id|None, "in_scope": bool}} —
        только незавершённые задачи.
    waits: пары (кто ждёт, кого ждёт); пары с завершёнными задачами игнорируются.
    approvals: {task_id: {"pending": [user_id], "since": date, "due": date|None}}.
    """
    blockers, waiting_for = {}, {}
    for waiter, blocker in waits:
        if waiter in tasks and blocker in tasks and waiter != blocker:
            blockers.setdefault(waiter, set()).add(blocker)
            waiting_for.setdefault(blocker, set()).add(waiter)

    def overdue(task_id):
        due = tasks[task_id]["due"]
        return max((today - due).days, 0) if due else 0

    def dependants(root):
        """Все, кто ждёт root напрямую или по цепочке. Согласование цепочку обрывает."""
        seen, stack = set(), [root]
        while stack:
            for waiter in waiting_for.get(stack.pop(), ()):
                if waiter != root and waiter not in seen and waiter not in approvals:
                    seen.add(waiter)
                    stack.append(waiter)
        return seen

    def item(task_id, waiting):
        approval = approvals.get(task_id)
        late = overdue(task_id)
        if approval:
            reason = "approval"
            holders = list(approval["pending"])
            days = max((today - approval["since"]).days, 0)
        else:
            reason = "overdue" if late else "blocks"
            responsible = tasks[task_id]["responsible"]
            holders = [responsible] if responsible else []
            days = late or max((overdue(other) for other in waiting), default=0)
        approval_due = approval["due"] if approval else None
        return {
            "taskId": task_id,
            "reason": reason,
            "days": days,
            "overdueDays": late,
            "approvalOverdueDays": max((today - approval_due).days, 0) if approval_due else 0,
            "holders": holders,
            "waiting": sorted(waiting),
        }

    items, covered = [], set()

    def add(task_id):
        waiting = {other for other in dependants(task_id) if tasks[other]["in_scope"]}
        if not tasks[task_id]["in_scope"] and not waiting:
            return
        if task_id not in approvals and not overdue(task_id) and not any(map(overdue, waiting)):
            return
        items.append(item(task_id, waiting))
        covered.update(waiting, [task_id])

    for task_id in tasks:
        if task_id in approvals or not blockers.get(task_id):
            add(task_id)
    # Круговое ожидание не оставляет причины: такую просрочку показываем саму по себе.
    for task_id, task in tasks.items():
        if task["in_scope"] and overdue(task_id) and task_id not in covered:
            add(task_id)

    items.sort(key=lambda row: (-len(row["waiting"]), -row["days"], row["taskId"]))

    people = {}
    for row in items:
        affected = set(row["waiting"])
        if tasks[row["taskId"]]["in_scope"]:
            affected.add(row["taskId"])
        for user_id in row["holders"] or [None]:
            person = people.setdefault(user_id, {"userId": user_id, "causes": 0, "tasks": set(), "maxDays": 0})
            person["causes"] += 1
            person["tasks"] |= affected
            person["maxDays"] = max(person["maxDays"], row["days"])
    for person in people.values():
        person["tasks"] = len(person["tasks"])

    scoped = [task_id for task_id, task in tasks.items() if task["in_scope"]]
    return {
        "summary": {
            "open": len(scoped),
            "overdue": sum(1 for task_id in scoped if overdue(task_id)),
            "approval": sum(1 for task_id in scoped if task_id in approvals),
            "waiting": sum(1 for task_id in scoped if blockers.get(task_id) and task_id not in approvals),
            "noDueDate": sum(1 for task_id in scoped if tasks[task_id]["due"] is None),
        },
        "items": items,
        "people": sorted(people.values(), key=lambda p: (p["userId"] is None, -p["tasks"], -p["maxDays"])),
    }


def _open_tasks_query():
    from db_config.config import ColumnDbTable, ProjectDbTable, TaskDbTable, db

    return (
        db.session.query(TaskDbTable)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(
            TaskDbTable.deleted.is_(False),
            ProjectDbTable.deleted.isnot(True),
            db.or_(ColumnDbTable.column_type.is_(None), ColumnDbTable.column_type.notin_(CLOSED_COLUMNS)),
        )
    )


def _subtree_ids(root_id):
    from db_config.config import TaskToTaskLinkDbTable

    ids, frontier = {root_id}, [root_id]
    while frontier:
        rows = TaskToTaskLinkDbTable.query.filter(TaskToTaskLinkDbTable.master_task_id.in_(frontier))
        frontier = [row.slave_task_id for row in rows if row.slave_task_id not in ids]
        ids.update(frontier)
    return ids


def _load_graph(scope_tasks):
    """Задачи области плюс всё, чего они ждут (в том числе вне области), и сами ожидания."""
    from db_config.config import TaskDbTable, TaskDependencyDbTable, TaskToTaskLinkDbTable

    tasks = {task.id: task for task in scope_tasks}
    subtasks, waits = set(), []
    frontier = list(tasks)
    while frontier:
        found = set()
        for row in TaskToTaskLinkDbTable.query.filter(TaskToTaskLinkDbTable.master_task_id.in_(frontier)):
            waits.append((row.master_task_id, row.slave_task_id))
            subtasks.add(row.slave_task_id)
            found.add(row.slave_task_id)
        for row in TaskDependencyDbTable.query.filter(TaskDependencyDbTable.blocked_task_id.in_(frontier)):
            waits.append((row.blocked_task_id, row.blocker_task_id))
            found.add(row.blocker_task_id)
        found -= set(tasks)
        added = _open_tasks_query().filter(TaskDbTable.id.in_(found)).all() if found else []
        tasks.update((task.id, task) for task in added)
        frontier = [task.id for task in added]
    return tasks, waits, subtasks


def _load_approvals(task_ids):
    from db_config.config import ApprovalDbTable, ApprovalMemberDbTable, ApprovalStageDbTable, db

    rows = (
        db.session.query(ApprovalDbTable, ApprovalStageDbTable, ApprovalMemberDbTable.user_id)
        .join(ApprovalStageDbTable, ApprovalStageDbTable.approval_id == ApprovalDbTable.id)
        .join(ApprovalMemberDbTable, ApprovalMemberDbTable.stage_id == ApprovalStageDbTable.id)
        .filter(
            ApprovalDbTable.task_id.in_(list(task_ids) or [0]),
            ApprovalDbTable.status == "active",
            ApprovalStageDbTable.status == "active",
            ApprovalMemberDbTable.decision.is_(None),
        )
        .order_by(ApprovalMemberDbTable.id)
    )
    approvals = {}
    for approval, stage, user_id in rows:
        entry = approvals.setdefault(approval.task_id, {
            "pending": [],
            "since": (stage.started_at or approval.created_at).date(),
            "due": stage.due_at.date() if stage.due_at else None,
        })
        if user_id not in entry["pending"]:
            entry["pending"].append(user_id)
    return approvals


def build_report(project_id, accessible_project_ids, *, phase_id=None, root_task_id=None, today=None):
    """Отчёт по проекту, этапу или задаче с подзадачами. None — такой задачи в проекте нет."""
    from db_config.config import ProjectDbTable, TaskDbTable, TaskToTaskLinkDbTable, UserTaskLinkDbTable, db
    from services.approvals import serialize_users
    from services.phases import project_phases

    query = _open_tasks_query()
    if root_task_id is not None:
        if not TaskDbTable.query.filter_by(id=root_task_id, project_id=project_id, deleted=False).first():
            return None
        query = query.filter(TaskDbTable.id.in_(_subtree_ids(root_task_id)))
    else:
        query = query.filter(TaskDbTable.project_id == project_id)
        if phase_id is not None:
            query = query.filter(TaskDbTable.phase_id == phase_id)
    scope = query.all()
    scope_ids = {task.id for task in scope}
    tasks, waits, subtasks = _load_graph(scope)

    responsible = dict(
        db.session.query(UserTaskLinkDbTable.task_id, UserTaskLinkDbTable.user_id).filter(
            UserTaskLinkDbTable.task_id.in_(list(tasks) or [0]),
            UserTaskLinkDbTable.is_responsible.is_(True),
            UserTaskLinkDbTable.active.isnot(False),
        )
    )
    # Чужой проект без доступа: подзадачи видны, как в плане проекта, прочие блокирующие — безымянно.
    hidden = {
        task.id for task in tasks.values()
        if task.id not in scope_ids and task.id not in subtasks and task.project_id not in accessible_project_ids
    }
    report = analyze(
        {
            task.id: {
                "due": task.date_to,
                "responsible": None if task.id in hidden else responsible.get(task.id),
                "in_scope": task.id in scope_ids,
            }
            for task in tasks.values()
        },
        waits,
        _load_approvals(set(tasks) - hidden),
        today or date.today(),
    )

    mentioned = {row["taskId"] for row in report["items"]}
    mentioned.update(task_id for row in report["items"] for task_id in row["waiting"])
    project_names = dict(
        db.session.query(ProjectDbTable.id, ProjectDbTable.name).filter(
            ProjectDbTable.id.in_({tasks[i].project_id for i in mentioned} or {0})
        )
    )
    report["tasks"] = {
        str(i): {"id": i, "hidden": True} if i in hidden else {
            "id": i,
            "name": tasks[i].name,
            "projectId": tasks[i].project_id,
            "projectName": None if tasks[i].project_id == project_id else project_names.get(tasks[i].project_id),
        }
        for i in mentioned
    }
    report["users"] = serialize_users({user for row in report["items"] for user in row["holders"]})

    report["phases"] = [{"id": phase.id, "name": phase.name} for phase in project_phases(project_id)]
    parents = _open_tasks_query().filter(
        TaskDbTable.project_id == project_id,
        TaskDbTable.id.in_(db.session.query(TaskToTaskLinkDbTable.master_task_id)),
    ).order_by(TaskDbTable.date_to.asc().nullslast(), TaskDbTable.id.desc()).limit(200)
    report["parents"] = [
        {"id": task.id, "name": task.name, "dueDate": task.date_to.isoformat() if task.date_to else None}
        for task in parents
    ]
    return report

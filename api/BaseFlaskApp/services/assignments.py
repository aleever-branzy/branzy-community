"""Поручения людям вне проекта.

Участника проекта добавляют в задачу напрямую. Человеку вне проекта задачу поручают:
сначала черновик, дальше он идёт через согласование. До этого он не участник задачи.
"""

from db_config.config import (
    ApprovalDbTable,
    TaskAssignmentDbTable,
    TaskDbTable,
    TaskDependencyDbTable,
    TaskToTaskLinkDbTable,
    UserCompanyLinkDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from services import approval_flow as flow

DRAFT = "draft"
RETURNED = "returned"
ACCEPTED = "accepted"
ON_APPROVAL = "on_approval"
APPROVED = "approved"
SENT = "sent"
# Что можно отправить исполнителю: согласованное и поправленное после возврата.
SENDABLE = (APPROVED, RETURNED)
# В этих состояниях автор ещё может сменить получателя.
EDITABLE = (DRAFT, RETURNED)
# Согласованное нельзя переписать на другого, но можно отменить.
REMOVABLE = (DRAFT, RETURNED, APPROVED)
MAX_PLAN_DEPTH = 10
MAX_COMMENT_LENGTH = 4000


def status_of(assignment):
    """Пока поручение не отправлено, его состояние ведёт согласование.

    Отклонённое и отозванное согласование возвращает поручение в черновик.
    """
    if assignment.status != DRAFT or assignment.approval_id is None:
        return assignment.status
    approval = db.session.get(ApprovalDbTable, assignment.approval_id)
    if approval is None:
        return DRAFT
    return {flow.ACTIVE: ON_APPROVAL, flow.APPROVED: APPROVED}.get(approval.status, DRAFT)


class AssignmentError(ValueError):
    """Действие невозможно; текст — код для клиента."""


def direct_member_ids(project_id, task_id, user_ids):
    """Кого можно добавить в задачу напрямую: участники проекта и уже участники задачи."""
    ids = [int(user_id) for user_id in user_ids]
    if not ids:
        return set()
    members = db.session.query(UserProjectLinkDbTable.user_id).filter(
        UserProjectLinkDbTable.project_id == project_id,
        UserProjectLinkDbTable.user_id.in_(ids),
    )
    in_task = db.session.query(UserTaskLinkDbTable.user_id).filter(
        UserTaskLinkDbTable.task_id == task_id,
        UserTaskLinkDbTable.user_id.in_(ids),
        UserTaskLinkDbTable.active.isnot(False),
    )
    return {user_id for (user_id,) in members.union(in_task).all()}


def _is_colleague(user_id, other_id):
    mine = db.session.query(UserCompanyLinkDbTable.company_id).filter(
        UserCompanyLinkDbTable.user_id == user_id
    )
    return (
        db.session.query(UserCompanyLinkDbTable.id)
        .filter(UserCompanyLinkDbTable.user_id == other_id, UserCompanyLinkDbTable.company_id.in_(mine))
        .first()
        is not None
    )


def open_assignment(task_id, lock=False):
    query = TaskAssignmentDbTable.query.filter(
        TaskAssignmentDbTable.task_id == task_id, TaskAssignmentDbTable.status != ACCEPTED
    )
    if lock:
        query = query.with_for_update()
    return query.first()


def save_draft(task, author_id, user_id):
    """Ставит получателя поручения; прежний черновик заменяется. Без commit."""
    user = db.session.get(UserDbTable, user_id)
    if user is None or user.is_active is False or not _is_colleague(author_id, user_id):
        raise AssignmentError("unknown_user")
    if direct_member_ids(task.project_id, task.id, [user_id]):
        raise AssignmentError("direct_member")

    assignment = open_assignment(task.id, lock=True)
    if assignment is None:
        assignment = TaskAssignmentDbTable(task_id=task.id, user_id=user_id, author_id=author_id)
        db.session.add(assignment)
    elif assignment.user_id != user_id and status_of(assignment) not in EDITABLE:
        raise AssignmentError("locked")
    elif assignment.user_id != user_id:
        assignment.user_id = user_id
        assignment.author_id = author_id
        assignment.status = DRAFT
        assignment.return_comment = None
        assignment.approval_id = None
    return assignment


def remove_draft(task_id):
    assignment = open_assignment(task_id, lock=True)
    if assignment is None:
        return
    if status_of(assignment) not in REMOVABLE:
        raise AssignmentError("locked")
    db.session.delete(assignment)


def _plan_task_ids(task, author_id):
    """Задача и её подзадачи. Подзадачу из чужого для автора проекта не берём:
    участники согласования всё равно не смогли бы её открыть."""
    member_of = {
        project_id
        for (project_id,) in db.session.query(UserProjectLinkDbTable.project_id)
        .filter(UserProjectLinkDbTable.user_id == author_id)
        .all()
    }
    found, frontier = [task.id], [task.id]
    for _ in range(MAX_PLAN_DEPTH):
        if not frontier:
            break
        rows = (
            db.session.query(TaskDbTable.id, TaskDbTable.project_id)
            .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == TaskDbTable.id)
            .filter(TaskToTaskLinkDbTable.master_task_id.in_(frontier), TaskDbTable.deleted.is_(False))
            .all()
        )
        frontier = [task_id for task_id, _ in rows if task_id not in found]
        found += list(dict.fromkeys(
            task_id for task_id, project_id in rows if task_id not in found and project_id in member_of
        ))
    return found


def pending(task, author_id):
    """Поручения плана, которые ещё ждут отправки на согласование."""
    rows = (
        TaskAssignmentDbTable.query.filter(
            TaskAssignmentDbTable.task_id.in_(_plan_task_ids(task, author_id)),
            TaskAssignmentDbTable.status.in_(EDITABLE),
        )
        .order_by(TaskAssignmentDbTable.id.asc())
        .all()
    )
    return [row for row in rows if status_of(row) in EDITABLE]


def attach(approval, task, deciding_user_ids):
    """Берёт в согласование поручения, получатели которых сами принимают решение. Без commit."""
    for assignment in pending(task, approval.author_id):
        if assignment.user_id in deciding_user_ids:
            assignment.status = DRAFT
            assignment.return_comment = None
            assignment.approval_id = approval.id


def send(approval, can_send):
    """Отправляет исполнителям согласованные поручения плана. Без commit.

    can_send(project_id) — вправе ли автор всё ещё менять задачи этого проекта.
    Повторный вызов отправленное не трогает. Возвращает [(поручение, задача)].
    """
    rows = (
        db.session.query(TaskAssignmentDbTable, TaskDbTable)
        .join(TaskDbTable, TaskDbTable.id == TaskAssignmentDbTable.task_id)
        .filter(TaskAssignmentDbTable.approval_id == approval.id, TaskDbTable.deleted.is_(False))
        .order_by(TaskAssignmentDbTable.id.asc())
        .with_for_update(of=TaskAssignmentDbTable)
        .all()
    )
    sent = []
    for assignment, task in rows:
        if status_of(assignment) not in SENDABLE or not can_send(task.project_id):
            continue
        user = db.session.get(UserDbTable, assignment.user_id)
        if user is None or user.is_active is False:
            continue
        assignment.status = SENT
        assignment.return_comment = None
        sent.append((assignment, task))
    return sent


def incoming(user_id):
    """Поручения, отправленные мне и ещё не принятые: с автором, главной задачей и блокерами."""
    rows = (
        db.session.query(TaskAssignmentDbTable, TaskDbTable)
        .join(TaskDbTable, TaskDbTable.id == TaskAssignmentDbTable.task_id)
        .filter(
            TaskAssignmentDbTable.user_id == user_id,
            TaskAssignmentDbTable.status == SENT,
            TaskDbTable.deleted.is_(False),
        )
        .order_by(TaskAssignmentDbTable.updated_at.desc())
        .all()
    )
    task_ids = [task.id for _, task in rows]

    def related(own_column, other_column):
        found = {}
        for task_id, name in (
            db.session.query(own_column, TaskDbTable.name)
            .join(TaskDbTable, TaskDbTable.id == other_column)
            .filter(own_column.in_(task_ids), TaskDbTable.deleted.is_(False))
            .all()
        ):
            found.setdefault(task_id, []).append(name)
        return found

    parents = related(TaskToTaskLinkDbTable.slave_task_id, TaskToTaskLinkDbTable.master_task_id)
    blockers = related(TaskDependencyDbTable.blocked_task_id, TaskDependencyDbTable.blocker_task_id)
    items = []
    for item, (assignment, task) in zip(plan([assignment for assignment, _ in rows]), rows):
        author = db.session.get(UserDbTable, assignment.author_id)
        items.append(
            {
                **item,
                "authorName": (author.first_name or "") if author else "",
                "authorPic": author.user_pic if author else None,
                "parentNames": parents.get(task.id, []),
                "blockedBy": blockers.get(task.id, []),
            }
        )
    return items


def _sent_to(assignment_id, user_id):
    """Отправленное мне поручение под блокировкой строки."""
    assignment = (
        TaskAssignmentDbTable.query.filter_by(id=assignment_id, user_id=user_id)
        .with_for_update()
        .first()
    )
    if assignment is None:
        raise AssignmentError("not_found")
    if assignment.status != SENT:
        raise AssignmentError("not_sent")
    return assignment


def accept(assignment_id, user_id):
    """Что переезжает при приёме: (поручение, [задачи]). Первой идёт порученная. Без commit.

    Вместе с задачей берём подзадачи из того же проекта. Подзадачу с чужим или ещё
    не отправленным поручением не трогаем вместе со всем, что под ней. Поручения
    переезжающих задач становятся принятыми.
    """
    assignment = _sent_to(assignment_id, user_id)
    root = TaskDbTable.query.filter_by(id=assignment.task_id, deleted=False).first()
    if root is None:
        raise AssignmentError("not_found")
    tasks, accepted, frontier, seen = [root], [assignment], [root.id], {root.id}
    for _ in range(MAX_PLAN_DEPTH):
        if not frontier:
            break
        children = (
            TaskDbTable.query.join(
                TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == TaskDbTable.id
            )
            .filter(
                TaskToTaskLinkDbTable.master_task_id.in_(frontier),
                TaskDbTable.project_id == root.project_id,
                TaskDbTable.deleted.is_(False),
            )
            .order_by(TaskDbTable.id.asc())
            .all()
        )
        frontier = []
        for child in children:
            if child.id in seen:
                continue
            seen.add(child.id)
            own = open_assignment(child.id, lock=True)
            if own is not None:
                if own.user_id != user_id or own.status != SENT:
                    continue
                accepted.append(own)
            tasks.append(child)
            frontier.append(child.id)
    for item in accepted:
        item.status = ACCEPTED
    return assignment, tasks


def give_back(assignment_id, user_id, comment):
    """Исполнитель возвращает отправленное поручение. Без commit."""
    assignment = _sent_to(assignment_id, user_id)
    comment = str(comment or "").strip()
    if not comment:
        raise AssignmentError("empty_comment")
    if len(comment) > MAX_COMMENT_LENGTH:
        raise AssignmentError("text_too_long")
    assignment.status = RETURNED
    assignment.return_comment = comment
    return assignment


def planned(task_ids):
    """Кому задачи намечены или отправлены, но ещё не приняты: {task_id: поручение}.

    Принявший — участник проекта своей задачи и виден среди участников.
    """
    rows = TaskAssignmentDbTable.query.filter(
        TaskAssignmentDbTable.task_id.in_(list(task_ids) or [0]),
        TaskAssignmentDbTable.status != ACCEPTED,
    ).all()
    return {row.task_id: serialize(row) for row in rows}


def plan(assignments):
    """Поручения с задачами — для маршрута и панели согласования."""
    if not assignments:
        return []
    tasks = {
        task.id: task
        for task in TaskDbTable.query.filter(
            TaskDbTable.id.in_([item.task_id for item in assignments]), TaskDbTable.deleted.is_(False)
        ).all()
    }
    return [
        {
            **serialize(item),
            "taskName": tasks[item.task_id].name,
            "projectId": tasks[item.task_id].project_id,
            "dateFrom": tasks[item.task_id].date_from.isoformat() if tasks[item.task_id].date_from else None,
            "dateTo": tasks[item.task_id].date_to.isoformat() if tasks[item.task_id].date_to else None,
        }
        for item in assignments
        if item.task_id in tasks
    ]


def serialize(assignment):
    if assignment is None:
        return None
    user = db.session.get(UserDbTable, assignment.user_id)
    status = status_of(assignment)
    return {
        "id": assignment.id,
        "taskId": assignment.task_id,
        "userId": assignment.user_id,
        "userName": (user.first_name or "") if user else "",
        "userPic": user.user_pic if user else None,
        "status": status,
        "returnComment": assignment.return_comment,
        "editable": status in EDITABLE,
        "removable": status in REMOVABLE,
    }

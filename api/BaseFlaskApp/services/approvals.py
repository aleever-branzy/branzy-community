"""Согласования: чтение и запись, доступ к задаче, уведомления.

Правила переходов — в approval_flow.py, здесь только база вокруг них.
"""

import json
from collections import namedtuple
from datetime import datetime

from db_config.config import (
    ApprovalDbTable,
    ApprovalEventDbTable,
    ApprovalMemberDbTable,
    ApprovalStageDbTable,
    ApproverGroupDbTable,
    ProjectDbTable,
    RequestDbTable,
    TaskAssignmentDbTable,
    TaskDbTable,
    TaskToTaskLinkDbTable,
    UserCompanyLinkDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from services import approval_flow as flow
from services import assignments
from services.task_documents import list_documents

MAX_NOTE_LENGTH = 4000
MAX_PARENT_DEPTH = 10
LIST_LIMIT = 100


# Что согласуют: задачу (сам TaskDbTable) или заявку. У заявки id (это taskId) пуст.
RequestSubject = namedtuple("RequestSubject", "id request_id project_id name answers")


def request_subject(request_row):
    return RequestSubject(
        None, request_row.id, request_row.project_id, request_row.title, request_row.answers
    )


# --------------------------------------------------------------------------
# Доступ
# --------------------------------------------------------------------------

def _participant_filter(user_id):
    member_of = db.session.query(ApprovalMemberDbTable.approval_id).filter(
        ApprovalMemberDbTable.user_id == user_id
    )
    return db.or_(ApprovalDbTable.author_id == user_id, ApprovalDbTable.id.in_(member_of))


def is_participant(approval_id, user_id):
    return (
        db.session.query(ApprovalDbTable.id)
        .filter(ApprovalDbTable.id == approval_id, _participant_filter(user_id))
        .first()
        is not None
    )


def has_approval_access(task, user_id):
    """Читать задачу можно участнику её согласования или согласования главной задачи.

    Через главную задачу подзадача открывается, только если автор согласования сам
    участник её проекта: связав чужую задачу со своей, доступ к ней не раздашь.
    Отозванное согласование доступа не даёт.
    """
    frontier, seen = [task.id], set()
    for depth in range(MAX_PARENT_DEPTH):
        if not frontier:
            return False
        seen.update(frontier)
        query = db.session.query(ApprovalDbTable.author_id).filter(
            ApprovalDbTable.task_id.in_(frontier),
            ApprovalDbTable.status != flow.WITHDRAWN,
            _participant_filter(user_id),
        )
        authors = {author_id for (author_id,) in query.all()}
        if authors:
            if depth == 0:
                return True
            if (
                UserProjectLinkDbTable.query.filter(
                    UserProjectLinkDbTable.project_id == task.project_id,
                    UserProjectLinkDbTable.user_id.in_(authors),
                ).first()
                is not None
            ):
                return True
        frontier = [
            parent_id
            for (parent_id,) in db.session.query(TaskToTaskLinkDbTable.master_task_id)
            .join(TaskDbTable, TaskDbTable.id == TaskToTaskLinkDbTable.master_task_id)
            .filter(
                TaskToTaskLinkDbTable.slave_task_id.in_(frontier),
                TaskDbTable.deleted.is_(False),
            )
            .all()
            if parent_id not in seen
        ]
    return False


def can_read_task(task, user_id):
    """Участник проекта, добавленный в задачу или участник согласования."""
    if (
        UserProjectLinkDbTable.query.filter_by(project_id=task.project_id, user_id=user_id).first()
        is not None
    ):
        return True
    if (
        UserTaskLinkDbTable.query.filter_by(task_id=task.id, user_id=user_id, active=True).first()
        is not None
    ):
        return True
    return has_approval_access(task, user_id)


def _company_ids(user_id):
    return {
        company_id
        for (company_id,) in db.session.query(UserCompanyLinkDbTable.company_id)
        .filter(UserCompanyLinkDbTable.user_id == user_id)
        .all()
    }


def addable_user_ids(actor_id, project_id, user_ids):
    """Кого actor вправе позвать: участники проекта и коллеги по компании."""
    ids = {int(uid) for uid in user_ids}
    if not ids:
        return set()
    ids = {
        uid
        for (uid,) in db.session.query(UserDbTable.id)
        .filter(UserDbTable.id.in_(ids), UserDbTable.is_active.isnot(False))
        .all()
    }
    known = {actor_id} & ids
    if project_id is not None:
        known |= {
            uid
            for (uid,) in db.session.query(UserProjectLinkDbTable.user_id)
            .filter(
                UserProjectLinkDbTable.project_id == project_id,
                UserProjectLinkDbTable.user_id.in_(ids),
            )
            .all()
        }
    companies = _company_ids(actor_id)
    if companies:
        known |= {
            uid
            for (uid,) in db.session.query(UserCompanyLinkDbTable.user_id)
            .filter(
                UserCompanyLinkDbTable.company_id.in_(companies),
                UserCompanyLinkDbTable.user_id.in_(ids),
            )
            .all()
        }
    return known


# --------------------------------------------------------------------------
# Группы согласующих
# --------------------------------------------------------------------------

def visible_groups_query(user_id):
    return ApproverGroupDbTable.query.filter(
        db.or_(
            ApproverGroupDbTable.owner_id == user_id,
            ApproverGroupDbTable.company_id.in_(_company_ids(user_id) or [0]),
        )
    )


def parse_route(raw_stages, allow_empty=False):
    """Маршрут от клиента → [{"days", "members": [{"userId", "children"}]}].

    Вложенные под человеком — те же согласующие, что появляются при переадресации.
    userIds (без вложенности) принимаем от клиентов, которые ещё не обновились.
    """
    lowest = 0 if allow_empty else 1
    if not isinstance(raw_stages, list) or not lowest <= len(raw_stages) <= flow.MAX_STAGES:
        raise flow.ApprovalError("bad_stages")
    result = []
    for raw in raw_stages:
        if not isinstance(raw, dict):
            raise flow.ApprovalError("bad_stages")
        days = raw.get("days")
        if not isinstance(days, int) or isinstance(days, bool) or not 1 <= days <= flow.MAX_STAGE_DAYS:
            raise flow.ApprovalError("bad_days")
        nodes = raw.get("members")
        if nodes is None and isinstance(raw.get("userIds"), list):
            nodes = [{"userId": user_id} for user_id in dict.fromkeys(raw["userIds"])]
        members = _parse_nodes(nodes or [], 0, set())
        if not members:
            raise flow.ApprovalError("empty_stage")
        result.append({"days": days, "members": members})
    return result


def _parse_nodes(nodes, depth, seen):
    if not isinstance(nodes, list):
        raise flow.ApprovalError("bad_request")
    if nodes and depth > flow.MAX_DELEGATION_DEPTH:
        raise flow.ApprovalError("too_deep")
    result = []
    for node in nodes:
        user_id = node.get("userId") if isinstance(node, dict) else None
        if not isinstance(user_id, int) or isinstance(user_id, bool):
            raise flow.ApprovalError("bad_request")
        # Человек стоит в этапе один раз.
        if user_id in seen:
            raise flow.ApprovalError("already_in_stage")
        seen.add(user_id)
        if len(seen) > flow.MAX_MEMBERS_PER_STAGE:
            raise flow.ApprovalError("too_many_members")
        result.append({"userId": user_id, "children": _parse_nodes(node.get("children") or [], depth + 1, seen)})
    return result


def route_user_ids(route):
    found, frontier = set(), [node for stage in route for node in stage["members"]]
    while frontier:
        node = frontier.pop()
        found.add(node["userId"])
        frontier.extend(node["children"])
    return found


def serialize_groups(groups, can_edit):
    users = serialize_users({uid for group in groups for uid in route_user_ids(group.route or [])})

    def tree(nodes):
        result = []
        for node in nodes:
            children = tree(node["children"])
            user = users.get(str(node["userId"]))
            # Удалённого пропускаем, его людей поднимаем на уровень выше.
            result.extend([{**user, "children": children}] if user else children)
        return result

    return [
        {
            "id": group.id,
            "name": group.name,
            "color": group.color,
            "companyWide": group.company_id is not None,
            "canEdit": can_edit(group),
            "stages": [{"days": stage["days"], "members": tree(stage["members"])} for stage in group.route or []],
        }
        for group in groups
    ]


# --------------------------------------------------------------------------
# Загрузка и запись
# --------------------------------------------------------------------------

def load(approval_id, lock=False):
    """(approval, stages, members) или None. lock — на время изменения."""
    query = ApprovalDbTable.query.filter_by(id=approval_id)
    if lock:
        query = query.with_for_update().populate_existing()
    approval = query.first()
    if approval is None:
        return None
    stages = (
        ApprovalStageDbTable.query.filter_by(approval_id=approval.id)
        .order_by(ApprovalStageDbTable.position.asc())
        .populate_existing()
        .all()
    )
    members = (
        ApprovalMemberDbTable.query.filter_by(approval_id=approval.id)
        .order_by(ApprovalMemberDbTable.id.asc())
        .populate_existing()
        .all()
    )
    return approval, stages, members


def add_event(approval, kind, user_id=None, member_user_id=None, text=None):
    db.session.add(
        ApprovalEventDbTable(
            approval_id=approval.id,
            kind=kind,
            user_id=user_id,
            member_user_id=member_user_id,
            text=text,
            round=approval.round,
        )
    )


def task_fingerprint(task):
    if getattr(task, "request_id", None):
        answers = json.dumps(task.answers, ensure_ascii=False, sort_keys=True)
        return flow.content_fingerprint(task.name, None, None, [(0, "", answers)], [])
    documents = [
        (doc.id, doc.title, doc.content_json or doc.description)
        for doc in list_documents(task.id)
    ]
    subtasks = (
        db.session.query(TaskDbTable.id, TaskDbTable.name, TaskDbTable.date_from, TaskDbTable.date_to)
        .join(TaskToTaskLinkDbTable, TaskToTaskLinkDbTable.slave_task_id == TaskDbTable.id)
        .filter(TaskToTaskLinkDbTable.master_task_id == task.id, TaskDbTable.deleted.is_(False))
        .all()
    )
    return flow.content_fingerprint(
        task.name, task.date_from, task.date_to, documents, [tuple(row) for row in subtasks]
    )


def create(task, author_id, route, note):
    """route — из parse_route. Возвращает (approval, уведомления)."""
    approval = ApprovalDbTable(
        task_id=task.id,
        request_id=getattr(task, "request_id", None),
        author_id=author_id,
        status=flow.ACTIVE,
        note=note,
        round=1,
        fingerprint=task_fingerprint(task),
    )
    db.session.add(approval)
    db.session.flush()
    stages, members = [], []

    def add(stage, nodes, parent_id):
        for node in nodes:
            member = ApprovalMemberDbTable(
                approval_id=approval.id, stage_id=stage.id, user_id=node["userId"], parent_id=parent_id
            )
            db.session.add(member)
            members.append(member)
            if node["children"]:
                db.session.flush()
                add(stage, node["children"], member.id)

    for position, spec in enumerate(route):
        stage = ApprovalStageDbTable(
            approval_id=approval.id, position=position, days=spec["days"], status=flow.WAITING
        )
        db.session.add(stage)
        db.session.flush()
        stages.append(stage)
        add(stage, spec["members"], None)
    notices = flow.start(approval, stages, members, datetime.now())
    add_event(approval, "started", user_id=author_id, text=note)
    return approval, notices


# --------------------------------------------------------------------------
# Ответы клиенту
# --------------------------------------------------------------------------

def serialize_users(user_ids):
    if not user_ids:
        return {}
    return {
        str(user.id): {"userId": user.id, "name": user.first_name or "", "userPic": user.user_pic}
        for user in UserDbTable.query.filter(UserDbTable.id.in_(list(user_ids))).all()
    }


def _iso(value):
    return value.isoformat() if value else None


def serialize(approval, stages, members, user_id, task):
    events = (
        ApprovalEventDbTable.query.filter_by(approval_id=approval.id)
        .order_by(ApprovalEventDbTable.id.asc())
        .all()
    )
    now = datetime.now()
    stage = flow.current_stage(stages)
    mine = flow.pending_for_user(stages, members, user_id) if approval.status == flow.ACTIVE else []
    is_author = approval.author_id == user_id
    my_due = min((item.due_at for item in mine if item.due_at), default=None)
    due_at = my_due or (stage.due_at if stage is not None and approval.status == flow.ACTIVE else None)
    user_ids = {approval.author_id} | {item.user_id for item in members}
    user_ids |= {event.user_id for event in events if event.user_id}
    plan = assignments.plan(
        TaskAssignmentDbTable.query.filter_by(approval_id=approval.id)
        .order_by(TaskAssignmentDbTable.id.asc())
        .all()
    )
    return {
        "id": approval.id,
        "taskId": task.id,
        "requestId": approval.request_id,
        "projectId": task.project_id,
        "taskName": task.name,
        "authorId": approval.author_id,
        "status": approval.status,
        "note": approval.note,
        "round": approval.round,
        "createdAt": _iso(approval.created_at),
        "finishedAt": _iso(approval.finished_at),
        "dueAt": _iso(due_at),
        "daysLeft": flow.days_left(due_at, now),
        "taskChanged": bool(approval.fingerprint) and approval.fingerprint != task_fingerprint(task),
        "stages": [
            {
                "id": item.id,
                "position": item.position,
                "days": item.days,
                "status": item.status,
                "dueAt": _iso(item.due_at),
                "members": [
                    {
                        "id": member.id,
                        "userId": member.user_id,
                        "parentId": member.parent_id,
                        "decision": member.decision,
                        "decidedAt": _iso(member.decided_at),
                        "dueAt": _iso(member.due_at),
                    }
                    for member in flow.stage_members(members, item)
                ],
            }
            for item in stages
        ],
        "events": [
            {
                "id": event.id,
                "kind": event.kind,
                "userId": event.user_id,
                "memberUserId": event.member_user_id,
                "text": event.text,
                "round": event.round,
                "createdAt": _iso(event.created_at),
            }
            for event in events
        ],
        "users": serialize_users(user_ids),
        "assignments": plan,
        "my": {
            "isAuthor": is_author,
            "canDecide": bool(mine),
            "canDelegate": bool(mine),
            "canComment": is_author or any(item.user_id == user_id for item in members),
            "canWithdraw": is_author and approval.status in (flow.ACTIVE, flow.REJECTED),
            "canResend": is_author and approval.status == flow.REJECTED,
            "canSendAssignments": is_author
            and approval.status == flow.APPROVED
            and any(item["status"] in assignments.SENDABLE for item in plan),
        },
    }


def list_for_user(user_id, scope, include_requests=False):
    """scope: pending — ждут моего решения; mine — запущенные мной; done — завершённые.

    include_requests: старые приложения ждут у каждой строки taskId, поэтому заявки
    отдаются только по явной просьбе.
    """
    due_by_approval = {}
    conditions = []
    if scope == "pending":
        rows = (
            db.session.query(ApprovalMemberDbTable.approval_id, db.func.min(ApprovalMemberDbTable.due_at))
            .join(ApprovalStageDbTable, ApprovalStageDbTable.id == ApprovalMemberDbTable.stage_id)
            .join(ApprovalDbTable, ApprovalDbTable.id == ApprovalMemberDbTable.approval_id)
            .filter(
                ApprovalMemberDbTable.user_id == user_id,
                ApprovalMemberDbTable.decision.is_(None),
                ApprovalStageDbTable.status == flow.ACTIVE,
                ApprovalDbTable.status == flow.ACTIVE,
            )
            .group_by(ApprovalMemberDbTable.approval_id)
            .all()
        )
        due_by_approval = dict(rows)
        conditions.append(ApprovalDbTable.id.in_(list(due_by_approval) or [0]))
    elif scope == "mine":
        # Отклонённое, после которого по задаче отправили новый маршрут, уже не ждёт автора.
        newer = db.aliased(ApprovalDbTable)
        replaced = db.session.query(newer.id).filter(
            db.or_(
                newer.task_id == ApprovalDbTable.task_id,
                newer.request_id == ApprovalDbTable.request_id,
            ),
            newer.id > ApprovalDbTable.id,
            newer.status != flow.WITHDRAWN,
        )
        conditions.extend((
            ApprovalDbTable.author_id == user_id,
            ApprovalDbTable.status.in_([flow.ACTIVE, flow.REJECTED]),
            ~replaced.exists(),
        ))
    else:
        # Отозванное доступа к задаче не даёт, поэтому остальным участникам его не показываем.
        conditions.extend((
            _participant_filter(user_id),
            db.or_(
                ApprovalDbTable.status.in_([flow.APPROVED, flow.REJECTED]),
                db.and_(ApprovalDbTable.status == flow.WITHDRAWN, ApprovalDbTable.author_id == user_id),
            ),
        ))
    rows = [
        (approval, task, project)
        for approval, task, project in (
            db.session.query(ApprovalDbTable, TaskDbTable, ProjectDbTable)
            .join(TaskDbTable, TaskDbTable.id == ApprovalDbTable.task_id)
            .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
            .filter(TaskDbTable.deleted.is_(False), ProjectDbTable.deleted.isnot(True), *conditions)
            .order_by(ApprovalDbTable.id.desc())
            .limit(LIST_LIMIT)
        )
    ]
    if include_requests:
        query = (
            db.session.query(ApprovalDbTable, RequestDbTable, ProjectDbTable)
            .join(RequestDbTable, RequestDbTable.id == ApprovalDbTable.request_id)
            .outerjoin(ProjectDbTable, ProjectDbTable.id == RequestDbTable.project_id)
            .filter(*conditions)
            .order_by(ApprovalDbTable.id.desc())
            .limit(LIST_LIMIT)
        )
        rows += [(approval, request_subject(row), project) for approval, row, project in query]
        rows = sorted(rows, key=lambda row: row[0].id, reverse=True)[:LIST_LIMIT]

    if scope != "pending" and rows:
        due_by_approval = dict(
            db.session.query(ApprovalStageDbTable.approval_id, ApprovalStageDbTable.due_at)
            .filter(
                ApprovalStageDbTable.approval_id.in_([approval.id for approval, _, _ in rows]),
                ApprovalStageDbTable.status == flow.ACTIVE,
            )
            .all()
        )
    now = datetime.now()
    items = []
    for approval, task, project in rows:
        due_at = due_by_approval.get(approval.id) if approval.status == flow.ACTIVE else None
        items.append(
            {
                "id": approval.id,
                "taskId": task.id,
                "requestId": approval.request_id,
                "taskName": task.name,
                "projectId": task.project_id,
                "projectName": project.name if project else None,
                "authorId": approval.author_id,
                "status": approval.status,
                "createdAt": _iso(approval.created_at),
                "finishedAt": _iso(approval.finished_at),
                "dueAt": _iso(due_at),
                "daysLeft": flow.days_left(due_at, now),
            }
        )
    if scope == "pending":
        items.sort(key=lambda item: item["dueAt"] or "")
    return {"items": items, "users": serialize_users({item["authorId"] for item in items})}


# --------------------------------------------------------------------------
# Уведомления
# --------------------------------------------------------------------------

def participant_ids(approval, members):
    return {approval.author_id} | {item.user_id for item in members}

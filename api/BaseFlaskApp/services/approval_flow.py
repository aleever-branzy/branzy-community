"""Правила согласования: этапы, решения, сроки.

Только стандартная библиотека и никаких запросов: функции меняют переданные объекты
(approval, stages, members), а базу читает и пишет вызывающий. Этот же файл загружает
SchedulerFlaskApp (согласование по умолчанию), поэтому импорты из BaseFlaskApp сюда
добавлять нельзя.

approval: status, round, finished_at
stage:    id, position, days, status, started_at, due_at, finished_at
member:   id, stage_id, user_id, parent_id, due_at, decision, decided_at, reminded_at

Этапы идут по очереди, люди внутри этапа — параллельно. Исход этапа определяют только
те, кого поставил автор (parent_id пуст). Те, кому расписали, дают визы; их отказ
учитывается лишь когда расписавший промолчал до конца своего срока.
"""

import hashlib
import json
from collections import namedtuple
from datetime import datetime, timedelta

ACTIVE = "active"
APPROVED = "approved"
REJECTED = "rejected"
WITHDRAWN = "withdrawn"
WAITING = "waiting"

# Решения человека. auto — «согласовано по умолчанию» (срок вышел), auto_rejected —
# срок вышел у расписавшего, а кто-то из его людей отказал.
AUTO = "auto"
AUTO_REJECTED = "auto_rejected"
NEGATIVE = (REJECTED, AUTO_REJECTED)

MAX_STAGES = 10
MAX_MEMBERS_PER_STAGE = 50
MAX_STAGE_DAYS = 30
MAX_DELEGATION_DEPTH = 3
REMIND_BEFORE = timedelta(hours=24)
KAFKA_TOPIC = "approval-events"

# kind: assigned | auto | approved | rejected; user_id None — адресат автор согласования
Notice = namedtuple("Notice", "kind user_id")


class ApprovalError(ValueError):
    """Действие невозможно в текущем состоянии согласования; текст — код для клиента."""


def add_working_days(start: datetime, days: int) -> datetime:
    """Срок через days рабочих дней (пн–пт). Начатое в выходной считается с понедельника."""
    moment = start
    if moment.weekday() >= 5:
        moment = (moment + timedelta(days=7 - moment.weekday())).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
    left = days
    while left > 0:
        moment += timedelta(days=1)
        if moment.weekday() < 5:
            left -= 1
    return moment


def ordered(stages):
    return sorted(stages, key=lambda stage: stage.position)


def current_stage(stages):
    return next((stage for stage in stages if stage.status == ACTIVE), None)


def stage_members(members, stage):
    return [member for member in members if member.stage_id == stage.id]


def depth_of(member, members):
    by_id = {item.id: item for item in members}
    depth = 0
    node = member
    while node.parent_id is not None and node.parent_id in by_id and depth < 100:
        node = by_id[node.parent_id]
        depth += 1
    return depth


def descendants(member, members):
    found, frontier = [], [member.id]
    while frontier:
        children = [item for item in members if item.parent_id in frontier]
        found.extend(children)
        frontier = [item.id for item in children]
    return found


def pending_for_user(stages, members, user_id):
    """Строки пользователя в текущем этапе, где от него ещё ждут решения."""
    stage = current_stage(stages)
    if stage is None:
        return []
    return [
        member
        for member in stage_members(members, stage)
        if member.user_id == user_id and member.decision is None
    ]


def _activate(stage, members, now):
    stage.status = ACTIVE
    stage.started_at = now
    stage.finished_at = None
    stage.due_at = add_working_days(now, stage.days)
    notices = []
    for member in stage_members(members, stage):
        if member.decision is None:
            member.due_at = stage.due_at
            member.reminded_at = None
            notices.append(Notice("assigned", member.user_id))
    return notices


def start(approval, stages, members, now):
    if not stages:
        raise ApprovalError("no_stages")
    approval.status = ACTIVE
    approval.finished_at = None
    return _activate(ordered(stages)[0], members, now)


def advance(approval, stages, members, now):
    """Закрывает текущий этап, когда ответили все поставленные автором."""
    stage = current_stage(stages)
    if approval.status != ACTIVE or stage is None:
        return []
    roots = [item for item in stage_members(members, stage) if item.parent_id is None]
    if any(item.decision is None for item in roots):
        return []

    stage.finished_at = now
    if any(item.decision in NEGATIVE for item in roots):
        stage.status = REJECTED
        approval.status = REJECTED
        approval.finished_at = now
        return [Notice("rejected", None)]

    stage.status = APPROVED
    following = next((item for item in ordered(stages) if item.status == WAITING), None)
    if following is not None:
        return _activate(following, members, now)
    approval.status = APPROVED
    approval.finished_at = now
    return [Notice("approved", None)]


def decide(approval, stages, members, user_id, decision, now):
    """Личное решение. Возвращает (строки с новым решением, уведомления)."""
    if decision not in (APPROVED, REJECTED):
        raise ApprovalError("bad_decision")
    if approval.status != ACTIVE:
        raise ApprovalError("not_active")
    mine = pending_for_user(stages, members, user_id)
    if not mine:
        raise ApprovalError("not_your_turn")
    for member in mine:
        member.decision = decision
        member.decided_at = now
    return mine, advance(approval, stages, members, now)


def delegation_due(approval, stages, members, parent, user_ids, days, now):
    """Проверяет переадресацию и возвращает (новые user_id, их срок)."""
    stage = current_stage(stages)
    if approval.status != ACTIVE or stage is None or parent.stage_id != stage.id:
        raise ApprovalError("not_active")
    if parent.decision is not None:
        raise ApprovalError("already_decided")
    if depth_of(parent, members) >= MAX_DELEGATION_DEPTH:
        raise ApprovalError("too_deep")
    present = {item.user_id for item in stage_members(members, stage)}
    new_ids = [uid for uid in dict.fromkeys(user_ids) if uid not in present]
    if not new_ids:
        raise ApprovalError("already_in_stage")
    if len(present) + len(new_ids) > MAX_MEMBERS_PER_STAGE:
        raise ApprovalError("too_many_members")
    due_at = parent.due_at
    if days is not None:
        due_at = min(due_at, add_working_days(now, days))
    return new_ids, due_at


def expire(approval, stages, members, now):
    """Срок вышел: молчание — согласие. Возвращает (строки с новым решением, уведомления)."""
    stage = current_stage(stages)
    if approval.status != ACTIVE or stage is None:
        return [], []
    overdue = [
        member
        for member in stage_members(members, stage)
        if member.decision is None and member.due_at is not None and member.due_at <= now
    ]
    # Сначала самые глубокие: расписавший должен увидеть итог своих людей.
    overdue.sort(key=lambda item: depth_of(item, members), reverse=True)
    notices = []
    for member in overdue:
        refused = any(item.decision in NEGATIVE for item in descendants(member, members))
        member.decision = AUTO_REJECTED if refused else AUTO
        member.decided_at = now
        notices.append(Notice(AUTO, member.user_id))
    if not overdue:
        return [], []
    return overdue, notices + advance(approval, stages, members, now)


def resend(approval, stages, members, now):
    """Повторная отправка после отказа: с того же этапа, прежние согласия сохраняются."""
    if approval.status != REJECTED:
        raise ApprovalError("not_rejected")
    stage = next((item for item in stages if item.status == REJECTED), None)
    if stage is None:
        raise ApprovalError("not_rejected")
    for member in stage_members(members, stage):
        if member.decision in NEGATIVE:
            member.decision = None
            member.decided_at = None
    approval.status = ACTIVE
    approval.finished_at = None
    approval.round += 1
    return _activate(stage, members, now)


def withdraw(approval, now):
    if approval.status not in (ACTIVE, REJECTED):
        raise ApprovalError("not_active")
    approval.status = WITHDRAWN
    approval.finished_at = now


def due_reminders(approval, stages, members, now):
    """Кому пора напомнить: за сутки до срока, но не раньше середины отведённого времени."""
    stage = current_stage(stages)
    if approval.status != ACTIVE or stage is None or stage.started_at is None:
        return []
    result = []
    for member in stage_members(members, stage):
        if member.decision is not None or member.reminded_at is not None or member.due_at is None:
            continue
        middle = stage.started_at + (member.due_at - stage.started_at) / 2
        if max(member.due_at - REMIND_BEFORE, middle) <= now < member.due_at:
            result.append(member)
    return result


def kafka_events(approval, task, notices, actor_name=None):
    """События для MessageNotificationKafka: по одному на адресата и вид."""
    events, seen = [], set()
    for notice in notices:
        user_id = notice.user_id or approval.author_id
        if (notice.kind, user_id) in seen:
            continue
        seen.add((notice.kind, user_id))
        event = {
            "type": notice.kind,
            "approval_id": approval.id,
            "task_id": task.id,
            "project_id": task.project_id,
            "task_name": task.name,
            "user_id": user_id,
            "actor_name": actor_name or "",
        }
        # У согласования заявки task_id пуст, а получатель открывает саму заявку.
        if getattr(task, "request_id", None):
            event["request_id"] = task.request_id
        events.append(event)
    return events


def days_left(due_at, now):
    """Целых календарных дней до срока; 0 — срок сегодня."""
    if due_at is None:
        return None
    return max((due_at.date() - now.date()).days, 0)


def content_fingerprint(name, date_from, date_to, documents, subtasks):
    """Отпечаток того, что согласуют: по нему видно, что задачу изменили после отправки.

    documents — [(id, title, content)], subtasks — [(id, name, date_from, date_to)].
    """
    payload = [
        name or "",
        str(date_from or ""),
        str(date_to or ""),
        sorted([doc_id, title or "", content or ""] for doc_id, title, content in documents),
        sorted([task_id, title or "", str(a or ""), str(b or "")] for task_id, title, a, b in subtasks),
    ]
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

"""Сроки согласований: напоминание перед сроком и «согласовано по умолчанию» после.

Правила — те же, что у API: BaseFlaskApp/services/approval_flow.py (раскладка на проде
совпадает с репозиторием). Повторный запуск ничего не дублирует: решённые строки и
отправленные напоминания отмечены в базе.
"""
import importlib.util
import logging
import os
from types import SimpleNamespace
from datetime import datetime

from db_config.config import (
    ApprovalDbTable,
    ApprovalEventDbTable,
    ApprovalMemberDbTable,
    ApprovalStageDbTable,
    ProjectDbTable,
    RequestDbTable,
    TaskDbTable,
    db,
)
from kafka_producer import _get_producer

log = logging.getLogger("main_server")

_FLOW_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "BaseFlaskApp", "services", "approval_flow.py"
)
_spec = importlib.util.spec_from_file_location("approval_flow", _FLOW_PATH)
flow = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(flow)


def _candidate_ids(now):
    """Идущие согласования, где у кого-то срок вышел или наступает в пределах суток."""
    rows = (
        db.session.query(ApprovalDbTable.id)
        .join(ApprovalMemberDbTable, ApprovalMemberDbTable.approval_id == ApprovalDbTable.id)
        .join(ApprovalStageDbTable, ApprovalStageDbTable.id == ApprovalMemberDbTable.stage_id)
        .outerjoin(TaskDbTable, TaskDbTable.id == ApprovalDbTable.task_id)
        .outerjoin(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .filter(
            ApprovalDbTable.status == flow.ACTIVE,
            ApprovalStageDbTable.status == flow.ACTIVE,
            ApprovalMemberDbTable.decision.is_(None),
            ApprovalMemberDbTable.due_at <= now + flow.REMIND_BEFORE,
            db.or_(
                ApprovalDbTable.request_id.isnot(None),
                db.and_(TaskDbTable.deleted.is_(False), ProjectDbTable.deleted.isnot(True)),
            ),
        )
        .distinct()
        .all()
    )
    return [approval_id for (approval_id,) in rows]


def _process_one(approval_id, now):
    """Одна транзакция на согласование. Возвращает (события для Kafka, решено по сроку)."""
    # skip_locked: человек как раз принимает решение — вернёмся через минуту.
    approval = (
        ApprovalDbTable.query.filter_by(id=approval_id, status=flow.ACTIVE)
        .with_for_update(skip_locked=True)
        .populate_existing()
        .first()
    )
    if approval is None:
        db.session.rollback()
        return [], 0
    stages = ApprovalStageDbTable.query.filter_by(approval_id=approval.id).populate_existing().all()
    members = ApprovalMemberDbTable.query.filter_by(approval_id=approval.id).populate_existing().all()
    if approval.request_id is None:
        task = db.session.get(TaskDbTable, approval.task_id)
    else:
        row = db.session.get(RequestDbTable, approval.request_id)
        task = SimpleNamespace(
            id=None, request_id=row.id, project_id=row.project_id, name=row.title
        )

    decided, notices = flow.expire(approval, stages, members, now)
    for member in decided:
        db.session.add(
            ApprovalEventDbTable(
                approval_id=approval.id,
                kind=member.decision,
                member_user_id=member.user_id,
                round=approval.round,
            )
        )
    for member in flow.due_reminders(approval, stages, members, now):
        member.reminded_at = now
        notices.append(flow.Notice("reminder", member.user_id))
    events = flow.kafka_events(approval, task, notices)
    db.session.commit()
    return events, len(decided)


def process_approval_deadlines(now=None):
    now = now or datetime.now()
    published = decided = 0
    producer = None
    for approval_id in _candidate_ids(now):
        try:
            events, count = _process_one(approval_id, now)
        except Exception:
            db.session.rollback()
            log.exception("Approval deadline failed: approval_id=%s", approval_id)
            continue
        decided += count
        for event in events:
            try:
                if producer is None:
                    producer = _get_producer()
                producer.send(flow.KAFKA_TOPIC, value=event).get(timeout=5)
                published += 1
            except Exception:
                log.exception("Approval publish failed: approval_id=%s", approval_id)
    if decided or published:
        log.info("Approval deadlines processed: decided=%s events=%s", decided, published)
    return {"decided": decided, "events": published}

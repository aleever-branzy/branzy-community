"""Заявки по формам: ответы, отправка, доступ и превращение в задачу.

Статус не хранится, а читается из submitted_at и согласования (status_of). Задача
создаётся один раз, после полного согласования (materialize).
"""

import html
import json
import uuid
from datetime import date, datetime

from flask import current_app

from db_config.config import (
    ApprovalDbTable,
    ColumnDbTable,
    CompanyManagementDbTable,
    FileDbTable,
    RequestDbTable,
    RequestFormDbTable,
    TaskDbTable,
    TeamMemberDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    db,
)
from services import approval_flow as flow
from services import approvals
from services import request_forms
from services.companies import is_company_admin
from services.task_documents import ensure_main_document
from support_functions import _safe_kafka_send

DRAFT = "draft"
ON_APPROVAL = "on_approval"
REJECTED = "rejected"
WITHDRAWN = "withdrawn"
APPROVED = "approved"
# Пока заявку согласуют или уже согласовали, ответы менять нельзя.
EDITABLE = (DRAFT, REJECTED, WITHDRAWN)
SUBMITTABLE = (DRAFT, WITHDRAWN)

MAX_TITLE = 200
MAX_NUMBER = 10**12
MAX_TEXT = 2000
LIST_LIMIT = 200


class RequestError(ValueError):
    """Действие с заявкой невозможно; текст — код для клиента."""


# --------------------------------------------------------------------------
# Статус и доступ
# --------------------------------------------------------------------------

def current_approval(request_row):
    """Согласование последней отправки; прошлые отправки не в счёт."""
    if request_row.submitted_at is None:
        return None
    return (
        ApprovalDbTable.query.filter(
            ApprovalDbTable.request_id == request_row.id,
            ApprovalDbTable.created_at >= request_row.submitted_at,
        )
        .order_by(ApprovalDbTable.id.desc())
        .first()
    )


def status_of(request_row):
    if request_row.submitted_at is None:
        return DRAFT
    approval = current_approval(request_row)
    if approval is None:
        return APPROVED
    return {flow.ACTIVE: ON_APPROVAL, flow.REJECTED: REJECTED, flow.WITHDRAWN: WITHDRAWN}.get(
        approval.status, APPROVED
    )


def _team_user_ids(team_ids):
    if not team_ids:
        return set()
    return {
        user_id
        for (user_id,) in db.session.query(TeamMemberDbTable.user_id).filter(
            TeamMemberDbTable.team_id.in_(team_ids)
        )
    }


def executor_ids(request_row):
    """Люди и нынешний состав команд; только действующие сотрудники компании."""
    executors = request_row.executors or {}
    ids = set(executors.get("userIds") or []) | _team_user_ids(executors.get("teamIds") or [])
    return request_forms.company_member_ids(request_row.company_id, ids)


def can_edit(request_row, user_id):
    return request_row.author_id == user_id and status_of(request_row) in EDITABLE


def can_read(request_row, user_id):
    if request_row.author_id == user_id:
        return True
    # Черновик виден только автору.
    if request_row.submitted_at is None:
        return False
    if is_company_admin(user_id, request_row.company_id):
        return True
    ids = [row.id for row in ApprovalDbTable.query.filter(
        ApprovalDbTable.request_id == request_row.id, ApprovalDbTable.status != flow.WITHDRAWN
    )]
    if any(approvals.is_participant(approval_id, user_id) for approval_id in ids):
        return True
    executors = request_row.executors or {}
    if user_id in set(executors.get("userIds") or []) | _team_user_ids(executors.get("teamIds") or []):
        return True
    if request_row.task_id is None:
        return False
    task = db.session.get(TaskDbTable, request_row.task_id)
    return task is not None and (
        UserProjectLinkDbTable.query.filter_by(project_id=task.project_id, user_id=user_id).first()
        is not None
    )


# --------------------------------------------------------------------------
# Ответы
# --------------------------------------------------------------------------

def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _clean_value(question, value):
    """Значение по типу вопроса; пустое — None."""
    if value is None or value == "":
        return None
    if question["type"] == "select":
        if value not in [option["name"] for option in question.get("options", [])]:
            raise RequestError("bad_answer")
        return value
    if question["type"] == "text":
        if not isinstance(value, str) or len(value.strip()) > MAX_TEXT:
            raise RequestError("bad_answer")
        return value.strip() or None
    # Целое число; из формы оно приходит и строкой.
    if isinstance(value, str):
        try:
            value = int(value.strip())
        except ValueError:
            raise RequestError("bad_answer")
    if not _is_int(value) or abs(value) > MAX_NUMBER:
        raise RequestError("bad_answer")
    return value


def answered(tree):
    """Отвеченные вопросы по выбранному пути, сверху вниз."""
    for question in tree or []:
        value = question.get("value")
        if value is None:
            continue
        yield question
        for option in question.get("options", []):
            if option["name"] == value:
                yield from answered(option["questions"])


def set_answers(request_row, questions, values, *, complete):
    """Снимок дерева с ответами и заголовок.

    Значения есть только у вопросов выбранного пути; чужие ветки не спрашиваются.
    complete — на все вопросы пути должен быть ответ.
    """
    if not isinstance(values, dict):
        raise RequestError("bad_answers")

    def fill(items, visible):
        result = []
        for question in items:
            value = _clean_value(question, values.get(question["id"])) if visible else None
            if visible and complete and value is None:
                raise RequestError("answer_required")
            node = {**question, "value": value}
            if question["type"] == "select":
                node["options"] = [
                    {**option, "questions": fill(option["questions"], visible and option["name"] == value)}
                    for option in question["options"]
                ]
            result.append(node)
        return result

    request_row.answers = fill(questions, True)
    # Свободный текст в заголовок не идёт: он длинный и не различает заявки.
    path = " / ".join(str(item["value"]) for item in answered(request_row.answers) if item["type"] != "text")
    request_row.title = (f"{request_row.form_name}: {path}" if path else "")[:MAX_TITLE]
    request_row.updated_at = datetime.now()


def values_of(request_row):
    return {item["id"]: item["value"] for item in answered(request_row.answers)}


def available_form(form_id, company_id):
    form = RequestFormDbTable.query.filter_by(
        id=form_id, company_id=company_id, enabled=True, deleted_at=None
    ).first()
    if form is None or request_forms.live_project(form.project_id) is None:
        raise RequestError("form_unavailable")
    return form


def apply_form(request_row, form):
    """Копия настроек формы: правки формы не меняют заявки, которые уже идут."""
    request_row.form_name = form.name
    request_row.project_id = form.project_id
    request_row.column_id = form.column_id
    request_row.priority = form.priority
    request_row.term_days = form.term_days
    request_row.executors = form.executors or {}


def submit(request_row):
    """Отправляет по треку формы. Возвращает (approval или None, уведомления). Без commit."""
    if status_of(request_row) not in SUBMITTABLE:
        raise RequestError("not_submittable")
    form = available_form(request_row.form_id, request_row.company_id)
    try:
        request_forms.check_ready(form)
        route = request_forms.parse_route(form.route or [], form.company_id)
    except request_forms.RequestFormError:
        # Трек или исполнители устарели: заявитель это не исправит, нужен администратор.
        raise RequestError("form_broken")
    apply_form(request_row, form)
    questions = request_forms.parse_questions(form.questions)
    set_answers(request_row, questions, values_of(request_row), complete=True)
    request_row.submitted_at = datetime.now()
    request_row.error = None
    db.session.flush()
    if not route:
        return None, []
    return approvals.create(
        approvals.request_subject(request_row), request_row.author_id, route, None
    )


# --------------------------------------------------------------------------
# Ответы клиенту
# --------------------------------------------------------------------------

def _iso(value):
    return value.isoformat() if value else None


def files_of(request_row):
    return FileDbTable.query.filter_by(source="request", source_id=request_row.id).order_by(FileDbTable.id).all()


def serialize_item(request_row):
    return {
        "id": request_row.id,
        "formId": request_row.form_id,
        "formName": request_row.form_name,
        "title": request_row.title,
        "status": status_of(request_row),
        "authorId": request_row.author_id,
        "createdAt": _iso(request_row.created_at),
        "submittedAt": _iso(request_row.submitted_at),
        "taskId": request_row.task_id,
    }


def serialize(request_row, user_id):
    approval = current_approval(request_row)
    approval_data = None
    if approval is not None:
        _, stages, members = approvals.load(approval.id)
        approval_data = approvals.serialize(
            approval, stages, members, user_id, approvals.request_subject(request_row)
        )
    status = status_of(request_row)
    own = request_row.author_id == user_id
    return {
        **serialize_item(request_row),
        "projectId": request_row.project_id,
        "task": task_progress(request_row),
        "answers": request_row.answers or [],
        "error": request_row.error,
        "files": [{"fileId": item.id, "name": item.name} for item in files_of(request_row)],
        "approval": approval_data,
        "users": approvals.serialize_users({request_row.author_id}),
        "my": {
            "isAuthor": own,
            "canEdit": own and status in EDITABLE,
            "canSubmit": own and status in SUBMITTABLE,
            "canDelete": own and status == DRAFT,
        },
    }


def list_for_user(user_id, company_id, scope):
    """mine — поданные мной (и черновики); all — администратору все отправленные,
    остальным те, где они согласующие или исполнители."""
    query = RequestDbTable.query.filter(RequestDbTable.company_id == company_id)
    if scope == "mine":
        query = query.filter(RequestDbTable.author_id == user_id)
    else:
        query = query.filter(RequestDbTable.submitted_at.isnot(None))
        if not is_company_admin(user_id, company_id):
            participating = db.session.query(ApprovalDbTable.request_id).filter(
                ApprovalDbTable.request_id.isnot(None),
                ApprovalDbTable.status != flow.WITHDRAWN,
                approvals._participant_filter(user_id),
            )
            team_ids = [
                team_id
                for (team_id,) in db.session.query(TeamMemberDbTable.team_id).filter_by(user_id=user_id)
            ]
            conditions = [
                RequestDbTable.id.in_(participating),
                RequestDbTable.executors["userIds"].contains([user_id]),
            ]
            conditions += [RequestDbTable.executors["teamIds"].contains([team_id]) for team_id in team_ids]
            query = query.filter(db.or_(*conditions))
    rows = query.order_by(RequestDbTable.id.desc()).limit(LIST_LIMIT).all()
    return {
        "items": [serialize_item(row) for row in rows],
        "users": approvals.serialize_users({row.author_id for row in rows}),
    }


# --------------------------------------------------------------------------
# Задача из согласованной заявки
# --------------------------------------------------------------------------

def _block(block_type, **data):
    return {"id": f"b_{uuid.uuid4().hex}", "type": block_type, **data}


def _span_html(span):
    out = html.escape(span.get("text", ""), quote=False).replace("\n", "<br>")
    if "bold" in span.get("marks", []):
        out = f"<strong>{out}</strong>"
    if span.get("href"):
        out = f'<a href="{html.escape(span["href"])}" target="_blank" rel="noreferrer noopener">{out}</a>'
    return out


def _render(blocks):
    out = ""
    for block in blocks:
        if block["type"] == "attachment":
            out += (
                f'<attachment data-id="{block["fileId"]}" data-kind="{block["kind"]}" '
                f'data-url="{block["url"]}" data-preview-url="{block.get("previewUrl", "")}" '
                f'data-name="{html.escape(block["name"])}" data-size="{block["size"]}" '
                f'data-mime=""></attachment>'
            )
        else:
            out += "<p>" + "".join(_span_html(span) for span in block["content"]) + "</p>"
    return out


def _attachment_block(file_item):
    kind = "image" if (file_item.meta or {}).get("imagePreview") else "file"
    extra = {"previewUrl": f"/api/view_image/{file_item.id}"} if kind == "image" else {}
    return _block(
        "attachment", fileId=file_item.id, kind=kind, name=file_item.name or "file",
        url=f"/api/download_file/{file_item.id}", size=(file_item.meta or {}).get("size") or 0, **extra,
    )


def _description(request_row, files):
    """Первый абзац — источник задачи, дальше ответы и вложения."""
    base = str(current_app.config.get("PUBLIC_HOST") or "https://branzy.app").rstrip("/")
    author = db.session.get(UserDbTable, request_row.author_id)
    approval = current_approval(request_row)
    when = (
        f"согласовано {approval.finished_at:%d.%m.%Y}"
        if approval is not None and approval.finished_at
        else f"подана {request_row.submitted_at:%d.%m.%Y}"
    )
    blocks = [
        _block("paragraph", content=[
            {"text": "Источник: ", "marks": ["bold"]},
            {"text": f"заявка №{request_row.id} «{request_row.title}»",
             "href": f"{base}/web_app/requests?request={request_row.id}"},
            {"text": f" ({request_row.form_name}), заявитель — "
                     f"{(author.first_name if author else '') or '—'}, {when}."},
        ])
    ]
    for item in answered(request_row.answers):
        blocks.append(_block("paragraph", content=[
            {"text": f"{item['label']}: ", "marks": ["bold"]},
            {"text": str(item["value"])},
        ]))
    blocks += [_attachment_block(item) for item in files]
    return _render(blocks), json.dumps({"version": 1, "blocks": blocks}, ensure_ascii=False)


def _copy_files(request_row, task_id):
    from services.task_recurrence import _copy_file

    copies = [_copy_file(row, task_id) for row in files_of(request_row)]
    return [copy for copy in copies if copy is not None]


def _due_date(request_row):
    """Срок задачи: term_days рабочих дней от согласования (без трека — от подачи)."""
    if not request_row.term_days:
        return None
    approval = current_approval(request_row)
    start = (approval.finished_at if approval is not None else None) or request_row.submitted_at
    return flow.add_working_days(start, request_row.term_days).date()


def task_progress(request_row):
    """Ход задачи для заявки. Доступа к самой задаче у заявителя может не быть,
    поэтому отдаём только статус и срок. None — задачи ещё нет."""
    if not request_row.task_created:
        return None
    task = db.session.get(TaskDbTable, request_row.task_id) if request_row.task_id else None
    if task is None or task.deleted:
        return {"deleted": True}
    column = db.session.get(ColumnDbTable, task.column_id) if task.column_id else None
    done = task.completed_at is not None
    return {
        "deleted": False,
        "status": column.name if column is not None else None,
        "done": done,
        "completedAt": _iso(task.completed_at),
        "dueDate": _iso(task.date_to),
        # Отрицательное — просрочено.
        "daysLeft": (task.date_to - date.today()).days if task.date_to and not done else None,
    }


def materialize(request_id):
    """Создаёт задачу из согласованной заявки. Повторный вызов ничего не делает.

    Коммитит. Возвращает id задачи или None.
    """
    # Импорт внутри: роуты сами импортируют этот сервис.
    from routes.api.chat_helpers import ensure_task_chat
    from routes.api.task_mutation_routes import announce_created_task, create_task_core

    row = RequestDbTable.query.filter_by(id=request_id).with_for_update().populate_existing().first()
    if row is None or row.task_created or status_of(row) != APPROVED:
        db.session.rollback()
        return row.task_id if row is not None else None
    if request_forms.live_project(row.project_id) is None:
        row.error = "project_unavailable"
        db.session.commit()
        return None

    column = ColumnDbTable.query.filter_by(id=row.column_id, project_id=row.project_id).first()
    task, _, _ = create_task_core(
        project_id=row.project_id,
        task_name=row.title or row.form_name,
        actor_user_id=row.author_id,
        column_id=column.id if column is not None and not getattr(column, "is_deleted", False) else None,
        priority=row.priority,
        date_to=_due_date(row),
        link_actor=False,
        commit=False,
    )

    executors = executor_ids(row)
    responsible = (row.executors or {}).get("responsibleUserId")
    for user_id in sorted(executors):
        db.session.add(UserTaskLinkDbTable(
            user_id=user_id, project_id=task.project_id, task_id=task.id,
            created_at=datetime.now(), is_responsible=user_id == responsible,
        ))
    db.session.flush()
    ensure_task_chat(task.id, commit=False)

    copies = _copy_files(row, task.id)
    task.count_files = len(copies)
    document = ensure_main_document(task.id, row.author_id)
    document.description, document.content_json = _description(row, copies)

    row.task_id = task.id
    row.task_created = True
    row.error = None
    events = _task_events(row, task, executors)
    db.session.commit()

    announce_created_task(task, actor_user_id=row.author_id)
    for event in events:
        _safe_kafka_send(flow.KAFKA_TOPIC, event)
    return task.id


def _task_events(row, task, executors):
    """Исполнителям — задача пришла; заявителю — создана; без исполнителей — админам."""
    base = {
        "task_id": task.id, "request_id": row.id, "project_id": task.project_id,
        "task_name": task.name, "actor_name": "",
    }
    events = [{**base, "type": "request_assigned", "user_id": user_id} for user_id in sorted(executors)]
    events.append({**base, "type": "request_task_created", "user_id": row.author_id})
    if not executors:
        events += [
            {**base, "type": "request_no_executors", "user_id": admin.user_id}
            for admin in CompanyManagementDbTable.query.filter_by(company_id=row.company_id)
        ]
    return events


def report_broken_form(request_row):
    """Заявитель форму не починит — о ней узнают администраторы компании."""
    for admin in CompanyManagementDbTable.query.filter_by(company_id=request_row.company_id):
        _safe_kafka_send(flow.KAFKA_TOPIC, {
            "type": "request_form_broken", "request_id": request_row.id, "task_id": None,
            "project_id": request_row.project_id, "task_name": request_row.form_name,
            "user_id": admin.user_id, "actor_name": "",
        })


def materialize_pending(limit=50):
    """Согласованные заявки без задачи: закрытые по сроку или упавшие при создании."""
    unfinished = db.session.query(ApprovalDbTable.id).filter(
        ApprovalDbTable.request_id == RequestDbTable.id,
        ApprovalDbTable.created_at >= RequestDbTable.submitted_at,
        ApprovalDbTable.status != flow.APPROVED,
    )
    ids = [
        request_id
        for (request_id,) in db.session.query(RequestDbTable.id)
        .filter(
            RequestDbTable.submitted_at.isnot(None),
            RequestDbTable.task_created.is_(False),
            ~unfinished.exists(),
        )
        .order_by(RequestDbTable.error.isnot(None), RequestDbTable.id)
        .limit(limit)
    ]
    created = 0
    for request_id in ids:
        try:
            created += 1 if materialize(request_id) else 0
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Request materialize failed: request_id=%s", request_id)
    return created

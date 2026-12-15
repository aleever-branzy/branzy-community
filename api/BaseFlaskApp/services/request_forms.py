"""Формы заявок: проверка настроек и ответы клиенту.

Форма живёт в компании и описывает дерево вопросов, место будущей задачи, трек
согласования и исполнителей. Вопрос — выпадающий список, целое число или свободный текст; у каждого
варианта списка могут быть свои вопросы. Выключенную форму можно сохранить без исполнителей и вопросов,
включить — только целиком исправную (check_ready).
"""

import uuid

from db_config.config import (
    ColumnDbTable,
    ProjectDbTable,
    TeamDbTable,
    TeamMemberDbTable,
    UserCompanyLinkDbTable,
    UserDbTable,
)
from services import approval_flow as flow
from services import approvals
from services.task_priority import DEFAULT_TASK_PRIORITY, PRIORITY_INT_TO_TEXT, parse_task_priority

MAX_FORMS_PER_COMPANY = 200
MAX_NAME = 100
MAX_DESCRIPTION = 4000
MAX_QUESTIONS = 200
MAX_DEPTH = 10
MAX_TERM_DAYS = 365
MAX_LABEL = 200
MAX_OPTIONS = 100
MAX_OPTION = 100
MAX_QUESTION_ID = 40
MAX_EXECUTORS = 50

QUESTION_TYPES = ("select", "number", "text")


class RequestFormError(ValueError):
    """Форму сохранить нельзя; текст — код для клиента."""


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def company_member_ids(company_id, user_ids):
    """Кто из user_ids — действующий сотрудник компании."""
    if not user_ids:
        return set()
    rows = (
        UserDbTable.query.join(UserCompanyLinkDbTable, UserCompanyLinkDbTable.user_id == UserDbTable.id)
        .filter(
            UserCompanyLinkDbTable.company_id == company_id,
            UserDbTable.id.in_(list(user_ids)),
            UserDbTable.is_active.isnot(False),
        )
        .with_entities(UserDbTable.id)
        .all()
    )
    return {user_id for (user_id,) in rows}


def parse_questions(raw):
    """Дерево вопросов от клиента → чистое дерево.

    Вопрос: {id, type: select | number | text, label, options?}; вариант: {name, questions}.
    """
    ids, total = set(), 0

    def level(items, depth):
        nonlocal total
        if not isinstance(items, list):
            raise RequestFormError("bad_questions")
        if not items:
            return []
        if depth > MAX_DEPTH:
            raise RequestFormError("too_deep")
        result = []
        for item in items:
            total += 1
            if total > MAX_QUESTIONS or not isinstance(item, dict):
                raise RequestFormError("bad_questions")
            question_id = str(item.get("id") or "").strip() or uuid.uuid4().hex[:12]
            if len(question_id) > MAX_QUESTION_ID or question_id in ids:
                raise RequestFormError("bad_questions")
            ids.add(question_id)
            kind = item.get("type")
            if kind not in QUESTION_TYPES:
                raise RequestFormError("bad_question_type")
            label = str(item.get("label") or "").strip()
            if not label or len(label) > MAX_LABEL:
                raise RequestFormError("bad_label")
            question = {"id": question_id, "type": kind, "label": label}
            if kind == "select":
                question["options"] = options(item.get("options"), depth)
            result.append(question)
        return result

    def options(items, depth):
        if not isinstance(items, list) or not 1 <= len(items) <= MAX_OPTIONS:
            raise RequestFormError("bad_options")
        result, names = [], set()
        for item in items:
            if not isinstance(item, dict):
                raise RequestFormError("bad_options")
            name = str(item.get("name") or "").strip()
            if not name or len(name) > MAX_OPTION or name.lower() in names:
                raise RequestFormError("bad_options")
            names.add(name.lower())
            result.append({"name": name, "questions": level(item.get("questions") or [], depth + 1)})
        return result

    return level(raw, 1)


def parse_route(raw, company_id):
    """Трек как у согласований, но этапов может не быть; люди — только из компании."""
    try:
        route = approvals.parse_route(raw, allow_empty=True)
    except flow.ApprovalError as error:
        raise RequestFormError(str(error))
    user_ids = approvals.route_user_ids(route)
    if user_ids - company_member_ids(company_id, user_ids):
        raise RequestFormError("unknown_user")
    return route


def _id_list(raw):
    if raw is None:
        return []
    if not isinstance(raw, list) or not all(_is_int(item) for item in raw):
        raise RequestFormError("bad_executors")
    ids = list(dict.fromkeys(raw))
    if len(ids) > MAX_EXECUTORS:
        raise RequestFormError("too_many_executors")
    return ids


def parse_executors(raw, company_id):
    if not isinstance(raw, dict):
        raise RequestFormError("bad_executors")
    user_ids = _id_list(raw.get("userIds"))
    team_ids = _id_list(raw.get("teamIds"))
    if set(user_ids) - company_member_ids(company_id, user_ids):
        raise RequestFormError("unknown_user")
    if team_ids:
        found = {
            team_id
            for (team_id,) in TeamDbTable.query.filter(
                TeamDbTable.company_id == company_id, TeamDbTable.id.in_(team_ids)
            ).with_entities(TeamDbTable.id)
        }
        if set(team_ids) - found:
            raise RequestFormError("unknown_team")
    responsible = raw.get("responsibleUserId")
    if responsible is not None:
        if not _is_int(responsible) or responsible not in set(user_ids) | _team_user_ids(team_ids):
            raise RequestFormError("bad_responsible")
    return {"userIds": user_ids, "teamIds": team_ids, "responsibleUserId": responsible}


def _team_user_ids(team_ids):
    if not team_ids:
        return set()
    return {
        user_id
        for (user_id,) in TeamMemberDbTable.query.filter(TeamMemberDbTable.team_id.in_(team_ids))
        .with_entities(TeamMemberDbTable.user_id)
    }


def live_project(project_id):
    if project_id is None:
        return None
    project = ProjectDbTable.query.filter_by(id=project_id).first()
    if project is None or project.deleted:
        return None
    return project


def apply(form, data):
    """Меняет только присланные поля. Доступ к проекту проверяет роут."""
    if "name" in data:
        name = str(data.get("name") or "").strip()
        if not name or len(name) > MAX_NAME:
            raise RequestFormError("bad_name")
        form.name = name
    if "description" in data:
        description = str(data.get("description") or "").strip()
        if len(description) > MAX_DESCRIPTION:
            raise RequestFormError("bad_description")
        form.description = description or None

    project_changed = "projectId" in data and data.get("projectId") != form.project_id
    if "projectId" in data:
        project_id = data.get("projectId")
        if not _is_int(project_id) or live_project(project_id) is None:
            raise RequestFormError("bad_project")
        form.project_id = project_id
    if project_changed and "columnId" not in data:
        form.column_id = None
    if "columnId" in data:
        column_id = data.get("columnId")
        if column_id is not None and (
            not _is_int(column_id)
            or ColumnDbTable.query.filter_by(id=column_id, project_id=form.project_id).first() is None
        ):
            raise RequestFormError("bad_column")
        form.column_id = column_id
    if "priority" in data:
        priority = parse_task_priority(data.get("priority"))
        if priority is None:
            raise RequestFormError("bad_priority")
        form.priority = priority
    elif form.priority is None:
        form.priority = DEFAULT_TASK_PRIORITY

    if "termDays" in data:
        term = data.get("termDays")
        if term is not None and (not _is_int(term) or not 1 <= term <= MAX_TERM_DAYS):
            raise RequestFormError("bad_term")
        form.term_days = term

    if "questions" in data:
        form.questions = parse_questions(data.get("questions"))
    if "route" in data:
        form.route = parse_route(data.get("route"), form.company_id)
    if "executors" in data:
        form.executors = parse_executors(data.get("executors"), form.company_id)
    if "enabled" in data:
        form.enabled = bool(data.get("enabled"))


def check_ready(form):
    """Что мешает включить форму. Люди, команды и поля могли измениться после сохранения."""
    if live_project(form.project_id) is None:
        raise RequestFormError("bad_project")
    if not parse_questions(form.questions or []):
        raise RequestFormError("no_questions")
    parse_route(form.route or [], form.company_id)
    executors = parse_executors(form.executors or {}, form.company_id)
    if not executors["userIds"] and not _team_user_ids(executors["teamIds"]):
        raise RequestFormError("no_executors")


def serialize(forms):
    """Для настроек в «Компании»: всё о форме и имена тех, кто в ней упомянут."""
    user_ids, team_ids, project_ids = set(), set(), set()
    for form in forms:
        executors = form.executors or {}
        user_ids |= approvals.route_user_ids(form.route or [])
        user_ids |= set(executors.get("userIds") or [])
        if executors.get("responsibleUserId"):
            user_ids.add(executors["responsibleUserId"])
        team_ids |= set(executors.get("teamIds") or [])
        if form.project_id:
            project_ids.add(form.project_id)
    teams = (
        {str(team.id): {"teamId": team.id, "name": team.name} for team in TeamDbTable.query.filter(TeamDbTable.id.in_(team_ids))}
        if team_ids
        else {}
    )
    projects = (
        {p.id: p.name for p in ProjectDbTable.query.filter(ProjectDbTable.id.in_(project_ids), ProjectDbTable.deleted.isnot(True))}
        if project_ids
        else {}
    )
    return {
        "forms": [
            {
                "id": form.id,
                "name": form.name,
                "description": form.description,
                "projectId": form.project_id,
                "projectName": projects.get(form.project_id),
                "columnId": form.column_id,
                "priority": form.priority,
                "termDays": form.term_days,
                "questions": form.questions or [],
                "route": form.route or [],
                "executors": form.executors or {},
                "enabled": form.enabled,
            }
            for form in forms
        ],
        "users": approvals.serialize_users(user_ids),
        "teams": teams,
    }


def serialize_for_filling(form):
    """Для заявителя: только то, что нужно заполнить. Трек и исполнителей не отдаём."""
    return {
        "id": form.id,
        "name": form.name,
        "description": form.description,
        "projectId": form.project_id,
        "questions": form.questions or [],
    }

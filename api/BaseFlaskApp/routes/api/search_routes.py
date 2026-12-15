from .api_routes import *

from sqlalchemy import case

from .chat_helpers import (
    CHAT_KIND_DIRECT,
    CHAT_KIND_GROUP,
    get_chat_kind,
    get_chat_pic,
    get_direct_counterpart,
    get_reported_message_ids,
)
from services.user_name import compose_display_name
from services.user_blocks import blocked_ids
from db_config.config import UserCompanyLinkDbTable


# "contacts" — объединённая вкладка поиска (люди + группы) для UI: отдельная
# вкладка «Группы» не нужна, но сами типы "people"/"groups" остаются — ими
# продолжают пользоваться MCP-инструмент и другие внутренние вызовы.
SEARCH_TYPES = {"people", "groups", "contacts", "tasks", "similar_tasks"}
# Похожие задачи — отдельная секция под прямой выдачей, а не страница списка.
SIMILAR_LIMIT = 5
SEARCH_LIMIT = 20
MAX_SEARCH_PAGE = 400
# Список «недавних» на вкладке Задачи до того, как начат поиск.
RECENT_LIMIT = 10


def _normalized_query():
    return " ".join((request.args.get("q") or "").strip().split())


def _knowledge_service_url():
    return os.environ.get(
        "KNOWLEDGE_SEARCH_SERVICE_URL", "http://localhost:5078"
    ).rstrip("/")


def _search_people(query, offset=0, limit=SEARCH_LIMIT):
    # People search intentionally stays in PostgreSQL: unlike tasks, it does
    # not need a separate search service or an index-to-database ACL join.
    parts = [part.lower() for part in query.split() if part]
    if not parts:
        return []

    conditions = []
    for part in parts:
        # Поиск контактов должен начинаться с имени или фамилии, а не
        # совпадать с произвольной подстрокой. E-mail участвует только как
        # полный адрес (точное совпадение): префиксный поиск по почте
        # позволил бы перебирать чужие адреса.
        if "@" in part:
            conditions.append(func.lower(UserDbTable.email) == part)
            continue
        pattern = f"{part}%"
        conditions.append(
            or_(
                UserDbTable.first_name.ilike(pattern),
                UserDbTable.second_name.ilike(pattern),
            )
        )

    # Активный личный чат ставим первым, затем коллег из той же компании и
    # алфавит. EXISTS не размножает строки пользователей.
    my_company_id = getattr(api_current_user, "company_id", None)
    # Людей ищем только внутри своей компании. Без компании искать некого:
    # сначала пользователь вступает в компанию (или создаёт её), потом
    # коллеги появляются в поиске.
    if not my_company_id:
        return []
    me = int(api_current_user.id)
    has_direct_chat = (
        db.session.query(ChatDbTable.id)
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatDbTable.id)
        .filter(
            UserChatLinkDbTable.user_id == me,
            UserChatLinkDbTable.active.is_(True),
            ChatDbTable.chat_kind == CHAT_KIND_DIRECT,
            ChatDbTable.channel_type == "internal",
            ChatDbTable.deleted.is_(False),
            or_(
                and_(
                    ChatDbTable.direct_user_low_id == me,
                    ChatDbTable.direct_user_high_id == UserDbTable.id,
                ),
                and_(
                    ChatDbTable.direct_user_high_id == me,
                    ChatDbTable.direct_user_low_id == UserDbTable.id,
                ),
            ),
        )
        .correlate(UserDbTable)
        .exists()
    )
    order_columns = [
        case((has_direct_chat, 0), else_=1),
    ]
    if my_company_id:
        order_columns.append(case((UserDbTable.id.in_(db.session.query(UserCompanyLinkDbTable.user_id).filter_by(company_id=my_company_id)), 0), else_=1))
    order_columns += [
        func.lower(UserDbTable.first_name),
        func.lower(UserDbTable.second_name),
        UserDbTable.id,
    ]

    rows = (
        db.session.query(
            UserDbTable,
            has_direct_chat.label("has_chat"),
        )
        .filter(
            UserDbTable.is_active.is_(True),
            UserDbTable.id.in_(db.session.query(UserCompanyLinkDbTable.user_id).filter_by(company_id=my_company_id)),
            UserDbTable.first_name.isnot(None),
            *conditions,
        )
        .order_by(*order_columns)
        .offset(max(0, int(offset)))
        .limit(max(1, int(limit)))
        .all()
    )
    return [
        {
            "id": int(user.id),
            "firstName": user.first_name or "",
            "secondName": user.second_name or "",
            "fullName": compose_display_name(user.first_name, user.second_name),
            "userPic": user.user_pic or None,
            "email": user.email or "",
            "sameCompany": True,
            "hasChat": bool(has_chat),
        }
        for user, has_chat in rows
    ]


def _search_groups(query, offset=0, limit=SEARCH_LIMIT):
    pattern = f"%{query.lower()}%"
    rows = (
        db.session.query(ChatDbTable)
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatDbTable.id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            UserChatLinkDbTable.active.is_(True),
            ChatDbTable.chat_kind == CHAT_KIND_GROUP,
            ChatDbTable.channel_type == "internal",
            ChatDbTable.title.ilike(pattern),
        )
        .order_by(func.lower(ChatDbTable.title), ChatDbTable.id)
        .offset(max(0, int(offset)))
        .limit(max(1, int(limit)))
        .all()
    )
    return [
        {
            "id": int(chat.id),
            "title": chat.title or "Группа",
            "chatId": int(chat.id),
            "chatPic": get_chat_pic(chat),
        }
        for chat in rows
    ]


def _search_contacts(query, offset=0, limit=SEARCH_LIMIT):
    """People and groups merged with existing chats first.

    Pagination across two sources can't be done by offset on each source
    independently, so both are re-fetched up to ``offset + limit`` and merged
    before slicing. Search UIs page shallowly, so this stays cheap in
    practice.
    """
    fetch = max(1, int(offset) + int(limit))
    people = _search_people(query, offset=0, limit=fetch)
    groups = _search_groups(query, offset=0, limit=fetch)

    merged = [dict(item, kind="person", sortKey=item["fullName"].lower()) for item in people]
    merged += [
        dict(item, kind="group", sortKey=item["title"].lower(), sameCompany=False, hasChat=True)
        for item in groups
    ]
    merged.sort(key=lambda item: (
        0 if item.get("hasChat") else 1,
        0 if item.get("sameCompany") else 1,
        item["sortKey"],
        item["id"],
    ))

    page = merged[int(offset):int(offset) + int(limit)]
    for item in page:
        item.pop("sortKey", None)
    return page


def _my_project_ids():
    # Тот же список, что и у остальных ручек: user_projects уже отсекает
    # удалённые проекты. Своя выборка тут жила с несуществующей колонкой
    # UserProjectLinkDbTable.active и роняла поиск задач в 500.
    return sorted({int(project_id) for project_id in user_projects(api_current_user) if project_id is not None})


def _scoped_project_ids(project_id=None):
    """Область поиска: конкретный проект, если он передан, иначе все мои.

    Явный project_id всё равно проверяется по членству — параметр запроса не
    даёт доступа к чужой доске.
    """
    my_ids = _my_project_ids()
    if project_id is None:
        return my_ids
    return [int(project_id)] if int(project_id) in my_ids else []


def _task_details(task_ids):
    if not task_ids:
        return {}
    rows = (
        db.session.query(TaskDbTable, ProjectDbTable, ColumnDbTable)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(TaskDbTable.id.in_(task_ids), TaskDbTable.deleted.is_(False))
        .all()
    )
    return {
        int(task.id): {
            "projectName": project.name or "",
            "projectPic": project.project_pic or None,
            "columnName": column.name if column is not None else "",
        }
        for task, project, column in rows
    }


def _format_tasks(items, limit):
    requested_items = items[:max(1, int(limit))]
    result_ids = []
    for item in requested_items:
        try:
            result_ids.append(int(item.get("id")))
        except (TypeError, ValueError):
            continue

    details = _task_details(result_ids)
    result = []
    for item in requested_items:
        try:
            task_id = int(item.get("id"))
        except (TypeError, ValueError):
            continue
        result.append({
            "id": task_id,
            "taskId": task_id,
            "taskName": item.get("taskName") or "",
            "projectId": item.get("projectId"),
            **details.get(task_id, {}),
            "column": item.get("column") or "",
            "label": item.get("label") or "",
            "snippet": item.get("snippet") or "",
        })
    return result


def _knowledge_post(path, project_ids, query, offset, limit):
    response = requests.post(
        f"{_knowledge_service_url()}{path}",
        json={
            "q": query,
            "project_ids": project_ids,
            "offset": max(0, int(offset)),
            "limit": max(1, int(limit)),
        },
        timeout=5,
    )
    response.raise_for_status()
    return response.json()


def _accessible_chat_ids():
    """Return active chats visible to the authenticated user.

    The standalone OpenSearch service has no user session, so this allow-list
    must be resolved here and passed as a mandatory filter.
    """
    rows = (
        db.session.query(UserChatLinkDbTable.chat_id)
        .join(ChatDbTable, ChatDbTable.id == UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            UserChatLinkDbTable.active.is_(True),
            ChatDbTable.deleted.is_(False),
        )
        .all()
    )
    return sorted({int(row[0]) for row in rows if row[0] is not None})


def _common_chat_ids(user_id, accessible_chat_ids):
    if not accessible_chat_ids:
        return set()
    rows = (
        db.session.query(UserChatLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == int(user_id),
            UserChatLinkDbTable.active.is_(True),
            UserChatLinkDbTable.chat_id.in_(list(accessible_chat_ids)),
        )
        .all()
    )
    return {int(row[0]) for row in rows if row[0] is not None}


def _enrich_messages(messages):
    """Attach display fields the OpenSearch service doesn't know about.

    The service is a standalone index with no DB access, so it returns bare
    IDs (chatId, authorUserId). The UI needs a chat title/picture and an
    author name to render a result row, resolved here in one batched query
    per entity kind instead of per message.
    """
    if not messages:
        return []

    chat_ids = sorted({int(item["chatId"]) for item in messages if item.get("chatId")})
    author_ids = sorted({int(item["authorUserId"]) for item in messages if item.get("authorUserId")})

    chats = {}
    if chat_ids:
        chats = {
            int(chat.id): chat
            for chat in db.session.query(ChatDbTable).filter(ChatDbTable.id.in_(chat_ids)).all()
        }
    authors = {}
    if author_ids:
        authors = {
            int(user.id): user
            for user in db.session.query(UserDbTable).filter(UserDbTable.id.in_(author_ids)).all()
        }

    result = []
    for item in messages:
        chat = chats.get(int(item["chatId"])) if item.get("chatId") else None
        author = authors.get(int(item["authorUserId"])) if item.get("authorUserId") else None

        chat_title = ""
        chat_pic = None
        if chat is not None:
            if get_chat_kind(chat) == CHAT_KIND_DIRECT:
                counterpart = get_direct_counterpart(chat, api_current_user.id)
                chat_title = compose_display_name(
                    getattr(counterpart, "first_name", None),
                    getattr(counterpart, "second_name", None),
                ) if counterpart else ""
                chat_pic = getattr(counterpart, "user_pic", None) or None
            else:
                # Group and task chats keep chat.title synced to their display
                # name (task chats mirror the task's name), so no extra join.
                chat_title = chat.title or ""
                chat_pic = get_chat_pic(chat)

        result.append({
            **item,
            "chatTitle": chat_title,
            "chatPic": chat_pic,
            "authorName": compose_display_name(
                getattr(author, "first_name", None), getattr(author, "second_name", None)
            ) if author else "",
            "authorPic": getattr(author, "user_pic", None) if author else None,
        })
    return result


@api.route("/api/search_messages", methods=["POST"])
@jwt_required()
@api_safe_route
def search_messages():
    """Authenticated proxy to the message OpenSearch route.

    OpenSearch receives only the intersection of requested chat IDs and the
    user's active chat links; it never receives an unscoped user query.
    """
    payload = request.get_json(silent=True) or {}
    query = " ".join(str(payload.get("q") or "").strip().split())
    sort = str(payload.get("sort") or "relevance").strip().lower()
    if sort not in ("relevance", "recent"):
        return make_response(jsonify({"error": "invalid_sort"}), 400)
    if (sort == "relevance" and len(query) < 2) or len(query) > 500:
        return make_response(jsonify({"error": "invalid_query"}), 400)

    allowed_chat_ids = set(_accessible_chat_ids())

    resolved_user = None
    with_user_id = payload.get("with_user_id")
    with_user = str(payload.get("with_user") or "").strip()
    if with_user_id is not None and with_user:
        return make_response(
            jsonify({"error": "person_filter_conflict", "message": "Specify either with_user or with_user_id, not both."}),
            400,
        )
    if with_user:
        people = _search_people(with_user, offset=0, limit=10)
        if not people:
            return make_response(jsonify({"error": "person_not_found", "query": with_user}), 404)
        if len(people) > 1:
            return make_response(
                jsonify({"error": "person_ambiguous", "query": with_user, "people": people}),
                409,
            )
        resolved_user = people[0]
        with_user_id = resolved_user["id"]
    if with_user_id is not None:
        try:
            with_user_id = int(with_user_id)
        except (TypeError, ValueError):
            return make_response(jsonify({"error": "with_user_id_invalid"}), 400)
        if with_user_id <= 0:
            return make_response(jsonify({"error": "with_user_id_invalid"}), 400)
        if with_user_id == int(api_current_user.id):
            return make_response(jsonify({"error": "person_must_be_different"}), 400)
        allowed_chat_ids &= _common_chat_ids(with_user_id, allowed_chat_ids)
    requested_chat_ids = payload.get("chat_ids")
    if requested_chat_ids is not None:
        if not isinstance(requested_chat_ids, list):
            return make_response(jsonify({"error": "chat_ids_must_be_array"}), 400)
        try:
            requested_chat_ids = {int(value) for value in requested_chat_ids}
        except (TypeError, ValueError):
            return make_response(jsonify({"error": "chat_ids_must_contain_numbers"}), 400)
        if any(value <= 0 for value in requested_chat_ids):
            return make_response(jsonify({"error": "chat_ids_contains_invalid_id"}), 400)
        allowed_chat_ids &= requested_chat_ids

    # Project filters are checked against the same project membership source as
    # task search. A project filter cannot broaden chat access.
    raw_project_ids = payload.get("project_ids")
    if raw_project_ids is None and payload.get("project_id") is not None:
        raw_project_ids = [payload.get("project_id")]
    if raw_project_ids is not None:
        if not isinstance(raw_project_ids, list):
            return make_response(jsonify({"error": "project_ids_must_be_array"}), 400)
        try:
            project_ids = sorted({int(value) for value in raw_project_ids})
        except (TypeError, ValueError):
            return make_response(jsonify({"error": "project_ids_must_contain_numbers"}), 400)
        if any(value <= 0 for value in project_ids):
            return make_response(jsonify({"error": "project_ids_contains_invalid_id"}), 400)
        my_project_ids = set(_my_project_ids())
        if not set(project_ids).issubset(my_project_ids):
            return make_response(jsonify({"error": "project_access_denied"}), 403)
        payload["project_ids"] = project_ids

    author = str(payload.get("author") or "any").strip().lower()
    if author not in ("any", "me"):
        return make_response(jsonify({"error": "invalid_author"}), 400)
    if author == "me":
        payload["author_user_ids"] = [int(api_current_user.id)]
    payload["chat_ids"] = sorted(allowed_chat_ids)
    payload["q"] = query
    payload["sort"] = sort
    payload.pop("with_user", None)
    payload.pop("with_user_id", None)

    try:
        response = requests.post(
            f"{_knowledge_service_url()}/find_messages",
            json=payload,
            timeout=10,
        )
        response.raise_for_status()
        result = response.json()
        hidden_authors = blocked_ids(api_current_user)
        result["messages"] = _enrich_messages([
            item
            for item in (result.get("messages") or [])
            if int(item.get("authorUserId") or 0) not in hidden_authors
        ])
        if allowed_chat_ids:
            links = UserChatLinkDbTable.query.filter(
                UserChatLinkDbTable.user_id == api_current_user.id,
                UserChatLinkDbTable.chat_id.in_(allowed_chat_ids),
            ).all()
            hidden_by_chat = {
                int(link.chat_id): set(get_reported_message_ids(link))
                for link in links
            }
            result["messages"] = [
                item
                for item in result["messages"]
                if int(item.get("messageId") or 0)
                not in hidden_by_chat.get(int(item.get("chatId") or 0), set())
            ]
        if resolved_user:
            result["resolvedUser"] = resolved_user
        return make_response(jsonify(result), 200)
    except requests.RequestException as exc:
        current_app.logger.exception("Message search service unavailable")
        return make_response(
            jsonify({"error": "message_search_unavailable", "details": str(exc)}),
            503,
        )


def _search_tasks(query, project_ids, offset=0, limit=SEARCH_LIMIT):
    if not project_ids:
        return []
    payload = _knowledge_post("/find_tasks", project_ids, query, offset, limit)
    return _format_tasks(payload.get("tasks", []), limit)


def _search_similar_tasks(query, project_ids, offset=0, limit=SIMILAR_LIMIT):
    if not project_ids:
        return []
    payload = _knowledge_post("/find_relevant", project_ids, query, 0, limit)
    return _format_tasks(payload.get("similarTasks", []), limit)


def _recent_tasks(project_ids, limit=RECENT_LIMIT):
    """Последние открытые задачи пользователя — до начала поиска на вкладке
    «Задачи». Источник — UserTaskLinkDbTable.last_visit (тот же, что метит
    прочитанность задачи), а не история поиска."""
    if not project_ids:
        return []
    rows = (
        db.session.query(TaskDbTable, ProjectDbTable, ColumnDbTable, UserTaskLinkDbTable.last_visit)
        .join(ProjectDbTable, ProjectDbTable.id == TaskDbTable.project_id)
        .outerjoin(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .join(
            UserTaskLinkDbTable,
            and_(
                UserTaskLinkDbTable.task_id == TaskDbTable.id,
                UserTaskLinkDbTable.user_id == api_current_user.id,
            ),
        )
        .filter(
            TaskDbTable.project_id.in_(project_ids),
            TaskDbTable.deleted.is_(False),
            or_(ColumnDbTable.id.is_(None), ColumnDbTable.is_deleted.is_(False)),
            UserTaskLinkDbTable.last_visit.isnot(None),
        )
        .order_by(UserTaskLinkDbTable.last_visit.desc())
        .limit(max(1, int(limit)))
        .all()
    )
    return [
        {
            "id": int(task.id),
            "taskId": int(task.id),
            "taskName": task.name or "",
            "projectId": int(project.id),
            "projectName": project.name or "",
            "projectPic": project.project_pic or None,
            "columnName": column.name if column is not None else "",
            "column": "",
            "label": "",
            "snippet": "",
        }
        for task, project, column, _last_visit in rows
    ]


@api.route("/api/recent_entities", methods=["GET"])
@jwt_required()
@api_safe_route
def recent_entities():
    search_type = str(request.args.get("type") or "").strip().lower()
    if search_type != "tasks":
        return make_response(jsonify({"type": search_type, "items": []}), 400)

    project_id = request.args.get("project_id", type=int)
    project_ids = _scoped_project_ids(project_id)

    items = _recent_tasks(project_ids)
    return make_response(jsonify({"type": search_type, "items": items}), 200)


@api.route("/api/search_entities", methods=["GET"])
@jwt_required()
@api_safe_route
def search_entities():
    query = _normalized_query()
    search_type = str(request.args.get("type") or "").strip().lower()
    if search_type not in SEARCH_TYPES:
        return make_response(jsonify({"type": search_type, "items": []}), 400)
    if len(query) < 2 or len(query) > 100:
        return make_response(jsonify({"type": search_type, "items": []}), 200)

    page = min(max(request.args.get("page", 1, type=int) or 1, 1), MAX_SEARCH_PAGE)
    limit = min(max(request.args.get("limit", SEARCH_LIMIT, type=int) or SEARCH_LIMIT, 1), SEARCH_LIMIT)
    if search_type == "similar_tasks":
        # Похожие показываются одной секцией целиком, страниц у них нет.
        page, limit = 1, SIMILAR_LIMIT
    offset = (page - 1) * limit
    project_id = request.args.get("project_id", type=int)

    try:
        if search_type == "people":
            items = _search_people(query, offset=offset, limit=limit + 1)
        elif search_type == "groups":
            items = _search_groups(query, offset=offset, limit=limit + 1)
        elif search_type == "contacts":
            items = _search_contacts(query, offset=offset, limit=limit + 1)
        else:
            project_ids = _scoped_project_ids(project_id)
            if search_type == "tasks":
                items = _search_tasks(query, project_ids, offset=offset, limit=limit + 1)
            else:
                items = _search_similar_tasks(query, project_ids, limit=limit)
        has_more = len(items) > limit
        return make_response(
            jsonify({
                "type": search_type,
                "items": items[:limit],
                "page": page,
                "limit": limit,
                "hasMore": has_more,
            }),
            200,
        )
    except requests.RequestException:
        current_app.logger.exception("Search service unavailable: %s", search_type)
        return make_response(
            jsonify({"error": "search_unavailable", "type": search_type}),
            503,
        )

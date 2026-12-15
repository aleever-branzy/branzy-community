from services.project_kind import get_project_kind
from services.board_loading import load_board_tasks
from services.phases import load_phases_payload, phase_badge
from services.task_dependencies import load_dependencies, load_schedule_blockers
from services.task_priority import normalize_task_priority
import html as _html
import re as _re
from secrets import token_urlsafe
from datetime import timedelta

from .api_routes import *
from .chat_helpers import (
    ensure_task_chat,
    get_channel_type,
    get_task_client_chat,
    LINK_TYPE_TASK_INTERNAL,
)
from support_functions import (
    _check_project_access,
    create_task_query_filter_from_url,
    is_task_in_finished_column,
)
from services.description_editing import (
    serialize_description_obj,
)
from services.task_change_i18n import render_task_change
from services.approvals import has_approval_access
from services.assignments import planned as planned_assignments
from services.task_documents import (
    get_document,
    get_main_document,
    serialize_document_meta,
    serialize_documents_meta,
)


def _is_project_member(project_id, user_id):
    """Участник задачи «активен», пока он состоит в проекте задачи.

    Источник истины — UserProjectLinkDbTable, а не флаг UserTaskLink.active:
    флаг гасился при выходе из проекта и не возвращался при повторном входе.
    Состав проекта кешируется на время запроса (g)."""
    cache = getattr(g, "_project_member_ids", None)
    if cache is None:
        cache = g._project_member_ids = {}
    if project_id not in cache:
        rows = (
            db.session.query(UserProjectLinkDbTable.user_id)
            .filter(UserProjectLinkDbTable.project_id == project_id)
            .all()
        )
        cache[project_id] = {r[0] for r in rows}
    return user_id in cache[project_id]


def _public_task_url(public_name):
    public_host = (
        current_app.config.get("PUBLIC_HOST") or request.host_url
    ).rstrip("/")
    return f"{public_host}/web_app/public_task/{public_name}"


def _unread_by_task_from_chat_link(task_ids):
    """Непрочитанные сообщения по задачам текущего пользователя — из chat-link
    (единый источник истины). Возвращает {task_id: unread}. Заменяет прежний
    UserTaskLinkDbTable.message_ntfc."""
    if not task_ids:
        return {}
    rows = (
        db.session.query(
            ChatTaskLinkDbTable.task_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatTaskLinkDbTable.chat_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            ChatTaskLinkDbTable.task_id.in_(list(task_ids)),
        )
        .group_by(ChatTaskLinkDbTable.task_id)
        .all()
    )
    return {tid: int(s or 0) for tid, s in rows}

def _new_task_ids(task_ids):
    """Задачи, куда текущего пользователя добавили, а он ещё не заходил: {task_id}."""
    if not task_ids:
        return set()
    rows = (
        db.session.query(UserTaskLinkDbTable.task_id)
        .filter(
            UserTaskLinkDbTable.user_id == api_current_user.id,
            UserTaskLinkDbTable.task_id.in_(list(task_ids)),
            UserTaskLinkDbTable.active.isnot(False),
            UserTaskLinkDbTable.last_visit.is_(None),
        )
        .all()
    )
    return {row[0] for row in rows}


def _mark_task_seen(task_id):
    """Человек открыл задачу: last_visit перестаёт быть пустым, «новая» снимается.
    Чтение агентом (MCP) и превью (?peek=1) не в счёт."""
    if request.args.get("peek") or request_via_agent():
        return
    UserTaskLinkDbTable.query.filter(
        UserTaskLinkDbTable.user_id == api_current_user.id,
        UserTaskLinkDbTable.task_id == task_id,
        UserTaskLinkDbTable.last_visit.is_(None),
    ).update({"last_visit": datetime.now()}, synchronize_session=False)


_DESCRIPTION_PREVIEW_LIMIT = 160


def _description_previews(tasks):
    """Короткий текст описания для строк списка: {task_id: str}. Один запрос на пачку."""
    html_by_task = {t.id: t.description for t in tasks if t.description}
    task_ids = [t.id for t in tasks]
    if task_ids:
        for task_id, body in (
            db.session.query(DescriptionDbTable.task_id, DescriptionDbTable.description)
            .filter(
                DescriptionDbTable.task_id.in_(task_ids),
                DescriptionDbTable.is_main.is_(True),
            )
            .all()
        ):
            html_by_task[task_id] = body
    result = {}
    for task_id, body in html_by_task.items():
        text = _re.sub(r"<br\s*/?>|</p>|</div>|</li>|</h[1-6]>", " ", body or "", flags=_re.I)
        text = " ".join(_html.unescape(_re.sub(r"<[^>]+>", "", text)).split())
        if len(text) > _DESCRIPTION_PREVIEW_LIMIT:
            text = text[:_DESCRIPTION_PREVIEW_LIMIT].rstrip() + "…"
        if text:
            result[task_id] = text
    return result


def _last_message_by_task(unread_by_task):
    """Последнее сообщение внутреннего чата задачи — только для задач с
    непрочитанными (остальным превью на карточке не нужно).
    Возвращает {task_id: {userId, userName, userPic, text, createdAt}}."""
    task_ids = [tid for tid, count in (unread_by_task or {}).items() if count and count > 0]
    if not task_ids:
        return {}
    from .message_routes import _message_list_preview_text, _utc_iso

    rows = (
        db.session.query(ChatTaskLinkDbTable.task_id, MessagesDbTable, UserDbTable)
        .join(ChatDbTable, ChatDbTable.id == ChatTaskLinkDbTable.chat_id)
        .join(MessagesDbTable, MessagesDbTable.id == ChatDbTable.last_message_id)
        .outerjoin(UserDbTable, UserDbTable.id == MessagesDbTable.user_id)
        .filter(
            ChatTaskLinkDbTable.task_id.in_(task_ids),
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            MessagesDbTable.deleted.is_(False),
        )
        .all()
    )
    result = {}
    for task_id, msg, user in rows:
        text = _message_list_preview_text(
            text=re.sub(r"<[^>]+>", " ", msg.message or ""),
            files_meta=msg.files_meta,
        )
        text = re.sub(r"\s+", " ", (text or "").replace("&nbsp;", " ")).strip()
        created = msg.registration_datetime
        result[task_id] = {
            "userId": int(msg.user_id or 0),
            "userName": (user.first_name if user is not None else "") or "",
            "userPic": (user.user_pic if user is not None else "") or "",
            "text": text[:200],
            "createdAt": _utc_iso(created) if created else None,
        }
    return result


def _board_revision(project_id):
    """Ревизия доски строкой с микросекундами; клиент сравнивает её на равенство."""
    value = (
        db.session.query(ProjectDbTable.last_update_timestamp)
        .filter(ProjectDbTable.id == project_id)
        .scalar()
    )
    return value.isoformat(timespec="microseconds") if value else None


@api.route("/api/board_revision/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def board_revision(project_id):
    """Дешёвая проверка «доска изменилась?» вместо полной загрузки."""
    _, error_resp = _check_project_access(project_id, api_current_user)
    if error_resp:
        return error_resp
    return make_response(jsonify({"revision": _board_revision(project_id)}), 200)


@api.route("/api/load_data_for_board/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_data_for_board(project_id):
    """
    Возвращает ТОЛЬКО columns (витрина доски) с учётом фильтров из URL.
    Про объект проекта не обращаемся — он здесь не нужен.
    """
    lap1 = datetime.now()

    my_project_link, error_resp = _check_project_access(project_id, api_current_user)
    if error_resp:
        return error_resp

    # Ревизию читаем ДО данных: правка между чтением ревизии и колонок даст
    # клиенту более свежую доску под старой ревизией — это лишь лишний
    # перезапрос, а не потерянная правка.
    revision = _board_revision(project_id)

    # Колонки (для витрины)
    columns = (
        ColumnDbTable.query.filter_by(project_id=project_id, is_deleted=False)
        .order_by(ColumnDbTable.order_id.asc())
        .all()
    )

    # Фильтры из URL
    args = request.args
    filter_task_query, num_filters = create_task_query_filter_from_url(
        args=args, project_id=project_id
    )


    sort_task_list = []
    column_info = {}

    if num_filters > 0:
        # множество id задач под фильтрами
        filter_task_set = set(map(convert_simple_list_to_item, filter_task_query.all()))

        for c in columns:
            column_info[c.id] = {"length": 0, "tasks": []}
            if c.sort_array is not None:  # иногда "" приходит как None
                # сохраняем порядок колонки, но фильтруем по set
                column_task_list = list(map(int, c.sort_array.split()))
                column_task_list = intersect_list_with_tuple(column_task_list, filter_task_set)
                column_info[c.id]["length"] = len(column_task_list)
                column_task_list = column_task_list[0:TASK_LIMIT]
                sort_task_list += column_task_list
                column_info[c.id]["tasks"] = column_task_list
            else:
                column_info[c.id]["length"] = 0

    else:
        # без фильтров — просто берём порядок из колонок
        for c in columns:
            column_info[c.id] = {"length": 0, "tasks": []}
            if c.sort_array is not None:
                column_task_list = list(map(int, c.sort_array.split()))
                column_info[c.id]["length"] = len(column_task_list)
                column_task_list = column_task_list[0:TASK_LIMIT]
                sort_task_list += column_task_list
                column_info[c.id]["tasks"] = column_task_list
            else:
                column_info[c.id]["length"] = 0

    # Load card relationships in batches instead of issuing queries per task.
    tasks = load_board_tasks(TaskDbTable, UserTaskLinkDbTable, project_id, sort_task_list)

    # уведомления и пины
    notifications = (
        db.session.query(
            UserTaskLinkDbTable.task_id,
            UserTaskLinkDbTable.change_ntfc,
            UserTaskLinkDbTable.change_action,
        )
        .filter_by(user_id=api_current_user.id, project_id=project_id)
        .all()
    )
    change_ntfc_dict = {}
    for n in notifications:
        change_ntfc_dict[n[0]] = {"count": n[1], "action": n[2]}

    # непрочитанные сообщения по задаче — из chat-link
    message_ntfc_dict = {}
    for task_id_val, msg_sum in (
        db.session.query(
            ChatTaskLinkDbTable.task_id,
            func.sum(UserChatLinkDbTable.message_ntfc),
        )
        .join(UserChatLinkDbTable, UserChatLinkDbTable.chat_id == ChatTaskLinkDbTable.chat_id)
        .join(TaskDbTable, TaskDbTable.id == ChatTaskLinkDbTable.task_id)
        .filter(
            UserChatLinkDbTable.user_id == api_current_user.id,
            TaskDbTable.project_id == project_id,
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
        )
        .group_by(ChatTaskLinkDbTable.task_id)
        .all()
    ):
        message_ntfc_dict[task_id_val] = int(msg_sum or 0)

    last_message_dict = _last_message_by_task(message_ntfc_dict)
    description_preview_dict = _description_previews(tasks)
    new_ids = _new_task_ids([t.id for t in tasks])


    # Сбор результата по колонкам (как список — в порядке columns)
    result_columns = []
    # временное хранилище, чтобы быстро получить список id -> индекс для подстановки
    tasks_indices_by_column = {}
    
    for c in columns:
        col_tasks = column_info[c.id]["tasks"]
        result_columns.append(
            {
                "column_id": c.id,
                "name": c.name,
                "color": c.color,
                "order": c.order_id,
                "sortOrder": c.sort_order,
                "showDateTo": c.show_date_to,
                "showUsers": c.show_users,
                "type": c.column_type,  # finish/decline и т.д.
                "numberOfTasks": column_info[c.id]["length"],
                "tasks": list(col_tasks),  # пока как список id — заменим ниже объектами
            }
        )
        # индексируем позиции задач в колонке
        tasks_indices_by_column[c.id] = {tid: idx for idx, tid in enumerate(col_tasks)}

    # Подменяем id на полноценные объекты задач, сохраняя порядок
    # сформируем быстрый доступ к колонке по id
    column_pos_by_id = {col["column_id"]: i for i, col in enumerate(result_columns)}

    for t in tasks:
        col_id = t.column_id
        if col_id not in column_pos_by_id:
            continue
        idx_col = column_pos_by_id[col_id]
        idx_task = tasks_indices_by_column.get(col_id, {}).get(t.id)
        if idx_task is None:
            continue

        labels_payload = serialize_task_labels(t)
        result_columns[idx_col]["tasks"][idx_task] = {
            "id": t.id,
            "name": t.name,
            "daysTo": (t.date_to - date.today()).days if t.date_to is not None else None,
            "columnSuccessStatus": t.column_success_status,
            "countFiles": t.count_files,
            "phase": phase_badge(t.phase),
            "labels": labels_payload,
            "label": legacy_label_payload(labels_payload),
            "subscribers": [
                {
                    "userId": link.user_id,
                    "userPic": link.user_info.user_pic,
                    "username": link.user_info.first_name,
                    "active": _is_project_member(t.project_id, link.user_id),
                        "isResponsible": bool(link.is_responsible),
                }
                for link in t.user_links
            ],
            "priority": normalize_task_priority(t.priority),
            "messsageNtfc": message_ntfc_dict.get(t.id, 0),
            "lastMessage": last_message_dict.get(t.id),
            "descriptionPreview": description_preview_dict.get(t.id, ""),
            "createdAt": t.registration_datetime.date().isoformat() if t.registration_datetime else None,
            "changeNtfc": change_ntfc_dict.get(t.id, {"count": 0, "action": ""}),
            "isNew": t.id in new_ids,
        }

    lap2 = datetime.now()
    print("lap ended:", lap2 - lap1)

    # Возвращаем ТОЛЬКО columns
    return make_response(
        jsonify({
            "columns": result_columns,
            "phases": load_phases_payload(project_id),
            "revision": revision,
        }), 200
    )

SCHEDULE_TASK_LIMIT = 1000
_CLOSED_COLUMN_TYPES = ("finish", "finished", "decline")


@api.route("/api/load_task_schedule/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_schedule(project_id):
    """
    Вид «список»: все задачи проекта из незавершённых статусов одним плоским
    списком в порядке срока (без срока — в конце). Колонки «Готово» и
    «Отменено» не выдаются; id колонки «Готово» отдаём отдельно — туда
    уезжает задача по свайпу. Фильтры из URL те же, что у доски.
    """
    my_project_link, error_resp = _check_project_access(project_id, api_current_user)
    if error_resp:
        return error_resp

    revision = _board_revision(project_id)

    columns = (
        ColumnDbTable.query.filter_by(project_id=project_id, is_deleted=False)
        .order_by(ColumnDbTable.order_id.asc())
        .all()
    )
    # ?completed=1 — вместо открытых статусов отдаём выполненные задачи («Готово»), новые сверху.
    completed_only = request.args.get("completed") in ("1", "true")
    if request.args.get("all") in ("1", "true"):
        shown_columns = columns
    elif completed_only:
        shown_columns = [c for c in columns if c.column_type in ("finish", "finished")]
    else:
        shown_columns = [c for c in columns if c.column_type not in _CLOSED_COLUMN_TYPES]
    column_by_id = {c.id: c for c in shown_columns}
    finish_column = next(
        (c for c in columns if c.column_type in ("finish", "finished")), None
    )

    query = (
        TaskDbTable.query.options(
            selectinload(TaskDbTable.user_links).selectinload(UserTaskLinkDbTable.user_info),
            selectinload(TaskDbTable.labels),
        )
        .filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.deleted.is_(False),
            TaskDbTable.column_id.in_(list(column_by_id) or [0]),
        )
    )

    filter_task_query, num_filters = create_task_query_filter_from_url(
        args=request.args, project_id=project_id
    )
    if num_filters > 0:
        filter_ids = [convert_simple_list_to_item(row) for row in filter_task_query.all()]
        query = query.filter(TaskDbTable.id.in_(filter_ids or [0]))

    total = query.count()
    if completed_only:
        # Дата последнего переноса карточки — это и есть момент, когда задача ушла в «Готово».
        ordering = (
            TaskDbTable.date_of_last_shift.desc().nullslast(),
            TaskDbTable.id.desc(),
        )
    else:
        ordering = (
            TaskDbTable.date_to.asc().nullslast(),
            TaskDbTable.due_time.asc().nullslast(),
            TaskDbTable.id.asc(),
        )
    tasks = query.order_by(*ordering).limit(SCHEDULE_TASK_LIMIT).all()
    task_ids = [t.id for t in tasks]

    change_ntfc_dict = {
        row[0]: {"count": row[1], "action": row[2]}
        for row in db.session.query(
            UserTaskLinkDbTable.task_id,
            UserTaskLinkDbTable.change_ntfc,
            UserTaskLinkDbTable.change_action,
        )
        .filter(
            UserTaskLinkDbTable.user_id == api_current_user.id,
            UserTaskLinkDbTable.task_id.in_(task_ids or [0]),
        )
        .all()
    }
    message_ntfc_dict = _unread_by_task_from_chat_link(task_ids)
    last_message_dict = _last_message_by_task(message_ntfc_dict)
    description_preview_dict = _description_previews(tasks)
    parent_by_task = _task_parent_map(task_ids)
    new_ids = _new_task_ids(task_ids)

    today = date.today()
    result = [
        {
            "id": t.id,
            "name": t.name,
            "parentId": parent_by_task.get(int(t.id)),
            "childrenCollapsed": t.children_collapsed,
            "columnId": t.column_id,
            "columnName": column_by_id[t.column_id].name,
            "columnType": column_by_id[t.column_id].column_type,
            "dateFrom": t.date_from.isoformat() if t.date_from else None,
            "dateTo": t.date_to.isoformat() if t.date_to else None,
            "dueTime": t.due_time.strftime("%H:%M") if t.due_time is not None else None,
            "color": t.color,
            "daysTo": (t.date_to - today).days if t.date_to is not None else None,
            "columnSuccessStatus": t.column_success_status,
            "recurrence": t.recurrence or None,
            # От этой задачи календарь строит будущие повторы: следующей копии ещё нет.
            "isSeriesHead": bool(t.recurrence) and not t.recurrence_next_task_id,
            "countFiles": t.count_files,
            "phase": phase_badge(t.phase),
            "labels": serialize_task_labels(t),
            "label": legacy_label_payload(serialize_task_labels(t)),
            "subscribers": [
                {
                    "userId": link.user_id,
                    "userPic": link.user_info.user_pic,
                    "username": link.user_info.first_name,
                    "active": _is_project_member(t.project_id, link.user_id),
                    "isResponsible": bool(link.is_responsible),
                }
                for link in t.user_links
            ],
            "priority": normalize_task_priority(t.priority),
            "messsageNtfc": message_ntfc_dict.get(t.id, 0),
            "lastMessage": last_message_dict.get(t.id),
            "descriptionPreview": description_preview_dict.get(t.id, ""),
            "createdAt": t.registration_datetime.date().isoformat() if t.registration_datetime else None,
            "completedAt": t.date_of_last_shift.isoformat() if t.date_of_last_shift else None,
            "changeNtfc": change_ntfc_dict.get(t.id, {"count": 0, "action": ""}),
            "isNew": t.id in new_ids,
        }
        for t in tasks
        if t.column_id in column_by_id
    ]

    return make_response(
        jsonify(
            {
                "tasks": result,
                "columns": [{"id": c.id, "name": c.name, "color": c.color, "type": c.column_type} for c in columns],
                "phases": load_phases_payload(project_id),
                "total": total,
                "finishColumnId": finish_column.id if finish_column else None,
                "openColumnIds": [c.id for c in columns if c.column_type not in _CLOSED_COLUMN_TYPES],
                "dependencies": load_schedule_blockers([row["id"] for row in result], user_projects(api_current_user)),
                "revision": revision,
            }
        ),
        200,
    )


TODAY_SECTION_LIMIT = 100


def _today_task_rows(tasks, include_last_message=False):
    """Строки экрана «Сегодня»: задача вместе с именами проекта, статуса и ответственного."""
    if not tasks:
        return []
    project_ids = {t.project_id for t in tasks}
    project_rows = (
        db.session.query(ProjectDbTable.id, ProjectDbTable.name, ProjectDbTable.is_my_tasks)
        .filter(ProjectDbTable.id.in_(project_ids))
        .all()
    )
    projects = {pid: name for pid, name, _ in project_rows}
    personal_projects = {pid for pid, _, personal in project_rows if personal}
    columns = {
        c.id: c
        for c in ColumnDbTable.query.filter(
            ColumnDbTable.project_id.in_(project_ids), ColumnDbTable.is_deleted.is_(False)
        )
        .order_by(ColumnDbTable.order_id.asc())
        .all()
    }
    finish_by_project = {}
    for column in columns.values():
        if column.column_type in ("finish", "finished"):
            finish_by_project.setdefault(column.project_id, column.id)
    can_move = dict(
        db.session.query(UserProjectLinkDbTable.project_id, UserProjectLinkDbTable.p_update_column)
        .filter(
            UserProjectLinkDbTable.user_id == api_current_user.id,
            UserProjectLinkDbTable.project_id.in_(project_ids),
        )
        .all()
    )
    task_ids = [t.id for t in tasks]
    responsible = {}
    for task_id, name in (
        db.session.query(UserTaskLinkDbTable.task_id, UserDbTable.first_name)
        .join(UserDbTable, UserDbTable.id == UserTaskLinkDbTable.user_id)
        .filter(
            UserTaskLinkDbTable.task_id.in_(task_ids),
            UserTaskLinkDbTable.is_responsible.is_(True),
        )
        .all()
    ):
        responsible[task_id] = name or ""
    unread = _unread_by_task_from_chat_link(task_ids)
    last_messages = _last_message_by_task({task_id: 1 for task_id in task_ids} if include_last_message else unread)

    rows = []
    for t in tasks:
        column = columns.get(t.column_id)
        finish_id = finish_by_project.get(t.project_id)
        rows.append(
            {
                "id": t.id,
                "name": t.name,
                "projectId": t.project_id,
                "projectName": projects.get(t.project_id) or "",
                "columnId": t.column_id,
                "columnName": column.name if column else "",
                "finishColumnId": finish_id,
                "canComplete": bool(finish_id and can_move.get(t.project_id)),
                "canMove": bool(can_move.get(t.project_id)),
                "dateFrom": t.date_from.isoformat() if t.date_from else None,
                "dateTo": t.date_to.isoformat() if t.date_to else None,
                "dueTime": t.due_time.strftime("%H:%M") if t.due_time is not None else None,
                "priority": normalize_task_priority(t.priority),
                "isPersonalProject": t.project_id in personal_projects,
                "isDone": bool(
                    t.column_success_status
                    or (column is not None and column.column_type in _CLOSED_COLUMN_TYPES)
                ),
                "createdAt": t.registration_datetime.isoformat() if t.registration_datetime else None,
                "responsibleName": responsible.get(t.id, ""),
                "unread": unread.get(t.id, 0),
                "lastMessage": last_messages.get(t.id),
            }
        )
    return rows


@api.route("/api/load_today", methods=["GET"])
@jwt_required()
@api_safe_route
def load_today():
    """Экран «Сегодня» по всем проектам пользователя, три раздела:

    waiting   — задачи с непрочитанными или ждущими ответа сообщениями;
    todo      — мои открытые задачи со сроком сегодня или раньше. «Мои» — где я
                ответственный, а если ответственного нет, где я участник;
    delegated — открытые задачи, где я участник, а отвечает другой.

    ?today=YYYY-MM-DD — сегодняшняя дата устройства (часовой пояс сервера может
    отличаться).
    """
    try:
        today = date.fromisoformat(request.args.get("today") or "")
    except ValueError:
        today = date.today()

    project_ids = user_projects(api_current_user) or [0]
    base = TaskDbTable.query.filter(
        TaskDbTable.project_id.in_(project_ids), TaskDbTable.deleted.is_(False)
    )
    open_tasks = base.join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id).filter(
        ColumnDbTable.is_deleted.is_(False),
        or_(
            ColumnDbTable.column_type.is_(None),
            ~ColumnDbTable.column_type.in_(_CLOSED_COLUMN_TYPES),
        ),
        TaskDbTable.column_success_status.isnot(True),
    )

    def task_ids_where(*conditions):
        return db.session.query(UserTaskLinkDbTable.task_id).filter(*conditions)

    participating = task_ids_where(UserTaskLinkDbTable.user_id == api_current_user.id)
    i_am_responsible = task_ids_where(
        UserTaskLinkDbTable.user_id == api_current_user.id,
        UserTaskLinkDbTable.is_responsible.is_(True),
    )
    has_responsible = task_ids_where(
        UserTaskLinkDbTable.is_responsible.is_(True),
        UserTaskLinkDbTable.task_id.isnot(None),
    )

    # Сегодняшние первыми, дальше просроченные от свежих к старым.
    # ?until=YYYY-MM-DD (веб) добавляет к «К выполнению» предстоящие задачи по эту
    # дату включительно; без параметра — как раньше (native): только до сегодня.
    try:
        until = date.fromisoformat(request.args.get("until") or "")
    except ValueError:
        until = None
    todo_until = max(until, today) if until else today

    todo_query = open_tasks.filter(
        TaskDbTable.id.in_(participating),
        or_(TaskDbTable.id.in_(i_am_responsible), ~TaskDbTable.id.in_(has_responsible)),
        TaskDbTable.date_to <= todo_until,
    )
    todo_order = (
        # С горизонтом — по порядку дат: просроченные, сегодня, завтра, дальше.
        [TaskDbTable.date_to.asc(), TaskDbTable.due_time.asc().nullslast(), TaskDbTable.id.desc()]
        if until
        else [TaskDbTable.date_to.desc(), TaskDbTable.due_time.asc().nullslast(), TaskDbTable.id.desc()]
    )
    # All dated tasks in the requested horizon are needed for accurate day counts.
    todo = todo_query.order_by(*todo_order).all()

    delegated_query = open_tasks.filter(
        TaskDbTable.id.in_(participating),
        TaskDbTable.id.in_(has_responsible),
        ~TaskDbTable.id.in_(i_am_responsible),
    )
    # Ближайшие сроки первыми, потом просроченные от свежих, без срока — в конце.
    delegated = (
        delegated_query.order_by(
            (TaskDbTable.date_to >= today).desc().nullslast(),
            func.abs(TaskDbTable.date_to - today).asc().nullslast(),
            TaskDbTable.id.desc(),
        )
        .limit(TODAY_SECTION_LIMIT)
        .all()
    )

    # Комментарий в уже закрытой задаче тоже ждёт ответа, поэтому статус не фильтруем.
    waiting = (
        base.join(
            ChatTaskLinkDbTable,
            and_(
                ChatTaskLinkDbTable.task_id == TaskDbTable.id,
                ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            ),
        )
        .join(ChatDbTable, ChatDbTable.id == ChatTaskLinkDbTable.chat_id)
        .join(
            UserChatLinkDbTable,
            and_(
                UserChatLinkDbTable.chat_id == ChatDbTable.id,
                UserChatLinkDbTable.user_id == api_current_user.id,
            ),
        )
        .filter(
            or_(UserChatLinkDbTable.message_ntfc > 0, UserChatLinkDbTable.needs_answer.is_(True))
        )
        .order_by(ChatDbTable.last_message_datetime.desc().nullslast())
        .limit(TODAY_SECTION_LIMIT)
        .all()
    )

    waiting_rows = _today_task_rows(waiting, include_last_message=True)
    todo_rows = _today_task_rows(todo)
    delegated_rows = _today_task_rows(delegated)
    # Колонки проектов выбранных задач — для «Переместить в колонку» в вебе.
    row_project_ids = {row["projectId"] for row in waiting_rows + todo_rows + delegated_rows}
    columns_by_project = {}
    if row_project_ids:
        for column in (
            ColumnDbTable.query.filter(
                ColumnDbTable.project_id.in_(row_project_ids), ColumnDbTable.is_deleted.is_(False)
            )
            .order_by(ColumnDbTable.order_id.asc())
            .all()
        ):
            columns_by_project.setdefault(str(column.project_id), []).append(
                {"id": column.id, "name": column.name, "type": column.column_type, "order": column.order_id}
            )

    return make_response(
        jsonify(
            {
                "today": today.isoformat(),
                "waiting": waiting_rows,
                "todo": todo_rows,
                "todoTotal": todo_query.count(),
                "delegated": delegated_rows,
                "delegatedTotal": delegated_query.count(),
                "columns": columns_by_project,
            }
        ),
        200,
    )


MY_TASKS_PAGE_LIMIT = 500


@api.route("/api/my_tasks_project", methods=["GET"])
@jwt_required()
@api_safe_route
def my_tasks_project():
    """Личный проект пользователя: туда попадают задачи, созданные вне проекта.

    Обычно он создаётся при регистрации; у старых аккаунтов его может не быть —
    тогда заводим по первому обращению."""
    from services.project_creator import (
        create_project_for_user,
        find_my_tasks_project_id_for_user,
        my_tasks_project_name,
    )

    project_id = find_my_tasks_project_id_for_user(api_current_user.id)
    if not project_id:
        language = getattr(api_current_user, "language", None)
        project = create_project_for_user(
            user_id=api_current_user.id,
            name=my_tasks_project_name(language),
            is_my_tasks=True,
            language=language,
        )
        db.session.commit()
        project_id = project.id
    return make_response(jsonify({"projectId": int(project_id)}), 200)


@api.route(
    "/api/load_column_page/<int:project_id>/<int:column_id>/<int:page>", methods=["GET"]
)
@jwt_required()
@api_safe_route
def load_column_page(project_id, column_id, page):
    result = []
    # Page это не номер страницы в SQL запросе, а расчет элементов в списке задач колонки
    range_start = page * TASK_LIMIT
    range_end = range_start + TASK_LIMIT
    # Если в запрос передаются аргументы, значит на страницу наложены фильтры
    args = request.args

    my_project_link = (
        db.session.query(UserProjectLinkDbTable)
        .filter_by(user_id=api_current_user.id, project_id=project_id)
        .first()
    )

    if my_project_link:
        column = (
            db.session.query(ColumnDbTable.sort_array)
            .filter_by(project_id=project_id, id=column_id)
            .first()
        )
        if column:
            # ФИЛЬТРЫ
            # Собираем запрос с учетом фильтров, которые пришли в адресной строке
            filter_task_query, num_filters = create_task_query_filter_from_url(
                args=args, project_id=project_id
            )

            # Получаем вектор task_id из колонки
            sort_array = column[0]

            if num_filters > 0:
                # По собранному из фильтров query делают запрос в БД и получаем список всех task_id,
                # которые подходят под фильтр. Они могут находиться разных колонках
                filter_task_set = set(
                    map(convert_simple_list_to_item, filter_task_query.all())
                )

                # пересекаю задачи из фильтра с задачими колонки
                column_task_list = list(map(int, sort_array.split()))
                column_task_list = intersect_list_with_tuple(
                    column_task_list, filter_task_set
                )
            else:
                # Если фильтров нет, то берем все задачи из колонки
                column_task_list = list(map(int, sort_array.split()))

            # ограничиваем список задач исходя из номера страницы
            column_task_list = column_task_list[range_start:range_end]
            # пересекаю set задач колонки, с set-ом из фильтров
            tasks = TaskDbTable.query.filter(
                TaskDbTable.id.in_(column_task_list), TaskDbTable.deleted.is_(False)
            ).all()

            # Уведомления и напоминания
            notifications = (
                db.session.query(
                    UserTaskLinkDbTable.task_id,
                    UserTaskLinkDbTable.change_ntfc,
                    UserTaskLinkDbTable.change_action,
                )
                .filter(
                    UserTaskLinkDbTable.user_id == api_current_user.id,
                    UserTaskLinkDbTable.task_id.in_(column_task_list),
                )
                .all()
            )

            change_ntfc_dict = {}
            for n in notifications:
                change_ntfc_dict[n[0]] = {"count": n[1], "action": n[2]}

            message_ntfc_dict = _unread_by_task_from_chat_link(column_task_list)
            last_message_dict = _last_message_by_task(message_ntfc_dict)
            description_preview_dict = _description_previews(tasks)
            new_ids = _new_task_ids(column_task_list)

            # для выстраиваения задач согласно последовательности в sort_array,
            # создаю сначала фейковый result, состоящий из id карточке, потом по task_id ищу их элементы в этом списке
            # и заменяю их на полноценнй объект task-а
            result = column_task_list
            for t in tasks:
                index = column_task_list.index(t.id)
                result[index] = {
                    "id": t.id,
                    "name": t.name,
                    "daysTo": (t.date_to - date.today()).days if t.date_to is not None else None,
                    "columnSuccessStatus": t.column_success_status,
                    # "color": t.color,
                    "countFiles": t.count_files,
                    "phase": phase_badge(t.phase),
                    "labels": serialize_task_labels(t),
                    "label": legacy_label_payload(serialize_task_labels(t)),
                    "subscribers": [
                        {
                            "userId": link.user_id,
                            "userPic": link.user_info.user_pic,
                            "username": link.user_info.first_name,
                            "active": _is_project_member(t.project_id, link.user_id),
                        "isResponsible": bool(link.is_responsible),
                        }
                        for link in t.user_links
                    ],
                    "messsageNtfc": message_ntfc_dict.get(t.id, 0),
                    "lastMessage": last_message_dict.get(t.id),
                    "descriptionPreview": description_preview_dict.get(t.id, ""),
                    "createdAt": t.registration_datetime.date().isoformat() if t.registration_datetime else None,
                    "changeNtfc": change_ntfc_dict.get(
                        t.id, {"count": 0, "action": ""}
                    ),
                    "isNew": t.id in new_ids,
                        }

    return make_response(jsonify({"result": result}), 200)


@api.route("/api/filter_tasks/<int:project_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def filter_tasks(project_id):
    """Return read-only task summaries for deadline-oriented filters.

    Supported filters:
      - overdue: date_to is before today
      - due_soon: date_to is today through N days from today (default: 3)

    Finished columns are intentionally excluded. This endpoint is separate
    from the board's paginated column loader so MCP can query a whole project
    without knowing the board layout or consuming task detail endpoints.
    """
    _project_link, err = _check_project_access(project_id, api_current_user)
    if err is not None:
        return err

    filter_name = str(request.args.get("filter") or "").strip().lower()
    if filter_name not in ("overdue", "due_soon"):
        return make_response(
            jsonify({
                "error": "invalid_filter",
                "message": "filter must be overdue or due_soon",
            }),
            400,
        )

    try:
        limit = int(request.args.get("limit") or 100)
    except (TypeError, ValueError):
        return make_response(jsonify({"error": "invalid_limit"}), 400)
    limit = min(max(limit, 1), 100)

    days = 3
    if filter_name == "due_soon":
        try:
            days = int(request.args.get("days") or 3)
        except (TypeError, ValueError):
            return make_response(jsonify({"error": "invalid_days"}), 400)
        if days < 1 or days > 30:
            return make_response(
                jsonify({"error": "invalid_days", "message": "days must be between 1 and 30"}),
                400,
            )

    today = date.today()
    query = (
        db.session.query(TaskDbTable, ColumnDbTable)
        .join(ColumnDbTable, TaskDbTable.column_id == ColumnDbTable.id)
        .filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.deleted.is_(False),
            ColumnDbTable.is_deleted.is_(False),
            or_(
                ColumnDbTable.column_type.is_(None),
                ~ColumnDbTable.column_type.in_(("finish", "finished", "decline")),
            ),
        )
    )
    if filter_name == "overdue":
        query = query.filter(TaskDbTable.date_to < today)
    else:
        query = query.filter(
            TaskDbTable.date_to >= today,
            TaskDbTable.date_to <= today + timedelta(days=days),
        )

    rows = query.order_by(TaskDbTable.date_to.asc(), TaskDbTable.id.asc()).limit(limit).all()
    tasks = [
        {
            "id": task.id,
            "name": task.name,
            "projectId": task.project_id,
            "columnId": task.column_id,
            "columnName": column.name,
            "columnType": column.column_type,
            "createdAt": task.registration_datetime.date().isoformat() if task.registration_datetime else None,
            "dateFrom": task.date_from.isoformat() if task.date_from else None,
            "dateTo": task.date_to.isoformat() if task.date_to else None,
            "daysTo": (task.date_to - today).days if task.date_to else None,
            "priority": normalize_task_priority(task.priority),
        }
        for task, column in rows
    ]

    return make_response(
        jsonify({
            "filter": filter_name,
            "projectId": project_id,
            "today": today.isoformat(),
            "days": days,
            "tasks": tasks,
        }),
        200,
    )

@api.route("/api/load_task_chart_data/<int:project_id>/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_chart_data(project_id, task_id):
    task = (
        db.session.query(TaskDbTable.project_id)
        .filter(
            TaskDbTable.project_id == project_id,
            TaskDbTable.id == task_id,
            TaskDbTable.deleted.is_(False),
        )
        .first()
    )
    if task:
        if project_id in user_projects(api_current_user):
            chart_items = (
                db.session.query(TaskColumnHistoryDbTable, ColumnDbTable)
                .select_from(TaskColumnHistoryDbTable)
                .join(
                    ColumnDbTable,
                    TaskColumnHistoryDbTable.column_id == ColumnDbTable.id,
                )
                .filter(TaskColumnHistoryDbTable.task_id == task_id)
                .filter(ColumnDbTable.column_type == None)
                .order_by(TaskColumnHistoryDbTable.start_timestamp)
                .all()
            )

            final_data = []
            for c in chart_items:
                history = c[0]
                column = c[1]
                final_data.append(
                    {
                        "id": history.id,
                        "columnId": history.column_id,
                        "columnName": column.name,
                        "cntTimesInColumn": history.cnt_times_in_column,
                        "accTimeInColumn": (
                            history.acc_time_in_column.total_seconds()
                            if history.acc_time_in_column != None
                            else (
                                datetime.now() - history.start_timestamp
                            ).total_seconds()
                        ),
                    }
                )
            return make_response(jsonify(final_data), 200)
    return make_response(jsonify({"error": "Access denied"}), 403)

@api.route("/api/load_optional_users/<int:project_id>/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_optional_users(project_id, task_id):
    try:
        project_id = int(project_id)
        task_id = int(task_id)
    except:
        return make_response("Input data Error", 400)

    if project_id in user_projects(api_current_user):

        optional_users = (
            db.session.query(
                UserDbTable.id, 
                UserDbTable.first_name, 
                UserDbTable.user_pic
                )
            .select_from(UserProjectLinkDbTable, UserDbTable)
            .join(UserDbTable, UserProjectLinkDbTable.user_id == UserDbTable.id  )
            .filter(
                UserProjectLinkDbTable.project_id == project_id,
                UserDbTable.id != api_current_user.id,
                UserDbTable.is_active.is_(True),
            )
            .all()
        )
        optional_users_list = [
            {
                "id": user[0],
                "userName": user[1],
                "userPic": user[2],
                "addedStatus": False,
            }
            for user in optional_users
        ]

        users_already_in_task_query = db.session.query(UserTaskLinkDbTable.user_id).filter(UserTaskLinkDbTable.task_id==task_id).all()
        already_in_task_list = [user[0] for user in users_already_in_task_query]

        for user in optional_users_list:
            if user["id"] in already_in_task_list:
                user["addedStatus"] = True
        return make_response(jsonify(optional_users_list), 200)

    else:
        return make_response("Restricted access", 400)

@api.route(
    "/api/load_changes/<int:project_id>/<int:page>/<string:filter_my_tasks>",
    methods=["GET"],
)
@jwt_required()
@api_safe_route
def load_changes(project_id, page, filter_my_tasks):
    try:
        filter_flag = True if filter_my_tasks.lower() == "true" else False
    except Exception:
        return make_response("Input data Error", 400)

    my_project_link, err = _check_project_access(project_id, api_current_user)
    if err is not None:
        return err

    last_seen = getattr(my_project_link, "last_changes_view_at", None) or datetime(
        1970, 1, 1
    )

    # Типы событий ленты -> ключи в changes. Фильтр на сервере, иначе
    # пагинация по 20 записей даст пустые страницы при узком фильтре.
    type_keys = {
        "create": ["create"],
        "move": [
            "change_column",
            "change_column_success_status",
            "change_column_default_status",
        ],
        "delete": ["delete_task"],
    }
    requested = [
        x for x in (request.args.get("types") or "").split(",") if x in type_keys
    ]
    key_to_type = {k: t for t, keys in type_keys.items() for k in keys}

    query = (
        db.session.query(
            ChangesDbTable.id,
            ChangesDbTable.registration_datetime,
            ChangesDbTable.change,
            ChangesDbTable.change_key,
            ChangesDbTable.change_params,
            ChangesDbTable.task_id,
            TaskDbTable.name,
            ChangesDbTable.user_id,
            UserDbTable.first_name,
            UserDbTable.user_pic,
        )
        .join(TaskDbTable, TaskDbTable.id == ChangesDbTable.task_id)
        .join(UserDbTable, UserDbTable.id == ChangesDbTable.user_id)
        .filter(
            TaskDbTable.project_id == project_id,
            # у удалённой задачи остаётся только само событие удаления
            or_(
                TaskDbTable.deleted.is_(False),
                ChangesDbTable.change_key == "delete_task",
            ),
        )
    )
    if requested:
        query = query.filter(
            ChangesDbTable.change_key.in_(
                [k for t in requested for k in type_keys[t]]
            )
        )
    if filter_flag:
        my_tasks_items = (
            db.session.query(UserTaskLinkDbTable.task_id)
            .filter_by(user_id=api_current_user.id, project_id=project_id)
            .all()
        )
        my_tasks_list = [i[0] for i in my_tasks_items]
        query = query.filter(ChangesDbTable.task_id.in_(my_tasks_list))

    query_items = query.order_by(ChangesDbTable.id.desc()).paginate(
        page=page, per_page=20, error_out=False
    )
    changes_list = []

    # применяю .items к query_items, т.к. query_items - это объект класса Pagination, а не список
    for i in query_items.items:
        params = i[4] or {}
        changes_list.append(
            {
                "id": i[0],
                "taskId": i[5],
                "taskName": params.get("task_name") if i[3] == "delete_task" and params.get("task_name") else i[6],
                "userId": i[7],
                "userName": i[8],
                "userPic": i[9],
                "dateFrom": i[1].strftime("%d.%m.%Y"),
                "createdAt": i[1].isoformat() if i[1] else None,
                "type": key_to_type.get(i[3], "other"),
                "change": render_task_change(i[3], i[4], i[2], api_current_user.language),
                "isNew": bool(
                    i[1] and i[1] > last_seen and i[7] != api_current_user.id
                ),
            }
        )

    # Mark as viewed now + reset change notifications on first page
    try:
        my_project_link.last_changes_view_at = datetime.now()
        if int(page) == 1:
            UserTaskLinkDbTable.query.filter_by(
                project_id=project_id, user_id=api_current_user.id
            ).update({"change_ntfc": 0})
        db.session.commit()
        
        if int(page) == 1:
            try:
                socketio.emit(
                    "clear_notification",
                    {"projectId": int(project_id), "stream": "changes"},
                    room="user_{}".format(str(api_current_user.id)),
                )
            except Exception:
                log.exception("Failed to emit clear_notification (changes)")
    except Exception:
        db.session.rollback()

    return make_response(jsonify({"changes": changes_list}), 200)

@api.route("/api/load_task_meta/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_meta(task_id):
    # выгружаем task_name
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response("Not found", 404)
    if task.project_id not in user_projects(api_current_user) and (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is None
    ) and not has_approval_access(task, api_current_user.id):
        return make_response("Restricted access", 403)
    task_chat = ensure_task_chat(task_id)
    chat_id = int(task_chat.id) if task_chat is not None else None
    # Тот, кто видит задачу только ради согласования, переписку команды и клиента не получает.
    approval_only = task.project_id not in user_projects(api_current_user) and (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is None
    )
    if approval_only:
        chat_id = None
    client_chat = None if approval_only else get_task_client_chat(task_id)
    client = None
    if getattr(task, "client_id", None) and not approval_only:
        client = ExternalUserDbTable.query.filter_by(id=int(task.client_id)).first()

    ###### USER LINK (last visit / last message preview) ######
    link = UserTaskLinkDbTable.query.filter(
        UserTaskLinkDbTable.task_id == task_id,
        UserTaskLinkDbTable.user_id == api_current_user.id,
    ).first()

    last_visit = datetime(1970, 1, 1, 0, 0, 0, 0)
    if link is not None and getattr(link, "last_visit", None) is not None:
        last_visit = link.last_visit
        
    ###### MESSAGES COUNTS ######
    # Считаем по чату задачи, а не по messages.task_id: после перехода на
    # ChatTaskLinkDbTable колонка chat.task_id снята, и _resolve_chat_payload
    # отдаёт task_id=None — новые сообщения ложатся с пустым task_id, и старый
    # фильтр давал 0 у любой задачи, созданной после миграции.
    messages_count = 0
    if chat_id:
        messages_count = (
            db.session.query(db.func.count(MessagesDbTable.id))
            .filter(
                MessagesDbTable.chat_id == chat_id,
                MessagesDbTable.deleted == False,
            )
            .scalar()
        )

    # Непрочитанные по задаче — из chat-link (единый источник); фолбэк на
    # подсчёт по last_visit, если чат-линка ещё нет.
    unread_messages_count = (
        db.session.query(func.sum(UserChatLinkDbTable.message_ntfc))
        .join(ChatTaskLinkDbTable, ChatTaskLinkDbTable.chat_id == UserChatLinkDbTable.chat_id)
        .filter(
            ChatTaskLinkDbTable.task_id == task.id,
            ChatTaskLinkDbTable.link_type == LINK_TYPE_TASK_INTERNAL,
            UserChatLinkDbTable.user_id == api_current_user.id,
        )
        .scalar()
    )
    if unread_messages_count is None:
        # Тот же счёт по чату задачи — по task_id фолбэк всегда давал 0.
        unread_messages_count = 0
        if chat_id:
            unread_messages_count = (
                db.session.query(db.func.count(MessagesDbTable.id))
                .filter(
                    MessagesDbTable.chat_id == chat_id,
                    MessagesDbTable.deleted == False,
                    MessagesDbTable.registration_datetime > last_visit,
                )
                .scalar()
            )
    else:
        unread_messages_count = int(unread_messages_count or 0)

    ###### LAST MESSAGE PREVIEW ######
    last_message_preview = None
    try:
        # Newest non-deleted message in the internal task chat — the preview source.
        # (Previously this could short-circuit on a per-link last_message_id
        # pointer, but that task-link column was dead/never populated and is
        # now removed, so we always read the authoritative newest message.)
        msg = (
            MessagesDbTable.query.filter(
                MessagesDbTable.chat_id == (chat_id or 0),
                MessagesDbTable.deleted == False,
            )
            .order_by(MessagesDbTable.id.desc())
            .first()
        ) if chat_id else None

        if msg is not None:
            user = UserDbTable.query.filter(UserDbTable.id == msg.user_id).first()
            preview_text = msg.message or ""

            last_message_preview = {
                "userId": int(msg.user_id or 0),
                "userName": (user.first_name if user is not None else ""),
                "text": preview_text or "",
            }
    except Exception:
        last_message_preview = None
    
    ###### SUBSCRIBERS ######
    # Update last_visit BEFORE sorting so the current user appears first
    if link is not None:
        if not request.args.get("peek") and not request_via_agent():
            link.last_visit = datetime.now()

    meta_subscribers_list = []
    for sub in sorted(task.user_links, key=lambda x: x.last_visit or datetime.min, reverse=True):
        meta_subscribers_list.append(
            {
                "userId": sub.user_id,
                "userPic": sub.user_info.user_pic,
                "userName": sub.user_info.first_name,
                "active": _is_project_member(task.project_id, sub.user_id),
                "isResponsible": bool(sub.is_responsible),
                "lastVisit": sub.last_visit.isoformat() if sub.last_visit else None,
            }
        )

    project_link = UserProjectLinkDbTable.query.filter_by(
        project_id=task.project_id, user_id=api_current_user.id
    ).first()
    can_edit_subscribers = bool(project_link and project_link.p_create_task)

    result = {
        "id": task.id,
        "projectId": task.project_id,
        "projectKind": get_project_kind(task.project_id),
        "chatId": chat_id,
        "approvalOnly": approval_only,
        "columnId": task.column_id,
        "phase": phase_badge(task.phase),
        "isFinished": is_task_in_finished_column(task),
        "taskName": task.name,
        "messagesCount": int(messages_count or 0),
        "unreadMessagesCount": int(unread_messages_count or 0),
        "lastMessagePreview": last_message_preview,
        "subscribers": meta_subscribers_list,
        "canEditSubscribers": can_edit_subscribers,
        "canShare": bool(project_link and project_link.p_create_task),
        "publicName": getattr(task, "public_name", None),
        "publicUrl": (
            _public_task_url(task.public_name)
            if getattr(task, "public_name", None)
            else None
        ),
        "clientId": int(task.client_id) if getattr(task, "client_id", None) else None,
        # У задачи максимум один client-чат — конкретный диалог, из которого
        # была создана ИМЕННО эта задача (ChatTaskLink link_type='client').
        # Один Client может иметь другие чаты в других stream — те к этой
        # задаче не относятся и сюда не попадают.
        "clientChatId": int(client_chat.id) if client_chat is not None else None,
        "clientChannelType": get_channel_type(client_chat) if client_chat is not None else None,
        "clientName": client.name if client else None,
    }

    if link is not None:
        db.session.commit()

    return make_response(jsonify(result), 200)


def _serialize_task_detail(task, description_item, files_list, documents_meta=None):
    """Общая сериализация задачи для одиночной (load_task) и bulk (/api/tasks)
    выдачи — держим оба места в одном формате, который ждёт офлайн-кэш
    (native cacheTask)."""
    subscribers_list = [
        {
            "userId": sub.user_id,
            "userPic": sub.user_info.user_pic,
            "userName": sub.user_info.first_name,
            "active": _is_project_member(task.project_id, sub.user_id),
            "isResponsible": bool(sub.is_responsible),
            "lastVisit": sub.last_visit.isoformat() if sub.last_visit else None,
        }
        for sub in sorted(task.user_links, key=lambda x: x.last_visit or datetime.min, reverse=True)
    ]

    labels_payload = serialize_task_labels(task)

    public_name = getattr(task, "public_name", None)

    return {
        "id": task.id,
        "projectId": task.project_id,
        "name": task.name,
        "publicName": public_name,
        "publicUrl": _public_task_url(public_name) if public_name else None,
        "dateFrom": task.date_from.isoformat() if task.date_from is not None else None,
        "createdAt": task.registration_datetime.date().isoformat() if task.registration_datetime else None,
        "dateOfUpdate": str(task.date_of_last_shift),
        "dateTo": str(task.date_to) if task.date_to is not None else "",
        "dueTime": task.due_time.strftime("%H:%M") if task.due_time is not None else None,
        "color": task.color,
        "notifyBefore": task.notify_before_minutes,
        "recurrence": task.recurrence or None,
        "recurrenceSeriesId": task.recurrence_series_id,
        "dependencies": load_dependencies(task.id),
        "phase": phase_badge(task.phase),
        "columnId": task.column_id,
        "columnSuccessStatus": task.column_success_status,
        "columnName": task.column_info.name,
        "isFinished": is_task_in_finished_column(task),
        "description": serialize_description_obj(description_item),
        "documents": documents_meta or [],
        "subscribers": subscribers_list,
        "files": files_list,
        "priority": normalize_task_priority(task.priority),
        "labels": labels_payload,
        "label": legacy_label_payload(labels_payload),
    }


def _files_for_tasks(task_ids):
    files_by_task = {}
    for f in FileDbTable.query.filter(
        FileDbTable.source == "task", FileDbTable.source_id.in_(task_ids)
    ).all():
        files_by_task.setdefault(f.source_id, []).insert(
            0,
            {
                "id": f.id,
                "name": f.name,
                "daysFromPublication": (datetime.now() - f.registration_datetime).days,
                "thumbName": f.thumb_name,
            },
        )
    return files_by_task


@api.route("/api/tasks", methods=["GET"])
@jwt_required()
@api_safe_route
def list_tasks():
    """Прогрев офлайн-кэша, два режима:

    - ids=1,2,3 — точечный дозапрос полной детали по конкретным задачам
      (видимым на доске/странице колонки, но ещё не закэшированным локально).
      Ограничен тем же фильтром доступа, что и recency-режим.
    - limit=N (по умолчанию) — последние N задач пользователя по id, для
      разового прогрева сразу после авторизации.

    В обоих случаях отдаём сразу полную детализацию, без похода в load_task
    по одной штуке за раз."""
    ids_param = request.args.get("ids", "", type=str).strip()

    access_filter = (
        db.session.query(UserTaskLinkDbTable.task_id)
        .filter(
            UserTaskLinkDbTable.user_id == api_current_user.id,
            UserTaskLinkDbTable.active == True,
        )
    )

    if ids_param:
        requested_ids = set()
        for chunk in ids_param.split(","):
            chunk = chunk.strip()
            if chunk.isdigit():
                requested_ids.add(int(chunk))
        # Максимум за один запрос — как и у recency-режима, чтобы не отдавать
        # неограниченный список по чужому произвольному вводу.
        requested_ids = set(list(requested_ids)[:100])

        task_ids = [
            row[0]
            for row in access_filter.filter(
                UserTaskLinkDbTable.task_id.in_(requested_ids)
            ).all()
        ] if requested_ids else []
    else:
        limit = min(max(request.args.get("limit", 100, type=int) or 100, 1), 100)
        task_ids = [
            row[0]
            for row in (
                access_filter.join(TaskDbTable, TaskDbTable.id == UserTaskLinkDbTable.task_id)
                .filter(TaskDbTable.deleted.is_(False))
                .order_by(TaskDbTable.id.desc())
                .limit(limit)
                .all()
            )
        ]

    if not task_ids:
        return make_response(jsonify({"tasks": []}), 200)

    tasks = (
        TaskDbTable.query.options(
            selectinload(TaskDbTable.user_links).selectinload(UserTaskLinkDbTable.user_info),
            selectinload(TaskDbTable.column_info),
            selectinload(TaskDbTable.labels),
        )
        .filter(TaskDbTable.id.in_(task_ids), TaskDbTable.deleted.is_(False))
        .all()
    )
    tasks_by_id = {t.id: t for t in tasks}

    descriptions_by_task = {}
    documents_by_task = {}
    for row in (
        DescriptionDbTable.query.filter(DescriptionDbTable.task_id.in_(list(tasks_by_id)))
        .order_by(
            DescriptionDbTable.is_main.desc(),
            DescriptionDbTable.position.asc(),
            DescriptionDbTable.id.asc(),
        )
        .all()
    ):
        documents_by_task.setdefault(row.task_id, []).append(serialize_document_meta(row))
        if row.is_main and row.task_id not in descriptions_by_task:
            descriptions_by_task[row.task_id] = row

    files_by_task = _files_for_tasks(task_ids)

    result = []
    for task_id in task_ids:
        task = tasks_by_id.get(task_id)
        if task is None:
            continue
        result.append(
            _serialize_task_detail(
                task,
                descriptions_by_task.get(task.id),
                files_by_task.get(task.id, []),
                documents_by_task.get(task.id),
            )
        )

    return make_response(jsonify({"tasks": result}), 200)


@api.route("/api/load_task/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task(task_id):
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response("Not found", 404)

    if task.project_id not in user_projects(api_current_user) and (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is None
    ) and not has_approval_access(task, api_current_user.id):
        return make_response("Restricted access", 403)

    ###### DESCRIPTION ######
    description_item = get_main_document(task_id)

    ###### NOTIFICATIONS ######
    last_change_query = (
        db.session.query(
            ChangesDbTable.change,
            ChangesDbTable.change_key,
            ChangesDbTable.change_params,
        )
        .filter_by(task_id=task.id)
        .order_by(ChangesDbTable.id.desc())
        .first()
    )
    last_change = (
        render_task_change(
            last_change_query[1], last_change_query[2], last_change_query[0],
            api_current_user.language,
        )
        if last_change_query is not None else ""
    )

    subscription_flag = any(
        sub.user_id == api_current_user.id for sub in task.user_links
    )

    ###### FILES ######
    files_list = _files_for_tasks([task.id]).get(task.id, [])

    ###### RESULT ######
    result = {
        **_serialize_task_detail(
            task, description_item, files_list, serialize_documents_meta(task.id)
        ),
        "lastChange": last_change,
        "subscription": subscription_flag,
    }

    ###### UPDATE NOTIFICATIONS ######
    UserTaskLinkDbTable.query.filter_by(
        user_id=api_current_user.id, task_id=task_id
    ).update(
        {
            "change_ntfc": 0,
        }
    )
    _mark_task_seen(task_id)
    db.session.commit()

    return make_response(jsonify(result), 200)


RECURRENCE_HISTORY_PAGE = 50


@api.route("/api/task/<int:task_id>/recurrence_history", methods=["GET"])
@jwt_required()
@api_safe_route
def load_recurrence_history(task_id):
    """Все задачи той же повторяющейся серии, новые сверху (?page=0,1,…)."""
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response("Not found", 404)

    project_ids = list(user_projects(api_current_user))
    linked_task_ids = db.session.query(UserTaskLinkDbTable.task_id).filter(
        UserTaskLinkDbTable.user_id == api_current_user.id,
        UserTaskLinkDbTable.active.is_(True),
    )
    visible = db.or_(TaskDbTable.project_id.in_(project_ids), TaskDbTable.id.in_(linked_task_ids))
    if TaskDbTable.query.filter(TaskDbTable.id == task.id, visible).first() is None:
        return make_response("Restricted access", 403)
    if task.recurrence_series_id is None:
        return make_response(jsonify({"items": [], "hasMore": False}), 200)

    page = max(request.args.get("page", 0, type=int), 0)
    rows = (
        db.session.query(TaskDbTable, ColumnDbTable)
        .join(ColumnDbTable, ColumnDbTable.id == TaskDbTable.column_id)
        .filter(
            TaskDbTable.recurrence_series_id == task.recurrence_series_id,
            TaskDbTable.deleted.is_(False),
            visible,
        )
        .order_by(TaskDbTable.id.desc())
        .offset(page * RECURRENCE_HISTORY_PAGE)
        .limit(RECURRENCE_HISTORY_PAGE + 1)
        .all()
    )
    items = [
        {
            "id": t.id,
            "projectId": t.project_id,
            "name": t.name,
            "dateTo": t.date_to.isoformat() if t.date_to else None,
            "completedAt": t.completed_at.date().isoformat() if t.completed_at else None,
            "columnName": column.name,
            "columnType": column.column_type,
            "isDone": bool(t.column_success_status) or column.column_type in ("finish", "finished"),
        }
        for t, column in rows[:RECURRENCE_HISTORY_PAGE]
    ]
    return make_response(
        jsonify({"items": items, "hasMore": len(rows) > RECURRENCE_HISTORY_PAGE}), 200
    )


@api.route("/api/load_task_changes/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_changes(task_id):
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task == None:
        return make_response("Upload failed", 400)

    if task.project_id in user_projects(api_current_user) or (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is not None
    ):
        items = (
            ChangesDbTable.query.filter_by(task_id=task_id)
            .order_by(ChangesDbTable.id.desc())
            .all()
        )
        result = []
        for i in items:
            result.append(
                {
                    "userName": i.user_info.first_name,
                    "userPic": i.user_info.user_pic,
                    "change": render_task_change(
                        i.change_key, i.change_params, i.change, api_current_user.language
                    ),
                    "dateTime": i.registration_datetime.strftime("%d.%m.%Y"),
                }
            )
        return make_response(jsonify(result))
    return make_response("Restricted access", 400)

def _task_parent_map(task_ids):
    """{id подзадачи: id родителя} для переданных задач (у задачи один родитель)."""
    if not task_ids:
        return {}
    rows = (
        db.session.query(
            TaskToTaskLinkDbTable.slave_task_id, TaskToTaskLinkDbTable.master_task_id
        )
        .filter(TaskToTaskLinkDbTable.slave_task_id.in_(task_ids))
        .order_by(TaskToTaskLinkDbTable.id.asc())
        .all()
    )
    result = {}
    for slave_id, master_id in rows:
        result.setdefault(int(slave_id), int(master_id))
    return result


def _serialize_linked_task(t, role):
    task_labels = serialize_task_labels(t)
    return {
        "id": t.id,
        "name": t.name,
        "projectId": t.project_id,
        "columnId": t.column_id,
        "columnName": t.column_info.name,
        "columnType": t.column_info.column_type,
        "columnSuccessStatus": t.column_success_status,
        "daysTo": (t.date_to - date.today()).days if t.date_to is not None else None,
        "priority": normalize_task_priority(t.priority),
        "dateFrom": t.date_from.isoformat() if t.date_from else None,
        "dateTo": t.date_to.isoformat() if t.date_to else None,
        "labels": task_labels,
        "subscribers": [
            {
                "userId": link.user_id,
                "userPic": link.user_info.user_pic,
                "username": link.user_info.first_name,
                "active": _is_project_member(t.project_id, link.user_id),
                "isResponsible": bool(link.is_responsible),
            }
            for link in t.user_links
        ],
        # parent — главная задача, child — подзадача (подчинённая)
        "role": role,
    }


@api.route("/api/load_linked_tasks/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_linked_tasks(task_id):
    """Главная задача (parent) и прямые подзадачи (child) для блока «Связанные задачи»."""
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response("Upload failed", 400)

    if not (
        task.project_id in user_projects(api_current_user)
        or UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first()
        is not None
        or has_approval_access(task, api_current_user.id)
    ):
        return make_response("Restricted access", 400)

    links = TaskToTaskLinkDbTable.query.filter(
        or_(
            TaskToTaskLinkDbTable.master_task_id == task_id,
            TaskToTaskLinkDbTable.slave_task_id == task_id,
        )
    ).order_by(TaskToTaskLinkDbTable.id.asc()).all()

    roles = {}
    for link in links:
        if link.master_task_id == task_id and link.slave_task_id != task_id:
            roles.setdefault(int(link.slave_task_id), "child")
        elif link.slave_task_id == task_id and link.master_task_id != task_id:
            roles.setdefault(int(link.master_task_id), "parent")

    linked = (
        TaskDbTable.query.options(
            selectinload(TaskDbTable.user_links).selectinload(UserTaskLinkDbTable.user_info),
            selectinload(TaskDbTable.labels),
        )
        .filter(TaskDbTable.id.in_(list(roles) or [0]), TaskDbTable.deleted.is_(False))
        .all()
    )
    linked.sort(
        key=lambda t: (
            roles[int(t.id)] != "parent",
            t.date_to is None,
            t.date_to or date.max,
            int(t.id),
        )
    )
    # Связанные задачи могут жить в других проектах: отдаём имя проекта, право правки
    # и статусы тех чужих проектов, где пользователь участник.
    project_ids = {t.project_id for t in linked}
    names = dict(
        db.session.query(ProjectDbTable.id, ProjectDbTable.name)
        .filter(ProjectDbTable.id.in_(project_ids or [0]))
        .all()
    )
    member_of = project_ids & set(user_projects(api_current_user))
    columns_by_project = {}
    foreign_ids = member_of - {task.project_id}
    if foreign_ids:
        for column in (
            ColumnDbTable.query.filter(
                ColumnDbTable.project_id.in_(foreign_ids), ColumnDbTable.is_deleted.is_(False)
            )
            .order_by(ColumnDbTable.order_id.asc())
            .all()
        ):
            columns_by_project.setdefault(str(column.project_id), []).append(
                {"id": column.id, "name": column.name}
            )

    assignments_by_task = planned_assignments([t.id for t in linked])

    return make_response(
        jsonify({
            "projectId": task.project_id,
            "columnId": task.column_id,
            "columnsByProject": columns_by_project,
            # что чего ждёт — для Ганта подзадач
            "dependencies": load_schedule_blockers(
                [t.id for t in linked if roles[int(t.id)] == "child"],
                user_projects(api_current_user),
                visible_task_ids=[t.id for t in linked],
            ),
            "tasks": [
                {
                    **_serialize_linked_task(t, roles[int(t.id)]),
                    "projectName": names.get(t.project_id) or "",
                    "assignment": assignments_by_task.get(t.id),
                    "hasAccess": t.project_id in member_of
                    or has_approval_access(t, api_current_user.id),
                }
                for t in linked
            ],
        }),
        200,
    )


@api.route("/api/load_task_description/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_description(task_id):
    """Один документ задачи; без documentId — главное «Описание»."""
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()

    if task is None:
        return make_response(jsonify({"error": "Upload failed"}), 400)

    if task.project_id not in user_projects(api_current_user) and (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is None
    ) and not has_approval_access(task, api_current_user.id):
        return make_response(jsonify({"error": "Restricted access"}), 403)

    document_id_raw = request.args.get("documentId", default=None, type=str)
    document_id = None
    if document_id_raw is not None and str(document_id_raw).strip() != "":
        try:
            document_id = int(document_id_raw)
        except (TypeError, ValueError):
            return make_response(jsonify({"error": "Invalid 'documentId'"}), 400)

    item = get_document(task_id, document_id)

    if item is None:
        return make_response(jsonify({"error": "Description not found"}), 404)

    return make_response(
        jsonify({"status": "ok", "descriptionObj": serialize_description_obj(item)}), 200
    )


@api.route("/api/load_task_documents/<int:task_id>", methods=["GET"])
@jwt_required()
@api_safe_route
def load_task_documents(task_id):
    """Список вкладок-документов задачи (без содержимого)."""
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response(jsonify({"error": "Not found"}), 404)

    if task.project_id not in user_projects(api_current_user) and (
        UserTaskLinkDbTable.query.filter_by(
            task_id=task.id, user_id=api_current_user.id, active=True
        ).first() is None
    ) and not has_approval_access(task, api_current_user.id):
        return make_response(jsonify({"error": "Restricted access"}), 403)

    return make_response(
        jsonify({"status": "ok", "documents": serialize_documents_meta(task_id)}), 200
    )


@api.route("/api/task/<int:task_id>/public_access", methods=["POST"])
@jwt_required()
@api_safe_route
def update_task_public_access(task_id):
    """Включение/выключение публичной read-only ссылки на задачу.

    Право то же, что и на редактирование задачи (p_create_task): кто может
    менять содержимое, тот и решает, показывать ли его наружу.
    """
    task = TaskDbTable.query.filter_by(id=task_id, deleted=False).first()
    if task is None:
        return make_response("Not found", 404)

    if not check_user_access_to_project(
        user_id=api_current_user.id,
        project_id=task.project_id,
        permission="p_create_task",
        require_write=True,
    ):
        return make_response("Restricted access", 403)

    data = request.get_json(silent=True) or {}
    enabled = data.get("enabled")
    if not isinstance(enabled, bool):
        return make_response(
            jsonify({"status": "error", "message": "enabled must be a boolean"}),
            400,
        )

    if enabled:
        if not task.public_name:
            task.public_name = token_urlsafe(32)
        db.session.commit()
        return make_response(
            jsonify(
                {
                    "status": "ok",
                    "public": True,
                    "publicName": task.public_name,
                    "publicUrl": _public_task_url(task.public_name),
                }
            ),
            200,
        )

    task.public_name = None
    db.session.commit()
    return make_response(
        jsonify({"status": "ok", "public": False, "publicName": None, "publicUrl": None}),
        200,
    )


@api.route("/api/public/task/<string:public_name>", methods=["GET"])
@api_safe_route
def get_public_task(public_name):
    """Задача по публичной ссылке, без авторизации.

    Наружу уходят только название, статус и описание. Чат, история изменений,
    подписчики и id проекта остаются внутри — по ссылке их видеть незачем.
    """
    task = TaskDbTable.query.filter_by(public_name=public_name, deleted=False).first()
    if task is None:
        return make_response("Not found", 404)

    description_item = get_main_document(task.id)

    response = make_response(
        jsonify(
            {
                "status": "ok",
                "task": {
                    "name": task.name,
                    "columnName": task.column_info.name if task.column_info else "",
                    "isFinished": is_task_in_finished_column(task),
                    "priority": normalize_task_priority(task.priority),
                    "dateTo": str(task.date_to) if task.date_to is not None else "",
                    "description": serialize_description_obj(description_item),
                },
            }
        ),
        200,
    )
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response

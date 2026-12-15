from datetime import datetime, timedelta, date
import re
import os
import json
from flask import make_response, jsonify, current_app, request, g
from flask_jwt_extended import current_user as api_current_user
from kafka import KafkaProducer
from kafka.errors import KafkaTimeoutError
from sqlalchemy import or_
from db_config.config import (
    UserProjectLinkDbTable,
    UserTaskLinkDbTable,
    TaskDbTable,
    TaskLabelLinkDbTable,
    ColumnDbTable,
    ChangesDbTable,
    UserDbTable,
    ProjectDbTable,
    db,
)
from list_categories import (
    VALID_PRIORITY_INTS,
)


from services.task_priority import parse_task_priority as parse_priority


def serialize_task_labels(task):
    """Теги задачи в едином формате API: [{id, name, color}], по имени.

    Для старых клиентов, которые читают одиночное поле `label`, рядом отдаём
    `legacy_label_payload` (первый тег) — убрать, когда не останется версий
    приложений до мультитегов."""
    return [{"id": l.id, "name": l.name or "", "color": l.color or ""} for l in task.labels]


def legacy_label_payload(labels):
    first = labels[0] if labels else None
    return {
        "id": first["id"] if first else None,
        "name": first["name"] if first else "",
        "color": first["color"] if first else "",
    }


def task_ids_by_labels_subquery(label_ids, mode="any"):
    """Подзапрос id задач по тегам. 0 в списке — «без тегов».

    mode="any": есть хотя бы один из тегов (или нет тегов, если указан 0);
    mode="all": есть все указанные теги (0 в этом режиме игнорируется, если
    есть реальные теги — «без тегов» и «имеет тег» взаимоисключающи)."""
    real_ids = sorted({i for i in label_ids if i > 0})
    want_unlabeled = 0 in label_ids
    link = TaskLabelLinkDbTable

    if mode == "all" and real_ids:
        return (
            db.session.query(link.task_id)
            .filter(link.label_id.in_(real_ids))
            .group_by(link.task_id)
            .having(db.func.count(link.label_id) == len(real_ids))
        )

    has_label = db.session.query(link.task_id).filter(link.label_id.in_(real_ids)) if real_ids else None
    no_labels = ~db.session.query(link.task_id).filter(link.task_id == TaskDbTable.id).exists()
    conds = []
    if has_label is not None:
        conds.append(TaskDbTable.id.in_(has_label))
    if want_unlabeled:
        conds.append(no_labels)
    return db.session.query(TaskDbTable.id).filter(or_(*conds))


def debug_print(*args, **kwargs):
    if current_app.config.get("DEBUG_MODE", False):
        print(*args, **kwargs)


def _parse_bool(value):
    """
    Аккуратно приводим к bool.
    Ожидаем либо настоящий JSON-boolean, либо строку.
    """
    if isinstance(value, bool):
        return value

    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in ("true", "1", "yes", "y", "on", True):
            return True
        if lowered in ("false", "0", "no", "n", "off", False):
            return False

    return None


def _parse_int(value, default=0):
    try:
        if value is None:
            return default
        return int(value)
    except (TypeError, ValueError):
        return default


def _safe_int(value, default=0):
    return _parse_int(value, default)


def _check_project_access(project_id, api_current_user):
    """Проверяет, что пользователь имеет доступ к проекту. Возвращает (my_project_link, error_resp)."""
    if project_id not in user_projects(api_current_user):
        return None, make_response("Restricted access", 400)

    link = UserProjectLinkDbTable.query.filter_by(
        user_id=api_current_user.id, project_id=project_id
    ).first()
    if link is None:
        return None, make_response("Restricted access", 400)

    return link, None


def touch_board(project_id) -> None:
    """Бампит ревизию доски проекта (ProjectDbTable.last_update_timestamp).

    Вызывать в мутациях того, что видно на карточке или колонке доски, ДО
    commit — тогда правка и ревизия попадают в одну транзакцию. Время берётся
    из БД (clock_timestamp), чтобы не зависеть от часов app-сервера.
    Правки, которых на доске не видно (описание, чат, per-user счётчики),
    ревизию не трогают — иначе каждое сообщение перезагружало бы доску.
    """
    if not project_id:
        return
    db.session.query(ProjectDbTable).filter(
        ProjectDbTable.id == int(project_id)
    ).update(
        {ProjectDbTable.last_update_timestamp: db.func.clock_timestamp()},
        synchronize_session=False,
    )


def _is_finished_column_type(column_type) -> bool:
    try:
        return str(column_type or "") in ("finish", "finished")
    except Exception:
        return False


def is_task_in_finished_column(task) -> bool:
    """
    A task is considered finished when it's placed in a finish column.
    Historically the DB used column_type="finish". Some clients may send "finished".
    """
    try:
        col = getattr(task, "column_info", None)
        col_type = getattr(col, "column_type", None)
        return col_type in ("finish", "finished")
    except Exception:
        return False


# Функция собирает Query-запрос по всем фильтрам, которые пришли в адресной строке при:
# 1. загрузке проекта
# 2. динамической дозагрузке контента колонки
def create_task_query_filter_from_url(args, project_id):
    # Заготовка для сборки запроса. Сразу ограничиваем проектом: без этого
    # запрос сканирует все task-link'и пользователя во всех проектах, а
    # лишнее отсекается уже потом — пересечением с sort_array колонок.
    filter_task_query = db.session.query(UserTaskLinkDbTable.task_id).filter(
        UserTaskLinkDbTable.project_id == project_id
    )

    num_filters = 0  # считает количество примененных фильров, если их нет, финальный query не содержит подзапрос и загружается быстрее

    # Разовые фильтры из адресной строки
    if len(args) > 0:
        # Персональный режим «только мои задачи» (UserProjectLink.show_my_tasks).
        # Комбинируется с user_ids по И: если человек вручную выбрал коллег в
        # панели фильтров, а флаг включён — пересечение пусто, и это ожидаемо.
        if args.get("show_my_tasks", "") == "true":
            print("FILTER BY MY TASKS")
            filter_task_query = filter_task_query.filter(
                UserTaskLinkDbTable.user_id == api_current_user.id,
            )

            num_filters = num_filters + 1

        if args.get("overdue", "") == "true":
            print("FILTER BY OVERDUE")
            subquery = (
                db.session.query(TaskDbTable.id)
                .join(ColumnDbTable, TaskDbTable.column_id == ColumnDbTable.id)
                .filter(
                    TaskDbTable.date_to < date.today(),
                    or_(
                        ColumnDbTable.column_type.is_(None),
                        ~ColumnDbTable.column_type.in_(("finish", "finished", "decline")),
                    ),
                )
            )
            filter_task_query = filter_task_query.filter(
                UserTaskLinkDbTable.task_id.in_(subquery)
            )
            num_filters = num_filters + 1

        if args.get("due_soon", "") == "true":
            print("FILTER BY DUE SOON")
            today = date.today()
            subquery = (
                db.session.query(TaskDbTable.id)
                .join(ColumnDbTable, TaskDbTable.column_id == ColumnDbTable.id)
                .filter(
                    TaskDbTable.date_to >= today,
                    TaskDbTable.date_to <= today + timedelta(days=3),
                    or_(
                        ColumnDbTable.column_type.is_(None),
                        ~ColumnDbTable.column_type.in_(("finish", "finished", "decline")),
                    ),
                )
            )
            filter_task_query = filter_task_query.filter(
                UserTaskLinkDbTable.task_id.in_(subquery)
            )
            num_filters = num_filters + 1

        if args.get("statuses", "") != "":
            # Статусы = колонки проекта: оставляем задачи только из выбранных колонок.
            status_ids = []
            for raw_status in str(args["statuses"]).split(","):
                try:
                    status_ids.append(int(raw_status))
                except (TypeError, ValueError):
                    continue
            if status_ids:
                subquery = db.session.query(TaskDbTable.id).filter(
                    TaskDbTable.column_id.in_(status_ids)
                )
                filter_task_query = filter_task_query.filter(
                    UserTaskLinkDbTable.task_id.in_(subquery)
                )
                num_filters = num_filters + 1

        if args.get("phases", "") != "":
            # phases=1,2 — задачи этих этапов; none — задачи без этапа.
            values = [v.strip() for v in str(args["phases"]).split(",")]
            phase_ids = [int(v) for v in values if v.isdigit()]
            conditions = []
            if phase_ids:
                conditions.append(TaskDbTable.phase_id.in_(phase_ids))
            if "none" in values:
                conditions.append(TaskDbTable.phase_id.is_(None))
            if conditions:
                subquery = db.session.query(TaskDbTable.id).filter(
                    TaskDbTable.project_id == project_id, or_(*conditions)
                )
                filter_task_query = filter_task_query.filter(
                    UserTaskLinkDbTable.task_id.in_(subquery)
                )
                num_filters = num_filters + 1

        if args.get("user_ids", "") != "":
            print("FILTER BY USER IDS")
            search_user_ids = args["user_ids"]
            user_ids_list = []
            try:
                for u in search_user_ids.split(","):
                    user_ids_list.append(int(u))
            except Exception:
                return make_response("Invalid data format", 400)

            filter_task_query = filter_task_query.filter(
                UserTaskLinkDbTable.user_id.in_(user_ids_list)
            )

            # специально в этом месте не уточняю запрос, потому что делаю это в конце функции
            # чтобы учесть фильтр как по себе, так и по другим пользователям

            num_filters = num_filters + 1

        if args.get("task_roles", "") != "":
            print("FILTER BY TASK ROLES")
            raw_roles = args["task_roles"]
            parsed_roles = []

            for raw_role in raw_roles.split(","):
                normalized_role = str(raw_role or "").strip().lower()
                if (
                    normalized_role in ("responsible", "watching")
                    and normalized_role not in parsed_roles
                ):
                    parsed_roles.append(normalized_role)

            if parsed_roles:
                role_conditions = []

                if "responsible" in parsed_roles:
                    role_conditions.append(UserTaskLinkDbTable.is_responsible.is_(True))
                if "watching" in parsed_roles:
                    role_conditions.append(UserTaskLinkDbTable.is_responsible.is_(False))

                filter_task_query = filter_task_query.filter(or_(*role_conditions))
                num_filters = num_filters + 1

        if args.get("labels", "") != "":
            try:
                label_ids = [int(x) for x in args["labels"].split(",") if x.strip() != ""]
            except ValueError:
                label_ids = []
            if label_ids:
                subquery = task_ids_by_labels_subquery(
                    label_ids, mode=args.get("labels_mode", "any")
                )
                filter_task_query = filter_task_query.filter(
                    UserTaskLinkDbTable.task_id.in_(subquery)
                )
                num_filters = num_filters + 1

        # <<< НОВОЕ: фильтр по важности (priority)
        if args.get("priorities", "") != "":
            print("FILTER BY PRIORITIES")
            raw_priorities = args["priorities"]
            raw_list = [p.strip() for p in raw_priorities.split(",") if p.strip()]

            parsed = []
            for p in raw_list:
                pr = parse_priority(p)
                if pr is not None:
                    parsed.append(pr)
            priorities = list(dict.fromkeys([p for p in parsed if p in VALID_PRIORITY_INTS]))

            if priorities:
                # Standard includes old zero/NULL records until the data migration runs.
                if 1 in priorities:
                    non_none_values = [p for p in priorities if p != 1]
                    conds = [TaskDbTable.priority.in_([0, 1]), TaskDbTable.priority.is_(None)]

                    if non_none_values:
                        conds.append(TaskDbTable.priority.in_(non_none_values))

                    subquery = db.session.query(TaskDbTable.id).filter(or_(*conds))
                else:
                    subquery = db.session.query(TaskDbTable.id).filter(
                        TaskDbTable.priority.in_(priorities)
                    )

                filter_task_query = filter_task_query.filter(
                    UserTaskLinkDbTable.task_id.in_(subquery)
                )
                num_filters = num_filters + 1

        if args.get("ids", "") != "":
            ids = []
            try:
                # так как элементы с фронта приходят виде строки, приобразую их в int
                ids = args["ids"].split(",")
                # проверяю, что в списке только элементы типа int
                if ids != []:
                    ids = list(map(int, ids))
                filter_task_query = filter_task_query.filter(
                    UserTaskLinkDbTable.task_id.in_(ids)
                )
                num_filters = num_filters + 1
            except Exception:
                pass

    return filter_task_query, num_filters
_kafka_producer = None


def _get_kafka_producer():
    global _kafka_producer
    if _kafka_producer is None:
        _kafka_producer = KafkaProducer(
            bootstrap_servers=os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092").split(","),
            value_serializer=lambda x: json.dumps(x).encode("utf-8"),
            retries=0,
            max_block_ms=2000,
            request_timeout_ms=2000,
            api_version_auto_timeout_ms=2000,
        )
    return _kafka_producer


def _safe_kafka_send(topic: str, value: dict):
    try:
        producer = _get_kafka_producer()
        if producer is None:
            return
        producer.send(topic, value=value)
    except KafkaTimeoutError:
        try:
            current_app.logger.warning("Kafka send timeout (topic=%s)", topic)
        except Exception:
            pass
    except Exception:
        try:
            current_app.logger.exception("Kafka send error (topic=%s)", topic)
        except Exception:
            pass



def camel_to_snake(name: str) -> str:
    """
    Простейшая конвертация camelCase / PascalCase -> snake_case.
    pCreateTask -> p_create_task
    pProjectSettingsEntrance -> p_project_settings_entrance
    """
    s1 = re.sub(r"(.)([A-Z][a-z0-9]+)", r"\1_\2", name)
    s2 = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", s1)
    return s2.lower()


def modify_list(input_list, element, action="add", position=0):
    if type(input_list) is str:
        raw_list = input_list.split()
    elif type(input_list) is list:
        raw_list = input_list
    else:
        raw_list = []

    current_list = []
    for item in raw_list:
        try:
            current_list.append(int(item))
        except Exception:
            continue

    try:
        target_element = int(element)
    except Exception:
        return " ".join(map(str, current_list))

    if action == "add":
        current_list = [item for item in current_list if item != target_element]
        try:
            safe_position = int(position)
        except Exception:
            safe_position = 0

        if safe_position < 0:
            safe_position = 0
        if safe_position > len(current_list):
            safe_position = len(current_list)

        current_list.insert(safe_position, target_element)

    elif action == "remove":
        current_list = [item for item in current_list if item != target_element]

    return " ".join(map(str, current_list))


def intersect_list_with_tuple(arr1, tuple2):
    new_arr = [x for x in arr1 if x in tuple2]
    return new_arr


def convert_simple_list_to_item(item):
    # Локальная функция преобразования query выдачи из (1, ) в 1
    return item[0]


def check_user_access_to_project(
    user_id, project_id, permission: str | None = None, *, require_write: bool = False
):
    """
    Если permission == None:
        просто проверяем, что пользователь привязан к проекту.
    Если permission задан:
        проверяем, что пользователь привязан к проекту и у него стоит этот флаг (True).
    require_write=True дополнительно проверяет подписку для изменения содержимого.
    Чтение и персональные настройки не зависят от HTTP-метода запроса.
    """
    # Сбрасываем перед каждым вызовом: иначе paywall-отказ от более раннего
    # вызова в этом же запросе (например, для другого project_id) мог бы
    # утечь в ответ уже после того, как этот вызов прошёл успешно.
    g.paywall_error = None

    base_query = UserProjectLinkDbTable.query.filter_by(
        project_id=project_id,
        user_id=user_id,
    )

    # Если нужно проверить конкретное право
    if permission:
        # permission — это snake_case имя поля в модели
        permission_column = getattr(UserProjectLinkDbTable, permission, None)
        if permission_column is None:
            raise ValueError(f"Permission field '{permission}' not found on model")

        base_query = base_query.filter(permission_column.is_(True))

    check = base_query.first()
    if not check:
        return False

    # Only content mutations opt into the paywall. A POST may also be a read
    # receipt, a report or a personal preference, none of which needs a license.
    # api_safe_route turns g.paywall_error into a structured 402 response.
    if require_write:
        from services.paywall import check_write_paywall

        paywall_error = check_write_paywall(project_id, user_id)
        if paywall_error:
            g.paywall_error = paywall_error
            return False

    return True


def is_active_user(user_id):
    """Return the current moderation state for a user.

    This is intentionally queried at mutation time. A long-lived JWT/socket
    session must not keep write access after an administrator deactivates it.
    """
    user = UserDbTable.query.filter_by(id=user_id).first()
    return bool(user is not None and getattr(user, "is_active", True))



def user_projects(user):
    projects_list = []
    for link in getattr(user, "project_links", []) or []:
        project = getattr(link, "project_info", None)
        if project is not None and getattr(project, "deleted", False):
            continue
        projects_list.append(link.project_id)
    return projects_list


def transliterate(text):
    # Слоаврь с заменами
    slovar = {
        "а": "a",
        "б": "b",
        "в": "v",
        "г": "g",
        "д": "d",
        "е": "e",
        "ё": "e",
        "ж": "zh",
        "з": "z",
        "и": "i",
        "й": "i",
        "к": "k",
        "л": "l",
        "м": "m",
        "н": "n",
        "о": "o",
        "п": "p",
        "р": "r",
        "с": "s",
        "т": "t",
        "у": "u",
        "ф": "f",
        "х": "h",
        "ц": "c",
        "ч": "cz",
        "ш": "sh",
        "щ": "scz",
        "ъ": "",
        "ы": "y",
        "ь": "",
        "э": "e",
        "ю": "u",
        "я": "ja",
        "А": "A",
        "Б": "B",
        "В": "V",
        "Г": "G",
        "Д": "D",
        "Е": "E",
        "Ё": "E",
        "Ж": "ZH",
        "З": "Z",
        "И": "I",
        "Й": "I",
        "К": "K",
        "Л": "L",
        "М": "M",
        "Н": "N",
        "О": "O",
        "П": "P",
        "Р": "R",
        "С": "S",
        "Т": "T",
        "У": "U",
        "Ф": "F",
        "Х": "H",
        "Ц": "C",
        "Ч": "CZ",
        "Ш": "SH",
        "Щ": "SCH",
        "Ъ": "",
        "Ы": "y",
        "Ь": "",
        "Э": "E",
        "Ю": "U",
        "Я": "YA",
        " ": "_",
    }

    # Циклически заменяем все буквы в строке
    for key in slovar:
        text = text.replace(key, slovar[key])

    replacement_pattern = """[/./,/?/~/!/@/#/$/%/^/?/&/*/(/)/-/=/+/:/;/</>/"/'/№/{/}]"""
    # replacement_pattern = '[/!]'
    text = re.sub(replacement_pattern, "", text)
    return text


# Переписанная функция secure_filename, работающая с русским язком
_windows_device_files = (
    "CON",
    "AUX",
    "COM1",
    "COM2",
    "COM3",
    "COM4",
    "LPT1",
    "LPT2",
    "LPT3",
    "PRN",
    "NUL",
)

_filename_strip_re = re.compile(r"[^A-Za-zа-яА-ЯёЁ0-9_.-]")


def secure_filename(filename: str) -> str:
    if isinstance(filename, str):
        from unicodedata import normalize

        filename = normalize("NFKD", filename)

    for sep in os.path.sep, os.path.altsep:
        if sep:
            filename = filename.replace(sep, " ")

    filename = str(_filename_strip_re.sub("", "_".join(filename.split()))).strip("._")

    if (
        os.name == "nt"
        and filename
        and filename.split(".")[0].upper() in _windows_device_files
    ):
        filename = f"_{filename}"

    return filename

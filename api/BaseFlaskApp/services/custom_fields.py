"""Кастомные поля задач.

Определение поля (CustomFieldDbTable) живёт на уровне проекта. Варианты списка
лежат в config.options, а у задачи в value_text хранится сам текст варианта,
не id: переименование — редкая операция, её делаем обычным UPDATE значений в
одной транзакции с блокировкой строки поля.

Мультисписок хранится строками: по одной на каждый выбранный вариант.
Поиск (OpenSearch) значения полей не индексирует.
"""

from datetime import date, datetime

from db_config.config import (
    CustomFieldDbTable,
    TaskCustomFieldValueDbTable,
    UserDbTable,
    UserProjectLinkDbTable,
    db,
)

FIELD_TYPES = ("text", "number", "date", "select", "multiselect", "person")
LIST_TYPES = ("select", "multiselect")

MAX_FIELDS_PER_PROJECT = 50
MAX_OPTIONS_PER_FIELD = 200
MAX_FIELD_NAME_LENGTH = 200
MAX_OPTION_NAME_LENGTH = 100
MAX_TEXT_VALUE_LENGTH = 5000
MAX_EMOJI_LENGTH = 16

# Те же цвета, что у pillPalette на клиенте (метки).
OPTION_COLORS = (
    "dark-grey", "red", "blue", "green", "orange", "violet", "grey",
    "dark-red", "dark-blue", "dark-green", "dark-orange", "dark-violet",
    "electric-grey", "electric-red", "electric-blue", "electric-green",
    "electric-orange", "electric-violet",
)
DEFAULT_OPTION_COLOR = "grey"


class CustomFieldError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


def _key(name):
    """Ключ сравнения имён вариантов: без регистра и пробелов по краям."""
    return str(name or "").strip().casefold()


# ---------------------------------------------------------------- определения


def active_fields(project_id):
    return (
        CustomFieldDbTable.query.filter(
            CustomFieldDbTable.project_id == project_id,
            CustomFieldDbTable.deleted_at.is_(None),
        )
        .order_by(CustomFieldDbTable.position, CustomFieldDbTable.id)
        .all()
    )


def serialize_field(field):
    config = field.config or {}
    payload = {
        "id": field.id,
        "projectId": field.project_id,
        "name": field.name,
        "type": field.type,
        "position": field.position,
    }
    if field.type in LIST_TYPES:
        payload["options"] = [
            {"name": o["name"], "color": o.get("color") or DEFAULT_OPTION_COLOR,
             "emoji": o.get("emoji") or "", "deleted": bool(o.get("deleted"))}
            for o in config.get("options", [])
        ]
    if field.type == "number":
        payload["decimals"] = config.get("decimals")
        payload["unit"] = config.get("unit") or ""
    return payload


def normalize_name(value):
    name = str(value or "").strip()
    if not name:
        raise CustomFieldError("Field name is required")
    if len(name) > MAX_FIELD_NAME_LENGTH:
        raise CustomFieldError("Field name is too long")
    return name


def normalize_type(value):
    if value not in FIELD_TYPES:
        raise CustomFieldError("Unknown field type")
    return value


def _normalize_number_config(raw):
    config = {}
    decimals = raw.get("decimals")
    if decimals not in (None, ""):
        try:
            decimals = int(decimals)
        except (TypeError, ValueError):
            raise CustomFieldError("Incorrect number format")
        if not 0 <= decimals <= 8:
            raise CustomFieldError("Incorrect number format")
        config["decimals"] = decimals
    unit = str(raw.get("unit") or "").strip()
    if unit:
        config["unit"] = unit[:20]
    return config


def _clean_option(raw):
    if not isinstance(raw, dict):
        raise CustomFieldError("Incorrect options")
    name = str(raw.get("name") or "").strip()
    if not name:
        raise CustomFieldError("Option name is required")
    if len(name) > MAX_OPTION_NAME_LENGTH:
        raise CustomFieldError("Option name is too long")
    color = raw.get("color")
    if color not in OPTION_COLORS:
        color = DEFAULT_OPTION_COLOR
    emoji = str(raw.get("emoji") or "").strip()[:MAX_EMOJI_LENGTH]
    return {"name": name, "color": color, "emoji": emoji}


def merge_options(existing, requested):
    """Применить список вариантов от клиента к сохранённому.

    requested — активные варианты в нужном порядке: {name, color, emoji, previousName?}.
    Возвращает (options, renames): options — новый config.options (активные по порядку
    клиента, затем мягко удалённые), renames — [(старое, новое)] для UPDATE значений.
    Отсутствующие в requested варианты помечаются deleted (значения у задач остаются);
    вариант с именем ранее удалённого оживает.
    """
    if not isinstance(requested, list):
        raise CustomFieldError("Incorrect options")
    if len(requested) > MAX_OPTIONS_PER_FIELD:
        raise CustomFieldError("Too many options")

    by_key = {_key(o["name"]): o for o in existing}
    seen = set()
    active, renames, used = [], [], set()
    for raw in requested:
        option = _clean_option(raw)
        key = _key(option["name"])
        if key in seen:
            raise CustomFieldError("Option names must be unique")
        seen.add(key)

        previous = by_key.get(_key(raw.get("previousName"))) if raw.get("previousName") else None
        if previous is not None and previous["name"] in used:
            previous = None
        if previous is not None and not previous.get("deleted"):
            used.add(previous["name"])
            if previous["name"] != option["name"]:
                renames.append((previous["name"], option["name"]))
        else:
            same = by_key.get(key)
            if same is not None:
                used.add(same["name"])
            # Вариант с именем удалённого оживает; иначе — новый.
        active.append({**option, "deleted": False})

    removed = [
        {"name": o["name"], "color": o.get("color") or DEFAULT_OPTION_COLOR,
         "emoji": o.get("emoji") or "", "deleted": True}
        for o in existing
        if o["name"] not in used and _key(o["name"]) not in seen
    ]
    return active + removed, renames


def build_config(field_type, raw, existing=None):
    """Собрать config поля. Возвращает (config, renames)."""
    raw = raw if isinstance(raw, dict) else {}
    if field_type in LIST_TYPES:
        options, renames = merge_options((existing or {}).get("options", []), raw.get("options", []))
        return {"options": options}, renames
    if field_type == "number":
        return _normalize_number_config(raw), []
    return {}, []


def set_list_mode(field, multiple):
    """Переключить список между одиночным и множественным выбором.

    Значения хранятся одинаково (строка на вариант), поэтому select -> multiselect
    ничего не меняет, а обратно у каждой задачи остаётся первое выбранное значение.
    """
    target = "multiselect" if multiple else "select"
    if field.type not in LIST_TYPES or field.type == target:
        return
    if target == "select":
        first_ids = {}
        rows = (
            TaskCustomFieldValueDbTable.query.filter_by(field_id=field.id)
            .order_by(TaskCustomFieldValueDbTable.id)
            .all()
        )
        for row in rows:
            if row.task_id in first_ids:
                db.session.delete(row)
            else:
                first_ids[row.task_id] = row.id
    field.type = target


def apply_renames(field_id, renames):
    """Массово переименовать значения. Двухфазно, чтобы обмен имён не столкнулся."""
    if not renames:
        return
    for index, (old, _new) in enumerate(renames):
        TaskCustomFieldValueDbTable.query.filter_by(field_id=field_id, value_text=old).update(
            {"value_text": f"\u0000rename:{index}"}, synchronize_session=False
        )
    for index, (_old, new) in enumerate(renames):
        TaskCustomFieldValueDbTable.query.filter_by(
            field_id=field_id, value_text=f"\u0000rename:{index}"
        ).update({"value_text": new}, synchronize_session=False)


# ------------------------------------------------------------------- значения


def _serialize_row(field, row):
    if field.type == "number":
        return row.value_number
    if field.type == "date":
        return row.value_date.isoformat() if row.value_date else None
    if field.type == "person":
        return row.value_user_id
    return row.value_text


def load_task_values(task_id, fields):
    """{field_id: значение | [значения]} для заполненных полей задачи."""
    if not fields:
        return {}
    by_id = {f.id: f for f in fields}
    rows = (
        TaskCustomFieldValueDbTable.query.filter(
            TaskCustomFieldValueDbTable.task_id == task_id,
            TaskCustomFieldValueDbTable.field_id.in_(list(by_id)),
        )
        .order_by(TaskCustomFieldValueDbTable.id)
        .all()
    )
    result = {}
    for row in rows:
        field = by_id[row.field_id]
        value = _serialize_row(field, row)
        if value is None or value == "":
            continue
        if field.type == "multiselect":
            result.setdefault(field.id, []).append(value)
        else:
            result[field.id] = value
    return result


def _active_option_name(field, raw):
    wanted = _key(raw)
    for option in (field.config or {}).get("options", []):
        if not option.get("deleted") and _key(option["name"]) == wanted:
            return option["name"]
    raise CustomFieldError("Unknown option")


def _is_project_member(project_id, user_id):
    return (
        UserProjectLinkDbTable.query.filter_by(project_id=project_id, user_id=user_id).first()
        is not None
    )


def _is_empty(value):
    return value is None or value == "" or value == []


def set_task_value(task, field, value):
    """Записать значение поля у задачи (пустое — стереть). Возвращает сериализованное значение."""
    rows = []
    if not _is_empty(value):
        if field.type == "text":
            text = str(value).strip()
            if len(text) > MAX_TEXT_VALUE_LENGTH:
                raise CustomFieldError("Value is too long")
            if text:
                rows.append({"value_text": text})
        elif field.type == "number":
            try:
                number = float(str(value).replace(",", "."))
            except (TypeError, ValueError):
                raise CustomFieldError("Incorrect number")
            if number != number or number in (float("inf"), float("-inf")):
                raise CustomFieldError("Incorrect number")
            rows.append({"value_number": number})
        elif field.type == "date":
            try:
                parsed = datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
            except ValueError:
                raise CustomFieldError("Incorrect date")
            rows.append({"value_date": parsed})
        elif field.type == "select":
            rows.append({"value_text": _active_option_name(field, value)})
        elif field.type == "multiselect":
            if not isinstance(value, list):
                raise CustomFieldError("Incorrect value")
            names = []
            for item in value:
                name = _active_option_name(field, item)
                if name not in names:
                    names.append(name)
            rows.extend({"value_text": name} for name in names)
        elif field.type == "person":
            try:
                user_id = int(value)
            except (TypeError, ValueError):
                raise CustomFieldError("Incorrect user")
            if not _is_project_member(task.project_id, user_id):
                raise CustomFieldError("User is not a project member")
            rows.append({"value_user_id": user_id})

    TaskCustomFieldValueDbTable.query.filter_by(task_id=task.id, field_id=field.id).delete(
        synchronize_session=False
    )
    for columns in rows:
        db.session.add(TaskCustomFieldValueDbTable(task_id=task.id, field_id=field.id, **columns))
    db.session.flush()
    return load_task_values(task.id, [field]).get(field.id)


def copy_task_values(source_task_id, target_task_id):
    """Скопировать значения полей при дублировании/повторе задачи."""
    for row in TaskCustomFieldValueDbTable.query.filter_by(task_id=source_task_id).all():
        db.session.add(
            TaskCustomFieldValueDbTable(
                task_id=target_task_id, field_id=row.field_id, value_text=row.value_text,
                value_number=row.value_number, value_date=row.value_date,
                value_user_id=row.value_user_id,
            )
        )

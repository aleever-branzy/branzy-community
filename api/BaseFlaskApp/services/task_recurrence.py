"""Повторяющиеся задачи.

Правило повтора хранится в TaskDbTable.recurrence (JSONB):

    {"freq": "daily" | "weekly" | "monthly" | "yearly",
     "interval": 1..99,
     "weekdays": [0..6],      # только weekly, 0 = понедельник; пусто = день срока
     "month_day": 1..31,      # только monthly; пусто = число срока (31 -> последний день)
     "anchor_day": 1..31,     # monthly/yearly, ставит сервер при создании копии:
                              # исходное число, чтобы 31.01 -> 28.02 -> 31.03
     "mode": "on_close"}      # следующая копия создаётся при закрытии задачи

Что переносится в копию (у задачи и подзадач всех уровней): название, приоритет,
цвет, метки, вкладка «Описание» целиком, с файлами — у копии они свои (чек-листы без отметок),
участники и ответственный, кастомные поля, время срока и напоминание, открытый
этап, зависимости внутри копируемого дерева. Не переносятся дополнительные
документы (в них оформляют решение конкретного цикла), чат, история, согласования, поручения, публичная ссылка и повтор самих подзадач.

Чистая часть (normalize_rule, next_due_date, shift_period, shift_date,
reset_checklists) не зависит от БД и покрыта тестами. spawn_next_occurrence
создаёт копию и вызывается после коммита
закрытия задачи; без commit она ничего не делает с чужой транзакцией.
"""

import calendar
import json
import logging
import os
import re
import shutil
import uuid
from datetime import date, timedelta

log = logging.getLogger("main_server")

FREQUENCIES = ("daily", "weekly", "monthly", "yearly")
MODES = ("on_close",)
MAX_INTERVAL = 99
# Сколько раз подряд можно «догонять» просроченный срок, чтобы не зациклиться.
_MAX_CATCH_UP_STEPS = 1000
# Метка «копия создаётся прямо сейчас» в recurrence_next_task_id.
CLAIMED = -1


def normalize_rule(raw):
    """Приводит правило из запроса к каноническому виду.

    None и пустой словарь означают «повтор выключен» и возвращают None.
    Некорректное правило поднимает ValueError с текстом для клиента.
    """
    if raw in (None, "", {}):
        return None
    if not isinstance(raw, dict):
        raise ValueError("Incorrect recurrence")

    freq = str(raw.get("freq") or "").strip().lower()
    if freq not in FREQUENCIES:
        raise ValueError("Incorrect recurrence frequency")

    try:
        interval = int(1 if raw.get("interval") in (None, "") else raw["interval"])
    except (TypeError, ValueError):
        raise ValueError("Incorrect recurrence interval")
    if not 1 <= interval <= MAX_INTERVAL:
        raise ValueError("Incorrect recurrence interval")

    mode = str(raw.get("mode") or "on_close").strip().lower()
    if mode not in MODES:
        raise ValueError("Incorrect recurrence mode")

    rule = {"freq": freq, "interval": interval, "mode": mode}

    if freq == "weekly":
        weekdays = raw.get("weekdays") or []
        if not isinstance(weekdays, (list, tuple)):
            raise ValueError("Incorrect recurrence weekdays")
        try:
            days = sorted({int(day) for day in weekdays})
        except (TypeError, ValueError):
            raise ValueError("Incorrect recurrence weekdays")
        if any(day < 0 or day > 6 for day in days):
            raise ValueError("Incorrect recurrence weekdays")
        if days:
            rule["weekdays"] = days

    if freq == "monthly":
        month_day = raw.get("month_day")
        if month_day not in (None, ""):
            try:
                month_day = int(month_day)
            except (TypeError, ValueError):
                raise ValueError("Incorrect recurrence month day")
            if not 1 <= month_day <= 31:
                raise ValueError("Incorrect recurrence month day")
            rule["month_day"] = month_day

    if freq in ("monthly", "yearly") and raw.get("anchor_day") not in (None, ""):
        try:
            anchor = int(raw["anchor_day"])
        except (TypeError, ValueError):
            raise ValueError("Incorrect recurrence anchor day")
        if not 1 <= anchor <= 31:
            raise ValueError("Incorrect recurrence anchor day")
        rule["anchor_day"] = anchor

    return rule


def _clamped(year, month, day):
    """Дата с числом, прижатым к длине месяца (31 февраля -> 28/29 февраля)."""
    return date(year, month, min(day, calendar.monthrange(year, month)[1]))


def _add_months(year, month, months):
    index = year * 12 + (month - 1) + months
    return index // 12, index % 12 + 1


def effective_anchor_day(rule, base):
    """Число месяца, от которого считать повторы от срока base.

    Запомненное anchor_day действует, пока base — это оно же (возможно, прижатое
    к концу месяца). Если срок перенесли руками, отсчёт идёт от нового числа.
    """
    anchor = rule.get("anchor_day")
    if anchor and _clamped(base.year, base.month, anchor) == base:
        return anchor
    return base.day


def anchored_rule(rule, base):
    """Правило для следующей копии: запоминает опорное число срока base."""
    if rule["freq"] not in ("monthly", "yearly") or base is None:
        return rule
    return {**rule, "anchor_day": effective_anchor_day(rule, base)}


def _step(rule, base, anchor_day):
    """Первая дата строго после base по правилу."""
    freq = rule["freq"]
    interval = rule["interval"]

    if freq == "daily":
        return base + timedelta(days=interval)

    if freq == "weekly":
        weekdays = rule.get("weekdays") or [base.weekday()]
        monday = base - timedelta(days=base.weekday())
        for offset in range(1, 7 * interval + 8):
            day = base + timedelta(days=offset)
            week_index = ((day - timedelta(days=day.weekday())) - monday).days // 7
            if week_index % interval == 0 and day.weekday() in weekdays:
                return day
        raise ValueError("Cannot compute next weekly date")

    if freq == "monthly":
        wanted = rule.get("month_day") or anchor_day
        year, month = _add_months(base.year, base.month, interval)
        return _clamped(year, month, wanted)

    # yearly
    return _clamped(base.year + interval, base.month, anchor_day)


def next_due_date(rule, base, today=None):
    """Срок следующей копии.

    Считается от срока закрытой задачи (base), а не от даты закрытия, чтобы
    расписание не «плыло». Если задача сильно просрочена, срок догоняет
    сегодняшний день: копия никогда не появляется уже просроченной.
    """
    rule = normalize_rule(rule)
    if rule is None:
        raise ValueError("Recurrence is not set")
    today = today or date.today()
    anchor_day = effective_anchor_day(rule, base)

    current = _step(rule, base, anchor_day)
    steps = 0
    while current < today:
        current = _step(rule, current, anchor_day)
        steps += 1
        if steps > _MAX_CATCH_UP_STEPS:
            raise ValueError("Cannot catch up recurrence")
    return current


def shift_period(date_from, date_to, new_date_to):
    """Новое начало с сохранением длины периода date_from -> date_to."""
    if date_from is None or date_to is None:
        return None if date_from is None else new_date_to
    return new_date_to - (date_to - date_from)


def shift_date(value, delta):
    """Дата подзадачи в новом цикле. Без даты или без сдвига главной даты нет."""
    if value is None or delta is None:
        return None
    return value + delta


def _uncheck(node):
    if isinstance(node, dict):
        return {key: False if key == "checked" and value is True else _uncheck(value) for key, value in node.items()}
    if isinstance(node, list):
        return [_uncheck(value) for value in node]
    return node


def reset_checklists(html, content_json):
    """Описание для нового цикла: те же пункты, отметки сняты."""
    if html:
        html = html.replace('data-checked="true"', 'data-checked="false"')
    if content_json:
        try:
            content_json = json.dumps(_uncheck(json.loads(content_json)), ensure_ascii=False)
        except ValueError:
            pass
    return html, content_json


_FILE_URL = re.compile(r"(/api/(?:download_file|view_image|view_thumb|file_content)/|data-file-id=\")(\d+)")


def _file_ids(node):
    """Id файлов из блоков и ссылок описания (в разобранном JSON или HTML)."""
    if isinstance(node, str):
        return {int(match.group(2)) for match in _FILE_URL.finditer(node)}
    if isinstance(node, dict):
        found = {node["fileId"]} if isinstance(node.get("fileId"), int) else set()
        return found.union(*(_file_ids(value) for value in node.values()))
    if isinstance(node, list):
        return set().union(*(_file_ids(value) for value in node))
    return set()


def _replace_file_ids(node, mapping):
    if isinstance(node, str):
        return _FILE_URL.sub(
            lambda match: match.group(1) + str(mapping.get(int(match.group(2)), match.group(2))), node
        )
    if isinstance(node, dict):
        return {
            key: mapping.get(value, value) if key == "fileId" and isinstance(value, int)
            else _replace_file_ids(value, mapping)
            for key, value in node.items()
        }
    if isinstance(node, list):
        return [_replace_file_ids(value, mapping) for value in node]
    return node


def _parsed(content_json):
    try:
        return json.loads(content_json) if content_json else None
    except ValueError:
        return None


def referenced_file_ids(html, content_json):
    return _file_ids(html or "") | _file_ids(_parsed(content_json))


def rewrite_file_refs(html, content_json, mapping):
    """Описание, в котором ссылки на старые файлы заменены на их копии."""
    if html:
        html = _replace_file_ids(html, mapping)
    document = _parsed(content_json)
    if document is not None:
        content_json = json.dumps(_replace_file_ids(document, mapping), ensure_ascii=False)
    return html, content_json


def describe_rule(rule):
    """Короткий текст для журнала изменений и логов."""
    rule = normalize_rule(rule)
    if rule is None:
        return ""
    return f"{rule['freq']}/{rule['interval']}"


def _create_copy(source, actor_user_id, *, date_from, date_to, column_id=None, parent_task_id=None):
    """Новая задача с основными полями source. Коммитит (см. create_task_core)."""
    # Импорт внутри функции: роуты сами импортируют этот сервис.
    from routes.api.task_mutation_routes import create_task_core
    from services.task_documents import get_main_document

    main_doc = get_main_document(source.id)
    html, content_json = reset_checklists(
        main_doc.description if main_doc else None,
        main_doc.content_json if main_doc else None,
    )
    return create_task_core(
        project_id=int(source.project_id),
        task_name=source.name,
        actor_user_id=int(actor_user_id),
        column_id=column_id,
        parent_task_id=parent_task_id,
        date_to=date_to,
        date_from=date_from,
        due_time=source.due_time,
        notify_before_minutes=source.notify_before_minutes,
        priority=source.priority,
        assignee_user_id=next((link.user_id for link in source.user_links if link.is_responsible), None),
        client_id=source.client_id,
        description=html,
        description_content_json=content_json,
        # Копия остаётся в этапе, только пока он открыт.
        phase_id=source.phase_id if source.phase and source.phase.status == "active" else None,
    )


def _copy_file(file_item, task_id):
    """Своя запись и свои байты: чистка удалённой прошлой задачи копию не заденет."""
    from db_config.config import FileDbTable, db
    from services.file_storage import get_file_path, get_source_storage, get_thumb_path
    from services.audio_conversion import VOICE_DERIVATIVE_SUFFIX

    source_path = get_file_path(file_item)
    if not os.path.exists(source_path):
        return None
    code = str(uuid.uuid4())
    public_name = code + os.path.splitext(file_item.public_file_name)[1]
    meta = dict(file_item.meta or {})
    own_preview = bool(meta.get("imagePreview") or meta.get("videoPoster"))
    # Без собственного превью thumb_name — общая иконка типа, её не копируют.
    thumb_name = f"{code}.jpg" if own_preview and file_item.thumb_name else file_item.thumb_name

    files_dir, thumbs_dir = get_source_storage(file_item.source)
    shutil.copyfile(source_path, os.path.join(files_dir, public_name))
    if os.path.exists(source_path + VOICE_DERIVATIVE_SUFFIX):
        shutil.copyfile(source_path + VOICE_DERIVATIVE_SUFFIX, os.path.join(files_dir, public_name + VOICE_DERIVATIVE_SUFFIX))
    thumb_path = get_thumb_path(file_item)
    if os.path.exists(thumb_path):
        shutil.copyfile(thumb_path, os.path.join(thumbs_dir, thumb_name if own_preview else public_name))

    copy = FileDbTable(
        name=file_item.name,
        public_file_name=public_name,
        thumb_name=thumb_name,
        user_id=file_item.user_id,
        source="task",
        source_id=task_id,
        file_content=file_item.file_content,
        meta=meta,
    )
    db.session.add(copy)
    db.session.flush()
    return copy


def _copy_description_files(source_task_id, item_id):
    from db_config.config import FileDbTable
    from services.task_documents import get_main_document

    document = get_main_document(item_id)
    file_ids = referenced_file_ids(document.description, document.content_json) if document else set()
    if not file_ids:
        return
    mapping = {}
    # Только файлы самой задачи: чужие ссылки в тексте остаются ссылками.
    for file_item in FileDbTable.query.filter(
        FileDbTable.id.in_(list(file_ids)), FileDbTable.source == "task", FileDbTable.source_id == source_task_id
    ):
        copy = _copy_file(file_item, item_id)
        if copy is not None:
            mapping[file_item.id] = copy.id
    document.description, document.content_json = rewrite_file_refs(
        document.description, document.content_json, mapping
    )
    return len(mapping)


def _copy_details(source, item, actor_user_id, date_from):
    """Всё, чего не умеет create_task_core. Коммитит."""
    from datetime import datetime

    from db_config.config import TaskLabelLinkDbTable, UserChatLinkDbTable, UserTaskLinkDbTable, db
    from routes.api.chat_helpers import ensure_task_chat
    from services.custom_fields import copy_task_values

    item.color = source.color
    item.children_collapsed = source.children_collapsed
    # create_task_core подставляет сегодняшнее начало, а нужно как в исходной задаче.
    item.date_from = date_from
    for label in source.labels:
        db.session.add(TaskLabelLinkDbTable(task_id=item.id, label_id=label.id))
    copy_task_values(source.id, item.id)
    item.count_files = _copy_description_files(source.id, item.id) or 0

    source_links = {int(link.user_id): link for link in source.user_links}
    copy_links = {int(link.user_id): link for link in UserTaskLinkDbTable.query.filter_by(task_id=item.id)}
    for user_id, link in source_links.items():
        copy = copy_links.get(user_id)
        if copy is None:
            copy = UserTaskLinkDbTable(
                user_id=user_id, project_id=item.project_id, task_id=item.id,
                created_at=datetime.now(), last_visit=datetime.now(),
            )
            db.session.add(copy)
        copy.is_responsible = bool(link.is_responsible)
        copy.active = link.active
    db.session.flush()

    chat = ensure_task_chat(int(item.id), commit=False)
    # Закрывший задачу попал в копию как её создатель; если в оригинале его не было, убираем.
    extra = copy_links.get(int(actor_user_id))
    if source_links and extra is not None and int(actor_user_id) not in source_links:
        db.session.delete(extra)
        if chat is not None:
            UserChatLinkDbTable.query.filter_by(chat_id=chat.id, user_id=int(actor_user_id)).delete()
    db.session.commit()


def _copy_subtasks(root, root_copy, root_column_id, actor_user_id, delta, copies):
    """Дерево подзадач заново, в первых колонках и без отметок «выполнено».

    copies пополняется парами «id оригинала -> id копии». Возвращает сокет-данные
    созданных задач. Сбой одной подзадачи не мешает остальным.
    """
    from db_config.config import TaskDbTable, TaskToTaskLinkDbTable, UserProjectLinkDbTable, db

    created = []
    queue = [(root.id, root_copy.id)]
    while queue:
        source_parent_id, copy_parent_id = queue.pop(0)
        child_ids = [
            link.slave_task_id
            for link in TaskToTaskLinkDbTable.query.filter_by(master_task_id=source_parent_id).order_by(
                TaskToTaskLinkDbTable.id
            )
        ]
        children = {
            child.id: child
            for child in TaskDbTable.query.filter(TaskDbTable.id.in_(child_ids), TaskDbTable.deleted.is_(False))
        }
        for child_id in child_ids:
            child = children.get(child_id)
            if child is None or child_id in copies:
                continue
            # Копия остаётся в проекте подзадачи; в чужой без права создавать задачи не пишем.
            same_project = child.project_id == root.project_id
            if not same_project and not UserProjectLinkDbTable.query.filter_by(
                project_id=child.project_id, user_id=int(actor_user_id), p_create_task=True
            ).first():
                continue
            try:
                date_from = shift_date(child.date_from, delta)
                item, _, socket_data = _create_copy(
                    child,
                    actor_user_id,
                    date_from=date_from,
                    date_to=shift_date(child.date_to, delta),
                    column_id=root_column_id if same_project else None,
                    parent_task_id=copy_parent_id,
                )
                copies[child_id] = item.id
                queue.append((child_id, item.id))
                created.append(socket_data)
                _copy_details(child, item, actor_user_id, date_from)
            except Exception:
                db.session.rollback()
                log.exception("recurrence subtask copy failed (task_id=%s)", child_id)
    return created


def _copy_dependencies(copies, actor_user_id):
    """Зависимости, обе стороны которых скопированы. Внешние в новый цикл не идут."""
    from db_config.config import TaskDependencyDbTable, db

    rows = TaskDependencyDbTable.query.filter(
        TaskDependencyDbTable.blocker_task_id.in_(list(copies)),
        TaskDependencyDbTable.blocked_task_id.in_(list(copies)),
    ).all()
    for row in rows:
        db.session.add(
            TaskDependencyDbTable(
                blocker_task_id=copies[row.blocker_task_id],
                blocked_task_id=copies[row.blocked_task_id],
                created_by=int(actor_user_id),
            )
        )
    db.session.commit()


def spawn_next_occurrence(task_id, actor_user_id):
    """Создаёт следующую копию закрытой повторяющейся задачи.

    Возвращает словарь для сокет-события «add_task_in_project» (копии подзадач —
    в ключе subtasks) или None, если копировать нечего. Идемпотентна: после первого
    успешного вызова у задачи заполнен recurrence_next_task_id, повторное закрытие
    копию не плодит. Любая ошибка логируется и не ломает закрытие задачи.
    """
    from db_config.config import TaskDbTable, db

    claimed = False
    try:
        # Блокировка строки закрывает гонку «закрыли дважды одновременно».
        task = (
            TaskDbTable.query.filter_by(id=int(task_id), deleted=False)
            .with_for_update()
            .first()
        )
        if task is None or not task.recurrence or task.recurrence_next_task_id:
            db.session.rollback()
            return None

        # create_task_core коммитит сам и снимает блокировку строки, поэтому
        # «занимаем» задачу до создания копии: -1 видят все параллельные вызовы.
        task.recurrence_next_task_id = CLAIMED
        series_id = task.recurrence_series_id or task.id
        task.recurrence_series_id = series_id
        db.session.commit()
        claimed = True

        rule = normalize_rule(task.recurrence)
        # Без срока повторяется и копия без срока: даты задаёт человек.
        if task.date_to is None:
            new_date_to = new_date_from = delta = None
        else:
            new_date_to = next_due_date(rule, task.date_to)
            new_date_from = shift_period(task.date_from, task.date_to, new_date_to)
            delta = new_date_to - task.date_to

        item, column_id, socket_data = _create_copy(
            task, actor_user_id, date_from=new_date_from, date_to=new_date_to
        )
        item.recurrence = anchored_rule(rule, task.date_to)
        item.recurrence_series_id = series_id
        task.recurrence_next_task_id = item.id
        db.session.commit()
        # Копия уже есть: дальнейший сбой не должен приводить к её дублю.
        claimed = False
    except Exception:
        db.session.rollback()
        log.exception("recurrence spawn failed (task_id=%s)", task_id)
        if claimed:
            # копия не создана: освобождаем задачу, чтобы повтор не потерялся
            try:
                TaskDbTable.query.filter_by(
                    id=int(task_id), recurrence_next_task_id=CLAIMED
                ).update({"recurrence_next_task_id": None})
                db.session.commit()
            except Exception:
                db.session.rollback()
                log.exception("recurrence unclaim failed (task_id=%s)", task_id)
        return None

    try:
        _copy_details(task, item, actor_user_id, new_date_from)
    except Exception:
        db.session.rollback()
        log.exception("recurrence details copy failed (task_id=%s)", task_id)
    try:
        copies = {task.id: item.id}
        socket_data["subtasks"] = _copy_subtasks(task, item, column_id, actor_user_id, delta, copies)
        _copy_dependencies(copies, actor_user_id)
    except Exception:
        db.session.rollback()
        log.exception("recurrence subtree copy failed (task_id=%s)", task_id)
    return socket_data

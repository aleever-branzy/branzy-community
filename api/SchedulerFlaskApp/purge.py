"""Физическая чистка мягко удалённого — единственная точка, где данные стираются.

Эндпоинты BaseFlaskApp ничего не удаляют, а ставят deleted и пишут строку в
deletion_log (services/soft_delete.py). Этот модуль раз в сутки пробегает по
журналу, берёт записи старше PURGE_AFTER_DAYS и стирает их окончательно: строки
БД и файлы на диске. Затем чистит сам журнал: удаляются только строки тех
сущностей, которых в базе действительно больше нет. Если что-то стереть не
удалось (или колонка осталась, потому что в ней ещё есть задачи), строка
журнала остаётся, и откат по ней по-прежнему возможен.

PURGE_AFTER_DAYS — через сколько дней после удаления чистить. 0 — чистка
выключена, удалённое хранится бессрочно. Не задана — 90. Читается из env шедулера
(schedular_app.env); тот же ключ читает BaseFlaskApp (base_flask_app.env) для
превью удаления аккаунта, значения держать одинаковыми.

Каждый батч удаления чистится отдельной транзакцией: ошибка в одном батче
откатывает только его и не мешает остальным. Логика жёсткого удаления написана
по колонкам (task_id, chat_id, ...), а не по списку таблиц — новые таблицы с
такими колонками подхватываются без правок, как и раньше у проектов.
"""
import json
import os
from datetime import datetime, timedelta

from sqlalchemy import text

from db_config.config import db
from extensions import log

DEFAULT_PURGE_AFTER_DAYS = 90
MAX_BATCHES_PER_RUN = 2000
TASK_CHUNK = 500

# Порядок чистки внутри батча: дочернее раньше родительского.
PURGE_ORDER = ("message", "task", "chat", "column", "phase", "project")

# Таблица журнала не должна попадать в общие циклы «удалить всё с project_id».
_PROTECTED_TABLES = {"deletion_log"}

_PRODUCTION_ROOT = "/home/aleever/Branzy"
_DEBUG_ROOT = "/Users/aleever/Desktop/Branzy"
VOICE_DERIVATIVE_SUFFIX = ".voice.ogg"

# source -> (ключ каталога файлов, относительный путь, ключ каталога миниатюр, путь)
_STORAGE = {
    "task": ("TASK_FILES", "secure_files/task_files", "TASK_THUMBS", "secure_files/task_thumbs"),
    "chat": ("CHAT_FILES", "secure_files/chat_files", "CHAT_THUMBS", "secure_files/chat_thumbs"),
    "project": (
        "PROJECT_FILES", "secure_files/project_files",
        "PROJECT_THUMBS", "secure_files/project_thumbs",
    ),
}


# --------------------------------------------------------------------------
# Настройки
# --------------------------------------------------------------------------

def purge_after_days():
    """Срок хранения удалённого в днях; 0 — чистка выключена."""
    raw = (os.environ.get("PURGE_AFTER_DAYS") or "").strip()
    if not raw:
        return DEFAULT_PURGE_AFTER_DAYS
    try:
        return max(0, int(raw))
    except ValueError:
        log.error("PURGE_AFTER_DAYS=%r is not a number; cleanup is disabled", raw)
        return 0


# --------------------------------------------------------------------------
# SQL-помощники
# --------------------------------------------------------------------------

def _quote_ident(identifier):
    return '"' + str(identifier).replace('"', '""') + '"'


def _column_exists(table_name, column_name):
    row = db.session.execute(
        text(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = :table_name AND column_name = :column_name
            LIMIT 1
            """
        ),
        {"table_name": table_name, "column_name": column_name},
    ).first()
    return row is not None


def _collect_tables_with_column(column_name):
    rows = db.session.execute(
        text(
            """
            SELECT DISTINCT table_name FROM information_schema.columns
            WHERE table_schema = current_schema() AND column_name = :column_name
            """
        ),
        {"column_name": column_name},
    ).scalars()
    return sorted({str(name) for name in rows if name} - _PROTECTED_TABLES)


def _is_nullable(table_name, column_name):
    row = db.session.execute(
        text(
            """
            SELECT is_nullable FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = :table_name AND column_name = :column_name
            """
        ),
        {"table_name": table_name, "column_name": column_name},
    ).first()
    return row is not None and row[0] == "YES"


def _delete_rows(table_name, where_sql, params):
    result = db.session.execute(
        text(f"DELETE FROM {_quote_ident(table_name)} WHERE {where_sql}"), params
    )
    return int(result.rowcount or 0)


def _update_rows(table_name, set_sql, where_sql, params):
    result = db.session.execute(
        text(f"UPDATE {_quote_ident(table_name)} SET {set_sql} WHERE {where_sql}"), params
    )
    return int(result.rowcount or 0)


def _register(stats, table_name, row_count):
    if row_count <= 0:
        return
    stats["deleted_rows"] += int(row_count)
    stats["by_table"][table_name] = int(stats["by_table"].get(table_name, 0)) + int(row_count)


def _new_stats():
    return {"deleted_rows": 0, "by_table": {}, "files": 0}


def _int_ids(values):
    return sorted({int(v) for v in values if v is not None})


# --------------------------------------------------------------------------
# Файлы на диске
# --------------------------------------------------------------------------

def _storage_dirs(source):
    keys = _STORAGE.get(str(source or "").strip().lower())
    if keys is None:
        return None
    root = (os.environ.get("BRANZY_DATA_ROOT") or "").strip() or (
        _PRODUCTION_ROOT if os.environ.get("APP_MODE") == "production" else _DEBUG_ROOT
    )
    files_dir = os.environ.get(keys[0]) or os.path.join(root, keys[1])
    thumbs_dir = os.environ.get(keys[2]) or os.path.join(root, keys[3])
    return files_dir, thumbs_dir


def _remove_blobs(source, public_file_name):
    """Стирает файл, миниатюру и ogg-производную голосового. Ошибка диска не
    останавливает чистку: строка БД всё равно удалится, сирота попадёт в лог."""
    dirs = _storage_dirs(source)
    if dirs is None or not public_file_name:
        return 0
    files_dir, thumbs_dir = dirs
    name = os.path.basename(str(public_file_name))
    file_path = os.path.join(files_dir, name)
    removed = 0
    for path in (file_path, file_path + VOICE_DERIVATIVE_SUFFIX, os.path.join(thumbs_dir, name)):
        try:
            if os.path.exists(path):
                os.remove(path)
                removed += 1
        except OSError:
            log.exception("purge: cannot remove file %s", path)
    return removed


def _purge_files(where_sql, params, stats):
    """Удаляет файлы (диск + строки file_db_table), выбранные условием."""
    rows = db.session.execute(
        text(f"SELECT id, source, public_file_name FROM file_db_table WHERE {where_sql}"),
        params,
    ).all()
    if not rows:
        return
    for _file_id, source, public_file_name in rows:
        stats["files"] += _remove_blobs(source, public_file_name)
    _register(stats, "file_db_table", _delete_rows(
        "file_db_table", "id = ANY(:file_ids)", {"file_ids": [int(r[0]) for r in rows]}
    ))


# --------------------------------------------------------------------------
# Сообщения
# --------------------------------------------------------------------------

def _detach_message_refs(message_where_sql, params):
    """Снимает ссылки на удаляемые сообщения (FK и «мягкие» answer_id/thread_id)."""
    ids_sql = f"SELECT id FROM messages_db_table WHERE {message_where_sql}"
    refs = (
        ("messages_db_table", "answer_id"),
        ("messages_db_table", "thread_id"),
        ("user_chat_link_db_table", "last_message_id"),
        ("chat_db_table", "last_message_id"),
        ("user_task_link_db_table", "last_message_id"),
    )
    for table_name, column_name in refs:
        if not _column_exists(table_name, column_name):
            continue
        sets = f"{_quote_ident(column_name)} = NULL"
        if column_name == "last_message_id" and _column_exists(table_name, "last_message_datetime"):
            sets += ", last_message_datetime = NULL"
        _update_rows(table_name, sets, f"{_quote_ident(column_name)} IN ({ids_sql})", params)


def _file_ids_from_meta(files_meta):
    ids = set()
    if isinstance(files_meta, str):
        try:
            files_meta = json.loads(files_meta)
        except ValueError:
            return ids
    if not isinstance(files_meta, list):
        return ids
    for entry in files_meta:
        if not isinstance(entry, dict):
            continue
        for key in ("id", "fileId"):
            try:
                file_id = int(entry.get(key) or 0)
            except (TypeError, ValueError):
                file_id = 0
            if file_id > 0:
                ids.add(file_id)
                break
    return ids


def purge_messages(message_ids, stats):
    message_ids = _int_ids(message_ids)
    if not message_ids:
        return
    params = {"ids": message_ids}

    # Вложения чата стираем, только если на них не ссылается другое сообщение.
    metas = db.session.execute(
        text("SELECT chat_id, files_meta FROM messages_db_table WHERE id = ANY(:ids)"), params
    ).all()
    candidates = set()
    for chat_id, files_meta in metas:
        for file_id in _file_ids_from_meta(files_meta):
            candidates.add((int(chat_id or 0), file_id))

    _detach_message_refs("id = ANY(:ids)", params)
    _register(stats, "messages_db_table", _delete_rows("messages_db_table", "id = ANY(:ids)", params))

    for chat_id, file_id in candidates:
        still_used = db.session.execute(
            text(
                """
                SELECT 1 FROM messages_db_table
                WHERE files_meta @> CAST(:a AS jsonb) OR files_meta @> CAST(:b AS jsonb)
                   OR files_meta @> CAST(:c AS jsonb) OR files_meta @> CAST(:d AS jsonb)
                LIMIT 1
                """
            ),
            {
                "a": json.dumps([{"id": file_id}]),
                "b": json.dumps([{"fileId": file_id}]),
                "c": json.dumps([{"id": str(file_id)}]),
                "d": json.dumps([{"fileId": str(file_id)}]),
            },
        ).first()
        if still_used is None:
            _purge_files(
                "id = :file_id AND source = 'chat' AND source_id = :chat_id",
                {"file_id": file_id, "chat_id": chat_id},
                stats,
            )


# --------------------------------------------------------------------------
# Чаты, задачи, встречи, колонки, проекты
# --------------------------------------------------------------------------

def purge_chats(chat_ids, stats):
    chat_ids = _int_ids(chat_ids)
    if not chat_ids:
        return
    params = {"chat_ids": chat_ids}
    msg_where = "chat_id = ANY(:chat_ids)"

    _detach_message_refs(msg_where, params)
    _update_rows("chat_db_table", "last_message_id = NULL", "id = ANY(:chat_ids)", params)
    _register(stats, "user_chat_link_db_table", _delete_rows(
        "user_chat_link_db_table", "chat_id = ANY(:chat_ids)", params))
    _register(stats, "messages_db_table", _delete_rows("messages_db_table", msg_where, params))
    _purge_files("source = 'chat' AND source_id = ANY(:chat_ids)", params, stats)

    skip = {"chat_db_table", "messages_db_table", "user_chat_link_db_table"}
    for table_name in _collect_tables_with_column("chat_id"):
        if table_name in skip:
            continue
        _register(stats, table_name, _delete_rows(table_name, "chat_id = ANY(:chat_ids)", params))
    _register(stats, "chat_db_table", _delete_rows("chat_db_table", "id = ANY(:chat_ids)", params))


def purge_tasks(task_ids, stats):
    task_ids = _int_ids(task_ids)
    if not task_ids:
        return
    params = {"task_ids": task_ids}

    # Внутренние чаты задачи уходят вместе с ней; client-чат независим и
    # может быть общим с другими задачами — его не трогаем (рвётся лишь связь).
    internal_chat_ids = [
        int(r[0]) for r in db.session.execute(
            text(
                "SELECT chat_id FROM chat_task_link_db_table "
                "WHERE task_id = ANY(:task_ids) AND link_type = 'task_internal'"
            ),
            params,
        ).all()
    ]
    purge_chats(internal_chat_ids, stats)

    if _column_exists("messages_db_table", "task_id"):
        leftovers = [
            int(r[0]) for r in db.session.execute(
                text("SELECT id FROM messages_db_table WHERE task_id = ANY(:task_ids)"), params
            ).all()
        ]
        purge_messages(leftovers, stats)

    _purge_files("source = 'task' AND source_id = ANY(:task_ids)", params, stats)

    _register(stats, "task_to_task_link_db_table", _delete_rows(
        "task_to_task_link_db_table",
        "master_task_id = ANY(:task_ids) OR slave_task_id = ANY(:task_ids)",
        params,
    ))

    skip = {"task_db_table", "task_to_task_link_db_table", "messages_db_table"}
    for table_name in _collect_tables_with_column("task_id"):
        if table_name in skip:
            continue
        _register(stats, table_name, _delete_rows(table_name, "task_id = ANY(:task_ids)", params))

    _register(stats, "task_db_table", _delete_rows("task_db_table", "id = ANY(:task_ids)", params))




def purge_columns(column_ids, stats):
    column_ids = _int_ids(column_ids)
    if not column_ids:
        return
    params = {"column_ids": column_ids}
    skip = {"column_db_table", "task_db_table"}
    for table_name in _collect_tables_with_column("column_id"):
        if table_name in skip:
            continue
        _register(stats, table_name, _delete_rows(table_name, "column_id = ANY(:column_ids)", params))
    # Колонку с оставшимися задачами не трогаем: её задачи чистятся своими записями.
    _register(stats, "column_db_table", _delete_rows(
        "column_db_table",
        "id = ANY(:column_ids) AND NOT EXISTS "
        "(SELECT 1 FROM task_db_table t WHERE t.column_id = column_db_table.id)",
        params,
    ))


def purge_phases(phase_ids, stats):
    phase_ids = _int_ids(phase_ids)
    if not phase_ids:
        return
    # task_db_table.phase_id обнуляет сама база (ON DELETE SET NULL).
    _register(stats, "project_phase_db_table", _delete_rows(
        "project_phase_db_table", "id = ANY(:phase_ids)", {"phase_ids": phase_ids}))


def purge_project(project_id, stats):
    project_id = int(project_id)
    params = {"project_id": project_id}

    task_ids = [
        int(r[0]) for r in db.session.execute(
            text("SELECT id FROM task_db_table WHERE project_id = :project_id"), params
        ).all()
    ]
    for start in range(0, len(task_ids), TASK_CHUNK):
        purge_tasks(task_ids[start:start + TASK_CHUNK], stats)

    chat_ids = [
        int(r[0]) for r in db.session.execute(
            text("SELECT id FROM chat_db_table WHERE project_id = :project_id"), params
        ).all()
    ]
    purge_chats(chat_ids, stats)

    column_ids = [
        int(r[0]) for r in db.session.execute(
            text("SELECT id FROM column_db_table WHERE project_id = :project_id"), params
        ).all()
    ]
    purge_columns(column_ids, stats)

    _purge_files("source = 'project' AND source_id = :project_id", params, stats)

    core = {"project_db_table", "task_db_table", "column_db_table", "chat_db_table"}
    for table_name in _collect_tables_with_column("project_id"):
        if table_name in core:
            continue
        _register(stats, table_name, _delete_rows(table_name, "project_id = :project_id", params))
    _register(stats, "column_db_table", _delete_rows(
        "column_db_table", "project_id = :project_id", params))
    _register(stats, "project_db_table", _delete_rows("project_db_table", "id = :project_id", params))


# --------------------------------------------------------------------------
# Драйвер
# --------------------------------------------------------------------------

# Таблица, где живёт сущность каждого типа журнала.
_ENTITY_TABLES = {
    "message": "messages_db_table",
    "task": "task_db_table",
    "column": "column_db_table",
    "phase": "project_phase_db_table",
    "project": "project_db_table",
    "chat": "chat_db_table",
}


def _clean_log(stats, *, batch_id=None, cutoff=None):
    """Удаляет из журнала строки сущностей, которых в базе больше нет.

    Смотрим на факт, а не на то, что мы собирались сделать: сущность, которую
    чистка не смогла удалить, остаётся в журнале и по-прежнему восстановима.
    Строки со status='restored' не трогаем — это история откатов.
    """
    gone = " OR ".join(
        f"(l.entity_type = '{entity_type}' AND NOT EXISTS "
        f"(SELECT 1 FROM {_quote_ident(table_name)} x WHERE x.id = l.entity_id))"
        for entity_type, table_name in _ENTITY_TABLES.items()
    )
    where = "l.status = 'deleted'"
    params = {}
    if batch_id is not None:
        where += " AND l.batch_id = :batch_id"
        params["batch_id"] = batch_id
    if cutoff is not None:
        where += " AND l.deleted_at <= :cutoff"
        params["cutoff"] = cutoff
    result = db.session.execute(
        text(f"DELETE FROM deletion_log l WHERE {where} AND ({gone})"), params
    )
    stats["log_rows"] += int(result.rowcount or 0)


def _purge_batch(batch_id, stats):
    rows = db.session.execute(
        text(
            "SELECT entity_type, entity_id FROM deletion_log "
            "WHERE batch_id = :batch_id AND status = 'deleted'"
        ),
        {"batch_id": batch_id},
    ).all()
    ids_by_type = {}
    for entity_type, entity_id in rows:
        # Чаты каскада уже очищаются с родителем; самостоятельные chat-батчи
        # проходят через purge_chats ниже.
        if entity_type in PURGE_ORDER:
            ids_by_type.setdefault(entity_type, []).append(int(entity_id))

    purge_messages(ids_by_type.get("message", []), stats)
    purge_tasks(ids_by_type.get("task", []), stats)
    purge_chats(ids_by_type.get("chat", []), stats)
    purge_columns(ids_by_type.get("column", []), stats)
    purge_phases(ids_by_type.get("phase", []), stats)
    for project_id in ids_by_type.get("project", []):
        purge_project(project_id, stats)

    _clean_log(stats, batch_id=batch_id)


def run_purge(now=None):
    """Пробегает по deletion_log, стирает записи старше PURGE_AFTER_DAYS и
    чистит журнал от фактически удалённого. При PURGE_AFTER_DAYS=0 ничего не
    делает. Возвращает сводку для лога."""
    days = purge_after_days()
    if days == 0:
        log.info("%s: purge_deleted skipped - PURGE_AFTER_DAYS=0", datetime.now())
        return {"skipped": True}

    now = now or datetime.utcnow()
    cutoff = now - timedelta(days=days)
    total = _new_stats()
    total["log_rows"] = 0
    batches_done = 0
    batches_failed = 0
    seen = set()  # батчи, которые уже обработаны в этом запуске

    while len(seen) < MAX_BATCHES_PER_RUN:
        try:
            row = db.session.execute(
                text(
                    "SELECT batch_id FROM deletion_log "
                    "WHERE status = 'deleted' AND cause = 'direct' AND entity_type <> 'record' AND deleted_at <= :cutoff "
                    "AND batch_id <> ALL(CAST(:seen AS uuid[])) "
                    "ORDER BY deleted_at ASC LIMIT 1"
                ),
                {"cutoff": cutoff, "seen": sorted(str(x) for x in seen)},
            ).first()
        except Exception as exc:
            db.session.rollback()
            log.error("%s: purge_deleted failed to query candidates: %s", datetime.now(), exc)
            break
        if row is None:
            break

        batch_id = row[0]
        seen.add(batch_id)
        stats = _new_stats()
        stats["log_rows"] = 0
        try:
            _purge_batch(batch_id, stats)
            db.session.commit()
            batches_done += 1
            total["deleted_rows"] += stats["deleted_rows"]
            total["files"] += stats["files"]
            total["log_rows"] += stats["log_rows"]
            for table_name, count in stats["by_table"].items():
                total["by_table"][table_name] = total["by_table"].get(table_name, 0) + count
        except Exception as exc:
            db.session.rollback()
            batches_failed += 1
            log.error("%s: purge_deleted failed for batch_id=%s: %s", datetime.now(), batch_id, exc)

    # Хвосты: строки журнала, чьи сущности уже исчезли другим путём (например,
    # сообщение стёрто вместе с чатом задачи из соседнего батча).
    try:
        _clean_log(total, cutoff=cutoff)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        log.error("%s: purge_deleted failed to sweep the log: %s", datetime.now(), exc)

    log.info(
        "%s: purge_deleted finished, batches=%s failed=%s rows=%s files=%s log_rows=%s cutoff=%s",
        datetime.now(), batches_done, batches_failed,
        total["deleted_rows"], total["files"], total["log_rows"], cutoff.isoformat(),
    )
    return {"batches": batches_done, "failed": batches_failed, **total}

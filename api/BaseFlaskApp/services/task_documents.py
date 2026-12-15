"""Документы задачи.

Раньше описание задачи было версионируемым: каждое «чужое» сохранение
создавало новую запись в description_db_table. Теперь версий нет: у задачи
есть набор документов (по сути — то же описание, тот же BlockEditor), каждый
хранится одной записью и правится на месте.

* Главный документ (is_main) создаётся вместе с задачей и называется
  «Описание» — отдельного title в БД у него нет, имя подставляет клиент.
* Остальные документы создаются, переименовываются и удаляются пользователем.

Колонки version/editable и task.description_ver остаются в схеме как
устаревшие (их единственное значение — version=1, editable=True) и нигде не
читаются; их дроп — отдельной миграцией.
"""

from sqlalchemy.exc import IntegrityError

from db_config.config import db, DescriptionDbTable

MAX_DOCUMENT_TITLE_LENGTH = 120
MAX_DOCUMENTS_PER_TASK = 30


def list_documents(task_id: int):
    """Документы задачи по порядку вкладок: главный первым."""
    return (
        DescriptionDbTable.query.filter_by(task_id=task_id)
        .order_by(
            DescriptionDbTable.is_main.desc(),
            DescriptionDbTable.position.asc(),
            DescriptionDbTable.id.asc(),
        )
        .all()
    )


def get_main_document(task_id: int):
    return (
        DescriptionDbTable.query.filter_by(task_id=task_id, is_main=True)
        .order_by(DescriptionDbTable.id.asc())
        .first()
    )


def get_document(task_id: int, document_id=None):
    """Документ по id; без id — главный (в т.ч. запись, не получившая is_main)."""
    if document_id is None:
        return get_main_document(task_id)
    return DescriptionDbTable.query.filter_by(task_id=task_id, id=document_id).first()


def ensure_main_document(task_id: int, user_id=None, *, html="", content_json=None):
    """Главный документ задачи; создаёт пустой, если его нет. Без commit."""
    entry = get_main_document(task_id)
    if entry is not None:
        return entry
    try:
        with db.session.begin_nested():
            entry = DescriptionDbTable(
                task_id=task_id,
                version=1,
                description=html or "",
                content_json=content_json,
                editable=True,
                is_main=True,
                position=0,
                user_id=user_id,
            )
            db.session.add(entry)
            db.session.flush()
    except IntegrityError:
        # параллельный запрос успел создать главный документ первым
        entry = get_main_document(task_id)
    return entry


def create_document(task_id: int, title: str, user_id=None):
    """Дополнительный документ в конце списка. Без commit."""
    last_position = (
        db.session.query(db.func.max(DescriptionDbTable.position))
        .filter(DescriptionDbTable.task_id == task_id)
        .scalar()
    )
    entry = DescriptionDbTable(
        task_id=task_id,
        version=1,
        description="",
        content_json=None,
        editable=True,
        is_main=False,
        position=int(last_position or 0) + 1,
        title=normalize_title(title),
        user_id=user_id,
    )
    db.session.add(entry)
    db.session.flush()
    return entry


def normalize_title(value):
    title = " ".join(str(value or "").split())
    return title[:MAX_DOCUMENT_TITLE_LENGTH] or None


def serialize_document_meta(item):
    return {
        "id": item.id,
        "title": item.title,
        "isMain": bool(item.is_main),
        "position": int(item.position or 0),
    }


def serialize_documents_meta(task_id: int):
    return [serialize_document_meta(item) for item in list_documents(task_id)]


def documents_text(task_id: int):
    """Тексты всех документов задачи (для поиска): [(title|None, html)]."""
    return [
        (item.title if not item.is_main else None, item.description or "")
        for item in list_documents(task_id)
    ]

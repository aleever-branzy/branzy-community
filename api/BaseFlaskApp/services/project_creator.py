from __future__ import annotations

from datetime import datetime
import json
import os

from db_config.config import (
    db,
    ColumnDbTable,
    ProjectDbTable,
    UserProjectLinkDbTable,
)

from .openai_tracked_client import tracked_client
from routes.logger import log
from .dicebear_pictures import create_project_picture
from .project_texts import text as project_text
from .column_colors import color_for_type

MY_TASKS_PROJECT_NAME = "Мои задачи"  # русский вариант; для языка пользователя — my_tasks_project_name()


def my_tasks_project_name(language=None) -> str:
    return project_text("my_tasks_project", language)


def my_tasks_columns(language=None) -> list[dict]:
    return [
        {"name": project_text("column_todo", language), "column_type": None},
        {"name": project_text("column_done", language), "column_type": "finish"},
    ]


DEFAULT_COLUMNS = [
    {"name": "Задачи", "column_type": None},
    {"name": "В работе", "column_type": None},
    {"name": "Готово", "column_type": "finish"},
]
GPT_MODEL = os.environ.get("OPENAI_PROJECT_COLUMNS_MODEL", "gpt-6-luna")


def normalize_business_context(value):
    if not isinstance(value, str):
        return None
    next_value = value.strip()
    return next_value or None


def normalize_columns_list(value) -> list[str] | None:
    if value is None:
        return None
    if not isinstance(value, list):
        raise ValueError("columns must be a list of strings")

    cleaned: list[str] = []
    seen: set[str] = set()
    for item in value:
        if not isinstance(item, str):
            continue
        next_value = item.strip()
        if not next_value:
            continue
        key = next_value.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(next_value)

    if len(cleaned) < 2 or len(cleaned) > 12:
        raise ValueError("columns must contain 2-12 unique non-empty strings")

    return cleaned


def build_columns_to_create(
    *,
    project_name: str,
    business_context: str | None,
    columns: list[str] | None,
    is_my_tasks: bool,
    language: str | None = None,
) -> list[dict]:
    if is_my_tasks:
        return my_tasks_columns(language)

    if columns:
        result = []
        for idx, col_name in enumerate(columns):
            result.append(
                {
                    "name": col_name.strip(),
                    "column_type": "finish" if idx == len(columns) - 1 else None,
                }
            )
        return result

    if business_context:
        try:
            return recommend_columns_by_context(
                project_name=project_name,
                business_context=business_context,
            )
        except Exception:
            log.exception("Failed to recommend project columns via GPT")

    return list(DEFAULT_COLUMNS)


_COLUMNS_SYSTEM_PROMPT = (
    "Ты помогаешь настраивать колонки доски проекта по его описанию.\n"
    "Колонки — это этапы работы или стадии процесса на русском языке "
    "(например, воронка продаж, работа с клиентом или рабочий процесс задач — "
    "определи по описанию, что подходит).\n"
    "Верни только JSON формата:\n"
    '{ "columns": ["..."], "finish_index": 0 }\n'
    "- columns: 2-8 коротких уникальных названий этапов слева направо\n"
    "- finish_index: индекс финальной колонки (завершено, закрыто или аналог)\n"
    "Без дополнительного текста."
)


def recommend_columns_by_context(
    *, project_name: str, business_context: str
) -> list[dict]:
    context = business_context.strip()
    if not context:
        raise ValueError("business_context must be a non-empty string")

    system_prompt = _COLUMNS_SYSTEM_PROMPT

    completion = tracked_client.chat_completions_create(
        model=GPT_MODEL,
        response_format={"type": "json_object"},
        reasoning_effort="low",
        messages=[
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": (
                    f"Название проекта: {project_name}\n"
                    f"Описание:\n{context}"
                ),
            },
        ],
    )

    raw = completion.choices[0].message.content
    data = json.loads(raw)
    columns = data.get("columns")
    finish_index = data.get("finish_index")

    if not isinstance(columns, list) or not isinstance(finish_index, int):
        raise ValueError("Invalid GPT payload for project columns")

    cleaned_columns = normalize_columns_list(columns)
    if cleaned_columns is None:
        raise ValueError("Columns payload is empty")

    if finish_index < 0:
        finish_index = 0
    if finish_index >= len(cleaned_columns):
        finish_index = len(cleaned_columns) - 1

    result = []
    for idx, col_name in enumerate(cleaned_columns):
        result.append(
            {
                "name": col_name.strip(),
                "column_type": "finish" if idx == finish_index else None,
            }
        )
    return result


def find_my_tasks_project_id_for_user(user_id: int) -> int | None:
    project = (
        db.session.query(ProjectDbTable)
        .select_from(UserProjectLinkDbTable)
        .join(ProjectDbTable, ProjectDbTable.id == UserProjectLinkDbTable.project_id)
        .filter(
            UserProjectLinkDbTable.user_id == user_id,
            ProjectDbTable.is_my_tasks == True,
        )
        .first()
    )
    return int(project.id) if project else None


def create_project_for_user(
    *,
    user_id: int,
    name: str,
    business_context: str | None = None,
    columns: list[str] | None = None,
    is_my_tasks: bool = False,
    language: str | None = None,
) -> ProjectDbTable:
    if is_my_tasks:
        existing_id = find_my_tasks_project_id_for_user(user_id)
        if existing_id:
            existing = db.session.get(ProjectDbTable, existing_id)
            if existing:
                return existing

    project = ProjectDbTable(
        owner_id=user_id,
        name=name,
        registration_date=datetime.today(),
        project_pic=create_project_picture(name),
        currency="руб",
        business_context=business_context,
        is_my_tasks=bool(is_my_tasks),
    )
    db.session.add(project)
    db.session.flush()

    columns_to_create = build_columns_to_create(
        project_name=name,
        business_context=business_context,
        columns=columns,
        is_my_tasks=bool(is_my_tasks),
        language=language,
    )

    # «Отменено» всегда замыкает доску, после финальной колонки.
    columns_to_create = list(columns_to_create) + [
        {"name": project_text("column_declined", language), "column_type": "decline"}
    ]

    created_columns = []
    for idx, column in enumerate(columns_to_create):
        column_type = column.get("column_type")
        item = ColumnDbTable(
                color=color_for_type(column_type, created_columns),
                name=column["name"],
                order_id=idx,
                project_id=project.id,
                column_type=column_type,
                # Служебные колонки не показывают срок на карточке.
                show_date_to=False if column_type in ("finish", "decline") else True,
            )
        db.session.add(item)
        created_columns.append(item)

    db.session.add(
        UserProjectLinkDbTable(
            user_id=user_id,
            project_id=project.id,
        )
    )

    return project

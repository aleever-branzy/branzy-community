"""Minimal stateless Streamable HTTP MCP server for Branzy.

The MCP service deliberately keeps business authorization in BaseFlaskApp.
It forwards the caller's OAuth Bearer access token to the existing Branzy API,
so project permissions and the active-user check remain in one place.
"""

from __future__ import annotations

import html
import json
import os
import re
from datetime import datetime
from typing import Any

import requests
from flask import Flask, jsonify, make_response, request

from change_report import owners, render_table, task_changes, text_changes
from rich_text import blocks_to_html, file_block, html_to_markdown, markdown_to_description



app = Flask(__name__)

WEB_URL = (os.environ.get("BRANZY_WEB_URL") or "https://branzy.app").rstrip("/")
MAX_BATCH_UPDATES = 50
_REPORT_HINT = (
    " В ответе changes — что изменено (было → стало). После правок покажи пользователю таблицу: "
    "задача, что изменено, кто отвечает."
)
BASE_API_URL = (os.environ.get("BRANZY_API_URL") or "http://127.0.0.1:8000").rstrip("/")
MCP_PORT = int(os.environ.get("MCP_PORT", "8100"))
MCP_PROTOCOL_VERSION = os.environ.get("MCP_PROTOCOL_VERSION", "2025-06-18")
UPSTREAM_TIMEOUT_SECONDS = float(os.environ.get("BRANZY_API_TIMEOUT_SECONDS", "20"))


MAX_BATCH_TASKS = 100
_MD_HINT = (
    "Пиши в Markdown — он превращается в форматирование Branzy: "
    "# / ## / ### — заголовки; «- » — маркированный список; «1. » — нумерованный; "
    "«- [ ] » и «- [x] » — чек-лист; вложенность списка — отступ в 2 пробела; "
    "**жирный**, *курсив*, ++подчёркнутый++, ~~зачёркнутый~~, `код`, [текст](https://url); "
    "таблицы через |; изображение отдельным блоком: ![подпись](https://публичный-url); "
    "для сохранения существующего изображения Branzy используй полученный /api/view_image/ID. "
    "Ссылка должна вести непосредственно на изображение. "
    "Приложенный файл — отдельная строка [имя](/api/download_file/ID): сохраняй такие строки, "
    "иначе вложение пропадёт из текста. Новые файлы загружай через branzy_manage_task_files. "
    "Пустая строка разделяет абзацы. HTML не использовать."
)


# Правила, которые агенту нужны не в каждом разговоре: он берёт их отсюда по ситуации,
# а не получает в стартовом контексте.
GUIDES = {
    "task_work": "\n".join([
        "Как вести задачу Branzy, когда пользователь поручил над ней работать.",
        "1. Прочитай задачу (branzy_get_task). Если в linked_tasks есть родитель («главная»), прочитай и его: цель, этапы, критерии готовности, соседние подзадачи. Выше двух уровней не поднимайся.",
        "2. Пока работа не начата, статус не меняй. Поручили выполнять («приступай», «сделай», «реализуй», а не обсуждение или оценка), а задача не в работе — сразу, без вопросов, перенеси её в колонку «В работе» или ближайшую по смыслу («In progress», «Doing»). Названия колонок бери из branzy_get_project_context. «Готово» остаётся за пользователем. Нет подходящей колонки — скажи и ничего не двигай.",
        "3. Разбив задачу на подзадачи (parent_task_id), дополни описание главной: этапы нумерованным списком с коротким смыслом и ссылками на подзадачи. Написанное и изображения сохрани.",
        "4. Чек-лист в описании («- [ ]») обычно критерии готовности: отмечай пункт «- [x]» сразу, как он выполнен и проверен, передавая описание целиком с одним изменением. Если выполнен весь список, скажи об этом, но в «Готово» без просьбы не переноси.",
        "Эти действия делай без согласования. Всё остальное (смысл и текст описания, сроки, участники, связи, удаление, другие статусы) меняй только по прямой просьбе или после «да» на твоё предложение.",
        "По умолчанию отвечай в чат и не дублируй ответ в описание. После любой правки коротко скажи, что изменил.",
    ]),
}


TOOLS = [
    {
        "name": "branzy_get_guide",
        "description": "Правила работы в Branzy. topic=task_work: вызови один раз перед тем, как выполнять или разбивать задачу по поручению пользователя (для обсуждения и чтения не нужно).",
        "inputSchema": {
            "type": "object",
            "properties": {"topic": {"type": "string", "enum": ["task_work"]}},
            "required": ["topic"],
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_list_projects",
        "description": "Показать доступные текущему пользователю проекты внутри Branzy. Это не проекты разработки Codex и не локальные папки.",
        "inputSchema": {"type": "object", "properties": {}},
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_search_entities",
        "description": "Найти задачи, похожие задачи, людей или группы внутри Branzy. Для поиска по перепискам используйте branzy_search_messages.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "type": {
                    "type": "string",
                    "enum": ["tasks", "similar_tasks", "people", "groups"],
                    "default": "tasks",
                },
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20},
            },
            "required": ["query"],
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_search_messages",
        "description": "Найти сообщения и фрагменты переписок по теме внутри доступных пользователю чатов. Использует lexical/vector/hybrid поиск и фильтры по проекту, чату, автору и времени.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Тема или смысл, который нужно найти в переписках."},
                "mode": {
                    "type": "string",
                    "enum": ["hybrid", "lexical", "semantic"],
                    "default": "hybrid",
                },
                "sort": {
                    "type": "string",
                    "enum": ["relevance", "recent"],
                    "default": "relevance",
                    "description": "relevance — по смыслу, recent — последние сообщения; для recent query можно не указывать.",
                },
                "project_id": {"type": "integer"},
                "project_ids": {"type": "array", "items": {"type": "integer"}},
                "chat_ids": {"type": "array", "items": {"type": "integer"}},
                "with_user": {"type": "string", "description": "Имя собеседника; будет разрешено существующим поиском пользователей."},
                "with_user_id": {"type": "integer", "description": "ID собеседника, если он уже известен."},
                "author": {"type": "string", "enum": ["any", "me"], "default": "any"},
                "author_user_ids": {"type": "array", "items": {"type": "integer"}},
                "kinds": {"type": "array", "items": {"type": "string"}},
                "chat_kinds": {"type": "array", "items": {"type": "string"}},
                "channel_types": {"type": "array", "items": {"type": "string"}},
                "since": {"type": "string", "description": "Начало периода в ISO 8601."},
                "until": {"type": "string", "description": "Конец периода в ISO 8601."},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100, "default": 20},
            },
            "required": [],
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_filter_tasks",
        "description": "Показать задачи Branzy по сроку: overdue — просроченные, due_soon — задачи на сегодня и ближайшие дни. Задачи в завершённых колонках исключаются.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "filter": {
                    "type": "string",
                    "enum": ["overdue", "due_soon"],
                    "description": "Фильтр по сроку.",
                },
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "days": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 30,
                    "default": 3,
                    "description": "Для due_soon: горизонт в днях, включая сегодня.",
                },
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            },
            "required": ["filter"],
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_get_project_schedule",
        "description": "Календарный план проекта внутри Branzy: задачи из незавершённых статусов с датой создания (created_at), датой начала (start_date) и датой окончания (due_date), как на диаграмме Ганта. Можно оставить только задачи, чей период пересекает заданный интервал, и отдельно найти задачи без дат.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "from": {"type": "string", "description": "Начало интервала YYYY-MM-DD: оставить задачи, которые заканчиваются не раньше этой даты (или без окончания и уже начавшиеся)."},
                "to": {"type": "string", "description": "Конец интервала YYYY-MM-DD: оставить задачи, которые начинаются не позже этой даты."},
                "undated": {"type": "boolean", "description": "true — только задачи без даты начала и окончания."},
                "limit": {"type": "integer", "minimum": 1, "maximum": 500},
            },
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_get_project_context",
        "description": "Получить метаданные, настройки, колонки, участников и метки проекта внутри Branzy.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
            },
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_get_task",
        "description": "Получить полную информацию о задаче внутри Branzy по ID. В ответе есть linked_tasks: главная задача (role=parent) и подзадачи (role=child).",
        "inputSchema": {
            "type": "object",
            "properties": {"task_id": {"type": "integer"}},
            "required": ["task_id"],
        },
        "annotations": {"readOnlyHint": True},
    },
    {
        "name": "branzy_manage_labels",
        "description": "Управление ярлыками проекта Branzy: list — показать, create — создать, rename — переименовать (и/или сменить цвет, скрыть), delete — удалить (ярлык снимается со всех задач). Чтобы назначить ярлык задаче, используйте branzy_update_task (labels/add_labels/remove_labels).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "create", "rename", "delete"]},
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "label": {"type": ["integer", "string"], "description": "Для rename/delete: ID или точное название ярлыка."},
                "name": {"type": "string", "description": "Для create — название; для rename — новое название."},
                "color": {"type": "string", "description": "Цвет, например #FF8800. Для create по умолчанию #808080; для rename — только если нужно сменить."},
                "visible": {"type": "boolean", "description": "Для rename: показывать ли ярлык."},
            },
            "required": ["action"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_manage_custom_fields",
        "description": (
            "Управление кастомными полями проекта Branzy (поля задач, которые команда придумывает сама: «Бюджет», «Клиент»). "
            "list — показать поля и их варианты; create — создать; update — переименовать поле, изменить варианты списка/формат числа; "
            "delete — удалить поле (значения у задач сохраняются в БД); reorder — задать порядок полей. "
            "Настраивать поля может только тот, у кого есть доступ к настройкам проекта. "
            "Заполнять значения у задач — через branzy_update_task (custom_fields), читать — через branzy_get_task."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "create", "update", "delete", "reorder"]},
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "field": {"type": ["integer", "string"], "description": "Для update/delete: ID или точное название поля."},
                "name": {"type": "string", "description": "Для create — название поля; для update — новое название."},
                "type": {
                    "type": "string",
                    "enum": ["text", "number", "date", "select", "person"],
                    "description": "Только для create; после создания тип не меняется. select — список (несколько значений включает multiple), person — человек из проекта.",
                },
                "multiple": {"type": "boolean", "description": "Для списка (select): можно ли выбирать несколько значений. При update false оставляет у задач только первое значение."},
                "options": {
                    "type": "array",
                    "items": {
                        "type": ["string", "object"],
                        "description": "Название варианта или объект {name, color, emoji, rename_from}. rename_from — прежнее название, если вариант переименовывается.",
                    },
                    "description": (
                        "Для списка: полный набор активных вариантов в нужном порядке. Варианты, которых нет в списке, удаляются мягко "
                        "(у задач значение остаётся). Цвета: " + ", ".join(
                            ["dark-grey", "red", "blue", "green", "orange", "violet", "grey", "dark-red", "dark-blue", "dark-green",
                             "dark-orange", "dark-violet", "electric-grey", "electric-red", "electric-blue", "electric-green",
                             "electric-orange", "electric-violet"]) + "."
                    ),
                },
                "add_options": {"type": "array", "items": {"type": ["string", "object"]}, "description": "Для update списка: добавить варианты, остальные не трогать."},
                "remove_options": {"type": "array", "items": {"type": "string"}, "description": "Для update списка: убрать варианты по названию."},
                "decimals": {"type": ["integer", "null"], "description": "Для числа: знаков после запятой (0–8) или null — автоматически."},
                "unit": {"type": "string", "description": "Для числа: единица, например $, кг, ч."},
                "field_order": {"type": "array", "items": {"type": ["integer", "string"]}, "description": "Для reorder: ID или названия полей в нужном порядке."},
            },
            "required": ["action"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_update_task",
        "description": "Изменить задачу внутри Branzy от имени текущего пользователя. Поддерживаются приоритет, статус (колонка Branzy), даты начала и окончания (start_date/due_date), описание и участники. Перед вызовом необходимо найти точную задачу; не использовать для проектов или задач Codex. Несколько задач за раз правь через branzy_update_tasks." + _REPORT_HINT,
        "inputSchema": {
            "type": "object",
            "properties": {
                "task_id": {"type": "integer", "description": "Внутренний ID задачи Branzy."},
                "project_id": {"type": "integer", "description": "Необязателен: проект будет получен из задачи."},
                "priority": {
                    "type": ["integer", "string"],
                    "description": "0–4 или none/low/medium/high/critical.",
                },
                "status": {
                    "type": ["integer", "string"],
                    "description": "Название статуса/колонки Branzy или её ID, например «В работе». Не статус task в Codex.",
                },
                "start_date": {
                    "type": ["string", "null"],
                    "description": "Дата начала YYYY-MM-DD; null снимает дату начала. Вместе с due_date задаёт период задачи (бар на диаграмме Ганта).",
                },
                "due_date": {
                    "type": ["string", "null"],
                    "description": "Срок (дата окончания) YYYY-MM-DD; null снимает срок.",
                },
                "description": {
                    "type": ["string", "null"],
                    "description": "Новое описание; null очищает описание. " + _MD_HINT,
                },
                "member_ids": {
                    "type": "array",
                    "items": {"type": "integer"},
                    "description": "Полный желаемый список участников Branzy. Для точечного изменения используйте add_member_ids/remove_member_ids.",
                },
                "add_member_ids": {
                    "type": "array",
                    "items": {"type": "integer"},
                    "description": "Добавить этих пользователей к участникам задачи.",
                },
                "remove_member_ids": {
                    "type": "array",
                    "items": {"type": "integer"},
                    "description": "Удалить этих пользователей из участников задачи.",
                },
                "labels": {
                    "type": "array",
                    "items": {"type": ["integer", "string"]},
                    "description": "Полный набор ярлыков задачи (ID или названия ярлыков проекта); [] снимает все.",
                },
                "add_labels": {
                    "type": "array",
                    "items": {"type": ["integer", "string"]},
                    "description": "Добавить ярлыки (ID или названия).",
                },
                "remove_labels": {
                    "type": "array",
                    "items": {"type": ["integer", "string"]},
                    "description": "Снять ярлыки (ID или названия).",
                },
                "phase": {
                    "type": ["integer", "string", "null"],
                    "description": "Этап проекта: ID или точное название; null вынимает из этапа. Подзадачи того же проекта следуют за задачей.",
                },
                "custom_fields": {
                    "type": "object",
                    "description": (
                        "Значения кастомных полей: ключ — ID или точное название поля, значение по типу: текст — строка; число — число; "
                        "дата — YYYY-MM-DD; список — название варианта; мультисписок — массив названий (полная замена); "
                        "человек — ID пользователя Branzy. null (или [] для мультисписка) очищает поле. Поля и варианты — branzy_manage_custom_fields."
                    ),
                },
            },
            "required": ["task_id"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_update_tasks",
        "description": (
            "Внести правки сразу в несколько задач (до 50 за вызов): поля задачи как в branzy_update_task и тексты "
            "дополнительных документов (documents). Ошибка одной задачи не останавливает остальные. Вторым блоком ответа "
            "приходит готовая таблица «задача — что изменено — кто отвечает»: покажи её пользователю целиком."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "updates": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": MAX_BATCH_UPDATES,
                    "items": {
                        "type": "object",
                        "properties": {
                            "task_id": {"type": "integer"},
                            "priority": {"type": ["integer", "string"]},
                            "status": {"type": ["integer", "string"]},
                            "start_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                            "due_date": {"type": ["string", "null"], "description": "YYYY-MM-DD"},
                            "description": {"type": ["string", "null"], "description": "Markdown; заменяет описание целиком."},
                            "member_ids": {"type": "array", "items": {"type": "integer"}},
                            "add_member_ids": {"type": "array", "items": {"type": "integer"}},
                            "remove_member_ids": {"type": "array", "items": {"type": "integer"}},
                            "labels": {"type": "array", "items": {"type": ["integer", "string"]}},
                            "add_labels": {"type": "array", "items": {"type": ["integer", "string"]}},
                            "remove_labels": {"type": "array", "items": {"type": ["integer", "string"]}},
                            "phase": {"type": ["integer", "string", "null"]},
                            "custom_fields": {"type": "object"},
                            "documents": {
                                "type": "array",
                                "description": "Дополнительные документы этой задачи (ID — из branzy_manage_task_documents list).",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "document_id": {"type": "integer"},
                                        "title": {"type": "string"},
                                        "markdown": {"type": "string", "description": "Заменяет содержимое целиком."},
                                    },
                                    "required": ["document_id"],
                                },
                            },
                        },
                        "required": ["task_id"],
                    },
                },
            },
            "required": ["updates"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_create_task",
        "description": "Создать задачу в проекте внутри Branzy от имени текущего пользователя. Сразу можно задать период: start_date (начало) и due_date (окончание) — они формируют бар на диаграмме Ганта.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer", "description": "Внутренний ID проекта; предпочтительно использовать project."},
                "title": {"type": "string", "description": "Название задачи."},
                "description": {"type": "string", "description": "Описание задачи. " + _MD_HINT},
                "start_date": {"type": "string", "description": "Дата начала YYYY-MM-DD (date_from на диаграмме Ганта). Если не задана, но есть срок, началом станет сегодняшний день."},
                "due_date": {"type": "string", "description": "Срок (дата окончания) YYYY-MM-DD (date_to на диаграмме Ганта). Вместе со start_date задаёт бар задачи."},
                "date_to": {"type": "string", "description": "Устаревший синоним due_date."},
                "priority": {"type": ["integer", "string"]},
                "assignee_id": {"type": "integer"},
                "phase": {"type": ["integer", "string"], "description": "Этап проекта: ID или точное название (список — branzy_manage_phases)."},
                "parent_task_id": {"type": "integer", "description": "ID главной задачи: новая задача сразу создаётся её подзадачей (проекты могут различаться)."},
                "labels": {
                    "type": "array",
                    "items": {"type": ["integer", "string"]},
                    "description": "Ярлыки проекта (ID или названия), которые сразу ставятся на новую задачу. Неизвестный ярлык — ошибка до создания задачи.",
                },
            },
            "required": ["title"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_create_tasks",
        "description": "Пакетное создание задач в одном проекте (до 100 за вызов). Каждая задача принимает те же поля, что и branzy_create_task (title, description, start_date, due_date, priority, assignee_id, parent_task_id, labels). Ярлыки всех задач проверяются заранее: при неизвестном ярлыке не создаётся ничего. Задачи создаются по порядку; ошибка одной не останавливает остальные, в ответе — результат по каждой (index, task_id, ok).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer", "description": "Внутренний ID проекта; предпочтительно использовать project."},
                "tasks": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": MAX_BATCH_TASKS,
                    "items": {
                        "type": "object",
                        "properties": {
                            "title": {"type": "string"},
                            "description": {"type": "string", "description": _MD_HINT},
                            "start_date": {"type": "string", "description": "YYYY-MM-DD"},
                            "due_date": {"type": "string", "description": "YYYY-MM-DD"},
                            "date_to": {"type": "string", "description": "Устаревший синоним due_date."},
                            "priority": {"type": ["integer", "string"]},
                            "assignee_id": {"type": "integer"},
                            "parent_task_id": {"type": "integer"},
                            "phase": {"type": ["integer", "string"]},
                            "labels": {"type": "array", "items": {"type": ["integer", "string"]}},
                        },
                        "required": ["title"],
                    },
                },
                "labels": {"type": "array", "items": {"type": ["integer", "string"]}, "description": "Ярлыки по умолчанию для всех задач; ярлыки самой задачи их заменяют."},
                "priority": {"type": ["integer", "string"], "description": "Приоритет по умолчанию."},
                "assignee_id": {"type": "integer", "description": "Исполнитель по умолчанию."},
                "phase": {"type": ["integer", "string"], "description": "Этап по умолчанию для всех задач."},
                "parent_task_id": {"type": "integer", "description": "Главная задача по умолчанию: все задачи станут её подзадачами."},
            },
            "required": ["tasks"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_delete_task",
        "description": "Удалить задачу Branzy (task_id) или несколько задач (task_ids, до 100). Удаление мягкое: задача исчезает с доски, запись остаётся в журнале удалений и может быть восстановлена администратором. Нужны права на создание задач в проекте. Всегда сначала запрашивай подтверждение пользователя и называй, какие задачи удаляются.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "task_id": {"type": "integer", "description": "ID задачи Branzy."},
                "task_ids": {"type": "array", "items": {"type": "integer"}, "description": "ID нескольких задач (в том числе из разных проектов)."},
            },
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_manage_phases",
        "description": (
            "Этапы проекта Branzy: этап — группа задач внутри проекта со своими сроками и прогрессом (это не статус/колонка). "
            "list — показать этапы; create — создать; update — изменить название, описание, цвет, сроки или состояние; "
            "delete — удалить этап (задачи остаются в проекте без этапа); assign_tasks — положить задачи проекта в этап "
            "(phase=null вынимает из этапа). Подзадачи того же проекта следуют за главной задачей."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "create", "update", "delete", "assign_tasks"]},
                "project": {"type": "string", "description": "Название проекта или его часть."},
                "project_id": {"type": "integer"},
                "phase": {"type": ["integer", "string", "null"], "description": "Для update/delete/assign_tasks: ID или точное название этапа."},
                "name": {"type": "string", "description": "Для create — название; для update — новое название."},
                "description": {"type": ["string", "null"], "description": "Описание этапа обычным текстом."},
                "color": {"type": "string", "description": "Цвет в формате #RRGGBB."},
                "start_date": {"type": ["string", "null"], "description": "YYYY-MM-DD; null снимает дату."},
                "due_date": {"type": ["string", "null"], "description": "YYYY-MM-DD; null снимает дату."},
                "status": {"type": "string", "enum": ["active", "done", "archived"], "description": "Для update: состояние этапа."},
                "task_ids": {"type": "array", "items": {"type": "integer"}, "description": "Для assign_tasks: задачи этого проекта."},
            },
            "required": ["action"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_move_tasks",
        "description": (
            "Перенести задачи Branzy в другой проект (до 100 за вызов), сохранив или сопоставив статусы и при желании сразу "
            "положив в этап. Статус берётся из status_map, иначе одноимённый в целевом проекте; если для какого-то статуса "
            "соответствия нет, не переносится ничего. При переносе снимаются ярлыки и прежний этап (они принадлежат проекту), "
            "а участники вне целевого проекта отключаются от задачи. Подзадачи сами не переносятся — перечисли их в task_ids."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "task_ids": {"type": "array", "items": {"type": "integer"}, "minItems": 1, "maxItems": MAX_BATCH_TASKS},
                "project": {"type": "string", "description": "Целевой проект: название или его часть."},
                "project_id": {"type": "integer", "description": "ID целевого проекта."},
                "status_map": {
                    "type": "object",
                    "description": "Соответствие статусов: {«статус в исходном проекте»: «статус или ID колонки в целевом»}.",
                },
                "phase": {"type": ["integer", "string"], "description": "Этап проекта: ID или точное название (список — branzy_manage_phases)."},
            },
            "required": ["task_ids"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_manage_task_links",
        "description": "Связи между задачами Branzy: иерархия «главная задача → подзадачи». list — показать главную задачу и подзадачи задачи task_id; add — сделать задачи subtask_ids подзадачами task_id; remove — убрать связь task_id с подзадачами subtask_ids (сами задачи остаются). У подзадачи только одна главная задача, задачи могут быть в разных проектах, циклы запрещены. Чтобы сразу создать подзадачу, используйте branzy_create_task с parent_task_id.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "add", "remove"]},
                "task_id": {"type": "integer", "description": "ID главной задачи (для list — любой задачи)."},
                "subtask_ids": {"type": "array", "items": {"type": "integer"}, "description": "ID подзадач для add/remove."},
                "subtask_id": {"type": "integer", "description": "Одна подзадача, если не нужен список."},
            },
            "required": ["action", "task_id"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_manage_task_documents",
        "description": "Документы задачи Branzy. Кроме главного описания («Описание», оно создаётся вместе с задачей), у задачи может быть любое число дополнительных документов — вкладки рядом с описанием, те же блоки и форматирование. list — показать документы задачи (id, title, isMain); get — прочитать документ document_id (в markdown); create — создать документ с названием title и, при желании, содержимым markdown; update — переименовать (title) и/или заменить содержимое (markdown) документа document_id; delete — удалить дополнительный документ без возможности восстановления. Главное описание нельзя переименовать или удалить, его содержимое меняется через update с его document_id или через branzy_update_task (description). Версий документов нет: update заменяет содержимое целиком, поэтому перед update сделай get и сохрани нужное. " + _MD_HINT + _REPORT_HINT,
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "get", "create", "update", "delete"]},
                "task_id": {"type": "integer", "description": "ID задачи."},
                "document_id": {"type": "integer", "description": "ID документа для get/update/delete (берётся из list)."},
                "title": {"type": "string", "description": "Название документа: обязательно для create, для update — новое название."},
                "markdown": {"type": "string", "description": "Содержимое документа в Markdown (create/update). Пустая строка очищает документ."},
            },
            "required": ["action", "task_id"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
    },
    {
        "name": "branzy_manage_task_files",
        "description": (
            "Файлы задачи Branzy (Word, PDF, таблицы и другие вложения). list — файлы задачи; "
            "download — одноразовая ссылка на файл file_id; upload — одноразовая ссылка, чтобы загрузить "
            "в задачу файл с именем file_name; attach — показать загруженный файл file_id в описании или "
            "в документе document_id (блок добавляется в конец, остальное не меняется). Содержимое файлов "
            "через аргументы не передаётся: скачивай и загружай по ссылке командой из ответа. "
            "Порядок правки файла: download, изменить локально, upload под новым именем, attach. "
            "Исходный файл не перезаписывается. Загруженный файл не виден в задаче, пока не сделан attach."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "action": {"type": "string", "enum": ["list", "download", "upload", "attach"]},
                "task_id": {"type": "integer", "description": "ID задачи."},
                "file_id": {"type": "integer", "description": "ID файла для download/attach."},
                "file_name": {"type": "string", "description": "Имя нового файла с расширением для upload."},
                "document_id": {"type": "integer", "description": "Для attach: ID документа; без него — главное описание."},
            },
            "required": ["action", "task_id"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_create_project",
        "description": "Создать новый проект внутри Branzy от имени текущего пользователя. Пользователь становится его владельцем. Возвращает id проекта, который можно использовать в branzy_create_task.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "name": {"type": "string", "description": "Название проекта."},
                "description": {
                    "type": "string",
                    "description": "Необязательное описание проекта (о чём он). Если не задано, создаются типовые колонки.",
                },
                "columns": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Необязательные названия колонок доски (от 2 до 12 уникальных). Без них используются типовые.",
                },
            },
            "required": ["name"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_create_chat",
        "description": "Создать новый чат (группу) внутри Branzy. Создатель становится администратором. Возвращает chat_id для branzy_send_message.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "Название чата."},
                "participant_ids": {
                    "type": "array",
                    "items": {"type": "integer"},
                    "description": "ID других участников; создатель добавляется сам. Для чата только для себя не указывать.",
                },
            },
            "required": ["title"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_send_message",
        "description": "Отправить сообщение в чат Branzy. Сообщение помечается как отправленное агентом от имени пользователя; для самого пользователя оно приходит как входящее, с уведомлением. Текст обычный, ссылки http(s) становятся кликабельными.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "chat_id": {"type": "integer"},
                "text": {"type": "string"},
                "client_message_id": {
                    "type": "string",
                    "description": "Ключ повторной отправки: при том же ключе в тот же чат сообщение не дублируется. Для регулярных отправок задавать, например sub-2026-10-07.",
                },
            },
            "required": ["chat_id", "text"],
        },
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
]

TOOLS.extend([
    {
        "name": "branzy_manage_companies",
        "description": "Компании Branzy: list, current, create, select, members, invitations, invite, create_accounts. Приглашённые становятся участниками только после принятия; сверяй members и invitations, не выдавай ожидание за готовность. create_accounts сразу создаёт новые аккаунты по email и имени, приглашения не нужны. Для существующих аккаунтов используй invite.",
        "inputSchema": {"type": "object", "properties": {
            "action": {"type": "string", "enum": ["list", "current", "create", "select", "members", "invitations", "invite", "create_accounts"]},
            "name": {"type": "string"}, "company_id": {"type": "integer", "minimum": 1},
            "emails": {"type": "array", "items": {"type": "string"}, "maxItems": 50},
            "accounts": {"type": "array", "items": {"type": "object", "properties": {"email": {"type": "string"}, "firstName": {"type": "string"}, "secondName": {"type": "string"}}, "required": ["email", "firstName"]}, "maxItems": 50}}, "required": ["action"]},
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_manage_teams",
        "description": "Команды выбранной компании: list, get, create, add_member. create использует выбранную компанию; для другой сначала выбери её. add_member добавляет только участников компании; дождись принятия приглашения или создай новый аккаунт.",
        "inputSchema": {"type": "object", "properties": {
            "action": {"type": "string", "enum": ["list", "get", "create", "add_member"]},
            "team_id": {"type": "integer", "minimum": 1}, "name": {"type": "string"},
            "description": {"type": "string"}, "user_id": {"type": "integer", "minimum": 1},
            "role": {"type": "string", "enum": ["member", "admin"]}}, "required": ["action"]},
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_manage_project_people",
        "description": "Управление участниками проекта: invite_user отправляет приглашение по email, list_teams показывает подключённые команды, link_team подключает команду и синхронизирует её состав. Для invite_user права permissions обязательны; при link_team без permissions действуют стандартные права API. Приглашение человека требует принятия.",
        "inputSchema": {"type": "object", "properties": {
            "action": {"type": "string", "enum": ["invite_user", "list_teams", "link_team"]},
            "project_id": {"type": "integer", "minimum": 1}, "team_id": {"type": "integer", "minimum": 1},
            "email": {"type": "string"}, "permissions": {"type": "object", "description": "Булевы поля pCreateTask, pCreateChannels, pUpdateDates, pUpdateColumn, pUpdatePriority, pUpdateLabel, pProjectSettingsEntrance. Пропущенные права выключены."}}, "required": ["action", "project_id"]},
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
    {
        "name": "branzy_manage_chat_people",
        "description": "Участники группового чата: add_user добавляет пользователя по ID; list_teams показывает подключённые команды; link_team подключает команду и синхронизирует её состав. Группу создавай через branzy_create_chat.",
        "inputSchema": {"type": "object", "properties": {
            "action": {"type": "string", "enum": ["add_user", "list_teams", "link_team"]},
            "chat_id": {"type": "integer", "minimum": 1}, "team_id": {"type": "integer", "minimum": 1},
            "user_id": {"type": "integer", "minimum": 1}}, "required": ["action", "chat_id"]},
        "annotations": {"readOnlyHint": False, "destructiveHint": False},
    },
])

# Keep compatibility with clients that cached the first 0.1.0 tool schema.
# New clients must use the explicit Branzy-prefixed names above.
TOOL_ALIASES = {
    "list_projects": "branzy_list_projects",
    "search": "branzy_search_entities",
    "branzy_search": "branzy_search_entities",
    "search_messages": "branzy_search_messages",
    "get_project_context": "branzy_get_project_context",
    "get_task": "branzy_get_task",
    "create_task": "branzy_create_task",
    "create_chat": "branzy_create_chat",
    "create_project": "branzy_create_project",
    "send_message": "branzy_send_message",
}


def _jsonrpc_result(request_id: Any, result: dict):
    return jsonify({"jsonrpc": "2.0", "id": request_id, "result": result})


def _jsonrpc_error(request_id: Any, code: int, message: str, data: Any = None):
    error = {"code": code, "message": message}
    if data is not None:
        error["data"] = data
    return jsonify({"jsonrpc": "2.0", "id": request_id, "error": error})


def _auth_required():
    response = make_response(
        jsonify({"error": "unauthorized", "message": "Bearer access token is required"}),
        401,
    )
    metadata_url = f"{_mcp_origin()}/.well-known/oauth-protected-resource/mcp"
    response.headers["WWW-Authenticate"] = f'Bearer resource_metadata="{metadata_url}"'
    response.headers["Cache-Control"] = "no-store"
    return response


def _mcp_origin() -> str:
    # Публичный адрес берём из запроса: nginx передаёт Host и X-Forwarded-Proto.
    scheme = request.headers.get("X-Forwarded-Proto") or request.scheme
    return f"{scheme}://{request.host}"


def _bearer_token() -> str | None:
    value = str(request.headers.get("Authorization") or "").strip()
    if not value.lower().startswith("bearer "):
        return None
    token = value[7:].strip()
    return token or None


def _upstream(
    method: str,
    path: str,
    payload: dict | None = None,
    params: dict | None = None,
) -> tuple[bool, Any, int]:
    token = _bearer_token()
    if not token:
        return False, {"error": "unauthorized", "message": "Bearer access token is required"}, 401

    try:
        response = requests.request(
            method,
            f"{BASE_API_URL}{path}",
            # Via: запросы агента бэк не считает действием самого человека
            # (созданная агентом задача для него «новая», пока он её не откроет).
            headers={"Authorization": f"Bearer {token}", "X-Branzy-Via": "mcp"},
            json=payload,
            params=params,
            timeout=UPSTREAM_TIMEOUT_SECONDS,
        )
    except requests.RequestException as exc:
        app.logger.warning("Branzy API request failed: %s", type(exc).__name__)
        return False, {"error": "upstream_unavailable", "message": "Branzy API is unavailable"}, 502

    try:
        data = response.json()
    except ValueError:
        data = {"status": response.status_code, "body": response.text[:1000]}
    if not response.ok:
        return False, data, response.status_code
    return True, data, response.status_code


def _tool_text(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


def _tool_response(ok: bool, data: Any) -> dict:
    return {
        "isError": not ok,
        "content": [{"type": "text", "text": _tool_text(data)}],
    }


_URL_RE = re.compile(r"https?://[^\s<>\"']+")


def _text_to_chat_html(text: str) -> str:
    """Обычный текст агента → HTML чата: экранирование, ссылки, переносы строк."""
    source = text.replace("\r\n", "\n").strip()
    parts: list[str] = []
    position = 0
    for match in _URL_RE.finditer(source):
        url = match.group(0)
        trailing = ""
        while url and url[-1] in ".,;:!?)":
            trailing = url[-1] + trailing
            url = url[:-1]
        parts.append(html.escape(source[position:match.start()], quote=False))
        parts.append(
            f'<a href="{html.escape(url, quote=True)}" target="_blank" '
            f'rel="noopener noreferrer">{html.escape(url, quote=False)}</a>'
            f"{html.escape(trailing, quote=False)}"
        )
        position = match.end()
    parts.append(html.escape(source[position:], quote=False))
    return "".join(parts).replace("\n", "<br>")


def _load_description(task_id: int, document_id: int | None = None) -> tuple[dict | None, dict | None]:
    ok, data, _status = _upstream(
        "GET",
        f"/api/load_task_description/{task_id}",
        params={"documentId": document_id} if document_id else None,
    )
    if not ok or not isinstance(data, dict) or not isinstance(data.get("descriptionObj"), dict):
        return None, _tool_response(False, data)
    return data["descriptionObj"], None


def _description_payload(project_id: int, task_id: int, markdown: Any, previous_json: str | None = None) -> dict:
    """Markdown агента → тело /api/update_task_description (HTML + contentJson)."""
    payload: dict[str, Any] = {"projectId": project_id, "taskId": task_id}
    if markdown is None or not str(markdown).strip():
        payload["content"] = ""
        payload["contentJson"] = None
        return payload
    content_html, content_json = markdown_to_description(str(markdown), previous_json)
    payload["content"] = content_html
    payload["contentJson"] = content_json
    return payload


def _manage_task_files_tool(arguments: dict) -> dict:
    action = str(arguments.get("action") or "").strip().lower()
    if action not in ("list", "download", "upload", "attach"):
        return _tool_response(False, {"error": "invalid_action", "message": "action must be list, download, upload or attach"})
    context, error = _load_task_context({"task_id": arguments.get("task_id")})
    if error:
        return error
    task_id, project_id = context["task_id"], context["project_id"]
    files = [
        {"file_id": item.get("id"), "name": item.get("name")}
        for item in (context["task"].get("files") or [])
    ]

    if action == "list":
        return _tool_response(True, {"task_id": task_id, "files": files})

    if action == "upload":
        file_name = str(arguments.get("file_name") or "").strip()
        if not file_name:
            return _tool_response(False, {"error": "file_name_required"})
        ok, data, _status = _upstream(
            "POST", "/api/file_links", {"action": "upload", "taskId": task_id, "fileName": file_name}
        )
        if not ok:
            return _tool_response(False, data)
        return _tool_response(True, {
            **data,
            "command": f"curl -sS -F 'uploadFile=@<путь к локальному файлу>' '{data.get('url')}'",
            "next": "Из ответа curl возьми fileId и вызови attach.",
        })

    try:
        file_id = int(arguments["file_id"])
    except (KeyError, TypeError, ValueError):
        return _tool_response(False, {"error": "file_id_required"})
    # Файл обязан принадлежать названной задаче, иначе ссылку можно было бы получить на чужой.
    if file_id not in {item["file_id"] for item in files}:
        return _tool_response(False, {"error": "file_not_in_task", "files": files})

    if action == "download":
        ok, data, _status = _upstream("POST", "/api/file_links", {"action": "download", "fileId": file_id})
        if not ok:
            return _tool_response(False, data)
        return _tool_response(True, {
            **data,
            "command": f"curl -sSf -o '<куда сохранить>' '{data.get('url')}'",
        })

    ok, info, _status = _upstream("POST", "/api/file_links", {"action": "info", "fileId": file_id})
    if not ok:
        return _tool_response(False, info)
    document_id = arguments.get("document_id")
    ok, loaded, status = _upstream(
        "GET",
        f"/api/load_task_description/{task_id}",
        params={"documentId": document_id} if document_id else None,
    )
    # Пустым считаем только отсутствующее главное описание: при любой другой ошибке
    # запись заменила бы настоящий текст одним вложением.
    if not ok and (document_id or status != 404):
        return _tool_response(False, loaded)
    document = (loaded.get("descriptionObj") or {}) if ok else {}
    content = str(document.get("content") or "")
    content_json = document.get("contentJson")
    if f'data-id="{file_id}"' in content:
        return _tool_response(True, {"status": "already_attached", "task_id": task_id, "file_id": file_id})

    block = file_block(str(info.get("fileName") or "file"), file_id, str(info.get("mime") or ""), info.get("size"))
    # У старых описаний есть только HTML — тогда дописываем только его.
    if content_json or not content.strip():
        try:
            stored = json.loads(content_json) if content_json else {"version": 1, "blocks": []}
            stored["blocks"].append(block)
        except (ValueError, KeyError, TypeError, AttributeError):
            return _tool_response(False, {"error": "document_unreadable"})
        content_json = json.dumps(stored, ensure_ascii=False, separators=(",", ":"))
    payload = {
        "projectId": project_id,
        "taskId": task_id,
        "content": content + blocks_to_html([block]),
        "contentJson": content_json,
    }
    if document_id:
        payload["documentId"] = document_id
    ok, data, _status = _upstream("POST", "/api/update_task_description", payload)
    if not ok:
        return _tool_response(False, data)
    return _tool_response(True, {"status": "attached", "task_id": task_id, "file_id": file_id})


def _normalized_name(value: Any) -> str:
    return " ".join(str(value or "").strip().casefold().split())


def _resolve_project(arguments: dict) -> tuple[int | None, dict | None]:
    """Resolve a human project reference using the existing project-list API."""
    raw_project_id = arguments.get("project_id")
    if raw_project_id not in (None, ""):
        try:
            project_id = int(raw_project_id)
        except (TypeError, ValueError):
            return None, _tool_response(False, {"error": "project_id must be a number"})
        if project_id <= 0:
            return None, _tool_response(False, {"error": "project_id must be positive"})
        return project_id, None

    project_ref = str(arguments.get("project") or "").strip()
    if not project_ref:
        return None, _tool_response(
            False,
            {"error": "project_required", "message": "Enter a project name."},
        )
    if project_ref.isdigit():
        project_id = int(project_ref)
        if project_id > 0:
            return project_id, None

    ok, data, _status = _upstream("GET", "/api/load_project_list_minified")
    if not ok:
        return None, _tool_response(False, data)
    projects = data if isinstance(data, list) else data.get("projects", []) if isinstance(data, dict) else []
    projects = [item for item in projects if isinstance(item, dict) and item.get("id") is not None]
    needle = _normalized_name(project_ref)
    exact = [item for item in projects if _normalized_name(item.get("name")) == needle]
    candidates = exact or [
        item for item in projects if needle in _normalized_name(item.get("name"))
    ]

    if len(candidates) == 1:
        return int(candidates[0]["id"]), None
    if not candidates:
        return None, _tool_response(
            False,
            {
                "error": "project_not_found",
                "message": f"Project “{project_ref}” was not found among your available projects.",
            },
        )
    return None, _tool_response(
        False,
        {
            "error": "project_ambiguous",
            "message": "Multiple matching projects were found; choose one.",
            "projects": [
                {"id": item["id"], "name": item.get("name") or ""}
                for item in candidates[:10]
            ],
        },
    )


def _project_id_for_read(arguments: dict) -> tuple[int | None, dict | None]:
    return _resolve_project(arguments)


def _load_task_context(arguments: dict) -> tuple[dict | None, dict | None]:
    """Load the task once so updates can infer and validate its project."""
    try:
        task_id = int(arguments["task_id"])
    except (KeyError, TypeError, ValueError):
        return None, _tool_response(False, {"error": "task_id_required"})
    if task_id <= 0:
        return None, _tool_response(False, {"error": "task_id_invalid"})

    ok, data, _status = _upstream("GET", f"/api/load_task/{task_id}")
    if not ok:
        return None, _tool_response(False, data)
    if not isinstance(data, dict) or data.get("projectId") is None:
        return None, _tool_response(False, {"error": "task_context_invalid"})

    try:
        project_id = int(data["projectId"])
    except (TypeError, ValueError):
        return None, _tool_response(False, {"error": "task_project_invalid"})

    requested_project_id = arguments.get("project_id")
    if requested_project_id not in (None, ""):
        try:
            if int(requested_project_id) != project_id:
                return None, _tool_response(
                    False,
                    {
                        "error": "task_project_mismatch",
                        "message": "The specified project does not match the task's project.",
                        "task_project_id": project_id,
                    },
                )
        except (TypeError, ValueError):
            return None, _tool_response(False, {"error": "project_id_invalid"})

    return {"task_id": task_id, "project_id": project_id, "task": data}, None


def _resolve_task_status(project_id: int, raw_status: Any) -> tuple[dict | None, dict | None]:
    """Resolve a human status/column reference without guessing ambiguities."""
    if raw_status in (None, ""):
        return None, _tool_response(False, {"error": "status_required"})

    ok, data, _status = _upstream("GET", f"/api/load_columns/{project_id}")
    if not ok:
        return None, _tool_response(False, data)
    columns = data if isinstance(data, list) else data.get("columns", []) if isinstance(data, dict) else []
    columns = [item for item in columns if isinstance(item, dict) and item.get("id") is not None]

    numeric_status = None
    try:
        if isinstance(raw_status, int) or str(raw_status).strip().isdigit():
            numeric_status = int(raw_status)
    except (TypeError, ValueError):
        numeric_status = None

    if numeric_status is not None:
        matches = [item for item in columns if int(item["id"]) == numeric_status]
    else:
        needle = _normalized_name(raw_status)
        exact = [item for item in columns if _normalized_name(item.get("name")) == needle]
        matches = exact or [item for item in columns if needle in _normalized_name(item.get("name"))]

    if len(matches) == 1:
        return {"id": int(matches[0]["id"]), "name": matches[0].get("name") or ""}, None
    if not matches:
        return None, _tool_response(
            False,
            {"error": "status_not_found", "message": f"Status or column “{raw_status}” was not found in Branzy."},
        )
    return None, _tool_response(
        False,
        {
            "error": "status_ambiguous",
            "message": "Multiple matching statuses were found; choose one.",
            "statuses": [{"id": item["id"], "name": item.get("name") or ""} for item in matches[:10]],
        },
    )


def _load_labels(project_id: int) -> tuple[list | None, dict | None]:
    ok, data, _status = _upstream("GET", f"/api/get_labels_list/{project_id}")
    if not ok:
        return None, _tool_response(False, data)
    labels = data.get("labels", []) if isinstance(data, dict) else []
    return [l for l in labels if isinstance(l, dict)], None


def _match_label(labels: list, ref: Any) -> dict | None:
    """Ярлык по ID или по названию (точное совпадение без регистра)."""
    if isinstance(ref, int) or (isinstance(ref, str) and ref.strip().isdigit()):
        for item in labels:
            if item.get("id") == int(ref):
                return item
    needle = _normalized_name(ref)
    for item in labels:
        if _normalized_name(item.get("name")) == needle:
            return item
    return None


def _resolve_label_refs(labels: list, refs: Any) -> tuple[list | None, dict | None]:
    if not isinstance(refs, list):
        return None, _tool_response(False, {"error": "invalid_labels", "message": "labels must be a list of IDs or names"})
    ids = []
    for ref in refs:
        found = _match_label(labels, ref)
        if not found:
            return None, _tool_response(
                False,
                {
                    "error": "label_not_found",
                    "label": ref,
                    "available": [{"id": l.get("id"), "name": l.get("name")} for l in labels],
                },
            )
        ids.append(int(found["id"]))
    return ids, None


def _load_custom_fields(project_id: int) -> tuple[list | None, dict | None]:
    ok, data, _status = _upstream("GET", f"/api/custom_fields/{project_id}")
    if not ok:
        return None, _tool_response(False, data)
    fields = data.get("fields", []) if isinstance(data, dict) else []
    return [f for f in fields if isinstance(f, dict)], None


def _match_custom_field(fields: list, ref: Any) -> dict | None:
    """Поле по ID или по названию (точное совпадение без регистра)."""
    if isinstance(ref, bool):
        return None
    if isinstance(ref, int) or (isinstance(ref, str) and ref.strip().isdigit()):
        for item in fields:
            if item.get("id") == int(ref):
                return item
    needle = _normalized_name(ref)
    for item in fields:
        if _normalized_name(item.get("name")) == needle:
            return item
    return None


def _field_not_found(fields: list, ref: Any) -> dict:
    return _tool_response(
        False,
        {
            "error": "custom_field_not_found",
            "field": ref,
            "message": "Specify the field as ID or exact name.",
            "available": [{"id": f.get("id"), "name": f.get("name"), "type": f.get("type")} for f in fields],
        },
    )


def _custom_field_view(field: dict) -> dict:
    """Поле для ответа агенту: тип «список» показываем как select + multiple."""
    view = {"id": field.get("id"), "name": field.get("name"), "type": field.get("type"), "position": field.get("position")}
    if field.get("type") in ("select", "multiselect"):
        view["type"] = "select"
        view["multiple"] = field.get("type") == "multiselect"
        view["options"] = [
            {"name": o.get("name"), "color": o.get("color"), "emoji": o.get("emoji") or ""}
            for o in field.get("options", [])
            if not o.get("deleted")
        ]
    if field.get("type") == "number":
        view["decimals"] = field.get("decimals")
        view["unit"] = field.get("unit") or ""
    return view


def _option_item(raw: Any, existing: dict) -> dict | None:
    """Вариант из аргументов → {name, color, emoji, previousName}; существующие сохраняют цвет и эмодзи."""
    if isinstance(raw, str):
        raw = {"name": raw}
    if not isinstance(raw, dict):
        return None
    name = str(raw.get("name") or "").strip()
    if not name:
        return None
    previous = str(raw.get("rename_from") or "").strip() or name
    known = existing.get(_normalized_name(previous))
    item = {"name": name, "previousName": known["name"] if known else ""}
    item["color"] = raw.get("color") or (known or {}).get("color") or "grey"
    item["emoji"] = raw["emoji"] if "emoji" in raw else ((known or {}).get("emoji") or "")
    return item


def _resolve_custom_field_values(fields: list, raw_values: Any) -> tuple[list | None, dict | None]:
    """Проверить custom_fields до записи: [(field, value)], чтобы не писать часть изменений."""
    if not isinstance(raw_values, dict):
        return None, _tool_response(False, {"error": "custom_fields_must_be_object"})
    resolved = []
    for ref, value in raw_values.items():
        field = _match_custom_field(fields, ref)
        if not field:
            return None, _field_not_found(fields, ref)
        if field.get("type") in ("select", "multiselect") and value not in (None, "", []):
            names = value if isinstance(value, list) else [value]
            if field["type"] == "select" and len(names) > 1:
                return None, _tool_response(False, {"error": "single_value_only", "field": field["name"],
                                                    "message": "This list allows one value; set multiple=true to allow several."})
            active = [o.get("name") for o in field.get("options", []) if not o.get("deleted")]
            by_name = {_normalized_name(n): n for n in active}
            for name in names:
                if _normalized_name(name) not in by_name:
                    return None, _tool_response(False, {"error": "option_not_found", "field": field["name"],
                                                        "option": name, "available": active})
            if field["type"] == "select":
                value = names[0]
            else:
                value = names
        resolved.append((field, value))
    return resolved, None


def _error_body(response: dict) -> dict:
    return json.loads(response["content"][0]["text"])


def _load_phases(project_id: int) -> tuple[list | None, dict | None]:
    ok, data, _status = _upstream("GET", f"/api/phases/{project_id}")
    if not ok:
        return None, _tool_response(False, data)
    phases = data.get("phases", []) if isinstance(data, dict) else []
    return [p for p in phases if isinstance(p, dict)], None


def _match_phase(phases: list, ref: Any) -> tuple[dict | None, dict | None]:
    """Этап по ID или точному названию; одноимённые не угадываем."""
    matches = []
    if not isinstance(ref, bool) and (isinstance(ref, int) or str(ref or "").strip().isdigit()):
        matches = [p for p in phases if p.get("id") == int(ref)]
    if not matches:
        needle = _normalized_name(ref)
        matches = [p for p in phases if needle and _normalized_name(p.get("name")) == needle]
    if len(matches) == 1:
        return matches[0], None
    return None, _tool_response(
        False,
        {
            "error": "phase_ambiguous" if matches else "phase_not_found",
            "phase": ref,
            "available": [{"id": p.get("id"), "name": p.get("name")} for p in matches or phases],
        },
    )


def _resolve_phase(project_id: int, ref: Any) -> tuple[dict | None, dict | None]:
    phases, error = _load_phases(project_id)
    if error:
        return None, error
    return _match_phase(phases, ref)


def _positive_ids(raw: Any) -> list[int] | None:
    if not isinstance(raw, list) or not raw:
        return None
    if any(type(value) is not int or value <= 0 for value in raw):
        return None
    return list(dict.fromkeys(raw))


def _manage_phases_tool(arguments: dict) -> dict:
    action = str(arguments.get("action") or "").strip().lower()
    if action not in ("list", "create", "update", "delete", "assign_tasks"):
        return _tool_response(False, {"error": "invalid_action", "message": "action must be list, create, update, delete or assign_tasks"})
    project_id, error = _resolve_project(arguments)
    if error:
        return error

    fields = {
        api_key: arguments[key]
        for key, api_key in (
            ("name", "name"),
            ("description", "description"),
            ("color", "color"),
            ("status", "status"),
            ("start_date", "dateFrom"),
            ("due_date", "dateTo"),
        )
        if key in arguments
    }

    if action == "list":
        phases, error = _load_phases(project_id)
        return error or _tool_response(True, {"project_id": project_id, "phases": phases})

    if action == "create":
        if not str(arguments.get("name") or "").strip():
            return _tool_response(False, {"error": "name_required"})
        ok, data, _status = _upstream("POST", "/api/phases/create", {"projectId": project_id, **fields})
        return _tool_response(ok, data)

    if action == "assign_tasks":
        task_ids = _positive_ids(arguments.get("task_ids"))
        if task_ids is None:
            return _tool_response(False, {"error": "task_ids_required", "message": "task_ids must be a non-empty list of task IDs"})
        # Пропущенный phase не должен молча вынимать задачи из этапа.
        if "phase" not in arguments:
            return _tool_response(False, {"error": "phase_required", "message": "Pass phase (ID or name) or null to remove tasks from their phase."})
        phase_id = None
        if arguments["phase"] is not None:
            phase, error = _resolve_phase(project_id, arguments["phase"])
            if error:
                return error
            phase_id = phase["id"]
        ok, data, _status = _upstream(
            "POST", "/api/set_task_phase", {"projectId": project_id, "taskIds": task_ids, "phaseId": phase_id}
        )
        return _tool_response(ok, data)

    phase, error = _resolve_phase(project_id, arguments.get("phase"))
    if error:
        return error
    target = {"projectId": project_id, "phaseId": phase["id"]}
    if action == "delete":
        ok, data, _status = _upstream("POST", "/api/phases/delete", target)
        return _tool_response(ok, data if not ok else {"status": "deleted", "phase": {"id": phase["id"], "name": phase.get("name")}})
    if not fields:
        return _tool_response(False, {"error": "no_updates", "message": "No fields to update were specified."})
    ok, data, _status = _upstream("POST", "/api/phases/update", {**target, **fields})
    return _tool_response(ok, data)


def _move_tasks_tool(arguments: dict) -> dict:
    """Перенос задач в другой проект. /api/migrate_tasks кладёт всё в первый
    рабочий статус, поэтому статусы расставляются следом. Всё, что можно
    проверить, проверяется до переноса."""
    task_ids = _positive_ids(arguments.get("task_ids"))
    if task_ids is None:
        return _tool_response(False, {"error": "task_ids_required", "message": "task_ids must be a non-empty list of task IDs"})
    if len(task_ids) > MAX_BATCH_TASKS:
        return _tool_response(False, {"error": "too_many_tasks", "message": f"At most {MAX_BATCH_TASKS} tasks per call."})
    status_map = arguments.get("status_map") or {}
    if not isinstance(status_map, dict):
        return _tool_response(False, {"error": "invalid_status_map", "message": "status_map must be an object"})
    status_map = {_normalized_name(key): value for key, value in status_map.items()}
    project_id, error = _resolve_project(arguments)
    if error:
        return error

    phase = None
    if arguments.get("phase") is not None:
        phase, error = _resolve_phase(project_id, arguments["phase"])
        if error:
            return error

    tasks, already_there = {}, []
    for task_id in task_ids:
        context, error = _load_task_context({"task_id": task_id})
        if error:
            return _tool_response(False, {"error": "task_load_failed", "task_id": task_id, "details": _error_body(error), "moved": 0})
        if context["project_id"] == project_id:
            already_there.append(task_id)
        else:
            tasks[task_id] = context["task"]
    if not tasks:
        return _tool_response(False, {"error": "nothing_to_move", "message": "All tasks are already in the target project.", "already_in_project": already_there})

    columns, unmapped = {}, {}
    for task in tasks.values():
        source = str(task.get("columnName") or "")
        key = _normalized_name(source)
        if key in columns or key in unmapped:
            continue
        column, error = _resolve_task_status(project_id, status_map.get(key, source))
        if error:
            unmapped[key] = {"status": source, "reason": _error_body(error)}
        else:
            columns[key] = column
    if unmapped:
        ok, data, _status = _upstream("GET", f"/api/load_columns/{project_id}")
        return _tool_response(False, {
            "error": "unmapped_statuses",
            "message": "Nothing was moved. Pass status_map for these statuses.",
            "unmapped": list(unmapped.values()),
            "target_columns": data if ok else None,
        })

    # Связи читаем до переноса: порядок расстановки статусов и забытые подзадачи.
    parents, left_subtasks = {}, []
    for task_id, task in tasks.items():
        ok, data, _status = _upstream("GET", f"/api/load_linked_tasks/{task_id}")
        if not ok:
            return _tool_response(False, {"error": "links_load_failed", "task_id": task_id, "details": data, "moved": 0})
        for link in data.get("tasks") or []:
            linked_id = int(link["id"])
            if link.get("role") == "parent":
                parents[task_id] = linked_id
            elif linked_id not in task_ids:
                left_subtasks.append({"id": linked_id, "name": link.get("name"), "parent_id": task_id})

    ok, data, _status = _upstream("POST", "/api/migrate_tasks", {"taskIds": list(tasks), "targetProjectId": project_id})
    if not ok:
        return _tool_response(False, {"error": "move_failed", "details": data, "moved": 0})

    def depth(task_id):
        seen = set()
        while task_id in parents and task_id not in seen:
            seen.add(task_id)
            task_id = parents[task_id]
        return len(seen)

    results, failed = [], 0
    # Главные раньше подзадач: смена статуса главной подтягивает подзадачи.
    for task_id in sorted(tasks, key=depth):
        task = tasks[task_id]
        column = columns[_normalized_name(task.get("columnName"))]
        s_ok, s_data, _s = _upstream("POST", "/api/update_task_column", {
            "projectId": project_id,
            "taskId": task_id,
            "targetColumnId": column["id"],
            "targetColumnName": column["name"],
            "destinationPosition": 0,
        })
        entry = {"task_id": task_id, "name": task.get("name"), "from_status": task.get("columnName"), "status": column["name"]}
        if not s_ok:
            failed += 1
            entry["status"] = None
            entry["status_error"] = s_data
        dropped = [l.get("name") for l in task.get("labels") or [] if isinstance(l, dict)]
        if dropped:
            entry["dropped_labels"] = dropped
        results.append(entry)

    report = {"project_id": project_id, "moved": len(tasks), "status_failed": failed, "results": results}
    if already_there:
        report["already_in_project"] = already_there
    if left_subtasks:
        report["subtasks_left_behind"] = left_subtasks
    if phase:
        p_ok, p_data, _s = _upstream("POST", "/api/set_task_phase", {"projectId": project_id, "taskIds": list(tasks), "phaseId": phase["id"]})
        report["phase"] = {"id": phase["id"], "name": phase.get("name")}
        if not p_ok:
            failed += 1
            report["phase_error"] = p_data
    return _tool_response(failed == 0, report)


def _create_one_task(project_id: int, arguments: dict, project_labels: list | None = None) -> tuple[bool, Any]:
    """Создаёт одну задачу (поля как у branzy_create_task, без project).

    Ярлыки (labels: ID или названия) резолвятся ДО создания, чтобы опечатка в
    названии ярлыка не оставляла задачу без метки; ставятся одним вызовом
    /api/update_task_labels сразу после add_task. Возвращает (ok, данные|ошибка).
    """
    try:
        title = str(arguments["title"]).strip()
    except (KeyError, TypeError, ValueError):
        return False, {"error": "title_required", "message": "title is required"}
    if not title:
        return False, {"error": "title_required", "message": "title must not be empty"}

    label_ids: list[int] = []
    if arguments.get("labels"):
        if project_labels is None:
            project_labels, error = _load_labels(project_id)
            if error:
                return False, {"error": "labels_load_failed"}
        label_ids, error = _resolve_label_refs(project_labels, arguments.get("labels"))
        if error:
            return False, json.loads(error["content"][0]["text"])

    task_obj = {"name": title}
    if arguments.get("phase") is not None:
        phase, error = _resolve_phase(project_id, arguments["phase"])
        if error:
            return False, _error_body(error)
        task_obj["phaseId"] = phase["id"]
    description_md = str(arguments["description"]) if arguments.get("description") is not None else ""
    if description_md.strip():
        task_obj["description"] = markdown_to_description(description_md)[0]
    due_raw = arguments.get("due_date") or arguments.get("date_to")
    start_raw = arguments.get("start_date")
    for key, value in (("start_date", start_raw), ("due_date", due_raw)):
        if value:
            try:
                datetime.strptime(str(value)[:10], "%Y-%m-%d")
            except ValueError:
                return False, {"error": f"invalid_{key}", "message": f"{key} must be in YYYY-MM-DD format."}
    if start_raw and due_raw and str(start_raw)[:10] > str(due_raw)[:10]:
        return False, {"error": "invalid_period", "message": "Start date must not be after due date."}
    if due_raw:
        task_obj["dateTo"] = str(due_raw)[:10]
    if start_raw:
        task_obj["dateFrom"] = str(start_raw)[:10]
    if arguments.get("priority") is not None:
        task_obj["priority"] = arguments["priority"]
    if arguments.get("assignee_id") is not None:
        task_obj["assigneeId"] = arguments["assignee_id"]

    add_payload = {"projectId": project_id, "taskObj": task_obj}
    if arguments.get("parent_task_id") is not None:
        try:
            add_payload["parentTaskId"] = int(arguments["parent_task_id"])
        except (TypeError, ValueError):
            return False, {"error": "invalid_parent_task_id", "message": "parent_task_id must be an integer"}
    ok, data, _status = _upstream("POST", "/api/add_task", add_payload)
    if not ok:
        return False, data

    created = ((data.get("taskData") or {}).get("taskObj") or {}) if isinstance(data, dict) else {}
    new_task_id = created.get("id") or created.get("taskId")
    if new_task_id and description_md.strip():
        # add_task кладёт только HTML; дописываем JSON-документ, чтобы
        # редактор открыл описание уже с блоками.
        try:
            _upstream(
                "POST",
                "/api/update_task_description",
                _description_payload(project_id, int(new_task_id), description_md),
            )
        except Exception:
            pass
    if label_ids:
        if not new_task_id:
            return True, {"created": data, "labels_error": "task id not found in add_task response"}
        l_ok, l_data, _s = _upstream(
            "POST",
            "/api/update_task_labels",
            {"projectId": project_id, "taskId": int(new_task_id), "labelIds": label_ids},
        )
        if not l_ok:
            # Задача уже создана: не теряем её id, чтобы вызывающий мог поставить ярлык сам.
            return True, {"created": data, "task_id": int(new_task_id), "labels_error": l_data}
    return True, data


def _manage_people_tool(name: str, args: dict) -> dict:
    """Forward explicitly scoped operations; the API owns authorization."""
    action = args.get("action")

    def positive_id(key):
        value = args.get(key)
        return value if type(value) is int and value > 0 else None

    def forward(method, path, payload=None):
        ok, data, status = _upstream(method, path, payload)
        return _tool_response(ok, {"status_code": status, "result": data})

    def valid_permissions(value):
        allowed = {"pCreateTask", "pCreateChannels", "pUpdateDates", "pUpdateColumn", "pUpdatePriority", "pUpdateLabel", "pProjectSettingsEntrance"}
        return isinstance(value, dict) and set(value).issubset(allowed) and all(type(flag) is bool for flag in value.values())

    if name == "branzy_manage_companies":
        if action == "list":
            return forward("GET", "/api/companies/mine/all")
        if action == "current":
            return forward("GET", "/api/companies/mine")
        if action == "create":
            company_name = args.get("name")
            if not isinstance(company_name, str) or not company_name.strip():
                return _tool_response(False, {"error": "name_required"})
            return forward("POST", "/api/companies", {"name": company_name.strip()})
        company_id = positive_id("company_id")
        if not company_id:
            return _tool_response(False, {"error": "company_id_required"})
        base = f"/api/companies/{company_id}"
        if action == "select":
            return forward("POST", "/api/companies/mine/selection", {"companyId": company_id})
        if action == "members":
            return forward("GET", base)
        if action == "invitations":
            return forward("GET", base + "/invitations")
        if action == "create_accounts":
            accounts = args.get("accounts")
            if not isinstance(accounts, list) or not 1 <= len(accounts) <= 50 or any(
                not isinstance(item, dict) or not isinstance(item.get("email"), str) or not item["email"].strip()
                or not isinstance(item.get("firstName"), str) or not item["firstName"].strip() for item in accounts
            ):
                return _tool_response(False, {"error": "accounts_require_email_and_firstName"})
            ok, data, status = _upstream("POST", base + "/accounts", {"accounts": accounts})
            rows = data.get("results", []) if isinstance(data, dict) else []
            return _tool_response(ok and bool(rows) and all(row.get("ok") for row in rows),
                                  {"status_code": status, "result": data, "note": "Accounts are company members; seats are assigned separately."})
        if action == "invite":
            emails = args.get("emails")
            if not isinstance(emails, list) or not 1 <= len(emails) <= 50 or any(not isinstance(e, str) or not e.strip() for e in emails):
                return _tool_response(False, {"error": "emails_required"})
            normalized = list(dict.fromkeys(e.strip().lower() for e in emails))
            results = []
            for email in normalized:
                ok, data, status = _upstream("POST", base + "/invitations", {"email": email})
                results.append({"email": email, "ok": ok, "status_code": status, "result": data})
            return _tool_response(all(item["ok"] for item in results), {"results": results,
                "note": "Invitations are pending until accepted. Email delivery is not confirmed. Check company members and invitations before adding people to teams."})
    elif name == "branzy_manage_teams":
        if action == "list":
            return forward("GET", "/api/teams")
        if action == "create":
            team_name = args.get("name")
            if not isinstance(team_name, str) or not team_name.strip():
                return _tool_response(False, {"error": "name_required"})
            payload = {"name": team_name.strip()}
            if args.get("description") is not None:
                payload["description"] = args["description"]
            return forward("POST", "/api/teams", payload)
        team_id = positive_id("team_id")
        if not team_id:
            return _tool_response(False, {"error": "team_id_required"})
        if action == "get":
            return forward("GET", f"/api/teams/{team_id}")
        if action == "add_member":
            user_id = positive_id("user_id")
            role = args.get("role", "member")
            if not user_id or role not in ("member", "admin"):
                return _tool_response(False, {"error": "invalid_user_or_role"})
            return forward("POST", f"/api/teams/{team_id}/members", {"userId": user_id, "role": role})
    elif name == "branzy_manage_project_people":
        project_id = positive_id("project_id")
        if not project_id:
            return _tool_response(False, {"error": "project_id_required"})
        if action == "list_teams":
            return forward("GET", f"/api/projects/{project_id}/teams")
        if action == "link_team":
            team_id = positive_id("team_id")
            if not team_id or ("permissions" in args and not valid_permissions(args["permissions"])):
                return _tool_response(False, {"error": "invalid_team_or_permissions"})
            payload = {"projectId": project_id}
            if "permissions" in args:
                payload["permissions"] = args["permissions"]
            return forward("POST", f"/api/teams/{team_id}/projects", payload)
        if action == "invite_user":
            email = args.get("email")
            if not isinstance(email, str) or not email.strip() or not valid_permissions(args.get("permissions")):
                return _tool_response(False, {"error": "email_and_permissions_required"})
            return forward("POST", "/api/send_project_invitation", {"projectId": project_id,
                "userEmail": email.strip(), "permissions": args["permissions"]})
    elif name == "branzy_manage_chat_people":
        chat_id = positive_id("chat_id")
        if not chat_id:
            return _tool_response(False, {"error": "chat_id_required"})
        if action == "list_teams":
            return forward("GET", f"/api/chats/{chat_id}/teams")
        if action == "link_team":
            team_id = positive_id("team_id")
            if not team_id:
                return _tool_response(False, {"error": "team_id_required"})
            return forward("POST", f"/api/chats/{chat_id}/teams", {"teamId": team_id})
        if action == "add_user":
            user_id = positive_id("user_id")
            if not user_id:
                return _tool_response(False, {"error": "user_id_required"})
            return forward("POST", "/api/add_user_to_group", {"chatId": chat_id, "userId": user_id})
    return _tool_response(False, {"error": "unknown_action"})


def _body(response: dict) -> dict:
    return json.loads(response["content"][0]["text"])


def _task_header(task_id: int, project_id: int, task: dict) -> dict:
    return {
        "title": task.get("name") or task.get("taskName"),
        "url": f"{WEB_URL}/web_app/tasks?project={project_id}&task={task_id}",
        "owners": owners(task),
    }


def _load_custom_values(project_id: int, task_id: int) -> dict | None:
    ok, data, _status = _upstream("GET", f"/api/task_custom_fields/{project_id}/{task_id}")
    return data if ok and isinstance(data, dict) else None


def _update_task_reported(arguments: dict) -> dict:
    """branzy_update_task плюс сравнение задачи до и после."""
    context, error = _load_task_context(arguments)
    if error:
        return error
    task_id, project_id, before = context["task_id"], context["project_id"], context["task"]
    with_custom = "custom_fields" in arguments
    custom_before = _load_custom_values(project_id, task_id) if with_custom else None
    response = _call_tool("branzy_update_task", arguments)
    body = _body(response)
    header = _task_header(task_id, project_id, before)
    # Частичный отказ тоже отчитываем: часть полей уже записана.
    if response["isError"] and not body.get("updated"):
        return _tool_response(False, {**body, "task": header, "changes": []})
    after_context, error = _load_task_context({"task_id": task_id})
    if error:
        return _tool_response(not response["isError"], {**body, "task": header, "changes_unavailable": True})
    after = after_context["task"]
    changes = task_changes(
        before, after, html_to_markdown, custom_before,
        _load_custom_values(project_id, task_id) if with_custom else None,
    )
    return _tool_response(not response["isError"], {**body, "task": _task_header(task_id, project_id, after), "changes": changes})


def _update_document_reported(arguments: dict) -> dict:
    """branzy_manage_task_documents update плюс сравнение текста до и после."""
    context, error = _load_task_context({"task_id": arguments.get("task_id")})
    if error:
        return error
    task_id, project_id, task = context["task_id"], context["project_id"], context["task"]
    get_args = {"action": "get", "task_id": task_id, "document_id": arguments.get("document_id")}
    before = _call_tool("branzy_manage_task_documents", get_args)
    if before["isError"]:
        return before
    response = _call_tool("branzy_manage_task_documents", arguments)
    after = _call_tool("branzy_manage_task_documents", get_args)
    body = {**_body(response), "task": _task_header(task_id, project_id, task)}
    if after["isError"]:
        return _tool_response(not response["isError"], {**body, "changes_unavailable": True})
    old, new = _body(before), _body(after)
    meta = next((d for d in task.get("documents") or [] if str(d.get("id")) == str(arguments.get("document_id"))), {})
    where = "Описание" if meta.get("isMain") else f"Документ «{new.get('title') or meta.get('title') or ''}»"
    changes = []
    if not meta.get("isMain") and str(arguments.get("title") or "").strip() and meta.get("title") != new.get("title", meta.get("title")):
        changes.append({"where": "Название документа", "before": meta.get("title"), "after": new.get("title")})
    changes += text_changes(where, old.get("markdown"), new.get("markdown"))
    return _tool_response(not response["isError"], {**body, "changes": changes})


def _update_tasks_tool(arguments: dict) -> dict:
    updates = arguments.get("updates")
    if not isinstance(updates, list) or not updates:
        return _tool_response(False, {"error": "updates_required", "message": "updates must be a non-empty array"})
    if len(updates) > MAX_BATCH_UPDATES:
        return _tool_response(False, {"error": "too_many_updates", "message": f"At most {MAX_BATCH_UPDATES} tasks per call."})
    if any(not isinstance(item, dict) or not isinstance(item.get("documents", []), list)
           or any(not isinstance(d, dict) for d in item.get("documents", [])) for item in updates):
        return _tool_response(False, {"error": "invalid_updates", "message": "each update and document must be an object"})

    results = []
    for item in updates:
        entry = {"task_id": item.get("task_id"), "ok": True, "changes": []}
        fields = {key: value for key, value in item.items() if key != "documents"}
        calls = []
        documents = item.get("documents") or []
        if len(fields) > 1 or not documents:
            calls.append((_update_task_reported, fields))
        for document in documents:
            calls.append((_update_document_reported, {**document, "action": "update", "task_id": item.get("task_id")}))
        for run, call_arguments in calls:
            try:
                response = run(call_arguments)
                body = _body(response)
            except Exception as exc:  # одна упавшая задача не должна терять отчёт по остальным
                response, body = {"isError": True}, {"error": type(exc).__name__}
            entry.update(body.get("task") or {})
            entry["changes"] += body.get("changes") or []
            if response["isError"]:
                entry["ok"] = False
                entry["error"] = body.get("message") or body.get("error") or "update_failed"
        results.append(entry)

    failed = sum(1 for r in results if not r["ok"])
    report = _tool_response(failed == 0, {"requested": len(results), "succeeded": len(results) - failed, "failed": failed, "results": results})
    report["content"].append({"type": "text", "text": render_table(results)})
    return report


def _run_tool(name: str, arguments: dict) -> dict:
    """Вызов из MCP: правки задач дополняются отчётом «было → стало»."""
    if name == "branzy_update_task":
        return _update_task_reported(arguments)
    if name == "branzy_update_tasks":
        return _update_tasks_tool(arguments)
    if name == "branzy_manage_task_documents" and str(arguments.get("action") or "").strip().lower() == "update":
        return _update_document_reported(arguments)
    return _call_tool(name, arguments)


def _call_tool(name: str, arguments: dict) -> dict:
    if name in {"branzy_manage_companies", "branzy_manage_teams", "branzy_manage_project_people", "branzy_manage_chat_people"}:
        return _manage_people_tool(name, arguments)
    name = TOOL_ALIASES.get(name, name)
    if name == "branzy_get_guide":
        guide = GUIDES.get(str(arguments.get("topic") or ""))
        if not guide:
            return _tool_response(False, {"message": "Unknown topic", "topics": list(GUIDES)})
        return _tool_response(True, {"guide": guide})
    if name == "branzy_manage_phases":
        return _manage_phases_tool(arguments)
    if name == "branzy_move_tasks":
        return _move_tasks_tool(arguments)

    if name == "branzy_list_projects":
        ok, data, _status = _upstream("GET", "/api/load_project_list_minified")
        return _tool_response(ok, data)

    if name == "branzy_filter_tasks":
        filter_name = str(arguments.get("filter") or "").strip().lower()
        if filter_name not in ("overdue", "due_soon"):
            return _tool_response(
                False,
                {"error": "invalid_filter", "message": "filter must be overdue or due_soon"},
            )

        try:
            limit = min(max(int(arguments.get("limit") or 100), 1), 100)
        except (TypeError, ValueError):
            return _tool_response(False, {"error": "invalid_limit"})

        days = 3
        if filter_name == "due_soon":
            try:
                days = int(arguments.get("days") or 3)
            except (TypeError, ValueError):
                return _tool_response(False, {"error": "invalid_days"})
            if days < 1 or days > 30:
                return _tool_response(
                    False,
                    {"error": "invalid_days", "message": "days must be between 1 and 30"},
                )

        if arguments.get("project") is not None or arguments.get("project_id") is not None:
            project_id, error = _project_id_for_read(arguments)
            if error:
                return error
            project_items = [{"id": project_id}]
        else:
            ok, data, _status = _upstream("GET", "/api/load_project_list_minified")
            if not ok:
                return _tool_response(False, data)
            raw_projects = data if isinstance(data, list) else data.get("projects", []) if isinstance(data, dict) else []
            project_items = [
                {"id": int(item["id"]), "name": item.get("name") or ""}
                for item in raw_projects
                if isinstance(item, dict) and item.get("id") is not None
            ]

        tasks = []
        for project in project_items:
            project_id = int(project["id"])
            params = {"filter": filter_name, "limit": limit}
            if filter_name == "due_soon":
                params["days"] = days
            ok, data, _status = _upstream("GET", f"/api/filter_tasks/{project_id}", params=params)
            if not ok:
                return _tool_response(
                    False,
                    {"error": "filter_tasks_failed", "project_id": project_id, "details": data},
                )

            project_name = project.get("name") or ""
            raw_tasks = data.get("tasks", []) if isinstance(data, dict) else []
            for task in raw_tasks:
                if not isinstance(task, dict):
                    continue
                item = dict(task)
                item.setdefault("projectId", project_id)
                if project_name:
                    item["projectName"] = project_name
                tasks.append(item)

        tasks.sort(
            key=lambda item: (
                str(item.get("dateTo") or "9999-12-31"),
                int(item.get("id") or 0),
            )
        )
        return _tool_response(
            True,
            {
                "filter": filter_name,
                "days": days if filter_name == "due_soon" else None,
                "projects": [
                    {"id": item["id"], "name": item.get("name") or ""}
                    for item in project_items
                ],
                "tasks": tasks[:limit],
            },
        )

    if name == "branzy_search_messages":
        query = str(arguments.get("query") or "").strip()
        sort = str(arguments.get("sort") or "relevance").strip().lower()
        if sort not in ("relevance", "recent"):
            return _tool_response(False, {"error": "invalid_sort", "sorts": ["relevance", "recent"]})
        if sort == "relevance" and len(query) < 2:
            return _tool_response(
                False,
                {"error": "query_too_short", "message": "query must contain at least 2 characters"},
            )
        if len(query) > 500:
            return _tool_response(False, {"error": "query_too_long"})

        mode = str(arguments.get("mode") or "hybrid").strip().lower()
        if mode not in ("hybrid", "lexical", "semantic"):
            return _tool_response(False, {"error": "invalid_mode", "modes": ["hybrid", "lexical", "semantic"]})

        payload = {"q": query, "mode": mode, "sort": sort}
        for key in (
            "project_id",
            "project_ids",
            "chat_ids",
            "with_user",
            "with_user_id",
            "author",
            "author_user_ids",
            "kinds",
            "chat_kinds",
            "channel_types",
            "since",
            "until",
            "limit",
        ):
            if key in arguments and arguments.get(key) is not None:
                payload[key] = arguments.get(key)

        if payload.get("project_id") is not None and payload.get("project_ids") is not None:
            return _tool_response(
                False,
                {"error": "project_filter_conflict", "message": "Specify either project_id or project_ids, not both."},
            )
        if payload.get("author") == "me" and payload.get("author_user_ids") is not None:
            return _tool_response(
                False,
                {"error": "author_filter_conflict", "message": "Specify either author=me or author_user_ids, not both."},
            )
        if payload.get("with_user") is not None and payload.get("with_user_id") is not None:
            return _tool_response(
                False,
                {"error": "person_filter_conflict", "message": "Specify either with_user or with_user_id, not both."},
            )

        ok, data, _status = _upstream("POST", "/api/search_messages", payload=payload)
        return _tool_response(ok, data)



    if name == "branzy_search_entities":
        query = str(arguments.get("query") or "").strip()
        search_type = str(arguments.get("type") or "tasks").strip().lower()
        allowed_types = {"tasks", "similar_tasks", "people", "groups"}
        if len(query) < 2:
            return _tool_response(False, {"error": "query_too_short", "message": "query must contain at least 2 characters"})
        if search_type not in allowed_types:
            return _tool_response(False, {"error": "invalid_search_type", "types": sorted(allowed_types)})

        try:
            limit = min(max(int(arguments.get("limit") or 20), 1), 20)
        except (TypeError, ValueError):
            return _tool_response(False, {"error": "invalid_limit"})
        params = {"q": query, "type": search_type, "limit": limit}
        if arguments.get("project") is not None or arguments.get("project_id") is not None:
            project_id, error = _project_id_for_read(arguments)
            if error:
                return error
            params["project_id"] = project_id
        ok, data, _status = _upstream("GET", "/api/search_entities", params=params)
        return _tool_response(ok, data)

    if name == "branzy_get_project_schedule":
        project_id, error = _project_id_for_read(arguments)
        if error:
            return error
        try:
            limit = min(max(int(arguments.get("limit") or 200), 1), 500)
        except (TypeError, ValueError):
            return _tool_response(False, {"error": "invalid_limit"})
        bounds = {}
        for key in ("from", "to"):
            if arguments.get(key) not in (None, ""):
                try:
                    datetime.strptime(str(arguments[key]), "%Y-%m-%d")
                except (TypeError, ValueError):
                    return _tool_response(False, {"error": f"invalid_{key}", "message": f"{key} must be in YYYY-MM-DD format."})
                bounds[key] = str(arguments[key])
        if "from" in bounds and "to" in bounds and bounds["from"] > bounds["to"]:
            return _tool_response(False, {"error": "invalid_range", "message": "from must not be after to."})

        ok, data, _status = _upstream("GET", f"/api/load_task_schedule/{project_id}", params={"all": "1"})
        if not ok:
            return _tool_response(False, data)
        raw_tasks = data.get("tasks", []) if isinstance(data, dict) else []
        tasks = []
        for task in raw_tasks:
            if not isinstance(task, dict):
                continue
            start = (task.get("dateFrom") or None)
            end = (task.get("dateTo") or None)
            if arguments.get("undated") is True and (start or end):
                continue
            if (("from" in bounds) or ("to" in bounds)) and not (start or end):
                continue
            # Задача без окончания считается открытой: тянется от начала.
            if "from" in bounds and end and str(end)[:10] < bounds["from"]:
                continue
            if "to" in bounds and start and str(start)[:10] > bounds["to"]:
                continue
            if "to" in bounds and not start and end and str(end)[:10] > bounds["to"]:
                continue
            tasks.append(
                {
                    "id": task.get("id"),
                    "name": task.get("name"),
                    "status": task.get("columnName"),
                    "priority": task.get("priority"),
                    "created_at": task.get("createdAt"),
                    "start_date": str(start)[:10] if start else None,
                    "due_date": str(end)[:10] if end else None,
                    "labels": [item.get("name") for item in (task.get("labels") or []) if isinstance(item, dict)],
                    "assignees": [
                        item.get("username")
                        for item in (task.get("subscribers") or [])
                        if isinstance(item, dict) and item.get("active")
                    ],
                }
            )
        tasks.sort(key=lambda item: (item["start_date"] or item["due_date"] or "9999-12-31", item["id"] or 0))
        return _tool_response(
            True,
            {
                "projectId": project_id,
                "total": len(tasks),
                "truncated": len(tasks) > limit,
                "tasks": tasks[:limit],
            },
        )

    if name == "branzy_get_project_context":
        project_id, error = _project_id_for_read(arguments)
        if error:
            return error
        endpoints = {
            "meta": f"/api/load_project_meta/{project_id}",
            "profile": f"/api/load_project_profile/{project_id}",
            "columns": f"/api/load_columns/{project_id}",
            "users": f"/api/load_project_users/{project_id}",
            "labels": f"/api/get_labels_list/{project_id}",
        }
        context = {"projectId": project_id}
        for key, path in endpoints.items():
            ok, data, _status = _upstream("GET", path)
            if not ok:
                return _tool_response(False, {"error": f"project_context_{key}_failed", "details": data})
            context[key] = data
        phases, error = _load_phases(project_id)
        if not error:
            context["phases"] = phases
        return _tool_response(True, context)

    if name == "branzy_get_task":
        try:
            task_id = int(arguments["task_id"])
        except (KeyError, TypeError, ValueError):
            return _tool_response(False, {"error": "task_id_required"})
        ok, data, _status = _upstream("GET", f"/api/load_task/{task_id}")
        if ok and isinstance(data, dict):
            try:
                holder = data.get("taskData") if isinstance(data.get("taskData"), dict) else data
                desc = holder.get("description")
                if isinstance(desc, dict) and desc.get("content"):
                    desc["markdown"] = html_to_markdown(str(desc["content"]))
            except Exception:
                pass
            try:
                holder = data.get("taskData") if isinstance(data.get("taskData"), dict) else data
                cf_project_id = holder.get("projectId") or data.get("projectId")
                if cf_project_id:
                    cf_ok, cf_data, _cf_status = _upstream("GET", f"/api/task_custom_fields/{int(cf_project_id)}/{task_id}")
                    if cf_ok and isinstance(cf_data, dict):
                        values = cf_data.get("values") or {}
                        data["custom_fields"] = [
                            {**_custom_field_view(f), "value": values.get(str(f.get("id")))}
                            for f in (cf_data.get("fields") or [])
                        ]
            except Exception:
                pass
            try:
                l_ok, l_data, _l_status = _upstream("GET", f"/api/load_linked_tasks/{task_id}")
                if l_ok and isinstance(l_data, dict):
                    data["linked_tasks"] = [
                        {
                            "id": item.get("id"),
                            "name": item.get("name"),
                            "role": item.get("role"),
                            "status": item.get("columnName"),
                            "due_date": item.get("dateTo"),
                        }
                        for item in (l_data.get("tasks") or [])
                    ]
            except Exception:
                pass
        return _tool_response(ok, data)

    if name == "branzy_manage_task_links":
        action = str(arguments.get("action") or "").strip().lower()
        if action not in ("list", "add", "remove"):
            return _tool_response(False, {"error": "invalid_action", "message": "action must be list, add or remove"})
        context, error = _load_task_context({"task_id": arguments.get("task_id")})
        if error:
            return error
        task_id, project_id = context["task_id"], context["project_id"]

        def current_links() -> tuple[bool, Any]:
            ok_, data_, _s = _upstream("GET", f"/api/load_linked_tasks/{task_id}")
            return ok_, data_

        if action == "list":
            ok, data = current_links()
            return _tool_response(ok, data)

        raw_ids = arguments.get("subtask_ids")
        if raw_ids is None and arguments.get("subtask_id") is not None:
            raw_ids = [arguments["subtask_id"]]
        try:
            subtask_ids = list(dict.fromkeys(int(x) for x in (raw_ids or [])))
        except (TypeError, ValueError):
            return _tool_response(False, {"error": "invalid_subtask_ids", "message": "subtask_ids must be a list of integers"})
        subtask_ids = [x for x in subtask_ids if x != task_id]
        if not subtask_ids:
            return _tool_response(False, {"error": "subtask_ids_required", "message": "subtask_ids (or subtask_id) is required"})

        if action == "add":
            ok, data, _status = _upstream(
                "POST",
                "/api/add_link_between_tasks",
                {"projectId": project_id, "masterTaskId": task_id, "slaveTaskIds": subtask_ids},
            )
            if not ok:
                if _status == 409:
                    return _tool_response(False, {
                        "error": "no_links_added",
                        "message": "Nothing was linked: each subtask must be in a project you belong to, have no parent yet, and not be an ancestor of this task.",
                    })
                return _tool_response(False, data)
            _l_ok, linked = current_links()
            return _tool_response(True, {"status": "ok", "task_id": task_id, "requested": subtask_ids, "linked_tasks": linked.get("tasks") if _l_ok and isinstance(linked, dict) else None})

        # remove: убираем только реальные подзадачи этой задачи
        l_ok, linked = current_links()
        if not l_ok:
            return _tool_response(False, linked)
        children = {int(t["id"]) for t in (linked.get("tasks") or []) if t.get("role") == "child"}
        removed, skipped = [], []
        for sid in subtask_ids:
            if sid not in children:
                skipped.append(sid)
                continue
            r_ok, r_data, _s = _upstream(
                "POST",
                "/api/remove_link_between_tasks",
                {"firstTaskId": task_id, "secondTaskId": sid},
            )
            if r_ok:
                removed.append(sid)
            else:
                skipped.append(sid)
        if not removed:
            return _tool_response(False, {"error": "no_links_removed", "message": "None of subtask_ids is a subtask of this task", "skipped": skipped})
        return _tool_response(True, {"status": "ok", "task_id": task_id, "removed": removed, "skipped": skipped})

    if name == "branzy_manage_task_files":
        return _manage_task_files_tool(arguments)

    if name == "branzy_manage_task_documents":
        action = str(arguments.get("action") or "").strip().lower()
        if action not in ("list", "get", "create", "update", "delete"):
            return _tool_response(False, {"error": "invalid_action", "message": "action must be list, get, create, update or delete"})
        context, error = _load_task_context({"task_id": arguments.get("task_id")})
        if error:
            return error
        task_id, project_id = context["task_id"], context["project_id"]

        def document_id_arg() -> tuple[int | None, dict | None]:
            try:
                value = int(arguments["document_id"])
            except (KeyError, TypeError, ValueError):
                return None, _tool_response(False, {"error": "document_id_required"})
            return (value, None) if value > 0 else (None, _tool_response(False, {"error": "document_id_invalid"}))

        def load_document(document_id: int) -> tuple[bool, Any]:
            ok_, data_, _s = _upstream(
                "GET", f"/api/load_task_description/{task_id}", params={"documentId": document_id}
            )
            if not ok_ or not isinstance(data_, dict) or not isinstance(data_.get("descriptionObj"), dict):
                return False, data_
            doc_ = dict(data_["descriptionObj"])
            doc_["markdown"] = html_to_markdown(str(doc_.get("content") or ""))
            return True, doc_

        if action == "list":
            ok, data, _status = _upstream("GET", f"/api/load_task_documents/{task_id}")
            if not ok:
                return _tool_response(False, data)
            return _tool_response(True, {"task_id": task_id, "documents": (data or {}).get("documents", [])})

        if action == "get":
            document_id, error = document_id_arg()
            if error:
                return error
            ok, doc = load_document(document_id)
            return _tool_response(ok, doc)

        def write_content(document_id: int) -> tuple[bool, Any]:
            previous, _missing = _load_description(task_id, document_id)
            payload = _description_payload(
                project_id, task_id, arguments.get("markdown"), (previous or {}).get("contentJson")
            )
            payload["documentId"] = document_id
            ok_, data_, _s = _upstream("POST", "/api/update_task_description", payload)
            return ok_, data_

        if action == "create":
            title = str(arguments.get("title") or "").strip()
            if not title:
                return _tool_response(False, {"error": "title_required", "message": "title is required to create a document"})
            ok, data, _status = _upstream(
                "POST", "/api/create_task_document", {"projectId": project_id, "taskId": task_id, "title": title}
            )
            if not ok:
                return _tool_response(False, data)
            document = (data or {}).get("document") or {}
            if arguments.get("markdown") is not None and str(arguments.get("markdown")).strip():
                ok, written = write_content(int(document["id"]))
                if not ok:
                    return _tool_response(False, {"error": "document_created_but_content_failed", "document": document, "details": written})
            return _tool_response(True, {"status": "created", "task_id": task_id, "document": {"id": document.get("id"), "title": document.get("title")}})

        document_id, error = document_id_arg()
        if error:
            return error

        if action == "delete":
            ok, data, _status = _upstream(
                "POST", "/api/delete_task_document", {"projectId": project_id, "taskId": task_id, "documentId": document_id}
            )
            return _tool_response(ok, data if not ok else {"status": "deleted", "task_id": task_id, "document_id": document_id})

        # update
        new_title = arguments.get("title")
        has_title = new_title is not None and str(new_title).strip() != ""
        has_markdown = arguments.get("markdown") is not None
        if not has_title and not has_markdown:
            return _tool_response(False, {"error": "nothing_to_update", "message": "pass title and/or markdown"})
        if has_title:
            ok, data, _status = _upstream(
                "POST",
                "/api/rename_task_document",
                {"projectId": project_id, "taskId": task_id, "documentId": document_id, "title": str(new_title).strip()},
            )
            if not ok:
                return _tool_response(False, data)
        if has_markdown:
            ok, written = write_content(document_id)
            if not ok:
                return _tool_response(False, written)
        return _tool_response(True, {"status": "updated", "task_id": task_id, "document_id": document_id})

    if name == "branzy_manage_custom_fields":
        action = str(arguments.get("action") or "").strip().lower()
        if action not in ("list", "create", "update", "delete", "reorder"):
            return _tool_response(False, {"error": "invalid_action", "message": "action must be list, create, update, delete or reorder"})
        project_id, error = _resolve_project(arguments)
        if error:
            return error
        fields, error = _load_custom_fields(project_id)
        if error:
            return error
        if action == "list":
            return _tool_response(True, {"project_id": project_id, "fields": [_custom_field_view(f) for f in fields]})

        if action == "create":
            field_type = str(arguments.get("type") or "").strip().lower()
            if field_type not in ("text", "number", "date", "select", "person"):
                return _tool_response(False, {"error": "invalid_type", "message": "type must be text, number, date, select or person"})
            payload = {"projectId": project_id, "name": str(arguments.get("name") or ""), "type": field_type}
            if field_type == "select":
                items = [_option_item(o, {}) for o in (arguments.get("options") or [])]
                if any(i is None for i in items):
                    return _tool_response(False, {"error": "invalid_options"})
                payload["options"] = items
                payload["multiple"] = bool(arguments.get("multiple"))
            if field_type == "number":
                payload["decimals"] = arguments.get("decimals")
                payload["unit"] = str(arguments.get("unit") or "")
            ok, data, _status = _upstream("POST", "/api/custom_fields/create", payload)
            if ok and isinstance(data, dict) and isinstance(data.get("field"), dict):
                data = {"status": "created", "field": _custom_field_view(data["field"])}
            return _tool_response(ok, data)

        if action == "reorder":
            refs = arguments.get("field_order")
            if not isinstance(refs, list) or not refs:
                return _tool_response(False, {"error": "field_order_required", "message": "Pass field_order: a list of field IDs or names."})
            ids = []
            for ref in refs:
                found = _match_custom_field(fields, ref)
                if not found:
                    return _field_not_found(fields, ref)
                if found["id"] not in ids:
                    ids.append(found["id"])
            # Поля, не названные в списке, остаются после названных в прежнем порядке.
            ids += [f["id"] for f in fields if f["id"] not in ids]
            ok, data, _status = _upstream("POST", "/api/custom_fields/reorder", {"projectId": project_id, "fieldIds": ids})
            return _tool_response(ok, data if not ok else {"status": "reordered", "field_ids": ids})

        field = _match_custom_field(fields, arguments.get("field"))
        if not field:
            return _field_not_found(fields, arguments.get("field"))
        if action == "delete":
            ok, data, _status = _upstream("POST", "/api/custom_fields/delete", {"projectId": project_id, "fieldId": field["id"]})
            return _tool_response(ok, data if not ok else {"status": "deleted", "field": {"id": field["id"], "name": field.get("name")}})

        # update
        payload = {"projectId": project_id, "fieldId": field["id"]}
        if "name" in arguments:
            payload["name"] = str(arguments.get("name") or "")
        is_list = field["type"] in ("select", "multiselect")
        if is_list:
            if "multiple" in arguments:
                payload["multiple"] = bool(arguments["multiple"])
            if any(k in arguments for k in ("options", "add_options", "remove_options")):
                existing = {_normalized_name(o.get("name")): o for o in field.get("options", []) if not o.get("deleted")}
                if "options" in arguments:
                    raw_items = arguments.get("options") or []
                else:
                    raw_items = list(existing.values())
                    raw_items = [{"name": o["name"]} for o in raw_items]
                if not isinstance(raw_items, list):
                    return _tool_response(False, {"error": "options_must_be_array"})
                items = [_option_item(o, existing) for o in raw_items]
                extra = [_option_item(o, existing) for o in (arguments.get("add_options") or [])]
                if any(i is None for i in items + extra):
                    return _tool_response(False, {"error": "invalid_options"})
                removed = {_normalized_name(n) for n in (arguments.get("remove_options") or [])}
                merged = []
                for item in items + extra:
                    if _normalized_name(item["name"]) in removed:
                        continue
                    if any(_normalized_name(m["name"]) == _normalized_name(item["name"]) for m in merged):
                        continue
                    merged.append(item)
                payload["options"] = merged
        elif field["type"] == "number":
            if "decimals" in arguments:
                payload["decimals"] = arguments.get("decimals")
            if "unit" in arguments:
                payload["unit"] = str(arguments.get("unit") or "")
            if "decimals" in payload and "unit" not in payload:
                payload["unit"] = field.get("unit") or ""
            if "unit" in payload and "decimals" not in payload:
                payload["decimals"] = field.get("decimals")
        if len(payload) <= 2:
            return _tool_response(False, {"error": "no_updates", "message": "Nothing to change: pass name, options, multiple, decimals or unit."})
        ok, data, _status = _upstream("POST", "/api/custom_fields/update", payload)
        if ok and isinstance(data, dict) and isinstance(data.get("field"), dict):
            data = {"status": "updated", "field": _custom_field_view(data["field"])}
        return _tool_response(ok, data)

    if name == "branzy_manage_labels":
        action = str(arguments.get("action") or "").strip().lower()
        if action not in ("list", "create", "rename", "delete"):
            return _tool_response(False, {"error": "invalid_action", "message": "action must be list, create, rename or delete"})
        project_id, error = _resolve_project(arguments)
        if error:
            return error
        if action == "create":
            label_name = str(arguments.get("name") or "").strip()
            if not label_name:
                return _tool_response(False, {"error": "name_required"})
            ok, data, _status = _upstream(
                "POST",
                "/api/add_label",
                {"projectId": project_id, "labelName": label_name[:255], "labelColor": str(arguments.get("color") or "#808080")},
            )
            return _tool_response(ok, data)
        labels, error = _load_labels(project_id)
        if error:
            return error
        if action == "list":
            return _tool_response(True, {"project_id": project_id, "labels": labels})
        label = _match_label(labels, arguments.get("label"))
        if not label:
            return _tool_response(
                False,
                {
                    "error": "label_not_found",
                    "message": "Specify label as ID or exact name.",
                    "available": [{"id": l.get("id"), "name": l.get("name")} for l in labels],
                },
            )
        if action == "delete":
            ok, data, _status = _upstream(
                "POST", "/api/remove_label", {"projectId": project_id, "labelId": label["id"]}
            )
            return _tool_response(ok, data if not ok else {"status": "deleted", "label": {"id": label["id"], "name": label.get("name")}})
        # rename
        new_name = str(arguments.get("name") or "").strip() or str(label.get("name") or "")
        payload = {
            "projectId": project_id,
            "labelId": label["id"],
            "labelName": new_name[:255],
            "labelColor": str(arguments.get("color") or label.get("color") or "#808080"),
        }
        if "visible" in arguments:
            payload["visible"] = bool(arguments["visible"])
        ok, data, _status = _upstream("POST", "/api/update_label", payload)
        return _tool_response(ok, data)

    if name == "branzy_update_task":
        task_context, error = _load_task_context(arguments)
        if error:
            return error
        task_id = task_context["task_id"]
        project_id = task_context["project_id"]
        task_data = task_context["task"]

        update_keys = {
            "priority",
            "status",
            "due_date",
            "start_date",
            "description",
            "member_ids",
            "add_member_ids",
            "remove_member_ids",
            "labels",
            "add_labels",
            "remove_labels",
            "custom_fields",
            "phase",
        }
        if not any(key in arguments for key in update_keys):
            return _tool_response(
                False,
                {"error": "no_updates", "message": "No fields to update were specified."},
            )

        if "due_date" in arguments and arguments.get("due_date") is not None:
            try:
                datetime.strptime(str(arguments.get("due_date")), "%Y-%m-%d")
            except (TypeError, ValueError):
                return _tool_response(
                    False,
                    {"error": "invalid_due_date", "message": "Due date must be in YYYY-MM-DD format or null."},
                )

        for key, label in (("start_date", "Start date"), ("due_date", "Due date")):
            if arguments.get(key) not in (None, ""):
                try:
                    datetime.strptime(str(arguments.get(key)), "%Y-%m-%d")
                except (TypeError, ValueError):
                    return _tool_response(
                        False,
                        {"error": f"invalid_{key}", "message": f"{label} must be in YYYY-MM-DD format or null."},
                    )

        current_start = (task_data.get("dateFrom") or None) if isinstance(task_data, dict) else None
        current_end = (task_data.get("dateTo") or None) if isinstance(task_data, dict) else None
        new_start = (arguments.get("start_date") or None) if "start_date" in arguments else current_start
        new_end = (arguments.get("due_date") or None) if "due_date" in arguments else current_end
        if new_start and new_end and str(new_start)[:10] > str(new_end)[:10]:
            return _tool_response(
                False,
                {
                    "error": "invalid_period",
                    "message": "Start date must not be after due date.",
                    "start_date": str(new_start)[:10],
                    "due_date": str(new_end)[:10],
                },
            )

        if "member_ids" in arguments and (
            "add_member_ids" in arguments or "remove_member_ids" in arguments
        ):
            return _tool_response(
                False,
                {
                    "error": "member_update_modes_conflict",
                    "message": "Use either member_ids or add_member_ids/remove_member_ids.",
                },
            )

        def parse_id_list(key: str) -> tuple[list[int] | None, dict | None]:
            if key not in arguments:
                return [], None
            raw_values = arguments.get(key)
            if not isinstance(raw_values, list):
                return None, _tool_response(False, {"error": f"{key}_must_be_array"})
            result = []
            for raw_value in raw_values:
                try:
                    value = int(raw_value)
                except (TypeError, ValueError):
                    return None, _tool_response(False, {"error": f"{key}_must_contain_numbers"})
                if value <= 0:
                    return None, _tool_response(False, {"error": f"{key}_contains_invalid_id"})
                if value not in result:
                    result.append(value)
            return result, None

        add_member_ids, error = parse_id_list("add_member_ids")
        if error:
            return error
        remove_member_ids, error = parse_id_list("remove_member_ids")
        if error:
            return error

        current_member_ids = set()
        for subscriber in task_data.get("subscribers", []) if isinstance(task_data, dict) else []:
            if not isinstance(subscriber, dict) or subscriber.get("userId") is None:
                continue
            try:
                current_member_ids.add(int(subscriber["userId"]))
            except (TypeError, ValueError):
                continue

        if "member_ids" in arguments:
            desired_member_ids, error = parse_id_list("member_ids")
            if error:
                return error
            desired_member_set = set(desired_member_ids)
            add_member_ids = sorted(desired_member_set - current_member_ids)
            remove_member_ids = sorted(current_member_ids - desired_member_set)

        # Resolve the human status before any mutating request, so an
        # ambiguous column cannot leave a partially updated task.
        status_column = None
        if "status" in arguments:
            status_column, error = _resolve_task_status(project_id, arguments.get("status"))
            if error:
                return error

        phase_id = None
        if arguments.get("phase") is not None:
            phase, error = _resolve_phase(project_id, arguments["phase"])
            if error:
                return error
            phase_id = phase["id"]

        updated = {}

        def call_update(label: str, path: str, payload: dict) -> tuple[bool, Any]:
            ok, data, _status = _upstream("POST", path, payload)
            if ok:
                updated[label] = data
            return ok, data

        custom_field_updates = []
        if "custom_fields" in arguments:
            project_custom_fields, error = _load_custom_fields(project_id)
            if error:
                return error
            custom_field_updates, error = _resolve_custom_field_values(project_custom_fields, arguments.get("custom_fields"))
            if error:
                return error

        if "priority" in arguments:
            ok, data = call_update(
                "priority",
                "/api/update_task_priority",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "priority": {"value": arguments.get("priority")},
                },
            )
            if not ok:
                return _tool_response(False, {"error": "priority_update_failed", "details": data, "updated": updated})

        if "status" in arguments:
            ok, data = call_update(
                "status",
                "/api/update_task_column",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "targetColumnId": status_column["id"],
                    "currentColumnId": task_data.get("columnId"),
                    "targetColumnName": status_column["name"],
                    "destinationPosition": 0,
                },
            )
            if not ok:
                return _tool_response(False, {"error": "status_update_failed", "details": data, "updated": updated})

        if "phase" in arguments:
            ok, data = call_update(
                "phase",
                "/api/set_task_phase",
                {"projectId": project_id, "taskIds": [task_id], "phaseId": phase_id},
            )
            if not ok:
                return _tool_response(False, {"error": "phase_update_failed", "details": data, "updated": updated})

        if "start_date" in arguments:
            # Период (начало и окончание) меняется одним запросом с проверкой текущих значений.
            ok, data = call_update(
                "period",
                "/api/update_track_period",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "startDate": str(new_start)[:10] if new_start else None,
                    "endDate": str(new_end)[:10] if new_end else None,
                    "expectedStartDate": str(current_start)[:10] if current_start else None,
                    "expectedEndDate": str(current_end)[:10] if current_end else None,
                },
            )
            if not ok:
                return _tool_response(False, {"error": "period_update_failed", "details": data, "updated": updated})
        elif "due_date" in arguments:
            ok, data = call_update(
                "due_date",
                "/api/update_task_date_to",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "dateTo": arguments.get("due_date"),
                },
            )
            if not ok:
                return _tool_response(False, {"error": "due_date_update_failed", "details": data, "updated": updated})

        if "description" in arguments:
            previous, _missing = _load_description(task_id)
            ok, data = call_update(
                "description",
                "/api/update_task_description",
                _description_payload(
                    project_id, task_id, arguments.get("description"), (previous or {}).get("contentJson")
                ),
            )
            if not ok:
                return _tool_response(False, {"error": "description_update_failed", "details": data, "updated": updated})

        if any(k in arguments for k in ("labels", "add_labels", "remove_labels")):
            project_labels, error = _load_labels(project_id)
            if error:
                return error
            current_ids = [
                int(l["id"]) for l in (task_data.get("labels") or []) if isinstance(l, dict) and l.get("id") is not None
            ]
            if "labels" in arguments:
                target, error = _resolve_label_refs(project_labels, arguments.get("labels"))
                if error:
                    return error
            else:
                target = list(current_ids)
            add_ids, error = _resolve_label_refs(project_labels, arguments.get("add_labels") or [])
            if error:
                return error
            remove_ids, error = _resolve_label_refs(project_labels, arguments.get("remove_labels") or [])
            if error:
                return error
            target = [i for i in dict.fromkeys(target + add_ids) if i not in remove_ids]
            ok, data = call_update(
                "labels",
                "/api/update_task_labels",
                {"projectId": project_id, "taskId": task_id, "labelIds": target},
            )
            if not ok:
                return _tool_response(False, {"error": "labels_update_failed", "details": data, "updated": updated})

        for field, value in custom_field_updates:
            ok, data = call_update(
                f"custom_field_{field['id']}",
                "/api/set_task_custom_field_value",
                {"projectId": project_id, "taskId": task_id, "fieldId": field["id"], "value": value},
            )
            if not ok:
                return _tool_response(False, {"error": "custom_field_update_failed", "field": field.get("name"), "details": data, "updated": updated})

        column_id = task_data.get("columnId")
        for member_id in add_member_ids:
            ok, data = call_update(
                f"add_member_{member_id}",
                "/api/add_subscriber",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "userId": member_id,
                    "columnId": column_id,
                },
            )
            if not ok:
                return _tool_response(False, {"error": "member_add_failed", "user_id": member_id, "details": data, "updated": updated})

        for member_id in remove_member_ids:
            ok, data = call_update(
                f"remove_member_{member_id}",
                "/api/remove_subscriber",
                {
                    "projectId": project_id,
                    "taskId": task_id,
                    "userId": member_id,
                    "columnId": column_id,
                },
            )
            if not ok:
                return _tool_response(False, {"error": "member_remove_failed", "user_id": member_id, "details": data, "updated": updated})

        if add_member_ids or remove_member_ids or "member_ids" in arguments:
            updated["members"] = {"added": add_member_ids, "removed": remove_member_ids}

        return _tool_response(
            True,
            {
                "status": "ok",
                "task_id": task_id,
                "project_id": project_id,
                "updated": updated,
            },
        )

    if name == "branzy_create_task":
        project_id, error = _resolve_project(arguments)
        if error:
            return error
        ok, data = _create_one_task(project_id, arguments)
        return _tool_response(ok, data)

    if name == "branzy_create_tasks":
        project_id, error = _resolve_project(arguments)
        if error:
            return error
        items = arguments.get("tasks")
        if not isinstance(items, list) or not items:
            return _tool_response(False, {"error": "tasks_required", "message": "tasks must be a non-empty array"})
        if len(items) > MAX_BATCH_TASKS:
            return _tool_response(
                False,
                {"error": "too_many_tasks", "message": f"At most {MAX_BATCH_TASKS} tasks per call; split into several calls."},
            )
        if any(not isinstance(item, dict) for item in items):
            return _tool_response(False, {"error": "invalid_tasks", "message": "each task must be an object"})
        project_labels = None
        if any(item.get("labels") for item in items):
            project_labels, error = _load_labels(project_id)
            if error:
                return error
        # Сначала проверяем ярлыки всех задач: опечатка в 40-й не должна оставить 39 созданных.
        for index, item in enumerate(items):
            if item.get("labels"):
                _ids, label_error = _resolve_label_refs(project_labels, item.get("labels"))
                if label_error:
                    detail = json.loads(label_error["content"][0]["text"])
                    detail["index"] = index
                    return _tool_response(False, {**detail, "created": 0, "message": "Nothing was created."})
        refs = [item.get("phase", arguments.get("phase")) for item in items]
        if any(ref is not None for ref in refs):
            project_phases, error = _load_phases(project_id)
            if error:
                return error
            for index, ref in enumerate(refs):
                if ref is None:
                    continue
                _phase, phase_error = _match_phase(project_phases, ref)
                if phase_error:
                    return _tool_response(False, {**_error_body(phase_error), "index": index, "created": 0, "message": "Nothing was created."})
        results = []
        created_count = 0
        for index, item in enumerate(items):
            # Общие значения (priority, даты, assignee_id, labels...) можно задать на верхнем уровне
            # как умолчания; поля задачи их перекрывают.
            merged = {k: v for k, v in arguments.items() if k in ("priority", "assignee_id", "labels", "start_date", "due_date", "date_to", "parent_task_id", "phase")}
            merged.update(item)
            try:
                ok, data = _create_one_task(project_id, merged, project_labels)
            except Exception as exc:  # одна упавшая задача не должна терять отчёт по остальным
                ok, data = False, {"error": "unexpected", "message": type(exc).__name__}
            entry = {"index": index, "title": item.get("title"), "ok": ok}
            if ok and isinstance(data, dict):
                created = ((data.get("taskData") or {}).get("taskObj") or {})
                entry["task_id"] = created.get("id") or created.get("taskId") or data.get("task_id")
                if data.get("labels_error"):
                    entry["labels_error"] = data["labels_error"]
                created_count += 1
            elif not ok:
                entry["error"] = data
            results.append(entry)
        failed = len(items) - created_count
        return _tool_response(
            failed == 0,
            {"project_id": project_id, "requested": len(items), "created": created_count, "failed": failed, "results": results},
        )

    if name == "branzy_delete_task":
        raw_ids = arguments.get("task_ids")
        if raw_ids is None and arguments.get("task_id") is not None:
            raw_ids = [arguments["task_id"]]
        if not isinstance(raw_ids, list) or not raw_ids:
            return _tool_response(False, {"error": "task_id_required", "message": "task_id or task_ids is required"})
        if len(raw_ids) > MAX_BATCH_TASKS:
            return _tool_response(False, {"error": "too_many_tasks", "message": f"At most {MAX_BATCH_TASKS} tasks per call."})
        try:
            task_ids = list(dict.fromkeys(int(x) for x in raw_ids))
        except (TypeError, ValueError):
            return _tool_response(False, {"error": "invalid_task_id", "message": "task ids must be integers"})
        results = []
        for task_id in task_ids:
            context, error = _load_task_context({"task_id": task_id})
            if error:
                results.append({"task_id": task_id, "ok": False, "error": json.loads(error["content"][0]["text"])})
                continue
            ok, data, _status = _upstream(
                "POST", "/api/delete_task", {"projectId": context["project_id"], "taskId": task_id}
            )
            entry = {"task_id": task_id, "ok": ok, "project_id": context["project_id"]}
            if ok:
                entry["title"] = (context["task"] or {}).get("name") or (context["task"] or {}).get("title")
            else:
                entry["error"] = data
            results.append(entry)
        deleted = sum(1 for r in results if r["ok"])
        return _tool_response(
            deleted == len(results),
            {"requested": len(task_ids), "deleted": deleted, "failed": len(results) - deleted, "results": results},
        )

    if name == "branzy_create_project":
        project_name = str(arguments.get("name") or "").strip()
        if not project_name:
            return _tool_response(False, {"error": "name_required", "message": "name is required"})
        payload = {"name": project_name[:255]}
        if arguments.get("description") is not None:
            payload["business_context"] = str(arguments["description"])
        if arguments.get("columns") is not None:
            if not isinstance(arguments["columns"], list):
                return _tool_response(False, {"error": "invalid_columns", "message": "columns must be a list of strings"})
            payload["columns"] = arguments["columns"]
        ok, data, _status = _upstream("POST", "/api/add_project", payload)
        return _tool_response(ok, data)

    if name == "branzy_create_chat":
        title = str(arguments.get("title") or "").strip()
        if not title:
            return _tool_response(False, {"error": "title_required", "message": "title is required"})
        participant_ids = arguments.get("participant_ids") or []
        if not isinstance(participant_ids, list):
            return _tool_response(False, {"error": "invalid_participant_ids"})
        ok, data, _status = _upstream(
            "POST",
            "/api/create_group",
            {"title": title[:255], "participantIds": participant_ids},
        )
        return _tool_response(ok, data)

    if name == "branzy_send_message":
        try:
            chat_id = int(arguments["chat_id"])
        except (KeyError, TypeError, ValueError):
            return _tool_response(False, {"error": "chat_id_required", "message": "chat_id must be an integer"})
        text = str(arguments.get("text") or "").strip()
        if not text:
            return _tool_response(False, {"error": "text_required", "message": "text must not be empty"})
        payload = {"chatId": chat_id, "message": _text_to_chat_html(text)}
        client_message_id = str(arguments.get("client_message_id") or "").strip()[:120]
        if client_message_id:
            payload["clientId"] = client_message_id
        ok, data, _status = _upstream("POST", "/api/add_message", payload)
        return _tool_response(ok, data)

    return _tool_response(False, {"error": "unknown_tool", "message": f"Unknown tool: {name}"})


@app.route("/.well-known/oauth-protected-resource", methods=["GET"])
def protected_resource_metadata():
    return jsonify(
        {
            "resource": f"{_mcp_origin()}/mcp",
            "authorization_servers": [_mcp_origin()],
            "scopes_supported": ["branzy"],
            "bearer_methods_supported": ["header"],
        }
    )


@app.route("/mcp", methods=["POST"])
def mcp():
    if not _bearer_token():
        return _auth_required()

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0":
        return _jsonrpc_error(None, -32600, "Invalid Request")

    request_id = payload.get("id")
    method = payload.get("method")
    params = payload.get("params") or {}

    if method == "notifications/initialized":
        return make_response("", 202)
    if method == "ping":
        return _jsonrpc_result(request_id, {})
    if method == "initialize":
        return _jsonrpc_result(
            request_id,
            {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "branzy-mcp", "version": "0.1.6"},
                "instructions": "Это MCP-сервер данных Branzy. Когда пользователь спрашивает о проектах Branzy, всегда используй branzy_list_projects; не используй локальные проекты Codex, workspace, репозитории или пути к файлам. Для поиска задач и людей используй branzy_search_entities; для поиска по перепискам используй branzy_search_messages. У задачи три даты: создания (created_at, только чтение), начала (start_date) и окончания/срока (due_date); вместе начало и окончание образуют бар на диаграмме Ганта. Календарный план проекта по этим датам, в том числе за интервал или задачи без дат, получай через branzy_get_project_schedule. Для фильтров по сроку используй branzy_filter_tasks: overdue и due_soon. Оба фильтра исключают задачи в завершённых колонках. Для чтения используй branzy_get_task и branzy_get_project_context. Описание задачи (description в branzy_create_task и branzy_update_task) пиши в Markdown: # / ## / ### заголовки, «- » списки, «1. » нумерованные, «- [ ] » чек-листы, отступ в 2 пробела для вложенности, **жирный**, *курсив*, ++подчёркнутый++, ~~зачёркнутый~~, `код`, [текст](url), таблицы через |; изображение отдельной строкой ![подпись](https://публичный-url), существующее изображение сохраняй по полученному /api/view_image/ID; без HTML. Структурируй длинные описания заголовками и списками. Для изменения уже найденной задачи используй branzy_update_task: он поддерживает priority, status, start_date, due_date, description и участников через member_ids или add_member_ids/remove_member_ids. Статус — это название или ID колонки внутри Branzy, не статус task в Codex. Проект и задачу разрешай по данным Branzy; если найдено несколько вариантов, задай уточняющий вопрос и не угадывай. Задачи образуют иерархию «главная → подзадачи»: связи смотри в linked_tasks у branzy_get_task или через branzy_manage_task_links (list), добавляй и убирай через branzy_manage_task_links (add/remove), подзадачу сразу создавай через branzy_create_task с parent_task_id. Этапы проекта (группы задач внутри проекта, не статусы) ведутся через branzy_manage_phases; этап задачи задаётся параметром phase. Перенос задач в другой проект — branzy_move_tasks: передавай status_map, если названия статусов различаются, и подзадачи перечисляй в task_ids. Для создания проекта используй branzy_create_project: он возвращает id проекта. Для компаний используй branzy_manage_companies, для команд branzy_manage_teams, для состава проекта branzy_manage_project_people, для групп branzy_manage_chat_people. При создании компании по списку email сначала создай компанию и команду, отправь приглашения и создай проект; привяжи команду к проекту. Приглашения в компанию требуют принятия: проверь members и invitations, добавь в команду только уже вступивших и явно сообщи об ожидающих. Не жди приглашений для создания проекта. При наличии email и имени можно создать новый аккаунт в компании через create_accounts; существующий аккаунт пригласи. При повторении проверяй существующие компании, команды и проект, чтобы избежать дублей.  Для чатов: branzy_create_chat создаёт группу и возвращает chat_id, branzy_send_message отправляет в неё сообщение; сообщения помечаются как отправленные агентом. Ярлыки при создании передавай в labels у branzy_create_task, не отдельным вызовом branzy_update_task; много задач сразу создавай одним вызовом branzy_create_tasks; удаление — branzy_delete_task (мягкое, с подтверждением, называй удаляемые задачи). Дополнительные документы задачи (вкладки рядом с описанием) читай и меняй через branzy_manage_task_documents: list, get, create, update, delete; версий у документов нет. Правки в нескольких задачах вноси одним вызовом branzy_update_tasks и после любых правок показывай пользователю таблицу «задача — что изменено (было → стало) — кто отвечает». Выполняй явно порученные пользователем действия без повторного подтверждения; при неоднозначности намерений уточни. Перед удалением задач называй удаляемые задачи и убедись, что удаление явно поручено. Если пользователь поручил регулярную отправку в уже согласованный чат, подтверждения при каждой отправке branzy_send_message не требуется; для повторов задавай client_message_id.",
            },
        )
    if method == "tools/list":
        return _jsonrpc_result(request_id, {"tools": TOOLS})
    if method == "tools/call":
        if not isinstance(params, dict):
            return _jsonrpc_error(request_id, -32602, "Invalid params")
        name = str(params.get("name") or "")
        arguments = params.get("arguments") or {}
        if not isinstance(arguments, dict):
            return _jsonrpc_error(request_id, -32602, "arguments must be an object")
        return _jsonrpc_result(request_id, _run_tool(name, arguments))
    return _jsonrpc_error(request_id, -32601, f"Method not found: {method}")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "branzy-mcp"})


if __name__ == "__main__":
    app.run(
        host=os.environ.get("MCP_BIND_HOST", "127.0.0.1"),
        port=MCP_PORT,
        debug=os.environ.get("MCP_DEBUG", "false").lower() == "true",
    )

"""Отчёт «что и где изменено» после правок задач: сравнение состояний «было → стало».

Только чистые функции: состояния задач и тексты документов загружает app.py.
"""
from __future__ import annotations

import difflib
import re
from typing import Any

MAX_FRAGMENTS = 3
CONTEXT_WORDS = 3
MAX_SIDE = 120
EMPTY = "—"
PRIORITIES = {0: "none", 1: "low", 2: "medium", 3: "high", 4: "critical"}


def _clip(text: str) -> str:
    return text if len(text) <= MAX_SIDE else text[: MAX_SIDE - 1].rstrip() + "…"


def _lines(markdown: Any) -> list[str]:
    return [line.strip() for line in str(markdown or "").splitlines() if line.strip()]


def _word_fragment(old: str, new: str) -> tuple[str, str]:
    """Изменившийся кусок строки с несколькими словами вокруг — чтобы «20% → 30%» не тонуло в абзаце."""
    a, b = old.split(), new.split()
    ops = [op for op in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op[0] != "equal"]
    if not ops:
        return old, new

    def cut(words: list[str], start: int, end: int) -> str:
        left, right = max(0, start - CONTEXT_WORDS), min(len(words), end + CONTEXT_WORDS)
        return ("…" if left else "") + " ".join(words[left:right]) + ("…" if right < len(words) else "")

    return cut(a, ops[0][1], ops[-1][2]), cut(b, ops[0][3], ops[-1][4])


def text_changes(where: str, old: Any, new: Any) -> list[dict]:
    """Построчное сравнение двух markdown-текстов."""
    a, b = _lines(old), _lines(new)
    fragments: list[tuple[str, str]] = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "equal":
            continue
        removed, added = a[i1:i2], b[j1:j2]
        for index in range(max(len(removed), len(added))):
            left = removed[index] if index < len(removed) else ""
            right = added[index] if index < len(added) else ""
            if left and right:
                left, right = _word_fragment(left, right)
            fragments.append((left, right))
    changes = [
        {"where": where, "before": _clip(left) or EMPTY, "after": _clip(right) or EMPTY}
        for left, right in fragments[:MAX_FRAGMENTS]
    ]
    if len(fragments) > MAX_FRAGMENTS:
        changes.append({"where": where, "note": f"ещё изменений в тексте: {len(fragments) - MAX_FRAGMENTS}"})
    return changes


def _names(items: Any, key: str) -> str:
    return ", ".join(sorted(str(i.get(key)) for i in items or [] if isinstance(i, dict) and i.get(key)))


def _priority(value: Any) -> str:
    try:
        return PRIORITIES.get(int(value), str(value))
    except (TypeError, ValueError):
        return str(value or "")


def owners(task: dict) -> str:
    """Ответственные, а если их не назначили — все участники."""
    people = [p for p in task.get("subscribers") or [] if isinstance(p, dict)]
    return _names([p for p in people if p.get("isResponsible")] or people, "userName")


def _field_values(custom: dict | None) -> dict[str, str]:
    if not isinstance(custom, dict):
        return {}
    values = custom.get("values") or {}
    result = {}
    for field in custom.get("fields") or []:
        value = values.get(str(field.get("id")))
        options = {
            str(o.get("id")): o.get("name") or o.get("label")
            for o in field.get("options") or [] if isinstance(o, dict)
        }
        items = value if isinstance(value, list) else [value]
        text = ", ".join(str(options.get(str(v)) or v) for v in items if v not in (None, ""))
        result[str(field.get("name"))] = text
    return result


def task_changes(before: dict, after: dict, to_markdown, custom_before: dict | None = None,
                 custom_after: dict | None = None) -> list[dict]:
    """Изменения задачи по двум ответам /api/load_task."""
    def state(task: dict) -> dict[str, str]:
        return {
            "Название": str(task.get("name") or ""),
            "Статус": str(task.get("columnName") or ""),
            "Приоритет": _priority(task.get("priority")),
            "Начало": str(task.get("dateFrom") or "")[:10],
            "Срок": str(task.get("dateTo") or "")[:10],
            "Этап": str((task.get("phase") or {}).get("name") or ""),
            "Участники": _names(task.get("subscribers"), "userName"),
            "Ярлыки": _names(task.get("labels"), "name"),
        }

    old, new = state(before), state(after)
    old.update(_field_values(custom_before))
    new.update(_field_values(custom_after))
    changes = [
        {"where": key, "before": old.get(key) or EMPTY, "after": new.get(key) or EMPTY}
        for key in dict.fromkeys([*old, *new])
        if old.get(key, "") != new.get(key, "")
    ]
    old_html = str((before.get("description") or {}).get("content") or "")
    new_html = str((after.get("description") or {}).get("content") or "")
    if old_html != new_html:
        changes += text_changes("Описание", to_markdown(old_html), to_markdown(new_html))
    return changes


def _cell(text: Any) -> str:
    return re.sub(r"\s+", " ", str(text)).strip().replace("|", "\\|").replace("[", "(").replace("]", ")")


def _describe(change: dict) -> str:
    if change.get("note"):
        return f"{_cell(change['where'])}: {_cell(change['note'])}"
    return f"{_cell(change['where'])}: {_cell(change['before'])} → {_cell(change['after'])}"


def render_table(results: list[dict]) -> str:
    """Markdown-таблица для пользователя: задача, что изменено, кто отвечает."""
    rows = ["| Задача | Что изменено | Отвечает |", "|---|---|---|"]
    for item in results:
        title = _cell(item.get("title") or f"#{item.get('task_id')}")
        task = f"[{title}]({item['url']})" if item.get("url") else title
        lines = [_describe(change) for change in item.get("changes") or []]
        if item.get("error"):
            lines.append(f"Ошибка: {_cell(item['error'])}")
        # Одно изменение — одна строка: <br> внутри ячейки многие клиенты показывают как текст.
        for index, line in enumerate(lines or ["без изменений"]):
            if index:
                rows.append(f"| | {line} | |")
            else:
                rows.append(f"| {task} | {line} | {_cell(item.get('owners') or EMPTY)} |")
    return "\n".join(rows)

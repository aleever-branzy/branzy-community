"""Markdown → документ описания задачи Branzy (RichDocument + HTML).

Описание задачи в Branzy хранится в двух видах:
  * content_json — portable-документ {"version": 1, "blocks": [...]}, источник
    правды для web и native редактора;
  * content — параллельный HTML (поиск, уведомления, read-only рендер).

Агент пишет описание обычным Markdown, этот модуль собирает оба представления,
повторяя модель react/src/Components/BlockEditor/blockModel (types.js,
inlineHtml.js, htmlSerializer.js).

Поддерживается:
  блоки   # / ## / ### заголовки, - * + маркированные списки, 1. нумерованные,
          - [ ] / - [x] чек-листы, вложенность отступом (2 пробела или Tab),
          таблицы с |, ``` блоки кода (как строки с пометкой code), > цитаты
          (как обычные абзацы), пустая строка — разделитель абзацев;
  инлайн  **жирный**, *курсив* / _курсив_, ++подчёркнутый++, ~~зачёркнутый~~,
          `код`, [текст](https://url), голые http(s)-ссылки;
  файлы   вложение задачи — отдельная строка [имя](/api/download_file/ID),
          картинка из хранилища — ![имя](/api/view_image/ID).
"""

from __future__ import annotations

import html as _html
import json
import mimetypes
import re
import uuid
from html.parser import HTMLParser
from typing import Any

DOC_VERSION = 1
MAX_INDENT = 8

_SAFE_SCHEMES = ("http", "https", "mailto", "tel")
_MARK_TAG = {
    "bold": "strong",
    "italic": "em",
    "underline": "u",
    "strike": "s",
    "code": "code",
}
_MARK_ORDER = ["bold", "italic", "underline", "strike", "code"]


def _new_id() -> str:
    return "b_" + uuid.uuid4().hex


# ─── инлайн ────────────────────────────────────────────────────────────────

def _safe_href(value: str) -> str | None:
    href = (value or "").strip()
    if not href:
        return None
    if href[0] in "/#":
        return href
    match = re.match(r"^([a-zA-Z][a-zA-Z\d+.-]*):", href)
    if not match or match.group(1).lower() not in _SAFE_SCHEMES:
        return None
    return href


# Порядок важен: сначала более длинные/специфичные маркеры.
_INLINE_RE = re.compile(
    r"(?P<code>`(?P<code_t>[^`\n]+)`)"
    r"|(?P<link>\[(?P<link_t>[^\]\n]+)\]\((?P<link_u>[^)\s]+)\))"
    r"|(?P<bold>\*\*(?P<bold_t>.+?)\*\*)"
    r"|(?P<bold2>__(?P<bold2_t>.+?)__)"
    r"|(?P<under>\+\+(?P<under_t>.+?)\+\+)"
    r"|(?P<strike>~~(?P<strike_t>.+?)~~)"
    r"|(?P<ital>(?<![\w*])\*(?P<ital_t>[^*\s][^*]*?)\*(?![\w*]))"
    r"|(?P<ital2>(?<![\w_])_(?P<ital2_t>[^_\s][^_]*?)_(?![\w_]))",
    re.DOTALL,
)


def _add_mark(marks: list[str], mark: str) -> list[str]:
    return marks if mark in marks else marks + [mark]


def parse_inline(text: str, marks: list[str] | None = None, href: str | None = None) -> list[dict]:
    """Markdown-строка → список span'ов [{text, marks?, href?}]."""
    marks = marks or []
    spans: list[dict] = []

    def emit(chunk: str, m: list[str], h: str | None):
        if not chunk:
            return
        span: dict[str, Any] = {"text": chunk}
        ordered = [x for x in _MARK_ORDER if x in m]
        if ordered:
            span["marks"] = ordered
        if h:
            span["href"] = h
        spans.append(span)

    position = 0
    for match in _INLINE_RE.finditer(text):
        emit(text[position:match.start()], marks, href)
        position = match.end()
        kind = match.lastgroup
        if match.group("code"):
            emit(match.group("code_t"), _add_mark(marks, "code"), href)
        elif match.group("link"):
            safe = _safe_href(match.group("link_u"))
            spans.extend(parse_inline(match.group("link_t"), marks, safe or href))
        elif match.group("bold") or match.group("bold2"):
            inner = match.group("bold_t") or match.group("bold2_t")
            spans.extend(parse_inline(inner, _add_mark(marks, "bold"), href))
        elif match.group("under"):
            spans.extend(parse_inline(match.group("under_t"), _add_mark(marks, "underline"), href))
        elif match.group("strike"):
            spans.extend(parse_inline(match.group("strike_t"), _add_mark(marks, "strike"), href))
        elif match.group("ital") or match.group("ital2"):
            inner = match.group("ital_t") or match.group("ital2_t")
            spans.extend(parse_inline(inner, _add_mark(marks, "italic"), href))
        else:  # pragma: no cover
            emit(match.group(0), marks, href)
    emit(text[position:], marks, href)
    return _merge_spans(spans)


def _merge_spans(spans: list[dict]) -> list[dict]:
    out: list[dict] = []
    for span in spans:
        if out and out[-1].get("marks") == span.get("marks") and out[-1].get("href") == span.get("href"):
            out[-1]["text"] += span["text"]
        else:
            out.append(dict(span))
    return out


# ─── блоки ─────────────────────────────────────────────────────────────────

_HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
_TODO_RE = re.compile(r"^(\s*)[-*+]\s+\[([ xXхХ])\]\s+(.*)$")
_BULLET_RE = re.compile(r"^(\s*)[-*+•]\s+(.*)$")
_ORDERED_RE = re.compile(r"^(\s*)\d+[.)]\s+(.*)$")
_TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$")
_RULE_RE = re.compile(r"^\s*([-*_])(\s*\1){2,}\s*$")
_IMAGE_RE = re.compile(r"^!\[([^\]\n]*)\]\(([^\s)]+)\)$")
_FILE_RE = re.compile(r"^\[(.+)\]\(/api/download_file/([1-9]\d*)\)$")


def _image_block(alt: str, url: str) -> dict | None:
    # Only public web URLs and existing Branzy image references are supported.
    internal = re.fullmatch(r"/api/view_image/([1-9]\d*)", url)
    if not internal and not re.match(r"^https?://[^\s/]+", url, re.I):
        return None
    file_id = int(internal.group(1)) if internal else None
    return _block("attachment", fileId=file_id, kind="image", name=alt or "Изображение",
                  url=f"/api/download_file/{file_id}" if file_id else url,
                  previewUrl=url, mime="", size=None)


def file_block(name: str, file_id: int, mime: str = "", size: int | None = None) -> dict:
    """Блок вложения в той же форме, что создают web и native редакторы."""
    mime = mime or mimetypes.guess_type(name)[0] or "application/octet-stream"
    kind = "image" if mime.startswith("image/") else "audio" if mime.startswith("audio/") else "file"
    url = f"/api/download_file/{file_id}"
    extra: dict[str, Any] = {"previewUrl": f"/api/view_image/{file_id}"} if kind == "image" else {}
    if name.lower().endswith(".drawio"):
        extra["editor"] = "drawio"
    return _block("attachment", fileId=file_id, kind=kind, name=name, url=url,
                  downloadUrl=url, mime=mime, size=size, **extra)


def _indent_level(prefix: str) -> int:
    width = len(prefix.replace("\t", "  "))
    return min(width // 2, MAX_INDENT)


def _split_row(line: str) -> list[str]:
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [cell.strip() for cell in re.split(r"(?<!\\)\|", line)]


def _block(type_: str, **extra) -> dict:
    block: dict[str, Any] = {"id": _new_id(), "type": type_}
    block.update(extra)
    return block


def markdown_to_blocks(source: str) -> list[dict]:
    lines = (source or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    blocks: list[dict] = []
    paragraph: list[str] = []
    in_code = False
    i = 0

    def flush_paragraph():
        if paragraph:
            text = " ".join(part.strip() for part in paragraph if part.strip())
            if text:
                blocks.append(_block("paragraph", content=parse_inline(text)))
            paragraph.clear()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if stripped.startswith("```"):
            flush_paragraph()
            in_code = not in_code
            i += 1
            continue
        if in_code:
            blocks.append(_block(
                "paragraph",
                content=[{"text": line, "marks": ["code"]}] if line else [],
            ))
            i += 1
            continue

        if not stripped:
            flush_paragraph()
            i += 1
            continue

        image = _IMAGE_RE.fullmatch(stripped)
        if image:
            block = _image_block(image.group(1), image.group(2))
            if block:
                flush_paragraph()
                blocks.append(block)
                i += 1
                continue

        attached = _FILE_RE.fullmatch(stripped)
        if attached:
            flush_paragraph()
            blocks.append(file_block(attached.group(1), int(attached.group(2))))
            i += 1
            continue

        if _RULE_RE.match(line):
            flush_paragraph()
            i += 1
            continue

        heading = _HEADING_RE.match(stripped)
        if heading:
            flush_paragraph()
            level = min(len(heading.group(1)), 3)
            blocks.append(_block("heading", level=level, content=parse_inline(heading.group(2))))
            i += 1
            continue

        todo = _TODO_RE.match(line)
        if todo:
            flush_paragraph()
            blocks.append(_block(
                "to_do",
                indent=_indent_level(todo.group(1)),
                checked=todo.group(2) in "xXхХ",
                content=parse_inline(todo.group(3)),
            ))
            i += 1
            continue

        bullet = _BULLET_RE.match(line)
        if bullet:
            flush_paragraph()
            blocks.append(_block(
                "bullet_list_item",
                indent=_indent_level(bullet.group(1)),
                content=parse_inline(bullet.group(2)),
            ))
            i += 1
            continue

        ordered = _ORDERED_RE.match(line)
        if ordered:
            flush_paragraph()
            blocks.append(_block(
                "ordered_list_item",
                indent=_indent_level(ordered.group(1)),
                content=parse_inline(ordered.group(2)),
            ))
            i += 1
            continue

        if "|" in stripped and i + 1 < len(lines) and _TABLE_SEP_RE.match(lines[i + 1]):
            flush_paragraph()
            header = _split_row(line)
            rows = [{"id": _new_id(), "isHeader": True, "cells": [
                {"id": _new_id(), "content": parse_inline(c)} for c in header
            ]}]
            i += 2
            while i < len(lines) and "|" in lines[i] and lines[i].strip():
                cells = _split_row(lines[i])
                cells = (cells + [""] * len(header))[:len(header)]
                rows.append({"id": _new_id(), "cells": [
                    {"id": _new_id(), "content": parse_inline(c)} for c in cells
                ]})
                i += 1
            blocks.append(_block("table", rows=rows))
            continue

        if stripped.startswith(">"):
            flush_paragraph()
            text = stripped.lstrip("> ").strip()
            if text:
                blocks.append(_block("paragraph", content=parse_inline(text)))
            i += 1
            continue

        # Обычная строка: соседние строки склеиваем в один абзац,
        # жёсткий перенос — два пробела или обратный слэш в конце.
        if line.endswith("  ") or line.endswith("\\"):
            paragraph.append(stripped.rstrip("\\").rstrip())
            flush_paragraph()
        else:
            paragraph.append(stripped)
        i += 1

    flush_paragraph()
    if not blocks:
        blocks.append(_block("paragraph", content=[]))
    return blocks


def _stored_attachments(content_json: str | None) -> dict[int, dict]:
    try:
        blocks = json.loads(content_json or "")["blocks"]
        return {int(b["fileId"]): b for b in blocks if b.get("type") == "attachment" and b.get("fileId")}
    except (ValueError, KeyError, TypeError, AttributeError):
        return {}


def markdown_to_document(source: str, previous_json: str | None = None) -> dict:
    """previous_json — сохранённый документ: вложения, оставшиеся в тексте, берутся
    из него целиком (размер, тип, редактор drawio в Markdown не передаются)."""
    stored = _stored_attachments(previous_json)
    blocks = [
        dict(stored[block["fileId"]])
        if block["type"] == "attachment" and block.get("fileId") in stored else block
        for block in markdown_to_blocks(source)
    ]
    return {"version": DOC_VERSION, "blocks": blocks}


# ─── HTML (параллельное представление) ─────────────────────────────────────

def _esc(text: str) -> str:
    return _html.escape(text or "", quote=False).replace("\n", "<br>")


def _span_html(span: dict) -> str:
    out = _esc(span.get("text", ""))
    for mark in span.get("marks") or []:
        tag = _MARK_TAG.get(mark)
        if tag:
            out = f"<{tag}>{out}</{tag}>"
    href = _safe_href(span.get("href") or "")
    if href:
        out = (
            f'<a href="{_html.escape(href, quote=True)}" target="_blank" '
            f'rel="noreferrer noopener">{out}</a>'
        )
    return out


def _inline_html(spans: list[dict]) -> str:
    return "".join(_span_html(s) for s in spans or [])


_LIST_TYPES = ("bullet_list_item", "ordered_list_item", "to_do")


def _list_kind(block: dict) -> str:
    return {"ordered_list_item": "ol", "to_do": "task"}.get(block["type"], "ul")


def _forest(items: list[dict]) -> list[dict]:
    roots: list[dict] = []
    stack: list[tuple[int, dict]] = []
    for item in items:
        node = {"item": item, "children": []}
        indent = item.get("indent", 0)
        while stack and stack[-1][0] >= indent:
            stack.pop()
        if stack:
            stack[-1][1]["children"].append(node)
        else:
            roots.append(node)
        stack.append((indent, node))
    return roots


def _render_forest(nodes: list[dict]) -> str:
    out = ""
    i = 0
    while i < len(nodes):
        kind = _list_kind(nodes[i]["item"])
        j = i
        while j < len(nodes) and _list_kind(nodes[j]["item"]) == kind:
            j += 1
        out += {"ol": "<ol>", "task": '<ul data-type="taskList">', "ul": "<ul>"}[kind]
        for node in nodes[i:j]:
            item = node["item"]
            inner = _inline_html(item.get("content"))
            if kind == "task":
                checked = bool(item.get("checked"))
                li = (
                    f'<li data-type="taskItem" data-checked="{"true" if checked else "false"}">'
                    f'<label><input type="checkbox"{" checked" if checked else ""}><span></span></label>'
                    f"<div><p>{inner}</p></div>"
                )
            else:
                li = f"<li><p>{inner}</p>"
            if node["children"]:
                li += _render_forest(node["children"])
            out += li + "</li>"
        out += "</ol>" if kind == "ol" else "</ul>"
        i = j
    return out


def _render_table(block: dict) -> str:
    out = "<table><tbody>"
    for row in block.get("rows", []):
        tag = "th" if row.get("isHeader") else "td"
        out += "<tr>"
        for cell in row.get("cells", []):
            out += f"<{tag}><p>{_inline_html(cell.get('content'))}</p></{tag}>"
        out += "</tr>"
    return out + "</tbody></table>"


def blocks_to_html(blocks: list[dict]) -> str:
    out = ""
    i = 0
    while i < len(blocks):
        block = blocks[i]
        if block["type"] in _LIST_TYPES:
            j = i
            while j < len(blocks) and blocks[j]["type"] in _LIST_TYPES:
                j += 1
            out += _render_forest(_forest(blocks[i:j]))
            i = j
            continue
        if block["type"] == "heading":
            tag = f"h{block.get('level', 1)}"
            out += f"<{tag}>{_inline_html(block.get('content'))}</{tag}>"
        elif block["type"] == "table":
            out += _render_table(block)
        elif block["type"] == "attachment":
            attrs = {"id": block.get("fileId") or "", "kind": block.get("kind") or "file",
                     "url": block.get("url") or "", "preview-url": block.get("previewUrl") or "",
                     "name": block.get("name") or "", "size": block.get("size") or "",
                     "mime": block.get("mime") or ""}
            out += "<attachment" + "".join(
                f' data-{key}="{_html.escape(str(value), quote=True)}"' for key, value in attrs.items()
            ) + "></attachment>"
        else:
            out += f"<p>{_inline_html(block.get('content'))}</p>"
        i += 1
    return out or "<p></p>"


def markdown_to_description(source: str, previous_json: str | None = None) -> tuple[str, str]:
    """Markdown → (html, content_json-строка) для /api/update_task_description."""
    document = markdown_to_document(source, previous_json)
    return (
        blocks_to_html(document["blocks"]),
        json.dumps(document, ensure_ascii=False, separators=(",", ":")),
    )


# ─── обратное направление: HTML описания → Markdown (для чтения агентом) ──

def html_to_markdown(source: str) -> str:
    """Грубая, но достаточная конвертация сохранённого HTML описания в Markdown."""
    if not source:
        return ""
    class AttachmentParser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.attrs = {}

        def handle_starttag(self, tag, attrs):
            if tag == "attachment":
                self.attrs = dict(attrs)

    def attachment_markdown(match):
        parser = AttachmentParser()
        parser.feed(match.group(0))
        attrs = parser.attrs
        name = attrs.get("data-name") or ""
        mime = (attrs.get("data-mime") or "").lower()
        is_image = attrs.get("data-kind") == "image" or mime.startswith("image/") or bool(re.search(r"\.(?:png|jpe?g|gif|webp)$", name, re.I))
        file_id = attrs.get("data-id", "")
        if not is_image:
            if not re.fullmatch(r"[1-9]\d*", file_id):
                return ""
            name = (name or "Файл").replace("\n", " ")
            return f"\n\n{_html.escape(f'[{name}](/api/download_file/{file_id})')}\n\n"
        url = f"/api/view_image/{file_id}" if re.fullmatch(r"[1-9]\d*", file_id) else (attrs.get("data-preview-url") or attrs.get("data-url") or "")
        if not _image_block(attrs.get("data-name", ""), url):
            return ""
        name = (name or "Изображение").replace("]", "").replace("\n", " ")
        return f"\n\n![{_html.escape(name)}]({_html.escape(url)})\n\n"

    text = re.sub(r"<attachment\b[^>]*>\s*</attachment\s*>", attachment_markdown, source, flags=re.I)
    for tag, mark in (("strong", "**"), ("b", "**"), ("em", "*"), ("i", "*"),
                      ("s", "~~"), ("u", "++"), ("code", "`")):
        text = re.sub(rf"<{tag}>(.*?)</{tag}>", lambda m, k=mark: f"{k}{m.group(1)}{k}", text, flags=re.S)
    text = re.sub(r'<a [^>]*href="([^"]*)"[^>]*>(.*?)</a>', r"[\2](\1)", text, flags=re.S)
    for level in range(1, 7):
        text = re.sub(
            rf"<h{level}>(.*?)</h{level}>",
            lambda m, n=level: "\n" + "#" * min(n, 3) + " " + m.group(1) + "\n",
            text, flags=re.S,
        )

    # списки: идём по тегам, считая вложенность
    out: list[str] = []
    stack: list[dict] = []
    in_table = False
    rows_seen = 0
    cells_in_row = 0
    for token in re.split(r"(<[^>]+>)", text):
        if not token:
            continue
        if token.startswith("<"):
            low = token.lower()
            if low.startswith("<ol"):
                stack.append({"kind": "ol", "n": 0})
            elif low.startswith("<ul"):
                stack.append({"kind": "ul", "n": 0})
            elif low in ("</ol>", "</ul>"):
                if stack:
                    stack.pop()
                if not stack:
                    out.append("\n")
            elif low.startswith("<li"):
                if stack:
                    stack[-1]["n"] += 1
                    ctx = stack[-1]
                    indent = "  " * (len(stack) - 1)
                    if 'data-type="taskitem"' in low:
                        marker = "- [x] " if 'data-checked="true"' in low else "- [ ] "
                    elif ctx["kind"] == "ol":
                        marker = f"{ctx['n']}. "
                    else:
                        marker = "- "
                    out.append("\n" + indent + marker)
            elif low == "</tr>":
                out.append("\n")
                rows_seen += 1
                if rows_seen == 1:
                    out.append("|" + "---|" * max(cells_in_row, 1) + "\n")
                cells_in_row = 0
            elif low in ("</p>", "<br>", "<br/>", "<br />"):
                out.append("" if (stack or in_table) else "\n")
            elif low in ("</th>", "</td>"):
                out.append(" |")
                cells_in_row += 1
            elif low.startswith("<tr"):
                if not in_table:
                    rows_seen = 0
                in_table = True
                out.append("| ")
            elif low == "</table>":
                in_table = False
                out.append("\n")
            continue
        out.append(token)
    result = _html.unescape("".join(out))
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip()

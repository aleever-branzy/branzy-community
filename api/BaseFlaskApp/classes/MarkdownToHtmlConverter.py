from __future__ import annotations

import re
from html import escape as html_escape


class MarkdownToHtmlConverter:
    _MD_FENCE_RE = re.compile(r"^\s*```")
    _MD_HEADING_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.+?)\s*$")
    _MD_UL_RE = re.compile(r"^\s*[-*+]\s+(.+?)\s*$")
    _MD_OL_RE = re.compile(r"^\s*\d+\.\s+(.+?)\s*$")
    _MD_QUOTE_RE = re.compile(r"^\s*>\s?(.*)$")
    _MD_LINK_RE = re.compile(r"\[([^\]\n]+)\]\(([^)\s]+)\)")
    _MD_CODE_SPAN_RE = re.compile(r"`([^`\n]+)`")
    _MD_BOLD_RE = re.compile(r"(\*\*|__)(.+?)\1")
    _MD_ITALIC_RE = re.compile(r"(?<!\*)\*([^*\n]+)\*(?!\*)|(?<!_)_([^_\n]+)_(?!_)")
    _MD_STRIKE_RE = re.compile(r"~~(.+?)~~")
    _HTML_TAG_RE = re.compile(r"</?[a-zA-Z][\w:-]*(?:\s[^>]*)?>")

    @classmethod
    def to_html(cls, src: str) -> str:
        raw = (src or "").strip()
        if not raw:
            return ""
        if cls._is_likely_html(raw):
            return raw
        return cls._markdown_to_html(raw)

    @classmethod
    def _is_likely_html(cls, src: str) -> bool:
        if not src:
            return False
        return bool(cls._HTML_TAG_RE.search(src))

    @classmethod
    def _normalize_newlines(cls, text: str) -> str:
        if not isinstance(text, str):
            return ""
        normalized = text.replace("\r\n", "\n").replace("\r", "\n")
        normalized = normalized.replace("\\n", "\n")
        normalized = re.sub(r"\n{3,}", "\n\n", normalized)
        return normalized

    @classmethod
    def _render_markdown_inline(cls, src: str) -> str:
        if not src:
            return ""

        text = str(src)
        code_spans = []

        def _code_repl(match: re.Match) -> str:
            token = f"@@CODESPAN{len(code_spans)}@@"
            code_spans.append(f"<code>{html_escape(match.group(1), quote=False)}</code>")
            return token

        text = cls._MD_CODE_SPAN_RE.sub(_code_repl, text)
        text = html_escape(text, quote=False)

        def _link_repl(match: re.Match) -> str:
            label = (match.group(1) or "").strip()
            href = (match.group(2) or "").strip()
            if not label or not href:
                return match.group(0)
            return (
                f'<a href="{href}" target="_blank" rel="noopener noreferrer">'
                f"{label}</a>"
            )

        def _italic_repl(match: re.Match) -> str:
            value = match.group(1) if match.group(1) is not None else match.group(2)
            return f"<em>{value}</em>"

        text = cls._MD_LINK_RE.sub(_link_repl, text)
        text = cls._MD_BOLD_RE.sub(r"<strong>\2</strong>", text)
        text = cls._MD_STRIKE_RE.sub(r"<s>\1</s>", text)
        text = cls._MD_ITALIC_RE.sub(_italic_repl, text)

        for idx, html_value in enumerate(code_spans):
            text = text.replace(f"@@CODESPAN{idx}@@", html_value)

        return text

    @classmethod
    def _markdown_to_html(cls, src: str) -> str:
        text = cls._normalize_newlines(src or "")
        if not text.strip():
            return ""

        parts = []
        paragraph_lines = []
        quote_lines = []
        list_type = None
        list_items = []
        in_code_block = False
        code_lines = []

        def _flush_paragraph():
            nonlocal paragraph_lines
            if not paragraph_lines:
                return
            rendered_lines = [cls._render_markdown_inline(line) for line in paragraph_lines]
            parts.append("<p>" + "<br/>".join(rendered_lines) + "</p>")
            paragraph_lines = []

        def _flush_quote():
            nonlocal quote_lines
            if not quote_lines:
                return
            rendered_lines = [cls._render_markdown_inline(line) for line in quote_lines]
            parts.append("<blockquote><p>" + "<br/>".join(rendered_lines) + "</p></blockquote>")
            quote_lines = []

        def _flush_list():
            nonlocal list_type, list_items
            if not list_type or not list_items:
                list_type = None
                list_items = []
                return
            rendered_items = [f"<li>{cls._render_markdown_inline(item)}</li>" for item in list_items]
            parts.append(f"<{list_type}>" + "".join(rendered_items) + f"</{list_type}>")
            list_type = None
            list_items = []

        def _flush_code():
            nonlocal code_lines
            if not code_lines:
                return
            parts.append("<pre><code>" + html_escape("\n".join(code_lines), quote=False) + "</code></pre>")
            code_lines = []

        for raw_line in text.split("\n"):
            line = raw_line.rstrip()

            if in_code_block:
                if cls._MD_FENCE_RE.match(line):
                    _flush_code()
                    in_code_block = False
                else:
                    code_lines.append(raw_line)
                continue

            if cls._MD_FENCE_RE.match(line):
                _flush_paragraph()
                _flush_quote()
                _flush_list()
                in_code_block = True
                continue

            if not line.strip():
                _flush_paragraph()
                _flush_quote()
                _flush_list()
                continue

            quote_match = cls._MD_QUOTE_RE.match(line)
            if quote_match:
                _flush_paragraph()
                _flush_list()
                quote_lines.append((quote_match.group(1) or "").strip())
                continue
            if quote_lines:
                _flush_quote()

            heading_match = cls._MD_HEADING_RE.match(line)
            if heading_match:
                _flush_paragraph()
                _flush_list()
                level = len(heading_match.group(1))
                heading_text = cls._render_markdown_inline(heading_match.group(2).strip())
                parts.append(f"<h{level}>{heading_text}</h{level}>")
                continue

            ul_match = cls._MD_UL_RE.match(line)
            ol_match = cls._MD_OL_RE.match(line)
            if ul_match or ol_match:
                _flush_paragraph()
                item_text = (ul_match.group(1) if ul_match else ol_match.group(1)).strip()
                target_list_type = "ul" if ul_match else "ol"
                if list_type and list_type != target_list_type:
                    _flush_list()
                if not list_type:
                    list_type = target_list_type
                list_items.append(item_text)
                continue
            if list_items:
                _flush_list()

            paragraph_lines.append(line.strip())

        if in_code_block:
            _flush_code()
        _flush_paragraph()
        _flush_quote()
        _flush_list()

        return "\n".join(parts).strip()

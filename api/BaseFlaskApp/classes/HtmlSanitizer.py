from __future__ import annotations

from html import escape as _escape
from html.parser import HTMLParser
import re
from typing import Optional
from urllib.parse import urlparse


_FORBID_CONTENT_TAGS = {
    "script",
    "style",
    "iframe",
    "object",
    "embed",
    "link",
    "meta",
}


def _is_safe_href(href: str) -> bool:
    if not href:
        return False

    raw = str(href).strip()
    if not raw:
        return False

    # block protocol-relative URLs
    if raw.startswith("//"):
        return False

    try:
        p = urlparse(raw)
    except Exception:
        return False

    # relative URLs are OK
    if not p.scheme:
        return True

    return p.scheme.lower() in {"http", "https", "mailto", "tel"}


class _HtmlSanitizer(HTMLParser):
    def __init__(self, *, allowed_tags: set[str], allowed_attrs: dict[str, set[str]]):
        super().__init__(convert_charrefs=True)
        self._allowed_tags = {t.lower() for t in (allowed_tags or set())}
        self._allowed_attrs = {k.lower(): {a.lower() for a in v} for k, v in (allowed_attrs or {}).items()}
        self._out: list[str] = []
        self._open_tags: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs):
        t = (tag or "").lower()
        if t in _FORBID_CONTENT_TAGS:
            self._skip_depth += 1
            return
        if self._skip_depth:
            return

        if t not in self._allowed_tags:
            return

        attr_allow = self._allowed_attrs.get(t, set())
        cleaned_attrs = []
        attrs_dict = {k.lower(): v for (k, v) in (attrs or []) if k}

        # Mention chip: allow class only when it's our own chip/remove element.
        allow_class = False
        if t == "span":
            if attrs_dict.get("data-mention") == "1" or attrs_dict.get("data-mention-remove") == "1":
                allow_class = True

        # Table column width: allow a narrowly-validated "width: Npx" style only.
        allow_style = False
        if t == "col" and "style" in attr_allow:
            raw_style = str(attrs_dict.get("style", "") or "")
            if re.fullmatch(r"\s*width:\s*\d+(\.\d+)?px;?\s*", raw_style):
                allow_style = True

        if t == "input":
            input_type = str(attrs_dict.get("type", "") or "").lower()
            if input_type != "checkbox":
                return

            if "type" in attr_allow:
                cleaned_attrs.append(("type", "checkbox"))

            if "checked" in attr_allow and "checked" in attrs_dict:
                cleaned_attrs.append(("checked", "checked"))

            if "data-checkbox-id" in attr_allow:
                raw_id = attrs_dict.get("data-checkbox-id")
                if raw_id is not None and raw_id != "":
                    cleaned_attrs.append(("data-checkbox-id", str(raw_id)))
        else:
            for k_raw, v_raw in (attrs or []):
                if not k_raw:
                    continue
                k = k_raw.lower()

                # Drop any event handlers, styles, ids (except the narrowly-validated col width style).
                if k.startswith("on") or k == "id":
                    continue
                if k == "style" and not allow_style:
                    continue

                if k == "class" and not allow_class:
                    continue

                if k not in attr_allow:
                    continue

                v = "" if v_raw is None else str(v_raw)

                if t == "a" and k == "href":
                    if not _is_safe_href(v):
                        continue

                if t == "attachment" and k in {"data-url", "data-preview-url"} and v:
                    if not _is_safe_href(v):
                        continue

                if t == "attachment" and k == "data-kind" and v not in {"image", "audio", "file"}:
                    continue

                if t == "ul" and k == "data-type" and v != "taskList":
                    continue

                if t == "li" and k == "data-type" and v != "taskItem":
                    continue

                if t == "div" and k == "data-type" and v not in {"linked_tasks", "stage_gantt"}:
                    continue

                if t == "li" and k == "data-checked" and v not in {"true", "false"}:
                    continue

                cleaned_attrs.append((k, v))

        # Normalize rel for target=_blank
        if t == "a":
            target = attrs_dict.get("target", "")
            if target == "_blank":
                rel_value = attrs_dict.get("rel", "") or ""
                rel_tokens = {x.strip().lower() for x in rel_value.split() if x.strip()}
                rel_tokens.update({"noopener", "noreferrer"})
                # ensure rel exists in output
                cleaned_attrs = [(k, v) for (k, v) in cleaned_attrs if k != "rel"]
                cleaned_attrs.append(("rel", " ".join(sorted(rel_tokens))))

        attr_str = "".join([f' {k}="{_escape(v, quote=True)}"' for (k, v) in cleaned_attrs])

        # void tags
        if t == "br":
            self._out.append("<br/>")
            return
        if t == "input":
            self._out.append(f"<input{attr_str}/>")
            return
        if t == "col":
            self._out.append(f"<col{attr_str}/>")
            return

        self._out.append(f"<{t}{attr_str}>")
        self._open_tags.append(t)

    def handle_endtag(self, tag: str):
        t = (tag or "").lower()
        if t in _FORBID_CONTENT_TAGS:
            if self._skip_depth:
                self._skip_depth -= 1
            return
        if self._skip_depth:
            return

        if t not in self._allowed_tags or t == "br":
            return

        # close only if opened
        if t not in self._open_tags:
            return

        # pop until found
        while self._open_tags:
            last = self._open_tags.pop()
            self._out.append(f"</{last}>")
            if last == t:
                break

    def handle_data(self, data: str):
        if self._skip_depth:
            return
        if not data:
            return
        self._out.append(_escape(data, quote=False))

    def handle_entityref(self, name):
        if self._skip_depth:
            return
        self._out.append(f"&{name};")

    def handle_charref(self, name):
        if self._skip_depth:
            return
        self._out.append(f"&#{name};")

    def handle_comment(self, _data):
        return

    def get_html(self) -> str:
        # close any remaining open tags
        while self._open_tags:
            self._out.append(f"</{self._open_tags.pop()}>")
        return "".join(self._out)


def sanitize_chat_message_html(src: str) -> str:
    allowed_tags = {
        "b",
        "strong",
        "i",
        "em",
        "u",
        "s",
        "br",
        "div",
        "p",
        "span",
        "a",
        "ul",
        "ol",
        "li",
        "label",
        "input",
        "code",
        "pre",
        "blockquote",
    }
    allowed_attrs = {
        "a": {"href", "target", "rel"},
        "span": {
            "data-mention",
            "data-userid",
            "data-mention-remove",
            "contenteditable",
            "title",
            "class",
        },
    }
    sanitizer = _HtmlSanitizer(allowed_tags=allowed_tags, allowed_attrs=allowed_attrs)
    sanitizer.feed(src or "")
    return sanitizer.get_html()


class _HtmlNode:
    __slots__ = ("tag", "attrs", "children", "text")

    def __init__(self, *, tag: Optional[str], attrs=None, text: Optional[str] = None):
        """
        Minimal HTML tree node for trimming logic.
        - tag=None means text node
        - tag="br" means a <br/> element
        """
        self.tag = tag
        self.attrs = list(attrs or [])
        self.children: list[_HtmlNode] = []
        self.text = text

    @property
    def is_text(self) -> bool:
        return self.tag is None


class _HtmlTreeBuilder(HTMLParser):
    def __init__(self):
        """Builds a very small HTML tree preserving tag nesting and text."""
        super().__init__(convert_charrefs=True)
        self.root = _HtmlNode(tag="__root__")
        self._stack: list[_HtmlNode] = [self.root]

    def handle_starttag(self, tag: str, attrs):
        t = (tag or "").lower()
        if not t:
            return
        if t == "br":
            self._stack[-1].children.append(_HtmlNode(tag="br", attrs=attrs))
            return
        node = _HtmlNode(tag=t, attrs=attrs)
        self._stack[-1].children.append(node)
        self._stack.append(node)

    def handle_startendtag(self, tag: str, attrs):
        t = (tag or "").lower()
        if not t:
            return
        self._stack[-1].children.append(_HtmlNode(tag=t, attrs=attrs))

    def handle_endtag(self, tag: str):
        t = (tag or "").lower()
        if not t or t == "br":
            return

        # pop until matching tag
        for i in range(len(self._stack) - 1, 0, -1):
            if self._stack[i].tag == t:
                del self._stack[i:]
                return

    def handle_data(self, data: str):
        if data is None:
            return
        self._stack[-1].children.append(_HtmlNode(tag=None, text=str(data)))


def _is_blank_text(s: str) -> bool:
    """True if s contains only whitespace (including NBSP/zero-width)."""
    if not s:
        return True
    return str(s).replace("\xa0", " ").replace("\u200b", "").strip() == ""


def _is_empty_html_node(n: _HtmlNode) -> bool:
    """True if node represents an "empty line" (text whitespace / <br/> / empty container)."""
    if n.is_text:
        return _is_blank_text(n.text or "")
    if (n.tag or "").lower() == "br":
        return True
    children = n.children or []
    return all(_is_empty_html_node(ch) for ch in children)


def _serialize_html_nodes(nodes: list[_HtmlNode]) -> str:
    """Serialize nodes back into HTML (assumes input was already sanitized)."""
    def _ser(node: _HtmlNode) -> str:
        if node.is_text:
            return _escape(node.text or "", quote=False)

        t = (node.tag or "").lower()
        if t == "br":
            return "<br/>"

        attrs = ""
        for k, v in (node.attrs or []):
            if not k:
                continue
            key = str(k).lower()
            val = "" if v is None else str(v)
            attrs += f' {key}="{_escape(val, quote=True)}"'

        inner = "".join(_ser(ch) for ch in (node.children or []))
        return f"<{t}{attrs}>{inner}</{t}>"

    return "".join(_ser(n) for n in (nodes or []))


def trim_chat_message_empty_lines_html(src: str) -> str:
    """
    Removes only leading and trailing "empty lines" from sanitized chat HTML.
    Empty lines between paragraphs are preserved as-is.
    """
    builder = _HtmlTreeBuilder()
    builder.feed(src or "")
    root = builder.root

    def _trim_edges(node: _HtmlNode):
        children = node.children

        while children and _is_empty_html_node(children[0]):
            children.pop(0)

        if children and not children[0].is_text:
            # Also trim empty lines inside the outermost leading container.
            _trim_edges(children[0])
            while children and _is_empty_html_node(children[0]):
                children.pop(0)

        while children and _is_empty_html_node(children[-1]):
            children.pop()

        if children and not children[-1].is_text:
            # Also trim empty lines inside the outermost trailing container.
            _trim_edges(children[-1])
            while children and _is_empty_html_node(children[-1]):
                children.pop()

    _trim_edges(root)
    return _serialize_html_nodes(list(root.children or []))


def sanitize_task_description_html(src: str) -> str:
    allowed_tags = {
        "b",
        "strong",
        "i",
        "em",
        "u",
        "s",
        "br",
        "div",
        "p",
        "span",
        "a",
        "ul",
        "ol",
        "li",
        "code",
        "pre",
        "blockquote",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "attachment",
        "table",
        "colgroup",
        "col",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
    }
    allowed_attrs = {
        "a": {"href", "target", "rel"},
        "div": {"data-type"},
        "span": {"data-color"},
        "ul": {"data-type"},
        "li": {"data-type", "data-checked"},
        "input": {"type", "checked", "data-checkbox-id"},
        "attachment": {
            "data-id",
            "data-kind",
            "data-url",
            "data-preview-url",
            "data-name",
            "data-size",
            "data-mime",
        },
        "col": {"style"},
        "th": {"colspan", "rowspan", "colwidth"},
        "td": {"colspan", "rowspan", "colwidth"},
    }
    sanitizer = _HtmlSanitizer(allowed_tags=allowed_tags, allowed_attrs=allowed_attrs)
    sanitizer.feed(src or "")
    html = sanitizer.get_html()
    return _sanitize_data_color_attrs(html)


def _sanitize_data_color_attrs(html: str) -> str:
    if not html:
        return html

    pattern = re.compile(r"data-color\s*=\s*([\"'])([^\"']+)\1", re.I)

    def _repl(match: re.Match) -> str:
        value = (match.group(2) or "").strip()
        if re.fullmatch(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})", value):
            return f'data-color="{value}"'
        return ""

    return pattern.sub(_repl, html)

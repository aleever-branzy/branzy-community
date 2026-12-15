// Инлайн-конвертер: спаны <-> HTML одной строки (для contenteditable-блоков).
// Веб-специфично (использует DOM при парсинге), в native не переезжает —
// там инлайн рендерится нативным TextInput поверх той же модели spans.

import { normalizeInline } from "./normalize";

const MARK_TO_TAG = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strike: "s",
  code: "code",
};

export function escapeHtml(text) {
  return String(text == null ? "" : text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

export function sanitizeInlineHref(value) {
  const href = String(value || "").trim();
  if (!href) return null;

  if (href[0] === "/" || href[0] === "#") return href;

  const schemeMatch = href.match(/^([a-zA-Z][a-zA-Z\d+.-]*):/);
  if (!schemeMatch) return null;

  const scheme = schemeMatch[1].toLowerCase();
  if (scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel") {
    return href;
  }

  return null;
}

function autoLinkInline(spans) {
  var result = [];
  for (var i = 0; i < spans.length; i++) {
    var span = spans[i];
    if (span.href || !span.text) {
      result.push(span);
      continue;
    }
    var text = span.text;
    var re = /(?:https?:\/\/|www\.)[^\s<>"]+/g;
    var match;
    var lastIdx = 0;
    var found = false;
    while ((match = re.exec(text)) !== null) {
      found = true;
      var raw = match[0].replace(/[.,;:!?]+$/, "");
      if (match.index > lastIdx) {
        result.push({ text: text.slice(lastIdx, match.index), marks: span.marks, color: span.color });
      }
      var linkHref = raw;
      if (linkHref.slice(0, 4).toLowerCase() === "www.") linkHref = "https://" + linkHref;
      var safe = sanitizeInlineHref(linkHref);
      if (safe) {
        result.push({ text: raw, marks: span.marks, color: span.color, href: safe });
      } else {
        result.push({ text: raw, marks: span.marks, color: span.color });
      }
      lastIdx = match.index + raw.length;
    }
    if (found) {
      if (lastIdx < text.length) {
        result.push({ text: text.slice(lastIdx), marks: span.marks, color: span.color });
      }
    } else {
      result.push(span);
    }
  }
  return result;
}

/**
 * Один span -> HTML. Марки оборачиваем вложенными тегами, цвет — span[data-color].
 * @param {import("./types").TextSpan} span
 */
function spanToHtml(span) {
  let html = escapeHtml(span.text).replace(/\n/g, "<br>");

  const marks = Array.isArray(span.marks) ? span.marks : [];
  for (let i = 0; i < marks.length; i++) {
    const tag = MARK_TO_TAG[marks[i]];
    if (tag) html = "<" + tag + ">" + html + "</" + tag + ">";
  }

  if (span.color) {
    html =
      '<span data-color="' +
      escapeAttr(span.color) +
      '" style="color: ' +
      escapeHtml(span.color) +
      '">' +
      html +
      "</span>";
  }

  const href = sanitizeInlineHref(span.href);
  if (href) {
    html =
      '<a href="' +
      escapeAttr(href) +
      '" target="_blank" rel="noreferrer noopener">' +
      html +
      "</a>";
  }

  return html;
}

/**
 * @param {import("./types").Inline} inline
 * @returns {string}
 */
export function inlineToHtml(inline) {
  const spans = autoLinkInline(normalizeInline(inline));
  if (spans.length === 0) return "";
  let out = "";
  for (let i = 0; i < spans.length; i++) out += spanToHtml(spans[i]);
  return out;
}

/**
 * DOM-узел (содержимое contenteditable) -> спаны.
 * Рекурсивно обходим, накапливая активные марки и цвет.
 * @param {Node} root
 * @returns {import("./types").Inline}
 */
export function htmlToInline(root) {
  /** @type {import("./types").TextSpan[]} */
  const spans = [];

  function push(text, marks, color, href) {
    if (!text) return;
    spans.push({
      text: text,
      marks: marks.length ? marks.slice() : undefined,
      color: color || undefined,
      href: href || undefined,
    });
  }

  function walk(node, marks, color, href) {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      push(node.nodeValue || "", marks, color, href);
      return;
    }
    if (node.nodeType !== 1 /* ELEMENT_NODE */) return;

    const el = /** @type {Element} */ (node);
    const tag = el.tagName.toLowerCase();

    if (tag === "br") {
      push("\n", marks, color, href);
      return;
    }

    let nextMarks = marks;
    let nextColor = color;
    let nextHref = href;

    if (tag === "strong" || tag === "b") nextMarks = addMark(marks, "bold");
    else if (tag === "em" || tag === "i") nextMarks = addMark(marks, "italic");
    else if (tag === "u") nextMarks = addMark(marks, "underline");
    else if (tag === "s" || tag === "strike" || tag === "del")
      nextMarks = addMark(marks, "strike");
    else if (tag === "code") nextMarks = addMark(marks, "code");

    // цвет: data-color или inline style
    const dataColor = el.getAttribute && el.getAttribute("data-color");
    const styleColor =
      el.style && el.style.color ? normalizeColor(el.style.color) : null;
    if (dataColor) nextColor = dataColor;
    else if (styleColor) nextColor = styleColor;

    if (tag === "a") {
      nextHref = sanitizeInlineHref(el.getAttribute && el.getAttribute("href"));
    }

    const children = el.childNodes;
    for (let i = 0; i < children.length; i++) {
      walk(children[i], nextMarks, nextColor, nextHref);
    }
  }

  const children = root.childNodes;
  for (let i = 0; i < children.length; i++) {
    walk(children[i], [], null, null);
  }

  return normalizeInline(autoLinkInline(spans));
}

function addMark(marks, mark) {
  if (marks.indexOf(mark) !== -1) return marks;
  return marks.concat([mark]);
}

// rgb(...) -> #hex, чтобы сравнение с палитрой (#ef4444) совпадало.
function normalizeColor(value) {
  const v = String(value || "").trim();
  if (!v) return null;
  if (v[0] === "#") return v.toLowerCase();

  const m = v.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!m) return v;
  const hex = function (n) {
    const s = Number(n).toString(16);
    return s.length === 1 ? "0" + s : s;
  };
  return ("#" + hex(m[1]) + hex(m[2]) + hex(m[3])).toLowerCase();
}

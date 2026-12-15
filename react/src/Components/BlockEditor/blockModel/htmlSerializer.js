// Конвертер всего документа: RichDocument <-> HTML.
// HTML держим совместимым с разметкой TipTap — это второй (legacy) формат:
// нужен для поиска/OpenSearch, read-only рендера, уведомлений и отката на TipTap.
//
// Веб-специфично (DOMParser). На native не нужен: там источник правды — JSON.

import { DOC_VERSION, createBlock, createParagraph, createId } from "./types";
import { normalizeDocument } from "./normalize";
import { escapeHtml, inlineToHtml, htmlToInline } from "./inlineHtml";
import { evalTable } from "./formulas";

// ────────────────────────────────────────────────────────────
// RichDocument -> HTML
// ────────────────────────────────────────────────────────────

function listKindOf(block) {
  if (block.type === "ordered_list_item") return "ol";
  if (block.type === "to_do") return "task";
  return "ul";
}

// Плоский indented-ран списков -> дерево (по indent).
function buildForest(items) {
  const roots = [];
  const stack = [];
  for (let i = 0; i < items.length; i++) {
    const node = { item: items[i], children: [] };
    const indent = items[i].indent || 0;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else roots.push(node);
    stack.push({ node: node, indent: indent });
  }
  return roots;
}

function openListTag(kind) {
  if (kind === "ol") return "<ol>";
  if (kind === "task") return '<ul data-type="taskList">';
  return "<ul>";
}
function closeListTag(kind) {
  return kind === "ol" ? "</ol>" : "</ul>";
}

function renderListItem(node, kind) {
  const it = node.item;
  const inner = inlineToHtml(it.content);
  let li;
  if (kind === "task") {
    const checked = it.checked ? "true" : "false";
    li =
      '<li data-type="taskItem" data-checked="' +
      checked +
      '"><label><input type="checkbox"' +
      (it.checked ? " checked" : "") +
      "><span></span></label><div><p>" +
      inner +
      "</p></div>";
  } else {
    li = "<li><p>" + inner + "</p>";
  }
  if (node.children.length) li += renderForest(node.children);
  li += "</li>";
  return li;
}

function renderForest(nodes) {
  let html = "";
  let i = 0;
  while (i < nodes.length) {
    const kind = listKindOf(nodes[i].item);
    let j = i;
    while (j < nodes.length && listKindOf(nodes[j].item) === kind) j++;
    html += openListTag(kind);
    for (let k = i; k < j; k++) html += renderListItem(nodes[k], kind);
    html += closeListTag(kind);
    i = j;
  }
  return html;
}

function renderTable(block) {
  let html = "<table><tbody>";
  const rows = block.rows || [];
  const results = evalTable(rows); // в HTML уходят значения формул, исходники живут в JSON
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    html += "<tr>";
    const cells = row.cells || [];
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      const tag = row.isHeader ? "th" : "td";
      const attrs =
        (cell.colSpan > 1 ? ' colspan="' + cell.colSpan + '"' : "") +
        (cell.rowSpan > 1 ? ' rowspan="' + cell.rowSpan + '"' : "");
      const result = results.get(cell.id);
      const body = result ? escapeHtml(result.text) : inlineToHtml(cell.content);
      html += "<" + tag + attrs + "><p>" + body + "</p></" + tag + ">";
    }
    html += "</tr>";
  }
  html += "</tbody></table>";
  return html;
}

function renderAttachment(block) {
  return (
    "<attachment" +
    ' data-id="' + (block.fileId != null ? block.fileId : "") + '"' +
    ' data-kind="' + escapeAttr(block.kind || "file") + '"' +
    ' data-editor="' + escapeAttr(block.editor || "") + '"' +
    ' data-url="' + escapeAttr(block.downloadUrl || block.url || "") + '"' +
    ' data-preview-url="' + escapeAttr(block.previewUrl || "") + '"' +
    ' data-name="' + escapeAttr(block.name) + '"' +
    ' data-size="' + (block.size != null ? block.size : "") + '"' +
    ' data-mime="' + escapeAttr(block.mime) + '"' +
    ' data-duration-ms="' + (block.durationMs != null ? block.durationMs : "") + '"' +
    "></attachment>"
  );
}

function renderStageGantt(block) {
  const stages = Array.isArray(block.stages) ? block.stages : [];
  let html = '<div data-type="stage_gantt"><p>Диаграмма Ганта</p>';
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i] || {};
    const name = String(stage.name || "Этап без названия");
    const from = String(stage.dateFrom || stage.date_from || "");
    const to = String(stage.dateTo || stage.date_to || "");
    const color = String(stage.color || "");
    html +=
      '<div data-stage-gantt-stage="true"' +
      ' data-stage-id="' + escapeAttr(stage.id || "") + '"' +
      ' data-stage-name="' + escapeAttr(stage.name || "") + '"' +
      ' data-stage-color="' + escapeAttr(color) + '"' +
      ' data-stage-from="' + escapeAttr(from) + '"' +
      ' data-stage-to="' + escapeAttr(to) + '"' +
      ">" +
      escapeHtml(name) + (from || to ? " — " + escapeHtml(from) + " — " + escapeHtml(to) : "") +
      "</div>";
  }
  return html + "</div>";
}

function escapeAttr(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * @param {import("./types").RichDocument} doc
 * @returns {string}
 */
export function richDocumentToHtml(doc) {
  const normalized = normalizeDocument(doc);
  const blocks = normalized.blocks;
  let html = "";
  let i = 0;

  while (i < blocks.length) {
    const block = blocks[i];

    if (
      block.type === "bullet_list_item" ||
      block.type === "ordered_list_item" ||
      block.type === "to_do"
    ) {
      let j = i;
      while (
        j < blocks.length &&
        (blocks[j].type === "bullet_list_item" ||
          blocks[j].type === "ordered_list_item" ||
          blocks[j].type === "to_do")
      ) {
        j++;
      }
      html += renderForest(buildForest(blocks.slice(i, j)));
      i = j;
      continue;
    }

    if (block.type === "paragraph") {
      html += "<p>" + inlineToHtml(block.content) + "</p>";
    } else if (block.type === "heading") {
      const tag = "h" + (block.level || 1);
      html += "<" + tag + ">" + inlineToHtml(block.content) + "</" + tag + ">";
    } else if (block.type === "attachment") {
      html += renderAttachment(block);
    } else if (block.type === "table") {
      html += renderTable(block);
    } else if (block.type === "stage_gantt") {
      html += renderStageGantt(block);
    } else if (block.type === "linked_tasks") {
      html += '<div data-type="linked_tasks"><p>Связанные задачи</p></div>';
    }

    i++;
  }

  return html || "<p></p>";
}

// ────────────────────────────────────────────────────────────
// HTML -> RichDocument
// ────────────────────────────────────────────────────────────

function isListEl(el) {
  const t = el.tagName ? el.tagName.toLowerCase() : "";
  return t === "ul" || t === "ol";
}

function immediateNestedLists(li) {
  // вложенные списки именно этого li (не глубже)
  const found = [];
  const all = li.querySelectorAll("ul, ol");
  for (let i = 0; i < all.length; i++) {
    if (all[i].closest("li") === li) found.push(all[i]);
  }
  return found;
}

function parseListInto(listEl, indent, blocks) {
  const isTask = listEl.getAttribute("data-type") === "taskList";
  const ordered = listEl.tagName.toLowerCase() === "ol";

  const children = listEl.children;
  for (let i = 0; i < children.length; i++) {
    const li = children[i];
    if (!li || li.tagName.toLowerCase() !== "li") continue;

    const taskItem = isTask || li.getAttribute("data-type") === "taskItem";
    const type = taskItem
      ? "to_do"
      : ordered
        ? "ordered_list_item"
        : "bullet_list_item";

    // инлайн-контент li без вложенных списков и без чекбокса
    const clone = li.cloneNode(true);
    const nested = clone.querySelectorAll("ul, ol");
    for (let n = 0; n < nested.length; n++) nested[n].remove();
    const labels = clone.querySelectorAll("label");
    for (let n = 0; n < labels.length; n++) labels[n].remove();

    const block = createBlock(type, { indent: indent });
    block.content = htmlToInline(clone);
    if (taskItem) block.checked = li.getAttribute("data-checked") === "true";
    blocks.push(block);

    const nestedLists = immediateNestedLists(li);
    for (let n = 0; n < nestedLists.length; n++) {
      parseListInto(nestedLists[n], indent + 1, blocks);
    }
  }
}

function parseTable(tableEl) {
  const block = createBlock("table");
  const rows = [];
  const trs = tableEl.querySelectorAll("tr");
  for (let r = 0; r < trs.length; r++) {
    const tr = trs[r];
    const cellEls = tr.children;
    const cells = [];
    let isHeader = false;
    for (let c = 0; c < cellEls.length; c++) {
      const cellEl = cellEls[c];
      const tag = cellEl.tagName.toLowerCase();
      if (tag !== "td" && tag !== "th") continue;
      if (tag === "th") isHeader = true;
      const colSpan = Number(cellEl.getAttribute("colspan")) || 1;
      const rowSpan = Number(cellEl.getAttribute("rowspan")) || 1;
      cells.push({
        id: createId(),
        content: htmlToInline(cellEl),
        colSpan: colSpan > 1 ? colSpan : undefined,
        rowSpan: rowSpan > 1 ? rowSpan : undefined,
      });
    }
    if (cells.length === 0) continue;
    rows.push({ id: createId(), isHeader: isHeader, cells: cells });
  }
  block.rows = rows;
  return block;
}

function parseStageGantt(ganttEl) {
  const block = createBlock("stage_gantt");
  const stageEls = ganttEl.querySelectorAll("[data-stage-gantt-stage]");
  const stages = [];
  for (let i = 0; i < stageEls.length; i++) {
    const stageEl = stageEls[i];
    stages.push({
      id: stageEl.getAttribute("data-stage-id") || createId(),
      name: stageEl.getAttribute("data-stage-name") || "",
      color: stageEl.getAttribute("data-stage-color") || null,
      dateFrom: stageEl.getAttribute("data-stage-from") || "",
      dateTo: stageEl.getAttribute("data-stage-to") || "",
    });
  }
  block.stages = stages;
  return block;
}

function parseNode(node, blocks) {
  if (node.nodeType === 3) {
    const text = (node.nodeValue || "").trim();
    if (text) blocks.push(createParagraph(htmlToInline(wrapText(node.nodeValue))));
    return;
  }
  if (node.nodeType !== 1) return;

  const el = node;
  const tag = el.tagName.toLowerCase();

  // Clipboard HTML from Word/Google Docs often contains metadata and CSS
  // nodes next to the actual document fragment. They must not become phantom
  // paragraph blocks when the fragment is parsed.
  if (["script", "style", "meta", "link", "title", "head"].indexOf(tag) !== -1) {
    return;
  }

  if (tag === "p") {
    blocks.push(createParagraph(htmlToInline(el)));
  } else if (tag === "h1" || tag === "h2" || tag === "h3") {
    const level = Number(tag[1]);
    const b = createBlock("heading", { level: level });
    b.content = htmlToInline(el);
    blocks.push(b);
  } else if (tag === "h4" || tag === "h5" || tag === "h6") {
    const b = createBlock("heading", { level: 3 });
    b.content = htmlToInline(el);
    blocks.push(b);
  } else if (isListEl(el)) {
    parseListInto(el, 0, blocks);
  } else if (tag === "table") {
    blocks.push(parseTable(el));
  } else if (tag === "div" && el.getAttribute("data-type") === "linked_tasks") {
    blocks.push(createBlock("linked_tasks"));
  } else if (tag === "div" && el.getAttribute("data-type") === "stage_gantt") {
    blocks.push(parseStageGantt(el));
  } else if (tag === "attachment") {
    const size = el.getAttribute("data-size");
    const durationMs = el.getAttribute("data-duration-ms");
    blocks.push(
      createBlock("attachment", {
        fileId: el.getAttribute("data-id") ? Number(el.getAttribute("data-id")) : null,
        url: el.getAttribute("data-url") || "",
        downloadUrl: el.getAttribute("data-url") || "",
        previewUrl: el.getAttribute("data-preview-url") || "",
        kind: el.getAttribute("data-kind") || "file",
        editor: el.getAttribute("data-editor") || undefined,
        name: el.getAttribute("data-name") || "",
        size: size ? Number(size) : null,
        mime: el.getAttribute("data-mime") || "",
        durationMs: durationMs ? Number(durationMs) : null,
      }),
    );
  } else if (tag === "blockquote") {
    // blockquote в модели нет — разворачиваем в параграфы
    const kids = el.childNodes;
    for (let i = 0; i < kids.length; i++) parseNode(kids[i], blocks);
  } else if (tag === "div" || tag === "section" || tag === "article") {
    // обёртки — идём внутрь; если внутри нет блочных детей, трактуем как параграф
    if (hasBlockChildren(el)) {
      const kids = el.childNodes;
      for (let i = 0; i < kids.length; i++) parseNode(kids[i], blocks);
    } else {
      const inline = htmlToInline(el);
      if (inline.length) blocks.push(createParagraph(inline));
    }
  } else {
    // прочий инлайн на верхнем уровне -> параграф
    const inline = htmlToInline(el);
    if (inline.length) blocks.push(createParagraph(inline));
  }
}

function hasBlockChildren(el) {
  const kids = el.children;
  for (let i = 0; i < kids.length; i++) {
    const t = kids[i].tagName.toLowerCase();
    if (
      ["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table", "attachment", "blockquote", "div"].indexOf(t) !== -1
    ) {
      return true;
    }
  }
  return false;
}

function wrapText(text) {
  const span = document.createElement("span");
  span.textContent = text;
  return span;
}

/**
 * @param {string} html
 * @returns {import("./types").RichDocument}
 */
export function htmlToRichDocument(html) {
  const source = typeof html === "string" ? html : "";
  if (!source.trim()) return { version: DOC_VERSION, blocks: [createParagraph([])] };

  const parsed = new DOMParser().parseFromString(
    '<div id="__rd_root">' + source + "</div>",
    "text/html",
  );
  const root = parsed.getElementById("__rd_root");

  /** @type {import("./types").Block[]} */
  const blocks = [];
  if (root) {
    const kids = root.childNodes;
    for (let i = 0; i < kids.length; i++) parseNode(kids[i], blocks);
  }

  return normalizeDocument({ version: DOC_VERSION, blocks: blocks });
}

/**
 * Универсальный вход: принимает уже готовый JSON (object/string) ИЛИ HTML,
 * возвращает нормализованный RichDocument. Используется при загрузке описания.
 * @param {any} contentJson
 * @param {string} htmlFallback
 */
export function resolveIncomingDocument(contentJson, htmlFallback) {
  // 1) готовый JSON
  let parsed = contentJson;
  if (typeof parsed === "string" && parsed.trim()) {
    try {
      parsed = JSON.parse(parsed);
    } catch (_e) {
      parsed = null;
    }
  }
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.blocks)) {
    return normalizeDocument(parsed);
  }

  // 2) fallback: старый HTML
  return htmlToRichDocument(htmlFallback || "");
}

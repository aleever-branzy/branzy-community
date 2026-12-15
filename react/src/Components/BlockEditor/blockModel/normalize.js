// Нормализация модели: приведение к каноничному виду после любых правок и
// после конвертеров. Чистые функции, без DOM.

import {
  DOC_VERSION,
  MARK_TYPES,
  createId,
  createParagraph,
  isTextBlock,
} from "./types";

function sortMarks(marks) {
  if (!Array.isArray(marks)) return [];
  const seen = {};
  const out = [];
  // порядок фиксируем по MARK_TYPES, чтобы сравнение span'ов было стабильным
  for (let i = 0; i < MARK_TYPES.length; i++) {
    const m = MARK_TYPES[i];
    if (marks.indexOf(m) !== -1 && !seen[m]) {
      seen[m] = true;
      out.push(m);
    }
  }
  return out;
}

function spansEqualStyle(a, b) {
  if ((a.color || null) !== (b.color || null)) return false;
  if ((a.href || null) !== (b.href || null)) return false;
  const ma = a.marks || [];
  const mb = b.marks || [];
  if (ma.length !== mb.length) return false;
  for (let i = 0; i < ma.length; i++) {
    if (ma[i] !== mb[i]) return false;
  }
  return true;
}

const AUDIO_EXTENSIONS = [
  ".m4a", ".mp3", ".wav", ".ogg", ".oga", ".aac", ".flac",
  ".webm", ".weba", ".opus", ".amr", ".3gp",
];

function normalizeStageColor(value) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : null;
}

/**
 * Склеивает соседние span с одинаковым стилем, выкидывает пустые.
 * Пустой инлайн допустим (пустой блок) → [].
 * @param {import("./types").Inline} inline
 * @returns {import("./types").Inline}
 */
export function normalizeInline(inline) {
  if (!Array.isArray(inline)) return [];

  /** @type {import("./types").TextSpan[]} */
  const cleaned = [];
  for (let i = 0; i < inline.length; i++) {
    const raw = inline[i];
    if (!raw || typeof raw.text !== "string" || raw.text.length === 0) continue;

    const span = { text: raw.text };
    const marks = sortMarks(raw.marks);
    if (marks.length > 0) span.marks = marks;
    if (raw.color) span.color = raw.color;
    if (raw.href) span.href = raw.href;

    const prev = cleaned[cleaned.length - 1];
    if (prev && spansEqualStyle(prev, span)) {
      prev.text += span.text;
    } else {
      cleaned.push(span);
    }
  }
  return cleaned;
}

function normalizeCell(cell, createId) {
  return {
    id: cell && cell.id ? cell.id : createId(),
    content: normalizeInline(cell ? cell.content : []),
    colSpan: cell && cell.colSpan > 1 ? cell.colSpan : undefined,
    rowSpan: cell && cell.rowSpan > 1 ? cell.rowSpan : undefined,
  };
}

/**
 * Приводит весь документ к каноничному виду.
 * Гарантирует: version, ≥1 блок, нормализованный inline, валидный indent/level.
 * @param {any} doc
 * @returns {import("./types").RichDocument}
 */
export function normalizeDocument(doc) {
  const blocksIn =
    doc && Array.isArray(doc.blocks) ? doc.blocks : [];

  /** @type {import("./types").Block[]} */
  const blocks = [];

  for (let i = 0; i < blocksIn.length; i++) {
    const b = blocksIn[i];
    if (!b || typeof b.type !== "string") continue;

    const block = Object.assign({}, b);
    if (!block.id) block.id = createId();

    if (isTextBlock(block)) {
      block.content = normalizeInline(block.content);
    }

    if (block.type === "heading") {
      const lvl = Number(block.level);
      block.level = lvl === 2 ? 2 : lvl === 3 ? 3 : 1;
    }

    if (
      block.type === "bullet_list_item" ||
      block.type === "ordered_list_item" ||
      block.type === "to_do"
    ) {
      let indent = Number(block.indent);
      if (!(indent >= 0)) indent = 0;
      if (indent > 8) indent = 8;
      block.indent = indent;
    }

    if (block.type === "to_do") {
      block.checked = Boolean(block.checked);
    }

    if (block.type === "attachment") {
      if (!block.url && !block.downloadUrl && !block.fileId) continue;
      block.fileId = block.fileId != null ? Number(block.fileId) : null;
      block.name = String(block.name || "");
      block.mime = String(block.mime || "");
      block.size = block.size != null ? Number(block.size) : null;
      const mime = block.mime.toLowerCase();
      const ext = block.name.toLowerCase().match(/\.[a-z0-9]+$/);
      const extension = ext ? ext[0] : "";
      block.editor = block.editor === "drawio" || extension === ".drawio" ? "drawio" : undefined;
      const isAudio = mime.indexOf("audio/") === 0 || AUDIO_EXTENSIONS.indexOf(extension) !== -1;
      block.kind = block.kind === "audio" || isAudio
        ? "audio"
        : block.kind === "image" || mime.indexOf("image/") === 0 ||
            [".jpg", ".jpeg", ".png", ".gif", ".webp"].indexOf(extension) !== -1
          ? "image"
          : "file";
      block.downloadUrl = block.downloadUrl || (block.fileId ? "/api/download_file/" + block.fileId : block.url || "");
      block.previewUrl = block.previewUrl || (block.kind === "image" && block.fileId ? "/api/view_image/" + block.fileId : "");
      block.url = block.downloadUrl;
      block.durationMs = block.durationMs != null ? Number(block.durationMs) : null;
    }

    if (block.type === "table") {
      const rowsIn = Array.isArray(block.rows) ? block.rows : [];
      const rows = [];
      for (let r = 0; r < rowsIn.length; r++) {
        const row = rowsIn[r] || {};
        const cellsIn = Array.isArray(row.cells) ? row.cells : [];
        const cells = [];
        for (let c = 0; c < cellsIn.length; c++) {
          cells.push(normalizeCell(cellsIn[c], createId));
        }
        if (cells.length === 0) continue;
        rows.push({
          id: row.id || createId(),
          isHeader: Boolean(row.isHeader),
          cells: cells,
        });
      }
      if (rows.length === 0) continue; // пустая таблица не имеет смысла
      block.rows = rows;
      // Ширины колонок (px): годятся, только если их ровно по числу колонок.
      if (Array.isArray(block.columnWidths) && block.columnWidths.length === rows[0].cells.length) {
        block.columnWidths = block.columnWidths.map(function (w) {
          const n = Number(w);
          return Number.isFinite(n) ? Math.max(48, Math.min(1200, Math.round(n))) : 140;
        });
      } else {
        delete block.columnWidths;
      }
    }

    if (block.type === "stage_gantt") {
      const stagesIn = Array.isArray(block.stages) ? block.stages : [];
      block.stages = stagesIn.map(function (stage) {
        const from = stage && (stage.dateFrom || stage.date_from);
        const to = stage && (stage.dateTo || stage.date_to);
        return {
          id: stage && stage.id ? String(stage.id) : createId(),
          name: stage && typeof stage.name === "string" ? stage.name : "",
          color: normalizeStageColor(stage && stage.color),
          dateFrom: typeof from === "string" ? from : "",
          dateTo: typeof to === "string" ? to : "",
        };
      });
    }

    blocks.push(block);
  }

  if (blocks.length === 0) blocks.push(createParagraph([]));

  return { version: DOC_VERSION, blocks: blocks };
}

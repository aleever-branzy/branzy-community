// Portable rich-document model for task descriptions.
//
// Этот модуль намеренно не зависит от DOM/React — только чистые данные и
// хелперы. Он должен один-в-один переехать в native (React Native) как есть.
// Единственное место с DOM — htmlSerializer.js (нужен только на вебе для
// миграции старого HTML и обратной совместимости).

/**
 * @typedef {"bold"|"italic"|"underline"|"strike"|"code"} MarkType
 *
 * @typedef {Object} TextSpan
 * @property {string} text
 * @property {MarkType[]} [marks]
 * @property {string|null} [color]  hex из палитры; null/absent = дефолт
 * @property {string|null} [href]   безопасная ссылка; null/absent = обычный текст
 *
 * @typedef {TextSpan[]} Inline
 *
 * @typedef {"paragraph"|"heading"|"bullet_list_item"|"ordered_list_item"|"to_do"|"attachment"|"table"|"stage_gantt"|"linked_tasks"} BlockType
 *
 * @typedef {Object} Block
 * @property {string} id
 * @property {BlockType} type
 * @property {Inline} [content]
 * @property {1|2|3} [level]          heading
 * @property {number} [indent]        list items
 * @property {boolean} [checked]      to_do
 * @property {number} [fileId]        attachment
 * @property {"image"|"audio"|"file"} [kind]
 * @property {"drawio"} [editor]      optional file editor
 * @property {string} [url]           deprecated internal download alias
 * @property {string} [previewUrl]
 * @property {string} [downloadUrl]
 * @property {string} [name]
 * @property {number|null} [size]
 * @property {string} [mime]
 * @property {number|null} [durationMs]
 * @property {TableRow[]} [rows]      table
 * @property {number[]} [columnWidths] column widths in pixels (linked_tasks, table)
 *
 * @typedef {Object} TableCell
 * @property {string} id
 * @property {Inline} content
 * @property {number} [colSpan]
 * @property {number} [rowSpan]
 *
 * @typedef {Object} TableRow
 * @property {string} id
 * @property {boolean} [isHeader]
 * @property {TableCell[]} cells
 *
 * @typedef {Object} RichDocument
 * @property {1} version
 * @property {Block[]} blocks
 */

export const DOC_VERSION = 1;

export const MARK_TYPES = ["bold", "italic", "underline", "strike", "code"];

export const BLOCK_TYPES = [
  "paragraph",
  "heading",
  "bullet_list_item",
  "ordered_list_item",
  "to_do",
  "attachment",
  "table",
  "stage_gantt",
  "linked_tasks",
];

/** Типы блоков, у которых есть редактируемое инлайн-содержимое (content). */
export const TEXT_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "bullet_list_item",
  "ordered_list_item",
  "to_do",
];

export const LIST_BLOCK_TYPES = [
  "bullet_list_item",
  "ordered_list_item",
  "to_do",
];

export function isTextBlock(block) {
  return Boolean(block) && TEXT_BLOCK_TYPES.indexOf(block.type) !== -1;
}

export function isListBlock(block) {
  return Boolean(block) && LIST_BLOCK_TYPES.indexOf(block.type) !== -1;
}

/** Стабильный id блока/строки/ячейки. Генерируется один раз при создании. */
export function createId() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return "b_" + crypto.randomUUID();
    }
  } catch (_e) {
    // ignore
  }
  return "b_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** @returns {TextSpan} */
export function createSpan(text, marks, color, href) {
  const span = { text: String(text == null ? "" : text) };
  if (Array.isArray(marks) && marks.length > 0) span.marks = marks.slice();
  if (color) span.color = color;
  if (href) span.href = href;
  return span;
}

/**
 * @param {BlockType} type
 * @param {Partial<Block>} [extra]
 * @returns {Block}
 */
export function createBlock(type, extra) {
  /** @type {Block} */
  const block = { id: createId(), type: type };

  if (TEXT_BLOCK_TYPES.indexOf(type) !== -1) block.content = [];
  if (type === "heading") block.level = 1;
  if (LIST_BLOCK_TYPES.indexOf(type) !== -1) block.indent = 0;
  if (type === "to_do") block.checked = false;
  if (type === "table") block.rows = [];
  if (type === "stage_gantt") block.stages = [];

  return Object.assign(block, extra || {});
}

/** @returns {Block} */
export function createParagraph(content) {
  const block = createBlock("paragraph");
  if (Array.isArray(content)) block.content = content;
  return block;
}

/** @returns {RichDocument} */
export function createEmptyDocument() {
  return { version: DOC_VERSION, blocks: [createParagraph([])] };
}

/** Есть ли в документе хоть какой-то осмысленный контент. */
export function documentHasContent(doc) {
  if (!doc || !Array.isArray(doc.blocks)) return false;

  for (let i = 0; i < doc.blocks.length; i++) {
    const block = doc.blocks[i];
    if (!block) continue;

    if (block.type === "attachment" || block.type === "table" || block.type === "stage_gantt" || block.type === "linked_tasks") return true;

    if (Array.isArray(block.content)) {
      for (let j = 0; j < block.content.length; j++) {
        if (String(block.content[j].text || "").trim()) return true;
      }
    }
  }
  return false;
}

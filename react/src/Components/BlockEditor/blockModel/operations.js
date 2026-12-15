// Операции редактирования над массивом блоков. Чистые функции: принимают
// blocks, возвращают { blocks, selection }, где selection говорит, куда
// поставить каретку ({ blockId, offset } — offset в СИМВОЛАХ plain-текста).
// Эта логика полностью портируема в native.

import {
  createBlock,
  createId,
  createParagraph,
  isTextBlock,
  isListBlock,
} from "./types";
import { normalizeInline } from "./normalize";

export function plainText(inline) {
  if (!Array.isArray(inline)) return "";
  let out = "";
  for (let i = 0; i < inline.length; i++) out += inline[i].text || "";
  return out;
}

export function plainLength(inline) {
  return plainText(inline).length;
}

function indexOfBlock(blocks, blockId) {
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].id === blockId) return i;
  }
  return -1;
}

/**
 * Enter: разбить блок на два по контенту (inlineBefore/inlineAfter уже
 * посчитаны в EditableInline из позиции каретки).
 */
export function splitBlock(blocks, blockId, inlineBefore, inlineAfter) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return { blocks: blocks, selection: null };

  const current = blocks[idx];
  const next = blocks.slice();

  const updatedCurrent = Object.assign({}, current, {
    content: normalizeInline(inlineBefore),
  });

  let newBlock;
  if (isListBlock(current)) {
    newBlock = createBlock(current.type, { indent: current.indent || 0 });
    if (current.type === "to_do") newBlock.checked = false;
    newBlock.content = normalizeInline(inlineAfter);
  } else {
    newBlock = createParagraph(normalizeInline(inlineAfter));
  }

  next.splice(idx, 1, updatedCurrent, newBlock);
  return { blocks: next, selection: { blockId: newBlock.id, offset: 0 } };
}

/**
 * Backspace в начале блока: слить с предыдущим текстовым блоком.
 * Если предыдущего текстового нет — вернём null (обработается отдельно).
 */
export function mergeWithPrevious(blocks, blockId) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx <= 0) return null;

  const current = blocks[idx];
  const prev = blocks[idx - 1];
  if (!isTextBlock(current) || !isTextBlock(prev)) return null;

  const caretOffset = plainLength(prev.content);
  const mergedContent = normalizeInline(
    (prev.content || []).concat(current.content || []),
  );

  const next = blocks.slice();
  const updatedPrev = Object.assign({}, prev, { content: mergedContent });
  next.splice(idx - 1, 2, updatedPrev);

  return {
    blocks: next,
    selection: { blockId: prev.id, offset: caretOffset },
  };
}

/** Сменить тип блока (paragraph/heading/list/...). */
export function changeBlockType(blocks, blockId, newType, extra) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return { blocks: blocks, selection: null };

  const current = blocks[idx];
  const content = current.content || [];
  const fresh = createBlock(newType, extra);
  if (isTextBlock(fresh)) fresh.content = normalizeInline(content);
  fresh.id = current.id; // сохраняем id, чтобы каретка/ключи не прыгали
  // Вложенность списка при смене маркера сохраняем: bullet → numbered не
  // должен распрямлять уровни.
  if (isListBlock(fresh) && isListBlock(current)) fresh.indent = current.indent || 0;

  const next = blocks.slice();
  next.splice(idx, 1, fresh);
  return {
    blocks: next,
    selection: { blockId: fresh.id, offset: plainLength(fresh.content) },
  };
}

function idLookup(blockIds) {
  const map = {};
  const list = blockIds || [];
  for (let i = 0; i < list.length; i++) map[String(list[i])] = true;
  return map;
}

/**
 * Смена типа сразу у набора блоков — множественное выделение.
 * Нетекстовые блоки (attachment/table) в наборе пропускаются: их контент
 * живёт в других полях и при конверсии в текстовый блок потерялся бы.
 * Возвращает исходный массив, если менять нечего.
 */
export function changeBlocksType(blocks, blockIds, newType, extra) {
  const ids = idLookup(blockIds);
  let changed = false;

  const next = blocks.map(function (block) {
    if (!ids[String(block.id)] || !isTextBlock(block)) return block;

    const fresh = createBlock(newType, extra);
    if (!isTextBlock(fresh)) return block;
    fresh.content = normalizeInline(block.content || []);
    fresh.id = block.id; // id сохраняем — выделение блоков не должно слетать
    if (isListBlock(fresh) && isListBlock(block)) fresh.indent = block.indent || 0;

    changed = true;
    return fresh;
  });

  return changed ? next : blocks;
}

/** Отступ сразу у набора блоков. Неспископодобные блоки пропускаются. */
export function changeBlocksIndent(blocks, blockIds, delta) {
  const ids = idLookup(blockIds);
  let changed = false;

  const next = blocks.map(function (block) {
    if (!ids[String(block.id)] || !isListBlock(block)) return block;

    let indent = (block.indent || 0) + delta;
    if (indent < 0) indent = 0;
    if (indent > 8) indent = 8;
    if (indent === (block.indent || 0)) return block;

    changed = true;
    return Object.assign({}, block, { indent: indent });
  });

  return changed ? next : blocks;
}

/** Tab / Shift+Tab: изменить отступ элемента списка. */
export function changeIndent(blocks, blockId, delta) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return { blocks: blocks, selection: null };
  const current = blocks[idx];
  if (!isListBlock(current)) return { blocks: blocks, selection: null };

  let indent = (current.indent || 0) + delta;
  if (indent < 0) indent = 0;
  if (indent > 8) indent = 8;
  if (indent === (current.indent || 0)) {
    return { blocks: blocks, selection: null };
  }

  const next = blocks.slice();
  next.splice(idx, 1, Object.assign({}, current, { indent: indent }));
  return { blocks: next, selection: null };
}

export function toggleChecked(blocks, blockId) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1 || blocks[idx].type !== "to_do") {
    return { blocks: blocks, selection: null };
  }
  const next = blocks.slice();
  next.splice(idx, 1, Object.assign({}, blocks[idx], { checked: !blocks[idx].checked }));
  return { blocks: next, selection: null };
}

/** Обновить инлайн-контент блока (при вводе). */
export function setBlockContent(blocks, blockId, inline) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return blocks;
  const next = blocks.slice();
  next.splice(idx, 1, Object.assign({}, blocks[idx], {
    content: normalizeInline(inline),
  }));
  return next;
}

/**
 * Вставить набор блоков в текущий contenteditable-блок.
 * before/after уже рассчитаны относительно DOM-каретки, поэтому inline marks
 * исходного текста и вставляемого HTML сохраняются без промежуточного plain text.
 */
export function insertPastedBlocks(blocks, blockId, before, after, pastedBlocks) {
  const idx = indexOfBlock(blocks, blockId);
  const current = idx === -1 ? null : blocks[idx];
  if (!current || !isTextBlock(current) || !Array.isArray(pastedBlocks) || pastedBlocks.length === 0) {
    return { blocks: blocks, selection: null };
  }

  const prefix = normalizeInline(before);
  const suffix = normalizeInline(after);

  // Среди вставляемого есть таблица: она не умеет «склеиваться» с текстом блока,
  // поэтому текущий блок делится на «до» и «после», а вставка идёт между ними.
  if (pastedBlocks.some(function (b) { return !isTextBlock(b); })) {
    const out = [];
    if (prefix.length > 0) out.push(Object.assign({}, current, { content: prefix }));
    out.push.apply(out, pastedBlocks);
    const last = pastedBlocks[pastedBlocks.length - 1];
    let selection;
    if (suffix.length > 0 || !isTextBlock(last)) {
      // После таблицы всегда нужен абзац, куда можно встать и печатать дальше.
      const keepType = isListBlock(current);
      const tail = keepType
        ? Object.assign({}, current, { id: createId(), content: suffix, checked: false })
        : createParagraph(suffix);
      out.push(tail);
      selection = { blockId: tail.id, offset: 0 };
    } else {
      selection = { blockId: last.id, offset: plainLength(last.content) };
    }
    const mixed = blocks.slice(0, idx).concat(out, blocks.slice(idx + 1));
    return { blocks: mixed, selection: selection };
  }
  const first = pastedBlocks[0];
  const hasExistingPrefix = prefix.length > 0;
  const firstTypeDiffers = first.type !== current.type;
  const next = blocks.slice();
  const inserted = [];
  let selectionBlockId = current.id;
  let selectionOffset = 0;

  // При вставке с начала текущий блок переиспользует id и принимает тип
  // первого вставленного блока. Это важно для вставки списка в пустой абзац.
  if (!hasExistingPrefix && !firstTypeDiffers) {
    const currentContent = normalizeInline((first.content || []).concat(suffix));
    next.splice(idx, 1, Object.assign({}, current, { content: currentContent }));
    inserted.push.apply(inserted, pastedBlocks.slice(1));
    selectionBlockId = current.id;
    selectionOffset = plainLength(first.content);
  } else if (!hasExistingPrefix) {
    const firstContent = normalizeInline((first.content || []).concat(suffix));
    next.splice(idx, 1, Object.assign({}, first, { id: current.id, content: firstContent }));
    inserted.push.apply(inserted, pastedBlocks.slice(1));
    selectionBlockId = current.id;
    selectionOffset = plainLength(first.content);
  } else if (firstTypeDiffers) {
    next.splice(idx, 1, Object.assign({}, current, { content: prefix }));
    inserted.push.apply(inserted, pastedBlocks);
    const last = inserted[inserted.length - 1];
    last.content = normalizeInline((last.content || []).concat(suffix));
    selectionBlockId = last.id;
    selectionOffset = plainLength(last.content) - plainLength(suffix);
  } else {
    next.splice(idx, 1, Object.assign({}, current, {
      content: normalizeInline(prefix.concat(first.content || [])),
    }));
    inserted.push.apply(inserted, pastedBlocks.slice(1));
    if (inserted.length > 0) {
      const last = inserted[inserted.length - 1];
      last.content = normalizeInline((last.content || []).concat(suffix));
      selectionBlockId = last.id;
      selectionOffset = plainLength(last.content) - plainLength(suffix);
    } else {
      const currentContent = next[idx].content || [];
      selectionBlockId = current.id;
      selectionOffset = plainLength(currentContent) - plainLength(suffix);
      next[idx].content = normalizeInline(currentContent.concat(suffix));
    }
  }

  if (inserted.length > 0) next.splice(idx + 1, 0, ...inserted);

  return {
    blocks: next,
    selection: {
      blockId: selectionBlockId,
      offset: Math.max(0, selectionOffset),
    },
  };
}

export function insertBlockAfter(blocks, blockId, block) {
  const idx = indexOfBlock(blocks, blockId);
  const next = blocks.slice();
  if (idx === -1) next.push(block);
  else next.splice(idx + 1, 0, block);
  return {
    blocks: next,
    selection: isTextBlock(block) ? { blockId: block.id, offset: 0 } : null,
  };
}

export function removeBlock(blocks, blockId) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return { blocks: blocks, selection: null };

  const next = blocks.slice();
  next.splice(idx, 1);

  // куда увести каретку: предыдущий текстовый блок, иначе следующий
  let selection = null;
  for (let i = idx - 1; i >= 0; i--) {
    if (isTextBlock(next[i])) {
      selection = { blockId: next[i].id, offset: plainLength(next[i].content) };
      break;
    }
  }
  if (!selection) {
    for (let i = idx; i < next.length; i++) {
      if (isTextBlock(next[i])) {
        selection = { blockId: next[i].id, offset: 0 };
        break;
      }
    }
  }

  return { blocks: next, selection: selection };
}

/**
 * Удалить несколько блоков одной операцией. blockIds может быть Set или
 * массивом идентификаторов. После удаления возвращается соседний текстовый
 * блок для восстановления фокуса.
 */
export function removeBlocks(blocks, blockIds) {
  const ids = blockIds instanceof Set ? blockIds : new Set(blockIds || []);
  if (ids.size === 0) return { blocks: blocks, selection: null };

  let firstSelectedIndex = -1;
  for (let i = 0; i < blocks.length; i++) {
    if (ids.has(String(blocks[i].id)) || ids.has(blocks[i].id)) {
      firstSelectedIndex = i;
      break;
    }
  }
  if (firstSelectedIndex === -1) return { blocks: blocks, selection: null };

  const next = blocks.filter(function (block) {
    return !ids.has(String(block.id)) && !ids.has(block.id);
  });

  // Документ всегда должен иметь хотя бы один редактируемый блок.
  if (next.length === 0) {
    const empty = createParagraph([]);
    return {
      blocks: [empty],
      selection: { blockId: empty.id, offset: 0 },
    };
  }

  // Сначала пытаемся вернуть каретку в ближайший блок слева от удалённого
  // диапазона, затем — в первый блок справа.
  let survivor = null;
  for (let i = firstSelectedIndex - 1; i >= 0; i--) {
    const candidate = blocks[i];
    if (!ids.has(String(candidate.id)) && !ids.has(candidate.id) && isTextBlock(candidate)) {
      survivor = candidate;
      break;
    }
  }
  if (!survivor) {
    for (let i = firstSelectedIndex; i < blocks.length; i++) {
      const candidate = blocks[i];
      if (!ids.has(String(candidate.id)) && !ids.has(candidate.id) && isTextBlock(candidate)) {
        survivor = candidate;
        break;
      }
    }
  }

  if (!survivor) {
    const empty = createParagraph([]);
    const insertAt = Math.min(firstSelectedIndex, next.length);
    next.splice(insertAt, 0, empty);
    survivor = empty;
  }

  return {
    blocks: next,
    selection: {
      blockId: survivor.id,
      offset: survivor.content ? plainLength(survivor.content) : 0,
    },
  };
}

// ── Таблицы ───────────────────────────────────────────────────────────────
// Операции над строками/колонками таблицы. Как и остальные, чистые: возвращают
// новый массив блоков либо исходный, если применить операцию нельзя.
// Портируется в native один-в-один.

function createCell() {
  return { id: createId(), content: [] };
}

/** Найти блок-таблицу и подменить его rows результатом mapper. */
function withTableRows(blocks, blockId, mapper) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return blocks;
  const block = blocks[idx];
  if (block.type !== "table") return blocks;
  const rows = mapper(block.rows || []);
  if (!rows || rows === block.rows) return blocks;
  const next = blocks.slice();
  next.splice(idx, 1, Object.assign({}, block, { rows: rows }));
  return next;
}

/** Индекс колонки по ячейке — колонки идентифицируются позицией в строке. */
function columnIndexOf(rows, rowId, cellId) {
  const row = rows.filter(function (r) { return r.id === rowId; })[0];
  if (!row) return -1;
  const cells = row.cells || [];
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].id === cellId) return i;
  }
  return -1;
}

export function setTableCellContent(blocks, blockId, rowId, cellId, inline) {
  return withTableRows(blocks, blockId, function (rows) {
    return rows.map(function (row) {
      if (row.id !== rowId) return row;
      return Object.assign({}, row, {
        cells: (row.cells || []).map(function (cell) {
          if (cell.id !== cellId) return cell;
          return Object.assign({}, cell, { content: normalizeInline(inline) });
        }),
      });
    });
  });
}

/** Новая строка под строкой rowId (ширина берётся из неё же). */
export function insertTableRow(blocks, blockId, rowId) {
  return withTableRows(blocks, blockId, function (rows) {
    if (rows.length === 0) return rows;
    let idx = -1;
    for (let i = 0; i < rows.length; i++) if (rows[i].id === rowId) idx = i;
    if (idx === -1) idx = rows.length - 1;
    const columnCount = Math.max((rows[idx].cells || []).length, 1);
    const cells = [];
    for (let i = 0; i < columnCount; i++) cells.push(createCell());
    const newRow = { id: createId(), isHeader: false, cells: cells };
    return rows.slice(0, idx + 1).concat([newRow], rows.slice(idx + 1));
  });
}

export const TABLE_MIN_COLUMN_WIDTH = 48;
export const TABLE_MAX_COLUMN_WIDTH = 1200;
const TABLE_DEFAULT_COLUMN_WIDTH = 140;

/** Найти блок-таблицу и подменить его целиком (rows и columnWidths вместе). */
function withTable(blocks, blockId, mapper) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return blocks;
  const block = blocks[idx];
  if (block.type !== "table") return blocks;
  const nextBlock = mapper(block);
  if (!nextBlock || nextBlock === block) return blocks;
  const next = blocks.slice();
  next.splice(idx, 1, nextBlock);
  return next;
}

function tableColumnCount(rows) {
  return rows[0] && rows[0].cells ? rows[0].cells.length : 0;
}

/** Ширины колонок валидны, только если их ровно столько, сколько колонок. */
function validWidths(block) {
  const widths = block.columnWidths;
  if (!Array.isArray(widths)) return null;
  return widths.length === tableColumnCount(block.rows || []) ? widths : null;
}

/** Новая колонка перед позицией index (0 — слева от первой, N — после последней). */
export function insertTableColumnAt(blocks, blockId, index) {
  return withTable(blocks, blockId, function (block) {
    const rows = block.rows || [];
    if (rows.length === 0) return block;
    const count = tableColumnCount(rows);
    const at = Math.max(0, Math.min(Number(index) || 0, count));
    const widths = validWidths(block);
    const next = Object.assign({}, block, {
      rows: rows.map(function (row) {
        const cells = row.cells || [];
        const pos = Math.min(at, cells.length);
        return Object.assign({}, row, {
          cells: cells.slice(0, pos).concat([createCell()], cells.slice(pos)),
        });
      }),
    });
    if (widths) {
      const neighbour = widths[Math.min(at, widths.length - 1)] || TABLE_DEFAULT_COLUMN_WIDTH;
      next.columnWidths = widths.slice(0, at).concat([neighbour], widths.slice(at));
    }
    return next;
  });
}

/** Новая колонка справа от ячейки cellId — во всех строках. */
export function insertTableColumn(blocks, blockId, rowId, cellId) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1 || blocks[idx].type !== "table") return blocks;
  const colIndex = columnIndexOf(blocks[idx].rows || [], rowId, cellId);
  return insertTableColumnAt(blocks, blockId, colIndex + 1);
}

/** Новая строка перед позицией index (0 — над первой, N — под последней). */
export function insertTableRowAt(blocks, blockId, index) {
  return withTable(blocks, blockId, function (block) {
    const rows = block.rows || [];
    if (rows.length === 0) return block;
    const at = Math.max(0, Math.min(Number(index) || 0, rows.length));
    const count = Math.max(tableColumnCount(rows), 1);
    const cells = [];
    for (let i = 0; i < count; i++) cells.push(createCell());
    const newRow = { id: createId(), isHeader: false, cells: cells };
    return Object.assign({}, block, {
      rows: rows.slice(0, at).concat([newRow], rows.slice(at)),
    });
  });
}

/** Ширины колонок в пикселях; null сбрасывает на авто-раскладку. */
export function setTableColumnWidths(blocks, blockId, widths) {
  return withTable(blocks, blockId, function (block) {
    const next = Object.assign({}, block);
    if (widths == null) {
      delete next.columnWidths;
      return next;
    }
    if (widths.length !== tableColumnCount(block.rows || [])) return block;
    next.columnWidths = widths.map(clampTableWidth);
    return next;
  });
}

export function clampTableWidth(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return TABLE_DEFAULT_COLUMN_WIDTH;
  return Math.max(TABLE_MIN_COLUMN_WIDTH, Math.min(TABLE_MAX_COLUMN_WIDTH, Math.round(n)));
}

/** Новый блок-таблица из сетки строк (grid[r][c]); все строки выравниваются по ширине. */
export function tableFromGrid(grid) {
  const width = grid.reduce(function (max, line) { return Math.max(max, line.length); }, 1);
  const rows = grid.map(function (line) {
    const cells = [];
    for (let c = 0; c < width; c++) {
      const text = line[c];
      cells.push({ id: createId(), content: normalizeInline(text ? [{ text: text }] : []) });
    }
    return { id: createId(), isHeader: false, cells: cells };
  });
  return createBlock("table", { rows: rows });
}

/**
 * Вставить сетку текстов (grid[r][c]) начиная с ячейки (startR, startC).
 * Не хватает строк/колонок — таблица расширяется (новые строки без шапки,
 * новым колонкам достаётся стандартная ширина, если ширины заданы).
 */
export function pasteTableGrid(blocks, blockId, startR, startC, grid) {
  return withTable(blocks, blockId, function (block) {
    const rows = block.rows || [];
    if (rows.length === 0 || !grid || grid.length === 0) return block;
    const gridCols = grid.reduce(function (max, line) { return Math.max(max, line.length); }, 0);
    if (gridCols === 0) return block;
    const baseCols = tableColumnCount(rows);
    const needRows = startR + grid.length;
    const needCols = Math.max(baseCols, startC + gridCols);

    const widths = validWidths(block);
    const next = rows.map(function (row) {
      const cells = (row.cells || []).slice();
      while (cells.length < needCols) cells.push(createCell());
      return Object.assign({}, row, { cells: cells });
    });
    while (next.length < needRows) {
      const cells = [];
      for (let i = 0; i < needCols; i++) cells.push(createCell());
      next.push({ id: createId(), isHeader: false, cells: cells });
    }
    for (let r = 0; r < grid.length; r++) {
      const row = next[startR + r];
      row.cells = row.cells.slice();
      for (let c = 0; c < grid[r].length; c++) {
        const text = grid[r][c];
        row.cells[startC + c] = Object.assign({}, row.cells[startC + c], {
          content: normalizeInline(text ? [{ text: text }] : []),
        });
      }
    }
    const out = Object.assign({}, block, { rows: next });
    if (widths && needCols > baseCols) {
      const extra = [];
      for (let i = baseCols; i < needCols; i++) extra.push(TABLE_DEFAULT_COLUMN_WIDTH);
      out.columnWidths = widths.concat(extra);
    }
    return out;
  });
}

/** Очистить содержимое ячеек прямоугольника {r1,c1,r2,c2} (границы включительно). */
export function clearTableCells(blocks, blockId, rect) {
  return withTableRows(blocks, blockId, function (rows) {
    const r1 = Math.min(rect.r1, rect.r2);
    const r2 = Math.max(rect.r1, rect.r2);
    const c1 = Math.min(rect.c1, rect.c2);
    const c2 = Math.max(rect.c1, rect.c2);
    let changed = false;
    const next = rows.map(function (row, r) {
      if (r < r1 || r > r2) return row;
      return Object.assign({}, row, {
        cells: (row.cells || []).map(function (cell, c) {
          if (c < c1 || c > c2 || !cell.content || cell.content.length === 0) return cell;
          changed = true;
          return Object.assign({}, cell, { content: [] });
        }),
      });
    });
    return changed ? next : rows;
  });
}

/** Удалить строку. Последнюю строку таблицы не трогаем. */
export function deleteTableRow(blocks, blockId, rowId) {
  return withTableRows(blocks, blockId, function (rows) {
    if (rows.length <= 1) return rows;
    const next = rows.filter(function (row) { return row.id !== rowId; });
    if (next.length === rows.length) return rows;
    return next;
  });
}

/** Удалить колонку во всех строках. Последнюю колонку не трогаем. */
export function deleteTableColumn(blocks, blockId, rowId, cellId) {
  return withTable(blocks, blockId, function (block) {
    const rows = block.rows || [];
    const colIndex = columnIndexOf(rows, rowId, cellId);
    if (colIndex === -1) return block;
    if (tableColumnCount(rows) <= 1) return block;
    const widths = validWidths(block);
    const next = Object.assign({}, block, {
      rows: rows.map(function (row) {
        return Object.assign({}, row, {
          cells: (row.cells || []).filter(function (_cell, i) { return i !== colIndex; }),
        });
      }),
    });
    if (widths) {
      next.columnWidths = widths.filter(function (_w, i) { return i !== colIndex; });
    }
    return next;
  });
}

export function moveBlock(blocks, blockId, targetIndex) {
  const idx = indexOfBlock(blocks, blockId);
  if (idx === -1) return blocks;
  const next = blocks.slice();
  const [moved] = next.splice(idx, 1);
  let ti = targetIndex;
  if (ti < 0) ti = 0;
  if (ti > next.length) ti = next.length;
  next.splice(ti, 0, moved);
  return next;
}

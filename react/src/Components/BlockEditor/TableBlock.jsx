import { createPortal } from "react-dom";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@heroicons/react/16/solid";
import { inlineToHtml } from "./blockModel/inlineHtml";
import { parseTsv } from "./blockModel/tsv";
import { evalTable, columnLabel, extractFormulaRefs, isFormulaText, FORMULA_HELP } from "./blockModel/formulas";
import { plainText, TABLE_MIN_COLUMN_WIDTH, TABLE_MAX_COLUMN_WIDTH, clampTableWidth } from "./blockModel/operations";

// Блок «Таблица»: ячейки-contenteditable + то, чего нет в модели документа и что
// живёт только здесь:
//  — «+» на границах колонок (над таблицей) и строк (слева), клик вставляет;
//  — ручки ширины колонок (ширины пишутся в block.columnWidths одним коммитом);
//  — выделение прямоугольника ячеек мышью / Shift+клик, копирование как TSV+HTML.
// Структурные правки уходят наверх через handlers.onTable*, сам блок документ не меняет.

const ZONE = 16; // ширина «зоны наведения» за краем таблицы, px
const SNAP = 14; // на каком расстоянии от границы появляется «+», px
const HANDLE = 6; // ширина ручки ресайза, px

function rectOf(a, b) {
  return {
    r1: Math.min(a.r, b.r),
    c1: Math.min(a.c, b.c),
    r2: Math.max(a.r, b.r),
    c2: Math.max(a.c, b.c),
  };
}

function inRect(sel, r, c) {
  return Boolean(sel) && r >= sel.r1 && r <= sel.r2 && c >= sel.c1 && c <= sel.c2;
}

// Позиции, где ссылку ждут: после «=», оператора, скобки, разделителя аргументов.
const REF_SLOT = /(?:^=|[-+*/^(,;:<>=])\s*$/;

function refLabel(a, b) {
  const one = function (p) { return columnLabel(p.c) + (p.r + 1); };
  return a.r === b.r && a.c === b.c ? one(a) : one({ r: Math.min(a.r, b.r), c: Math.min(a.c, b.c) }) + ":" + one({ r: Math.max(a.r, b.r), c: Math.max(a.c, b.c) });
}

// Позиция каретки/выделения внутри contenteditable в символах текста.
function caretOffsets(el) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0);
  const pre = range.cloneRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  return { start: start, end: start + range.toString().length };
}

function placeCaret(el, offset) {
  const range = document.createRange();
  if (el.firstChild) range.setStart(el.firstChild, Math.min(offset, (el.firstChild.nodeValue || "").length));
  else range.setStart(el, 0);
  range.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// Слово перед кареткой (имя функции, которое набирают).
const WORD_TAIL = /([\p{L}_][\p{L}\p{N}_]*)$/u;

function tsvEscape(text) {
  return /[\t\n"]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function escapeHtmlText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export default function TableBlock(props) {
  const { block, handlers, editable, t } = props;
  const rows = block.rows || [];
  const columnCount = rows[0] && rows[0].cells ? rows[0].cells.length : 0;

  // Результаты формул считаются на каждый показ, в документе лежит только исходник.
  const results = useMemo(function () { return evalTable(rows); }, [rows]);
  const [editingId, setEditingId] = useState(null); // ячейка в фокусе: показываем исходник формулы
  const [typingFormula, setTypingFormula] = useState(false);
  const [refRects, setRefRects] = useState([]); // на что ссылается редактируемая формула
  const [hint, setHint] = useState(null); // подсказка функций: {items,index,start,end,left,top,navigated}
  const refDragRef = useRef(null); // {anchor:{r,c}, start, end} — вставка ссылки кликом/протяжкой

  const wrapRef = useRef(null);
  const innerRef = useRef(null);
  const tableRef = useRef(null);

  const savedWidths =
    Array.isArray(block.columnWidths) && block.columnWidths.length === columnCount ? block.columnWidths : null;
  const [widths, setWidths] = useState(savedWidths);
  const resizeRef = useRef(null);
  useEffect(function () {
    if (!resizeRef.current) setWidths(savedWidths);
  }, [block.columnWidths, columnCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // Границы колонок/строк в координатах таблицы — для «+» и ручек.
  const [geometry, setGeometry] = useState({ xs: [0], ys: [0], width: 0, height: 0 });
  const measure = useCallback(function () {
    const table = tableRef.current;
    if (!table) return;
    const trs = table.rows;
    const xs = [0];
    const ys = [0];
    if (trs.length > 0) {
      const cells = trs[0].cells;
      for (let i = 0; i < cells.length; i++) xs.push(cells[i].offsetLeft + cells[i].offsetWidth);
      for (let r = 0; r < trs.length; r++) ys.push(trs[r].offsetTop + trs[r].offsetHeight);
    }
    setGeometry(function (prev) {
      const same =
        prev.width === table.offsetWidth &&
        prev.height === table.offsetHeight &&
        prev.xs.length === xs.length &&
        prev.ys.length === ys.length &&
        prev.xs.every(function (v, i) { return v === xs[i]; }) &&
        prev.ys.every(function (v, i) { return v === ys[i]; });
      return same ? prev : { xs: xs, ys: ys, width: table.offsetWidth, height: table.offsetHeight };
    });
  }, []);

  // Без deps: высота строк зависит от набранного текста, поэтому меряем после каждого рендера
  // (measure сам отсекает одинаковый результат, лишних перерисовок нет).
  useLayoutEffect(function () { measure(); });
  useEffect(function () {
    const table = tableRef.current;
    if (!table || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    return function () { observer.disconnect(); };
  }, [measure]);

  // Фокус на ячейке с формулой подменяет результат исходником — каретку ставим в конец.
  useLayoutEffect(function () {
    if (!editingId || !wrapRef.current || !results.has(editingId)) return;
    const el = wrapRef.current.querySelector('[data-cell-id="' + editingId + '"]');
    if (!el || document.activeElement !== el) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, [editingId]); // eslint-disable-line react-hooks/exhaustive-deps

  function cellHtml(cell) {
    const result = results.get(cell.id);
    if (!result || cell.id === editingId) return inlineToHtml(cell.content);
    return escapeHtmlText(result.text);
  }

  // ── «+» на границах ──
  const [hover, setHover] = useState(null); // {kind:"col"|"row", index, pos}

  function nearest(list, value) {
    let best = -1;
    let bestDist = SNAP + 1;
    for (let i = 0; i < list.length; i++) {
      const d = Math.abs(list[i] - value);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  }

  function onMouseMove(event) {
    if (!editable || resizeRef.current || dragSelRef.current) return;
    const inner = innerRef.current;
    if (!inner) return;
    const box = inner.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let next = null;
    if (y > -ZONE && y < 4 && x > -SNAP) {
      const i = nearest(geometry.xs, x);
      if (i !== -1) next = { kind: "col", index: i, pos: geometry.xs[i] };
    } else if (x > -ZONE && x < 4 && y > -SNAP) {
      const i = nearest(geometry.ys, y);
      if (i !== -1) next = { kind: "row", index: i, pos: geometry.ys[i] };
    }
    setHover(function (prev) {
      if (!prev && !next) return prev;
      if (prev && next && prev.kind === next.kind && prev.index === next.index && prev.pos === next.pos) return prev;
      return next;
    });
  }

  function insertAtHover(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!hover) return;
    if (hover.kind === "col") handlers.onTableInsertColumnAt(block.id, hover.index);
    else handlers.onTableInsertRowAt(block.id, hover.index);
    setHover(null);
  }

  // ── ширина колонок ──
  function readDomWidths() {
    const table = tableRef.current;
    const cells = table && table.rows[0] ? table.rows[0].cells : [];
    const out = [];
    for (let i = 0; i < cells.length; i++) out.push(clampTableWidth(cells[i].offsetWidth));
    return out;
  }

  function onResizeDown(event, index) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = widths || readDomWidths();
    resizeRef.current = { index: index, startX: event.clientX, startWidth: start[index], widths: start, current: null };
    setWidths(start);
    setHover(null);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onResizeMove(event, index) {
    const drag = resizeRef.current;
    if (!drag || drag.index !== index) return;
    const next = drag.widths.slice();
    next[index] = clampTableWidth(drag.startWidth + event.clientX - drag.startX);
    drag.current = next;
    setWidths(next);
  }

  function onResizeUp(event, index) {
    const drag = resizeRef.current;
    if (!drag || drag.index !== index) return;
    resizeRef.current = null;
    if (drag.current) handlers.onTableWidthsChange(block.id, drag.current);
  }

  function onResizeCancel() {
    const drag = resizeRef.current;
    resizeRef.current = null;
    if (drag) setWidths(savedWidths);
  }

  function onResizeKey(event, index) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    const base = widths || readDomWidths();
    const next = base.slice();
    next[index] = clampTableWidth(base[index] + (event.key === "ArrowRight" ? 10 : -10));
    setWidths(next);
    handlers.onTableWidthsChange(block.id, next);
  }

  function onResizeReset(event, index) {
    // Двойной клик по ручке — вернуть авто-раскладку для всей таблицы.
    event.preventDefault();
    event.stopPropagation();
    setWidths(null);
    handlers.onTableWidthsChange(block.id, null);
  }

  // ── выделение ячеек ──
  const [sel, setSel] = useState(null); // {r1,c1,r2,c2}
  const selRef = useRef(null);
  const anchorRef = useRef(null); // {r,c}
  const dragSelRef = useRef(false);

  function applySel(next) {
    selRef.current = next;
    setSel(next);
  }

  function enterSelectionMode() {
    // Нативное выделение текста в ячейке гасим, фокус забираем на обёртку:
    // так copy/cut/Delete приходят сюда, а ячейка сохраняется по blur.
    const el = wrapRef.current;
    const active = document.activeElement;
    if (active && active !== el && el && el.contains(active) && active.blur) active.blur();
    const sSel = window.getSelection && window.getSelection();
    if (sSel && sSel.removeAllRanges) sSel.removeAllRanges();
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }

  // Enter — в ячейку ниже, Shift+Enter — перенос строки внутри ячейки (браузер вставит <br>).
  function onCellKeyDown(event, r, c) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    const table = tableRef.current;
    const below = table && table.rows[r + 1] && table.rows[r + 1].cells[c];
    const editor = below && below.querySelector(".be-editable");
    if (!editor) return; // последняя строка: остаёмся на месте
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // Пока в ячейке набирают формулу и каретка стоит там, где ждут ссылку, клик по другой
  // ячейке вставляет её адрес (протяжка — диапазон) вместо перевода фокуса.
  function tryInsertReference(event, r, c) {
    if (!editingId || !wrapRef.current) return false;
    const el = wrapRef.current.querySelector('[data-cell-id="' + editingId + '"]');
    if (!el || document.activeElement !== el) return false;
    const target = rows[r] && rows[r].cells[c];
    if (!target || target.id === editingId) return false;
    const text = el.textContent;
    if (!isFormulaText(text)) return false;
    const caret = caretOffsets(el);
    if (!caret) return false;
    // Ссылку вставляем только в «пустое место» — после =, оператора, «(», «,», «;», «:».
    // Если каретка уже стоит после ссылки (или есть выделение текста), клик по другой
    // ячейке работает как обычно: завершает формулу. Заменить ссылку можно только
    // стерев её Backspace и выбрав заново.
    if (caret.start !== caret.end) return false;
    if (!REF_SLOT.test(text.slice(0, caret.start))) return false;
    const start = caret.start;
    const end = caret.end;
    event.preventDefault(); // фокус остаётся в редактируемой ячейке
    refDragRef.current = { anchor: { r: r, c: c }, start: start, end: end };
    writeReference(el, refLabel({ r: r, c: c }, { r: r, c: c }));
    return true;
  }

  // ── подсказка функций при вводе формулы ──
  function refreshHint(el) {
    const text = el.textContent;
    const caret = isFormulaText(text) ? caretOffsets(el) : null;
    if (!caret || caret.start !== caret.end) { setHint(null); return; }
    const before = text.slice(0, caret.start);
    const word = before.match(WORD_TAIL);
    const query = word ? word[1] : "";
    const start = caret.start - query.length;
    // Весь список — сразу после «=»; дальше только фильтр по набранным буквам в «пустом месте».
    if (query ? !REF_SLOT.test(text.slice(0, start)) : before.trim() !== "=") { setHint(null); return; }
    const upper = query.toUpperCase();
    const items = [];
    FORMULA_HELP.forEach(function (fn) {
      const names = [fn.name].concat(fn.aliases);
      const hit = upper ? names.filter(function (n) { return n.indexOf(upper) === 0; })[0] : fn.name;
      if (hit) items.push(Object.assign({}, fn, { insert: hit }));
    });
    const next = text.charAt(caret.start);
    if (items.length === 0 || (items.length === 1 && items[0].insert === upper && next === "(")) { setHint(null); return; }
    const rect = el.getBoundingClientRect();
    setHint(function (prev) {
      const keep = prev && prev.start === start && prev.items.length === items.length;
      return {
        items: items,
        index: keep ? prev.index : 0,
        navigated: keep ? prev.navigated : false,
        start: start,
        end: caret.start,
        left: rect.left,
        top: rect.bottom + 4,
      };
    });
  }

  function acceptHint(item) {
    const el = wrapRef.current && wrapRef.current.querySelector('[data-cell-id="' + editingId + '"]');
    if (!el || !hint) return;
    const text = el.textContent;
    el.textContent = text.slice(0, hint.start) + item.insert + "(" + text.slice(hint.end);
    placeCaret(el, hint.start + item.insert.length + 1);
    setTypingFormula(true);
    setRefRects(extractFormulaRefs(el.textContent));
    setHint(null);
  }

  // true — клавишу забрала подсказка.
  function onHintKeyDown(event) {
    if (!hint) return false;
    const count = hint.items.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setHint(Object.assign({}, hint, { index: (hint.index + delta + count) % count, navigated: true }));
      return true;
    }
    // Enter забираем, только если вариант выбран стрелками: иначе Enter — «в ячейку ниже».
    if (event.key === "Tab" || (event.key === "Enter" && hint.navigated)) {
      event.preventDefault();
      event.stopPropagation();
      acceptHint(hint.items[hint.index]);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setHint(null);
      return true;
    }
    return false;
  }

  useEffect(function () {
    if (!hint) return undefined;
    function close() { setHint(null); }
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return function () {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [hint]);

  function writeReference(el, label) {
    const drag = refDragRef.current;
    const text = el.textContent;
    el.textContent = text.slice(0, drag.start) + label + text.slice(drag.end);
    drag.end = drag.start + label.length;
    placeCaret(el, drag.end);
    setTypingFormula(true);
    setRefRects(extractFormulaRefs(el.textContent));
    setHint(null);
  }

  function onCellMouseDown(event, r, c) {
    if (!editable || event.button !== 0) return;
    if (tryInsertReference(event, r, c)) return;
    if (event.shiftKey && anchorRef.current) {
      event.preventDefault();
      applySel(rectOf(anchorRef.current, { r: r, c: c }));
      enterSelectionMode();
      return;
    }
    anchorRef.current = { r: r, c: c };
    dragSelRef.current = true;
    if (selRef.current) applySel(null);
  }

  function onCellMouseEnter(event, r, c) {
    const refDrag = refDragRef.current;
    if (refDrag) {
      if ((event.buttons & 1) === 0) { refDragRef.current = null; return; }
      const el = wrapRef.current && wrapRef.current.querySelector('[data-cell-id="' + editingId + '"]');
      if (el) writeReference(el, refLabel(refDrag.anchor, { r: r, c: c }));
      return;
    }
    if (!dragSelRef.current || !anchorRef.current) return;
    if ((event.buttons & 1) === 0) { dragSelRef.current = false; return; }
    const a = anchorRef.current;
    if (a.r === r && a.c === c && !selRef.current) return; // всё ещё в одной ячейке — обычный текстовый выбор
    applySel(rectOf(a, { r: r, c: c }));
    enterSelectionMode();
  }

  useEffect(function () {
    function up() { dragSelRef.current = false; refDragRef.current = null; }
    function down(event) {
      const el = wrapRef.current;
      if (selRef.current && el && !el.contains(event.target)) applySel(null);
    }
    window.addEventListener("mouseup", up);
    document.addEventListener("mousedown", down, true);
    return function () {
      window.removeEventListener("mouseup", up);
      document.removeEventListener("mousedown", down, true);
    };
  }, []);

  // Если структура изменилась (удалили строку/колонку) — выделение теряет смысл.
  useEffect(function () {
    const cur = selRef.current;
    if (cur && (cur.r2 >= rows.length || cur.c2 >= columnCount)) applySel(null);
  }, [rows.length, columnCount]); // eslint-disable-line react-hooks/exhaustive-deps

  function selectionPayload() {
    const cur = selRef.current;
    if (!cur) return null;
    const lines = [];
    let html = "<table><tbody>";
    for (let r = cur.r1; r <= cur.r2; r++) {
      const cells = (rows[r] && rows[r].cells) || [];
      const texts = [];
      html += "<tr>";
      for (let c = cur.c1; c <= cur.c2; c++) {
        const cell = cells[c];
        const result = cell ? results.get(cell.id) : null;
        const text = result ? result.text : cell ? plainText(cell.content) : "";
        texts.push(tsvEscape(text));
        html += "<td>" + (result ? escapeHtmlText(text) : cell ? inlineToHtml(cell.content) : "") + "</td>";
      }
      html += "</tr>";
      lines.push(texts.join("\t"));
    }
    html += "</tbody></table>";
    return { text: lines.join("\n"), html: html };
  }

  function onCopy(event) {
    const payload = selectionPayload();
    if (!payload) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", payload.text);
    event.clipboardData.setData("text/html", payload.html);
  }

  function onCut(event) {
    const payload = selectionPayload();
    if (!payload) return;
    onCopy(event);
    handlers.onTableClearCells(block.id, selRef.current);
  }

  // Вставка из буфера: таблица (TSV из Excel/Sheets/Branzy) раскладывается по ячейкам
  // от активной ячейки или от левого верхнего угла выделения; одно значение при
  // выделении заполняет весь прямоугольник, а в ячейку вставляется простым текстом.
  function onPaste(event) {
    const text = event.clipboardData ? event.clipboardData.getData("text/plain") : "";
    if (!text) return;
    const cur = selRef.current;
    let start = null;
    if (cur) {
      start = { r: cur.r1, c: cur.c1 };
    } else {
      const td = event.target.closest ? event.target.closest("td,th") : null;
      if (td && td.dataset.r != null) start = { r: Number(td.dataset.r), c: Number(td.dataset.c) };
    }
    if (!start) return;
    event.preventDefault();
    event.stopPropagation();
    let grid = parseTsv(text);
    if (grid.length === 0) return;
    const single = grid.length === 1 && grid[0].length === 1;
    if (single && !cur) {
      document.execCommand("insertText", false, grid[0][0]);
      return;
    }
    const width = grid.reduce(function (max, line) { return Math.max(max, line.length); }, 0);
    const area = { r1: start.r, c1: start.c, r2: start.r + grid.length - 1, c2: start.c + width - 1 };
    // Сначала уводим фокус из ячейки: её blur пишет в модель текст из DOM, и это
    // должно случиться ДО вставки, иначе устаревший DOM затрёт вставленное.
    enterSelectionMode();
    handlers.onTablePasteCells(block.id, start.r, start.c, grid);
    anchorRef.current = { r: area.r1, c: area.c1 };
    applySel(area);
  }

  function onKeyDown(event) {
    const cur = selRef.current;
    if (!cur || event.target !== wrapRef.current) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      handlers.onTableClearCells(block.id, cur);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation(); // снимаем только выделение ячеек, окно задачи не трогаем
      applySel(null);
    }
  }

  const fixed = Boolean(widths);
  const totalWidth = fixed ? widths.reduce(function (sum, w) { return sum + w; }, 0) : null;

  return (
    <div
      ref={wrapRef}
      tabIndex={-1}
      className={[
        "be-table-wrap -ml-4 overflow-x-auto pl-4 pt-4 outline-none",
        sel ? "select-none" : "",
      ].join(" ")}
      onMouseMove={onMouseMove}
      onMouseLeave={function () { setHover(null); }}
      onCopy={editable ? onCopy : undefined}
      onCut={editable ? onCut : undefined}
      onPaste={editable ? onPaste : undefined}
      onKeyDown={editable ? onKeyDown : undefined}
    >
      <div ref={innerRef} className="relative" style={fixed ? { width: totalWidth } : undefined}>
        <table
          ref={tableRef}
          className="be-table border-collapse text-sm"
          style={fixed ? { tableLayout: "fixed", width: totalWidth } : { width: "100%" }}
        >
          {fixed ? (
            <colgroup>
              {widths.map(function (w, i) { return <col key={i} style={{ width: w }} />; })}
            </colgroup>
          ) : null}
          <tbody>
            {rows.map(function (row, r) {
              const CellTag = row.isHeader ? "th" : "td";
              return (
                <tr key={row.id}>
                  {(row.cells || []).map(function (cell, c) {
                    const selected = inRect(sel, r, c);
                    const result = results.get(cell.id);
                    const showResult = Boolean(result) && cell.id !== editingId;
                    const referenced = refRects.some(function (rect) { return inRect(rect, r, c); });
                    return (
                      <CellTag
                        key={cell.id}
                        colSpan={cell.colSpan || 1}
                        rowSpan={cell.rowSpan || 1}
                        className={[
                          "border border-gray-300 px-2 py-1 align-top dark:border-gray-600",
                          fixed ? "break-words" : "",
                          row.isHeader ? "bg-gray-50 font-semibold dark:bg-gray-800/60" : "",
                          selected ? "be-cell-selected bg-indigo-100 dark:bg-indigo-500/25" : "",
                          showResult && result.error ? "text-red-500" : "",
                          referenced ? "outline-dashed outline-1 -outline-offset-1 outline-indigo-500" : "",
                        ].join(" ")}
                        data-r={r}
                        data-c={c}
                        onMouseDown={editable ? function (e) { onCellMouseDown(e, r, c); } : undefined}
                        onMouseEnter={editable ? function (e) { onCellMouseEnter(e, r, c); } : undefined}
                      >
                        {editable ? (
                          <div
                            className="be-editable min-w-[3rem] outline-none"
                            data-cell-id={cell.id}
                            title={showResult ? plainText(cell.content) : undefined}
                            contentEditable
                            suppressContentEditableWarning
                            dangerouslySetInnerHTML={{ __html: cellHtml(cell) }}
                            onKeyDown={function (e) {
                              if (onHintKeyDown(e)) return;
                              onCellKeyDown(e, r, c);
                            }}
                            onKeyUp={function (e) {
                              if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") refreshHint(e.currentTarget);
                            }}
                            onClick={function (e) { refreshHint(e.currentTarget); }}
                            onInput={function (e) {
                              const text = e.currentTarget.textContent;
                              setTypingFormula(isFormulaText(text));
                              setRefRects(extractFormulaRefs(text));
                              refreshHint(e.currentTarget);
                            }}
                            onFocus={function (e) {
                              setTypingFormula(isFormulaText(plainText(cell.content)));
                              setRefRects(extractFormulaRefs(plainText(cell.content)));
                              setEditingId(cell.id);
                              handlers.onTableCellFocus(block.id, row.id, cell.id, e.currentTarget);
                            }}
                            onBlur={function (e) {
                              // Порядок важен: сначала сохраняем текст (в DOM — исходник), потом показываем результат.
                              handlers.onTableCellInput(block.id, row.id, cell.id, e.currentTarget);
                              setEditingId(function (id) { return id === cell.id ? null : id; });
                              setTypingFormula(false);
                              setRefRects([]);
                              setHint(null);
                            }}
                          />
                        ) : (
                          <div
                            className={["min-w-[3rem]", result && result.error ? "text-red-500" : ""].join(" ")}
                            dangerouslySetInnerHTML={{ __html: result ? escapeHtmlText(result.text) : inlineToHtml(cell.content) }}
                          />
                        )}
                      </CellTag>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>

        {editable ? (
          <>
            {geometry.xs.slice(1).map(function (x, i) {
              return (
                <div
                  key={"resize-" + i}
                  role="separator"
                  tabIndex={0}
                  aria-orientation="vertical"
                  aria-label={t("components.blockEditor.table.resizeColumn", "Resize column")}
                  aria-valuemin={TABLE_MIN_COLUMN_WIDTH}
                  aria-valuemax={TABLE_MAX_COLUMN_WIDTH}
                  aria-valuenow={widths ? widths[i] : undefined}
                  className="absolute top-0 z-10 cursor-col-resize touch-none hover:bg-indigo-400/50 focus-visible:bg-indigo-400/50 focus-visible:outline-none"
                  style={{ left: x - HANDLE / 2, width: HANDLE, height: geometry.height }}
                  onPointerDown={function (e) { onResizeDown(e, i); }}
                  onPointerMove={function (e) { onResizeMove(e, i); }}
                  onPointerUp={function (e) { onResizeUp(e, i); }}
                  onPointerCancel={onResizeCancel}
                  onKeyDown={function (e) { onResizeKey(e, i); }}
                  onDoubleClick={function (e) { onResizeReset(e, i); }}
                />
              );
            })}

            {editingId && typingFormula && !hover ? (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[10px] leading-none text-gray-400">
                {geometry.xs.slice(1).map(function (x, i) {
                  return (
                    <div key={"cl-" + i} className="absolute flex items-end justify-center" style={{ left: geometry.xs[i], width: x - geometry.xs[i], top: -14, height: 12 }}>
                      {columnLabel(i)}
                    </div>
                  );
                })}
                {geometry.ys.slice(1).map(function (y, i) {
                  return (
                    <div key={"rl-" + i} className="absolute flex items-center justify-end pr-0.5" style={{ top: geometry.ys[i], height: y - geometry.ys[i], left: -16, width: 14 }}>
                      {i + 1}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {hover ? (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-20 bg-indigo-500"
                  style={
                    hover.kind === "col"
                      ? { left: hover.pos - 1, top: 0, width: 2, height: geometry.height }
                      : { top: hover.pos - 1, left: 0, height: 2, width: geometry.width }
                  }
                />
                <button
                  type="button"
                  tabIndex={-1}
                  title={
                    hover.kind === "col"
                      ? t("components.blockEditor.table.insertColumn", "Insert column")
                      : t("components.blockEditor.table.insertRow", "Insert row")
                  }
                  aria-label={
                    hover.kind === "col"
                      ? t("components.blockEditor.table.insertColumn", "Insert column")
                      : t("components.blockEditor.table.insertRow", "Insert row")
                  }
                  className="absolute z-30 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-500 text-white shadow hover:bg-indigo-600"
                  style={
                    hover.kind === "col"
                      ? { left: hover.pos - 8, top: -12 }
                      : { top: hover.pos - 8, left: -12 }
                  }
                  onMouseDown={function (e) { e.preventDefault(); }}
                  onClick={insertAtHover}
                >
                  <PlusIcon className="h-3 w-3" />
                </button>
              </>
            ) : null}
          </>
        ) : null}
      </div>

      {hint && typeof document !== "undefined"
        ? createPortal(
            <div
              role="listbox"
              className="fixed z-[1000] min-w-[7rem] overflow-hidden rounded-md border border-gray-200 bg-white py-0.5 text-xs shadow-lg dark:border-gray-600 dark:bg-gray-800"
              style={{ left: hint.left, top: hint.top }}
              onMouseDown={function (e) { e.preventDefault(); }}
            >
              {hint.items.map(function (item, i) {
                return (
                  <div
                    key={item.key}
                    role="option"
                    aria-selected={i === hint.index}
                    className={[
                      "cursor-pointer px-2 py-0.5 font-mono text-gray-800 dark:text-gray-100",
                      i === hint.index ? "bg-indigo-50 dark:bg-indigo-500/20" : "",
                    ].join(" ")}
                    onMouseEnter={function () { setHint(Object.assign({}, hint, { index: i })); }}
                    onClick={function () { acceptHint(item); }}
                  >
                    {item.insert}
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

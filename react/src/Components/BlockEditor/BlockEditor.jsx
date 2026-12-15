import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  MdSave,
  MdFormatListBulleted,
  MdFormatListNumbered,
  MdCheckBox,
  MdAttachFile,
  MdAccountTree,
  MdClose,
  MdDeleteOutline,
  MdFormatIndentIncrease,
  MdFormatIndentDecrease,
} from "react-icons/md";
import {
  TbRowInsertBottom,
  TbColumnInsertRight,
  TbRowRemove,
  TbColumnRemove,
} from "react-icons/tb";
import { TableCellsIcon } from "@heroicons/react/24/outline";

import rest from "../../http/axios";
import useSocketEvent from "../../socket/useSocketEvent";
import { subscribeProjectTaskEvents } from "../../Project/taskEvents";
import BlockRow from "./BlockRow";
import FloatingToolbar from "./FloatingToolbar";
import {
  createBlock,
  createId,
  createParagraph,
  documentHasContent,
  isListBlock,
  isTextBlock,
} from "./blockModel/types";
import { normalizeDocument } from "./blockModel/normalize";
import {
  resolveIncomingDocument,
  richDocumentToHtml,
  htmlToRichDocument,
} from "./blockModel/htmlSerializer";
import { textToRichDocument } from "./blockModel/clipboard";
import { parseTsv } from "./blockModel/tsv";
import { htmlToInline, inlineToHtml, escapeHtml } from "./blockModel/inlineHtml";
import {
  changeBlockType,
  changeBlocksType,
  changeBlocksIndent,
  changeIndent,
  deleteTableColumn,
  deleteTableRow,
  insertBlockAfter,
  insertTableColumn,
  insertTableRow,
  insertTableRowAt,
  insertTableColumnAt,
  setTableColumnWidths,
  clearTableCells,
  pasteTableGrid,
  tableFromGrid,
  mergeWithPrevious,
  insertPastedBlocks,
  plainLength,
  plainText,
  removeBlocks,
  removeBlock,
  setBlockContent,
  setTableCellContent,
  splitBlock,
  toggleChecked,
} from "./blockModel/operations";

import {
  toggleMarkOnRange,
  setColorOnRange,
  rangeHasMark,
} from "./blockModel/inlineOps";
import {
  applyRedo,
  applyUndo,
  createHistory,
  recordSnapshot,
  resetHistory,
  shouldRecordTyping,
  touchTyping,
} from "./blockModel/history";
import {
  focusEnd,
  focusStart,
  getSelectionCharRange,
  setCaretAtCharOffset,
  setSelectionCharRange,
} from "./caret";

const EDITOR_STYLE = `
.be-editable code {
  background: rgba(148,163,184,0.18);
  border-radius: 4px;
  padding: 0 3px;
  font-size: 0.9em;
}
.be-editable a {
  color: rgb(79 70 229);
  text-decoration: underline;
}
:root[data-theme="dark"] .be-editable a,
.dark .be-editable a {
  color: rgb(165 180 252);
}
.be-grip { cursor: grab; touch-action: none; }
.be-grip:active { cursor: grabbing; }
.be-row-wrap.be-selected > .be-row-body {
  background: rgba(99,102,241,0.12);
  border-radius: 4px;
}
:root[data-theme="dark"] .be-row-wrap.be-selected > .be-row-body,
.dark .be-row-wrap.be-selected > .be-row-body {
  background: rgba(129,140,248,0.18);
}
`;

const EMPTY_DRAWIO_XML =
  '<mxfile host="app.diagrams.net"><diagram name="Page-1" id="page-1"><mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>';

function ToolbarButton(props) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      title={props.title}
      onMouseDown={function (e) {
        e.preventDefault();
      }}
      onClick={props.onClick}
      className={[
        "inline-flex h-8 w-8 items-center justify-center rounded-md border text-sm font-medium transition-colors",
        props.active
          ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200"
          : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800",
        props.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      ].join(" ")}
    >
      {props.children}
    </button>
  );
}

function ToolbarDivider() {
  return <span className="mx-0.5 h-6 w-px bg-gray-200 dark:bg-gray-700" />;
}

function computeMarkers(blocks) {
  const markers = {};
  const counters = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === "ordered_list_item") {
      const d = b.indent || 0;
      counters[d] = (counters[d] || 0) + 1;
      for (let k = d + 1; k < counters.length; k++) counters[k] = 0;
      markers[b.id] = counters[d] + ".";
    } else if (b.type === "bullet_list_item") {
      const d = b.indent || 0;
      counters[d] = 0;
      markers[b.id] = "•";
    } else if (b.type !== "to_do") {
      for (let k = 0; k < counters.length; k++) counters[k] = 0;
    }
  }
  return markers;
}

const BlockEditor = forwardRef(function BlockEditor(props, ref) {
  const {
    content,
    contentJson,
    autosaveDebounceMs,
    autofocus,
    saveEditDescriptionEvent,
    onContentChange,
    deleteFileFromTask,
    uploadFileToTask,
    allowAttachments,
    editable = true,
    taskId,
  } = props;

  const { t } = useTranslation();
  const [blocks, setBlocks] = useState(function () {
    return resolveIncomingDocument(contentJson, content).blocks;
  });
  const [generation, setGeneration] = useState(0);
  // Тик применения каретки. Отдельно от generation: правка может не менять
  // DOM (bump: false), но всё равно просить поставить каретку. Без своего
  // тика такой pendingSelection «залипал» в ref и выстреливал на следующем
  // чужом бампе — каретка прыгала в начало чужого блока.
  const [selectionTick, setSelectionTick] = useState(0);
  const [activeBlockId, setActiveBlockId] = useState(null);
  const [floating, setFloating] = useState(null); // {top,left}
  const [editorFocused, setEditorFocused] = useState(false);
  const [dockRect, setDockRect] = useState(null); // {left,width} редактора для центрирования панели
  const [activeMarks, setActiveMarks] = useState({});
  const [activeDragId, setActiveDragId] = useState(null);
  const [overDragId, setOverDragId] = useState(null);
  const [activeTableCell, setActiveTableCell] = useState(null); // {blockId,rowId,cellId}
  const [openMenu, setOpenMenu] = useState(null); // 'table' | null
  const [fileOverContainer, setFileOverContainer] = useState(false);

  const isReadOnly = editable === false;

  // refs
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const taskIdRef = useRef(taskId);
  taskIdRef.current = taskId;
  const mountedRef = useRef(true);
  useEffect(function () {
    mountedRef.current = true;
    return function () { mountedRef.current = false; };
  }, []);
  const editableRefs = useRef(new Map());
  const pendingSelectionRef = useRef(null); // {blockId, offset} | {blockId,start,end}
  const historyRef = useRef(createHistory());
  const isApplyingHistoryRef = useRef(false);
  // Каретка, снятая в beforeinput — ДО того как браузер применил ввод. В onInput
  // она уже сдвинута на введённый символ, а откату нужна позиция до правки.
  const preInputSelectionRef = useRef(null);
  // Undo/redo дёргаются из слушателей, навешанных один раз, — поэтому через ref,
  // иначе они замкнутся на замыкания первого рендера.
  const commandsRef = useRef({
    undo: function () {},
    redo: function () {},
    shiftIndent: function () {},
  });
  const readLiveSelectionRef = useRef(function () { return null; });
  const activeRangeRef = useRef(null); // {blockId,start,end} для форматирования
  const rootRef = useRef(null);
  const toolbarRef = useRef(null);
  // Ячейка таблицы под курсором: ids + DOM-узел (нужен, чтобы «слить» набранный
  // текст в модель перед структурной правкой таблицы — blur не успевает).
  const activeTableCellRef = useRef(null);
  const fileInputRef = useRef(null);
  const fileDragDepthRef = useRef(0);
  const debounceRef = useRef(null);
  const lastEmittedHtmlRef = useRef("");
  const lastEmittedJsonRef = useRef("");
  const lastEmittedSigRef = useRef("");
  const didInitialRef = useRef(false);
  const lastIncomingKeyRef = useRef("");
  const isEditingRef = useRef(false);
  const onContentChangeRef = useRef(onContentChange);
  const saveEventRef = useRef(saveEditDescriptionEvent);

  useEffect(() => { onContentChangeRef.current = onContentChange; }, [onContentChange]);
  useEffect(() => { saveEventRef.current = saveEditDescriptionEvent; }, [saveEditDescriptionEvent]);

  const registerRef = useCallback(function (blockId, el) {
    if (el) editableRefs.current.set(blockId, el);
    else editableRefs.current.delete(blockId);
  }, []);

  // ── применение каретки после структурных правок ──
  useLayoutEffect(
    function () {
      const sel = pendingSelectionRef.current;
      pendingSelectionRef.current = null;
      if (!sel) return;
      const el = editableRefs.current.get(sel.blockId);
      if (!el) return;
      if (sel.start != null && sel.end != null) {
        setSelectionCharRange(el, sel.start, sel.end);
      } else {
        setCaretAtCharOffset(el, sel.offset || 0);
      }
    },
    [generation, selectionTick],
  );

  // Текущая каретка в терминах модели. activeRangeRef для этого не годится:
  // он живёт ради панели форматирования и обнуляется на схлопнутом выделении.
  function readLiveSelection() {
    if (typeof document === "undefined") return null;
    const active = document.activeElement;
    if (!active) return null;
    let found = null;
    editableRefs.current.forEach(function (el, id) {
      if (!found && el && (el === active || el.contains(active))) {
        found = { el: el, id: id };
      }
    });
    if (!found) return null;
    const range = getSelectionCharRange(found.el);
    if (!range) return null;
    return { blockId: found.id, start: range.start, end: range.end };
  }

  function applyHistoryEntry(entry) {
    if (!entry) return;
    isApplyingHistoryRef.current = true;
    // bump обязателен: текст блоков меняется, DOM надо пересобрать из модели.
    commit(entry.blocks, { selection: entry.selection, bump: true });
    isApplyingHistoryRef.current = false;
  }

  function undo() {
    if (isReadOnly) return;
    applyHistoryEntry(
      applyUndo(historyRef.current, {
        blocks: blocksRef.current,
        selection: readLiveSelection(),
      }),
    );
  }

  function redo() {
    if (isReadOnly) return;
    applyHistoryEntry(
      applyRedo(historyRef.current, {
        blocks: blocksRef.current,
        selection: readLiveSelection(),
      }),
    );
  }

  commandsRef.current.undo = undo;
  commandsRef.current.redo = redo;
  readLiveSelectionRef.current = readLiveSelection;

  function commit(newBlocks, options) {
    const opts = options || {};
    if (opts.history === false) {
      // Необратимая правка (файл вложения уже удалён на сервере): и сам шаг не
      // пишем, и стеки чистим — откатывать «сквозь» неё нельзя.
      resetHistory(historyRef.current);
    } else if (!isApplyingHistoryRef.current) {
      recordSnapshot(
        historyRef.current,
        { blocks: blocksRef.current, selection: readLiveSelection() },
        { kind: "structural" },
      );
    }
    setBlocks(newBlocks);
    if (opts.selection !== undefined) {
      pendingSelectionRef.current = opts.selection;
      if (opts.selection) setSelectionTick(function (n) { return n + 1; });
    }
    if (opts.bump) setGeneration(function (g) { return g + 1; });
    if (opts.save !== false) scheduleSave(newBlocks);
  }

  // ── autosave ──
  function buildOutputs(sourceBlocks) {
    const doc = normalizeDocument({ blocks: sourceBlocks });
    const html = richDocumentToHtml(doc);
    const json = JSON.stringify(doc);
    return { html: html, json: json };
  }

  // Сигнатура документа по содержимому, без id блоков/строк/ячеек. Наше
  // собственное эхо, вернувшееся через HTML-ветку (contentJson пустой), всегда
  // приходит с перегенерированными id — сравнение по json его не узнаёт, и
  // редактор принимает свой же текст за чужую правку. По содержимому — узнаёт.
  function docSignature(sourceBlocks) {
    const doc = normalizeDocument({ blocks: sourceBlocks });
    return JSON.stringify(doc, function (key, value) {
      return key === "id" ? undefined : value;
    });
  }

  function emitSave(sourceBlocks) {
    const out = buildOutputs(sourceBlocks);
    if (out.html === lastEmittedHtmlRef.current && out.json === lastEmittedJsonRef.current) {
      return;
    }
    lastEmittedHtmlRef.current = out.html;
    lastEmittedJsonRef.current = out.json;
    lastEmittedSigRef.current = docSignature(sourceBlocks);
    if (typeof onContentChangeRef.current === "function") onContentChangeRef.current(out.html);
    if (typeof saveEventRef.current === "function") saveEventRef.current(out.html, out.json);
  }

  function scheduleSave(sourceBlocks) {
    if (isReadOnly) return;
    if (!autosaveDebounceMs || autosaveDebounceMs <= 0) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const snapshot = sourceBlocks || blocksRef.current;
    debounceRef.current = setTimeout(function () {
      emitSave(snapshot);
    }, autosaveDebounceMs);
  }

  function saveNow() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    emitSave(blocksRef.current);
  }

  useEffect(function () {
    return function () {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Внешний апдейт заменит DOM-узлы всех блоков, и удерживать каретку в чужом
  // тексте бессмысленно: аккуратно выходим из редактирования. Отложенный
  // автосейв при этом гасим — иначе он перезапишет пришедший контент нашим
  // локальным снимком (blur внутри EditableInline сам дергает onInput).
  function exitEditingForExternalUpdate() {
    const root = rootRef.current;
    const active = typeof document !== "undefined" ? document.activeElement : null;
    if (root && active && root.contains(active) && typeof active.blur === "function") {
      active.blur();
    }
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    isEditingRef.current = false;
    pendingSelectionRef.current = null;
    preInputSelectionRef.current = null;
    activeRangeRef.current = null;
    // Снапшоты относятся к документу, которого больше нет: откат на них затёр
    // бы чужой текст. Откатывать можно только свои правки.
    resetHistory(historyRef.current);
    activeTableCellRef.current = null;
    setActiveBlockId(null);
    setActiveTableCell(null);
    setFloating(null);
  }

  // ── входящий контент (внешние изменения / первичная загрузка) ──
  useEffect(
    function () {
      const key = JSON.stringify(contentJson || "") + "|" + (content || "");

      if (!didInitialRef.current) {
        didInitialRef.current = true;
        lastIncomingKeyRef.current = key;
        // blocks уже проинициализированы в useState; синхронизируем «эхо»-рефы
        const out = buildOutputs(blocksRef.current);
        lastEmittedHtmlRef.current = out.html;
        lastEmittedJsonRef.current = out.json;
        lastEmittedSigRef.current = docSignature(blocksRef.current);
        return;
      }
      if (key === lastIncomingKeyRef.current) return;
      lastIncomingKeyRef.current = key;

      // Пересобираем нормализованный результат из входящего контента и сравниваем
      // с тем, что сами в последний раз отдали. Сравнение сырого `content` не
      // годится: сервер мог его обрезать (.trim()) или пересобрать. Основная
      // проверка — сигнатура по содержимому: json/html ловят эхо только пока
      // совпадают id, а через HTML-ветку эхо возвращается с новыми id.
      // Без этого редактор принимал собственный текст за чужую правку и
      // перестраивал блоки прямо во время набора — с потерей фокуса и каретки.
      const incoming = resolveIncomingDocument(contentJson, content);
      const out = buildOutputs(incoming.blocks);
      const sig = docSignature(incoming.blocks);
      if (
        sig === lastEmittedSigRef.current ||
        out.json === lastEmittedJsonRef.current ||
        out.html === lastEmittedHtmlRef.current
      ) {
        lastEmittedHtmlRef.current = out.html;
        lastEmittedJsonRef.current = out.json;
        lastEmittedSigRef.current = sig;
        return;
      }

      // Реальное внешнее изменение (другая версия / другой пользователь).
      exitEditingForExternalUpdate();
      setBlocks(incoming.blocks);
      setGeneration(function (g) { return g + 1; });
      lastEmittedHtmlRef.current = out.html;
      lastEmittedJsonRef.current = out.json;
      lastEmittedSigRef.current = sig;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, contentJson],
  );

  // ── фокус / блокировка описания ──
  const handleBlockFocus = useCallback(function (blockId) {
    setActiveBlockId(blockId);
    setEditorFocused(true);
    if (!isEditingRef.current) {
      isEditingRef.current = true;
    }
  }, []);

  useEffect(
    function () {
      function handlePointerDown(event) {
        const root = rootRef.current;
        const target = event ? event.target : null;
        if (!root || !(target instanceof Node)) return;
        if (root.contains(target)) return;
        if (
          target instanceof Element &&
          target.closest("[data-be-floating-toolbar='true']")
        ) {
          return;
        }
        if (isEditingRef.current) {
          isEditingRef.current = false;
          saveNow();
        }
        setFloating(null);
        setEditorFocused(false);
      }
      function handleFocusIn(event) {
        const root = rootRef.current;
        const target = event ? event.target : null;
        if (!root || !(target instanceof Node)) return;
        if (root.contains(target)) return;
        if (target instanceof Element && target.closest("[data-be-floating-toolbar='true']")) return;
        setEditorFocused(false);
      }
      document.addEventListener("pointerdown", handlePointerDown, true);
      document.addEventListener("focusin", handleFocusIn, true);
      return function () {
        document.removeEventListener("pointerdown", handlePointerDown, true);
        document.removeEventListener("focusin", handleFocusIn, true);
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── центрирование нижней панели относительно редактора ──
  useLayoutEffect(
    function () {
      if (!editorFocused) return undefined;
      const root = rootRef.current;
      if (!root) return undefined;
      function measure() {
        const r = root.getBoundingClientRect();
        setDockRect(function (prev) {
          if (prev && prev.left === r.left && prev.width === r.width) return prev;
          return { left: r.left, width: r.width };
        });
      }
      measure();
      window.addEventListener("resize", measure);
      let ro = null;
      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(measure);
        ro.observe(root);
      }
      const timer = window.setInterval(measure, 500); // сдвиг при анимации модалки/сайдбара
      return function () {
        window.removeEventListener("resize", measure);
        if (ro) ro.disconnect();
        window.clearInterval(timer);
      };
    },
    [editorFocused],
  );

  // ── закрытие меню тулбара по клику вне ──
  useEffect(
    function () {
      if (!openMenu) return undefined;
      function handlePointerDown(event) {
        const el = toolbarRef.current;
        const target = event ? event.target : null;
        if (el && target instanceof Node && el.contains(target)) return;
        setOpenMenu(null);
      }
      document.addEventListener("pointerdown", handlePointerDown, true);
      return function () {
        document.removeEventListener("pointerdown", handlePointerDown, true);
      };
    },
    [openMenu],
  );

  // ── плавающая панель форматирования по выделению ──
  useEffect(function () {
    function onSelectionChange() {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setFloating(null);
        activeRangeRef.current = null;
        return;
      }
      const anchor = sel.anchorNode;
      const root = rootRef.current;
      if (!root || !anchor || !root.contains(anchor)) {
        setFloating(null);
        return;
      }
      // найти editable-блок, в котором выделение
      let blockId = null;
      let blockEl = null;
      editableRefs.current.forEach(function (el, id) {
        if (el && el.contains(anchor)) {
          blockId = id;
          blockEl = el;
        }
      });
      if (!blockId || !blockEl) {
        setFloating(null);
        return;
      }
      const charRange = getSelectionCharRange(blockEl);
      if (!charRange || charRange.start === charRange.end) {
        setFloating(null);
        return;
      }
      activeRangeRef.current = {
        blockId: blockId,
        start: charRange.start,
        end: charRange.end,
      };

      const block = blocksRef.current.filter(function (b) { return b.id === blockId; })[0];
      if (block) {
        setActiveMarks({
          bold: rangeHasMark(block.content, charRange.start, charRange.end, "bold"),
          italic: rangeHasMark(block.content, charRange.start, charRange.end, "italic"),
          underline: rangeHasMark(block.content, charRange.start, charRange.end, "underline"),
          strike: rangeHasMark(block.content, charRange.start, charRange.end, "strike"),
        });
      }

      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setFloating({
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        width: rect.width,
      });
    }
    document.addEventListener("selectionchange", onSelectionChange);
    return function () {
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, []);

  // ── инлайн-форматирование (model-first) ──
  function applyInlineMark(mark) {
    const r = activeRangeRef.current;
    if (!r) return;
    const next = blocksRef.current.map(function (b) {
      if (b.id !== r.blockId) return b;
      return Object.assign({}, b, {
        content: toggleMarkOnRange(b.content, r.start, r.end, mark),
      });
    });
    commit(next, {
      selection: { blockId: r.blockId, start: r.start, end: r.end },
      bump: true,
    });
  }

  function applyColor(color) {
    const r = activeRangeRef.current;
    if (!r) return;
    const next = blocksRef.current.map(function (b) {
      if (b.id !== r.blockId) return b;
      return Object.assign({}, b, {
        content: setColorOnRange(b.content, r.start, r.end, color),
      });
    });
    commit(next, {
      selection: { blockId: r.blockId, start: r.start, end: r.end },
      bump: true,
    });
  }

  // ── обработчики блоков ──
  const handleInput = useCallback(function (blockId, inline) {
    const prev = blocksRef.current;
    const next = setBlockContent(prev, blockId, inline);

    // setBlockContent всегда отдаёт новый массив, поэтому сравниваем по
    // содержимому: onInput прилетает и на blur, и там менять нечего — ни шага
    // истории, ни лишнего рендера.
    const before = prev.filter(function (b) { return b.id === blockId; })[0];
    const after = next.filter(function (b) { return b.id === blockId; })[0];
    if (
      before &&
      after &&
      JSON.stringify(before.content || []) === JSON.stringify(after.content || [])
    ) {
      return;
    }

    if (!isApplyingHistoryRef.current) {
      const now = Date.now();
      if (shouldRecordTyping(historyRef.current, blockId, now)) {
        recordSnapshot(
          historyRef.current,
          { blocks: prev, selection: preInputSelectionRef.current || readLiveSelection() },
          { kind: "typing", blockId: blockId, at: now },
        );
        preInputSelectionRef.current = null;
      } else {
        touchTyping(historyRef.current, blockId, now);
      }
    }

    setBlocks(next);
    scheduleSave(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaveDebounceMs]);

  const handlePaste = useCallback(function (blockId, before, after, html, text) {
    const current = blocksRef.current.filter(function (block) { return block.id === blockId; })[0];
    if (!current || !isTextBlock(current)) return;

    const fallbackType = current.type === "bullet_list_item"
      || current.type === "ordered_list_item"
      || current.type === "to_do"
      ? current.type
      : "paragraph";

    let pastedDocument = null;
    if (html && html.trim()) {
      pastedDocument = htmlToRichDocument(html);
    }
    if (!pastedDocument || !pastedDocument.blocks || !pastedDocument.blocks.length) {
      pastedDocument = textToRichDocument(text, fallbackType);
    }

    // Табличный текст без HTML-таблицы (TSV из редакторов, терминала) — тоже таблица.
    const hasTable = pastedDocument.blocks.some(function (block) { return block.type === "table"; });
    if (!hasTable && text && text.indexOf("\t") !== -1) {
      const grid = parseTsv(text);
      if (grid.length > 0 && grid.some(function (line) { return line.length > 1; })) {
        pastedDocument = { version: 1, blocks: [tableFromGrid(grid)] };
      }
    }

    // Одна скопированная ячейка Excel приходит как таблица 1×1 — это просто текст.
    let pastedBlocks = pastedDocument.blocks.map(function (block) {
      if (block.type !== "table") return block;
      const only = block.rows && block.rows.length === 1 && block.rows[0].cells.length === 1;
      return only ? createParagraph(block.rows[0].cells[0].content) : block;
    });
    pastedBlocks = pastedBlocks.filter(function (block) {
      return isTextBlock(block) || block.type === "table";
    });
    if (!pastedBlocks.length) return;

    const result = insertPastedBlocks(
      blocksRef.current,
      blockId,
      before,
      after,
      pastedBlocks,
    );
    commit(result.blocks, { selection: result.selection, bump: true });
  }, []);

  const handleEnter = useCallback(function (blockId, before, after) {
    // Enter в пустом элементе списка -> выйти из списка (в параграф)
    const cur = blocksRef.current.filter(function (b) { return b.id === blockId; })[0];
    if (cur && (cur.type === "bullet_list_item" || cur.type === "ordered_list_item" || cur.type === "to_do")) {
      const emptyBefore = !before || before.length === 0;
      const emptyAfter = !after || after.length === 0;
      if (emptyBefore && emptyAfter) {
        if ((cur.indent || 0) > 0) {
          const res = changeIndent(blocksRef.current, blockId, -1);
          commit(res.blocks, { selection: { blockId: blockId, offset: 0 }, bump: false });
        } else {
          const res = changeBlockType(blocksRef.current, blockId, "paragraph");
          commit(res.blocks, { selection: { blockId: blockId, offset: 0 }, bump: true });
        }
        return;
      }
    }
    const res = splitBlock(blocksRef.current, blockId, before, after);
    commit(res.blocks, { selection: res.selection, bump: true });
  }, []);

  const handleBackspaceAtStart = useCallback(function (blockId) {
    const cur = blocksRef.current.filter(function (b) { return b.id === blockId; })[0];
    if (!cur) return false;

    if (cur.type === "bullet_list_item" || cur.type === "ordered_list_item" || cur.type === "to_do") {
      if ((cur.indent || 0) > 0) {
        const res = changeIndent(blocksRef.current, blockId, -1);
        commit(res.blocks, { selection: { blockId: blockId, offset: 0 }, bump: false });
        return true;
      }
      const res = changeBlockType(blocksRef.current, blockId, "paragraph");
      commit(res.blocks, { selection: { blockId: blockId, offset: 0 }, bump: true });
      return true;
    }

    const res = mergeWithPrevious(blocksRef.current, blockId);
    if (!res) return false;
    commit(res.blocks, { selection: res.selection, bump: true });
    return true;
  }, []);

  const handleDeleteAtEnd = useCallback(function (blockId) {
    const list = blocksRef.current;
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].id === blockId) idx = i;
    if (idx === -1 || idx >= list.length - 1) return false;
    const nextBlock = list[idx + 1];
    if (!isTextBlock(nextBlock)) return false;
    const res = mergeWithPrevious(list, nextBlock.id); // сливает next в current
    if (!res) return false;
    commit(res.blocks, { selection: res.selection, bump: true });
    return true;
  }, []);

  const handleTab = useCallback(function (blockId, shift) {
    const res = changeIndent(blocksRef.current, blockId, shift ? -1 : 1);
    if (res.blocks === blocksRef.current) return;
    commit(res.blocks, { selection: null, bump: false });
  }, []);

  const handleArrow = useCallback(function (blockId, dir) {
    const list = blocksRef.current;
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].id === blockId) idx = i;
    if (idx === -1) return false;
    const step = dir < 0 ? -1 : 1;
    for (let i = idx + step; i >= 0 && i < list.length; i += step) {
      if (isTextBlock(list[i])) {
        const el = editableRefs.current.get(list[i].id);
        if (el) {
          if (dir < 0) focusEnd(el);
          else focusStart(el);
          return true;
        }
      }
    }
    return false;
  }, []);

  const handleToggleChecked = useCallback(function (blockId) {
    const res = toggleChecked(blocksRef.current, blockId);
    commit(res.blocks, { selection: null, bump: false });
  }, []);

  const handleTableCellFocus = useCallback(function (blockId, rowId, cellId, el) {
    activeTableCellRef.current = { blockId: blockId, rowId: rowId, cellId: cellId, el: el };
    setActiveTableCell({ blockId: blockId, rowId: rowId, cellId: cellId });
    handleBlockFocus(blockId);
  }, [handleBlockFocus]);

  const handleTableCellInput = useCallback(function (blockId, rowId, cellId, el) {
    const cur = activeTableCellRef.current;
    if (cur && cur.blockId === blockId && cur.rowId === rowId && cur.cellId === cellId) {
      activeTableCellRef.current = null;
      setActiveTableCell(null);
    }
    const next = setTableCellContent(blocksRef.current, blockId, rowId, cellId, htmlToInline(el));
    if (next === blocksRef.current) return;
    if (!isApplyingHistoryRef.current) {
      // Ячейки синхронизируются в модель по blur, поэтому шаг отката здесь
      // грубый — вся ячейка целиком. Коалесить нечего.
      recordSnapshot(
        historyRef.current,
        { blocks: blocksRef.current, selection: null },
        { kind: "structural" },
      );
    }
    blocksRef.current = next;
    setBlocks(next);
    scheduleSave(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaveDebounceMs]);

  const handleGanttChange = useCallback(function (blockId, stages) {
    const next = blocksRef.current.map(function (block) {
      return block.id === blockId ? Object.assign({}, block, { stages: stages }) : block;
    });
    commit(next, { selection: null, bump: false });
  }, []);

  const handleLinkedTaskWidthsChange = useCallback(function (blockId, columnWidths) {
    const next = blocksRef.current.map(function (block) {
      return block.id === blockId ? Object.assign({}, block, { columnWidths: columnWidths }) : block;
    });
    commit(next, { selection: null, bump: false });
  }, []);

  // Merge the automatically created block into the live document instead of
  // replacing it with a server snapshot while the user is typing.
  const ensureLiveLinkedTasks = useCallback(function (payload) {
    return; // блок больше не добавляется в документ: подзадачи — отдельный раздел задачи
    if (!editable || !taskId || blocksRef.current.some(function (block) { return block.type === "linked_tasks"; })) return;
    if (payload && Array.isArray(payload.taskIds) && !payload.taskIds.some(function (id) { return Number(id) === Number(taskId); })) return;
    if (payload && payload.taskId != null && Number(payload.taskId) !== Number(taskId)) return;
    rest.get('/load_linked_tasks/' + taskId).then(function (response) {
      if (!mountedRef.current || Number(taskIdRef.current) !== Number(taskId)) return;
      if (!((response.data && response.data.tasks) || []).some(function (item) { return item.role === 'child'; })) return;
      if (blocksRef.current.some(function (block) { return block.type === 'linked_tasks'; })) return;
      const next = blocksRef.current.concat([createBlock('linked_tasks')]);
      blocksRef.current = next;
      commit(next, { selection: null, bump: false });
    }).catch(function () {});
  }, [taskId, editable]);
  useSocketEvent('update_task_links', ensureLiveLinkedTasks);
  useEffect(function () {
    return subscribeProjectTaskEvents(function (type, payload) {
      if (type === 'task_link_changed') ensureLiveLinkedTasks(payload);
    });
  }, [ensureLiveLinkedTasks]);

  const handleRemoveBlock = useCallback(async function (blockId, block) {
    const current = block || blocksRef.current.find(function (item) { return item.id === blockId; });
    let destroyedFile = false;
    if (current && current.type === "attachment" && current.fileId && typeof deleteFileFromTask === "function") {
      try {
        await Promise.resolve(deleteFileFromTask(current.fileId));
        destroyedFile = true;
      } catch (_e) {
        return null;
      }
    }
    const res = removeBlock(blocksRef.current, blockId);
    commit(res.blocks, {
      selection: res.selection,
      bump: true,
      history: destroyedFile ? false : undefined,
    });
    return res.selection;
  }, [deleteFileFromTask]);

  const handleRemoveEmptyBlock = useCallback(function (blockId) {
    const res = removeBlock(blocksRef.current, blockId);
    commit(res.blocks, { selection: res.selection, bump: true });
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // ── drag-and-drop переупорядочивание блоков ──
  const handleDragStart = useCallback(function (event) {
    const dragId = event && event.active ? String(event.active.id) : null;
    setActiveDragId(dragId);
    setOverDragId(dragId);
    setFloating(null);
    activeRangeRef.current = null;
    // Тащим блок вне выделения — выделение сбрасываем.
    if (selectedRangeRef.current && !selectedRangeRef.current.has(dragId)) {
      selectedRangeRef.current = null;
      setSelectedRange(null);
    }
    const selection = window.getSelection ? window.getSelection() : null;
    if (selection && typeof selection.removeAllRanges === "function") {
      selection.removeAllRanges();
    }
  }, []);

  // Остальные блоки выделенной группы едут под курсором вместе с тем, за чью
  // ручку взялись. Двигаем DOM напрямую, чтобы не перерисовывать редактор на каждый пиксель.
  const groupDragElementsRef = useRef([]);

  const resetGroupDrag = useCallback(function () {
    groupDragElementsRef.current.forEach(function (el) {
      el.style.transform = "";
      el.style.transition = "";
      el.style.zIndex = "";
      el.style.position = "";
      el.style.pointerEvents = "";
    });
    groupDragElementsRef.current = [];
  }, []);

  const handleDragMove = useCallback(function (event) {
    const activeId = event && event.active ? String(event.active.id) : null;
    const selected = selectedRangeRef.current;
    if (!activeId || !selected || selected.size < 2 || !selected.has(activeId)) return;
    const root = rootRef.current;
    if (!root) return;
    if (groupDragElementsRef.current.length === 0) {
      groupDragElementsRef.current = Array.from(root.querySelectorAll("[data-block-id]")).filter(
        function (el) {
          const id = el.getAttribute("data-block-id");
          return id !== activeId && selected.has(id);
        },
      );
    }
    const dx = event.delta ? event.delta.x : 0;
    const dy = event.delta ? event.delta.y : 0;
    groupDragElementsRef.current.forEach(function (el) {
      el.style.transition = "none";
      el.style.position = "relative";
      el.style.zIndex = "19";
      el.style.pointerEvents = "none";
      el.style.transform = "translate3d(" + dx + "px," + dy + "px,0)";
    });
  }, []);

  const handleDragOverBlock = useCallback(function (event) {
    const overId = event && event.over ? String(event.over.id) : null;
    setOverDragId(overId);
  }, []);

  const handleDragEnd = useCallback(function (event) {
    const activeId = event && event.active ? String(event.active.id) : null;
    const overId = event && event.over ? String(event.over.id) : null;
    resetGroupDrag();
    setActiveDragId(null);
    setOverDragId(null);
    if (!activeId || !overId || activeId === overId) return;

    const list = blocksRef.current.slice();
    const from = list.findIndex(function (b) { return String(b.id) === activeId; });
    const to = list.findIndex(function (b) { return String(b.id) === overId; });
    if (from === -1 || to === -1 || from === to) return;

    // Ручка выделенного блока тащит всю выделенную группу целиком.
    const selected = selectedRangeRef.current;
    if (selected && selected.size > 1 && selected.has(activeId)) {
      if (selected.has(overId)) return;
      const firstSelected = list.findIndex(function (b) { return selected.has(String(b.id)); });
      const group = list.filter(function (b) { return selected.has(String(b.id)); });
      const rest = list.filter(function (b) { return !selected.has(String(b.id)); });
      const overInRest = rest.findIndex(function (b) { return String(b.id) === overId; });
      const insertAt = to > firstSelected ? overInRest + 1 : overInRest;
      rest.splice.apply(rest, [insertAt, 0].concat(group));
      commit(rest, { selection: null, bump: true });
      return;
    }
    commit(arrayMove(list, from, to), { selection: null, bump: true });
  }, []);

  const handleDragCancel = useCallback(function () {
    resetGroupDrag();
    setActiveDragId(null);
    setOverDragId(null);
  }, []);

  const handlers = {
    registerRef: registerRef,
    onInput: handleInput,
    onPaste: handlePaste,
    onEnter: handleEnter,
    onBackspaceAtStart: handleBackspaceAtStart,
    onDeleteAtEnd: handleDeleteAtEnd,
    onTab: handleTab,
    onArrowUp: function (id) { return handleArrow(id, -1); },
    onArrowDown: function (id) { return handleArrow(id, 1); },
    onFocus: handleBlockFocus,
    onBlur: function () {},
    onToggleChecked: handleToggleChecked,
    onTableCellFocus: handleTableCellFocus,
    onTableCellInput: handleTableCellInput,
    onTableInsertColumnAt: insertTableColumnAtIndex,
    onTableInsertRowAt: insertTableRowAtIndex,
    onTableWidthsChange: changeTableWidths,
    onTableClearCells: clearTableSelection,
    onTablePasteCells: pasteTableCells,
    onGanttChange: handleGanttChange,
    onLinkedTaskWidthsChange: handleLinkedTaskWidthsChange,
    taskId: taskId,
    onRemoveBlock: handleRemoveBlock,
    onRemoveEmptyBlock: handleRemoveEmptyBlock,
    onRenameBlock: renameFile,
  };

  // ── тулбар: смена типа / вставка ──
  function targetBlockId() {
    return activeBlockId || (blocks.length ? blocks[blocks.length - 1].id : null);
  }

  // Цели операции: выделенный набор блоков, если он есть, иначе активный блок.
  // Порядок берём документный, а не порядок попадания в Set.
  function targetBlockIds() {
    const selected = selectedRangeRef.current;
    if (selected && selected.size > 0) {
      const ids = blocksRef.current
        .filter(function (b) { return selected.has(String(b.id)); })
        .map(function (b) { return b.id; });
      if (ids.length > 0) return ids;
    }
    const id = targetBlockId();
    return id ? [id] : [];
  }

  function isSameBlockType(block, type, extra) {
    if (type === "heading") {
      return block.type === "heading" && block.level === (extra && extra.level);
    }
    return block.type === type;
  }

  function convertActive(type, extra) {
    const ids = targetBlockIds();
    if (ids.length === 0) return;

    const list = blocksRef.current;
    const targets = list.filter(function (b) { return ids.indexOf(b.id) !== -1; });

    // Тоггл считаем по всему набору: обратно в параграф только если КАЖДЫЙ
    // выбранный текстовый блок уже нужного типа.
    const textTargets = targets.filter(isTextBlock);
    const allSame =
      textTargets.length > 0 &&
      textTargets.every(function (b) { return isSameBlockType(b, type, extra); });
    const nextType = allSame ? "paragraph" : type;
    const nextExtra = nextType === "heading" ? extra : undefined;

    if (ids.length === 1) {
      const res = changeBlockType(list, ids[0], nextType, nextExtra);
      commit(res.blocks, { selection: res.selection, bump: true });
      return;
    }

    const next = changeBlocksType(list, ids, nextType, nextExtra);
    if (next === list) return;
    // Каретку не ставим: выделение блоков остаётся жить, id сохранены — можно
    // сразу применить следующее оформление к тому же набору.
    commit(next, { selection: null, bump: true });
  }

  function insertAfterActive(block) {
    const id = targetBlockId();
    const res = insertBlockAfter(blocksRef.current, id, block);
    commit(res.blocks, { selection: res.selection, bump: true });
  }

  function insertEmptyBlockAtEnd() {
    if (isReadOnly) return;
    const list = blocksRef.current;
    const last = list.length > 0 ? list[list.length - 1] : null;
    const res = insertBlockAfter(
      list,
      last ? last.id : null,
      createBlock("paragraph"),
    );
    commit(res.blocks, { selection: res.selection, bump: true });
  }

  function insertTable() {
    const mkCell = function () { return { id: createId(), content: [] }; };
    const mkRow = function (isHeader) {
      return { id: createId(), isHeader: isHeader, cells: [mkCell(), mkCell(), mkCell()] };
    };
    insertAfterActive(createBlock("table", { rows: [mkRow(true), mkRow(false), mkRow(false)] }));
  }

  // ── таблица: строки/колонки ──
  // Клик по тулбару не снимает фокус с ячейки (mousedown preventDefault), поэтому
  // набранный, но ещё не сохранённый текст ячейки сначала переносим в модель.
  function flushActiveTableCell(list) {
    const cell = activeTableCellRef.current;
    if (!cell || !cell.el) return list;
    return setTableCellContent(
      list,
      cell.blockId,
      cell.rowId,
      cell.cellId,
      htmlToInline(cell.el),
    );
  }

  function runTableOp(op, dropActiveCell) {
    const cell = activeTableCellRef.current;
    if (!cell) return;
    const base = flushActiveTableCell(blocksRef.current);
    const next = op(base, cell);
    if (dropActiveCell && next !== base) {
      activeTableCellRef.current = null;
      setActiveTableCell(null);
    }
    if (next === blocksRef.current) return;
    commit(next, { selection: null, bump: true });
  }

  // Правки из самой таблицы (кнопки «+» на границах, ширина, очистка выделения).
  function applyTableBlockOp(op, flushCell) {
    const base = flushCell ? flushActiveTableCell(blocksRef.current) : blocksRef.current;
    const next = op(base);
    if (next === blocksRef.current) return;
    blocksRef.current = next; // до рендера: blur ячейки читает именно этот ref
    commit(next, { selection: null, bump: false });
  }

  function insertTableColumnAtIndex(blockId, index) {
    applyTableBlockOp(function (list) { return insertTableColumnAt(list, blockId, index); }, true);
  }

  function insertTableRowAtIndex(blockId, index) {
    applyTableBlockOp(function (list) { return insertTableRowAt(list, blockId, index); }, true);
  }

  function changeTableWidths(blockId, widths) {
    applyTableBlockOp(function (list) { return setTableColumnWidths(list, blockId, widths); }, false);
  }

  function pasteTableCells(blockId, row, col, grid) {
    applyTableBlockOp(function (list) { return pasteTableGrid(list, blockId, row, col, grid); }, true);
  }

  function clearTableSelection(blockId, rect) {
    applyTableBlockOp(function (list) { return clearTableCells(list, blockId, rect); }, false);
  }

  function addTableRow() {
    runTableOp(function (list, cell) {
      return insertTableRow(list, cell.blockId, cell.rowId);
    }, false);
  }

  function addTableColumn() {
    runTableOp(function (list, cell) {
      return insertTableColumn(list, cell.blockId, cell.rowId, cell.cellId);
    }, false);
  }

  function removeTableRow() {
    runTableOp(function (list, cell) {
      return deleteTableRow(list, cell.blockId, cell.rowId);
    }, true);
  }

  function removeTableColumn() {
    runTableOp(function (list, cell) {
      return deleteTableColumn(list, cell.blockId, cell.rowId, cell.cellId);
    }, true);
  }

  // ── сдвиг текста (отступ элемента списка) ──
  commandsRef.current.shiftIndent = function (delta) { shiftIndent(delta); };

  function shiftIndent(delta) {
    const ids = targetBlockIds();
    if (ids.length === 0) return;
    const next = changeBlocksIndent(blocksRef.current, ids, delta);
    if (next === blocksRef.current) return;
    commit(next, { selection: null, bump: false });
  }

  // ── вложения ──
  async function uploadSingleFile(file) {
    if (typeof uploadFileToTask === "function") {
      const data = await Promise.resolve(uploadFileToTask(file));
      const id = data && data.fileId != null ? Number(data.fileId) : 0;
      if (!id) throw new Error("bad_upload_response");
      return {
        fileId: id,
        url: data && data.downloadUrl ? data.downloadUrl : "/api/download_file/" + String(id),
        downloadUrl: data && data.downloadUrl ? data.downloadUrl : "/api/download_file/" + String(id),
        previewUrl: data && data.previewUrl ? data.previewUrl : "",
        name: (data && data.fileName) || (file && file.name) || "file",
        size: (file && file.size) || null,
        mime: (file && file.type) || "",
        kind: data && data.kind ? data.kind : "file",
      };
    }
    const tid = taskId ? Number(taskId) : 0;
    if (!tid) throw new Error("missing_task_id");
    const formData = new FormData();
    formData.append("uploadFile", file);
    formData.append("source", "task");
    formData.append("sourceId", String(tid));
    const resp = await rest.post("/add_file", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const data = resp && resp.data ? resp.data : {};
    const id = data.fileId != null ? Number(data.fileId) : 0;
    if (!id) throw new Error("bad_upload_response");
    return {
      fileId: id,
      url: data.downloadUrl || "/api/download_file/" + String(id),
      downloadUrl: data.downloadUrl || "/api/download_file/" + String(id),
      previewUrl: data.previewUrl || "",
      name: data.fileName || (file && file.name) || "file",
      size: (file && file.size) || null,
      mime: (file && file.type) || "",
      kind: data.kind || "file",
    };
  }

  async function uploadAndInsert(fileList) {
    const list = fileList ? Array.from(fileList) : [];
    for (let i = 0; i < list.length; i++) {
      try {
        const meta = await uploadSingleFile(list[i]);
        insertAfterActive(createBlock("attachment", meta));
      } catch (err) {
        console.log("upload error", err);
      }
    }
  }

  async function insertDiagram() {
    if (isReadOnly || allowAttachments === false) return;
    try {
      const file = new File([EMPTY_DRAWIO_XML], "diagram.drawio", {
        type: "application/xml",
      });
      const meta = await uploadSingleFile(file);
      insertAfterActive(createBlock("attachment", Object.assign({}, meta, {
        editor: "drawio",
      })));
    } catch (err) {
      console.log("diagram upload error", err);
    }
  }

  async function renameFile(blockId, nextName) {
    const current = blocksRef.current.find(function (item) { return item.id === blockId; });
    if (!current || !current.fileId) return nextName;

    const response = await rest.post("/rename_file", {
      fileId: Number(current.fileId),
      name: nextName,
    });
    const responseData = response && response.data ? response.data : null;

    const savedName = typeof responseData === "string"
      ? responseData
      : responseData && responseData.fileName
        ? responseData.fileName
        : nextName;
    const nextBlocks = blocksRef.current.map(function (item) {
      return item.id === blockId ? Object.assign({}, item, { name: savedName }) : item;
    });
    commit(nextBlocks, { selection: null, bump: true });
    return savedName;
  }

  // ── загрузка файлов перетаскиванием ──
  function eventHasFiles(event) {
    const dataTransfer = event && event.dataTransfer;
    if (!dataTransfer) return false;
    if (dataTransfer.files && dataTransfer.files.length > 0) return true;
    return Boolean(
      dataTransfer.types &&
        Array.from(dataTransfer.types).some(function (type) {
          return type === "Files";
        }),
    );
  }

  function handleFileDragEnter(event) {
    if (isReadOnly || allowAttachments === false || !eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current += 1;
    setFileOverContainer(true);
  }

  function handleFileDragOver(event) {
    if (isReadOnly || allowAttachments === false || !eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    setFileOverContainer(true);
  }

  function handleFileDragLeave(event) {
    if (isReadOnly || allowAttachments === false || !eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) setFileOverContainer(false);
  }

  function handleFileDrop(event) {
    if (isReadOnly || allowAttachments === false || !eventHasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current = 0;
    setFileOverContainer(false);
    uploadAndInsert(event.dataTransfer.files);
  }

  // ── горячие клавиши ──
  useEffect(
    function () {
      function onKeyDown(event) {
        if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
        const key = String(event.key || "").toLowerCase();
        if (key === "s") {
          event.preventDefault();
          if (!event.repeat) saveNow();
          return;
        }
        if (!activeRangeRef.current) return;
        if (key === "b") { event.preventDefault(); applyInlineMark("bold"); }
        else if (key === "i") { event.preventDefault(); applyInlineMark("italic"); }
        else if (key === "u") { event.preventDefault(); applyInlineMark("underline"); }
      }
      document.addEventListener("keydown", onKeyDown);
      return function () { document.removeEventListener("keydown", onKeyDown); };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── autofocus ──
  useEffect(
    function () {
      if (isReadOnly) return;
      const shouldFocus =
        autofocus === true || (autofocus !== false && !documentHasContent({ blocks: blocksRef.current }));
      if (!shouldFocus) return;
      const first = blocksRef.current[0];
      if (first) {
        const el = editableRefs.current.get(first.id);
        if (el) focusStart(el);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ── мульти-блок выделение мышкой (drag через границу блока) ──
  const [selectedRange, setSelectedRange] = useState(null);
  const selectedRangeRef = useRef(null);
  const selectAllStageRef = useRef(0);
  const dragAnchorRef = useRef(null);

  function selectAllBlocks() {
    const ids = new Set(blocksRef.current.map(function (block) { return String(block.id); }));
    selectedRangeRef.current = ids;
    setSelectedRange(ids);
    selectAllStageRef.current = 0;
    activeRangeRef.current = null;
    setFloating(null);

    const selection = window.getSelection ? window.getSelection() : null;
    if (selection && typeof selection.removeAllRanges === "function") {
      selection.removeAllRanges();
    }
  }

  async function handleRemoveSelectedBlocks() {
    const ids = selectedRangeRef.current;
    if (!ids || ids.size === 0) return false;

    const selectedBlocks = blocksRef.current.filter(function (block) {
      return ids.has(String(block.id)) || ids.has(block.id);
    });
    const attachments = selectedBlocks.filter(function (block) {
      return block.type === "attachment" && block.fileId;
    });
    let destroyedFiles = false;
    if (typeof deleteFileFromTask === "function") {
      try {
        await Promise.all(attachments.map(function (block) {
          return Promise.resolve(deleteFileFromTask(block.fileId));
        }));
        destroyedFiles = attachments.length > 0;
      } catch (_e) {
        return false;
      }
    }

    const result = removeBlocks(blocksRef.current, ids);
    selectedRangeRef.current = null;
    setSelectedRange(null);
    selectAllStageRef.current = 0;
    if (result.selection) setActiveBlockId(result.selection.blockId);
    commit(result.blocks, {
      selection: result.selection,
      bump: true,
      history: destroyedFiles ? false : undefined,
    });
    return true;
  }

  function getBlockIdFromNode(node) {
    var el = node instanceof Element ? node : node.parentElement;
    if (!el) return null;
    var wrap = el.closest("[data-block-id]");
    return wrap ? wrap.getAttribute("data-block-id") : null;
  }

  function computeBlockRange(anchorId, focusId) {
    var list = blocksRef.current;
    var a = -1, b = -1;
    for (var i = 0; i < list.length; i++) {
      var id = String(list[i].id);
      if (id === anchorId) a = i;
      if (id === focusId) b = i;
    }
    if (a === -1 || b === -1 || a === b) return null;
    var lo = Math.min(a, b), hi = Math.max(a, b);
    var ids = new Set();
    for (var j = lo; j <= hi; j++) ids.add(String(list[j].id));
    return ids;
  }

  function blockToPlainText(block) {
    if (!block) return "";
    if (block.type === "attachment") return block.name || "";
    if (block.type === "table") {
      return (block.rows || []).map(function (row) {
        return (row.cells || []).map(function (cell) {
          return plainText(cell.content);
        }).join("\t");
      }).join("\n");
    }
    return plainText(block.content);
  }

  function blockToHtml(block) {
    if (!block) return "";
    if (block.type === "heading") {
      var tag = "h" + (block.level || 1);
      return "<" + tag + ">" + inlineToHtml(block.content) + "</" + tag + ">";
    }
    if (block.type === "attachment") return "<p>" + escapeHtml(block.name || "") + "</p>";
    if (block.type === "table") {
      var html = "<table>";
      (block.rows || []).forEach(function (row) {
        html += "<tr>";
        var ct = row.isHeader ? "th" : "td";
        (row.cells || []).forEach(function (cell) {
          html += "<" + ct + ">" + inlineToHtml(cell.content) + "</" + ct + ">";
        });
        html += "</tr>";
      });
      return html + "</table>";
    }
    if (block.type === "bullet_list_item" || block.type === "ordered_list_item") {
      const listTag = block.type === "ordered_list_item" ? "ol" : "ul";
      return "<" + listTag + "><li><p>" + inlineToHtml(block.content) + "</p></li></" + listTag + ">";
    }
    if (block.type === "to_do") {
      var chk = block.checked ? " checked" : "";
      return "<ul data-type=\"taskList\"><li data-type=\"taskItem\" data-checked=\"" + (block.checked ? "true" : "false") + "\"><input type=\"checkbox\"" + chk + " disabled> <p>" + inlineToHtml(block.content) + "</p></li></ul>";
    }
    return "<p>" + inlineToHtml(block.content) + "</p>";
  }

  useEffect(function () {
    var root = rootRef.current;
    if (!root) return;

    function handleMouseDown(e) {
      if (e.target instanceof Element && e.target.closest(".be-grip")) return;
      var blockId = getBlockIdFromNode(e.target);
      if (!blockId) return;
      selectAllStageRef.current = 0;
      dragAnchorRef.current = blockId;
      if (selectedRangeRef.current) {
        selectedRangeRef.current = null;
        setSelectedRange(null);
      }
    }

    function handleMouseMove(e) {
      if (!dragAnchorRef.current || e.buttons !== 1) return;
      var blockId = getBlockIdFromNode(e.target);
      if (!blockId || blockId === dragAnchorRef.current) return;

      var sel = window.getSelection();
      if (sel && !sel.isCollapsed) sel.removeAllRanges();

      var range = computeBlockRange(dragAnchorRef.current, blockId);
      if (range) {
        selectedRangeRef.current = range;
        setSelectedRange(range);
      }
    }

    function handleMouseUp() {
      var anchor = dragAnchorRef.current;
      dragAnchorRef.current = null;
      var sr = selectedRangeRef.current;
      if (!sr || sr.size === 0 || !anchor) return;
      selectAllStageRef.current = 0;
    }

    function getSelectedClipboardData() {
      var sr = selectedRangeRef.current;
      if (!sr || sr.size === 0) return null;

      var ordered = blocksRef.current.filter(function (b) {
        return sr.has(String(b.id));
      });
      var text = ordered.map(blockToPlainText).join("\n");
      var html = ordered.map(blockToHtml).join("\n");
      return { html: html, text: text };
    }

    function handleCopy(e) {
      var data = getSelectedClipboardData();
      if (!data || !e.clipboardData) return;

      e.preventDefault();
      e.clipboardData.setData("text/html", data.html);
      e.clipboardData.setData("text/plain", data.text);
    }

    function copySelectedBlocks() {
      var data = getSelectedClipboardData();
      if (!data) return;

      var clipboard = navigator.clipboard;
      var ClipboardItemConstructor = window.ClipboardItem;
      if (clipboard && typeof clipboard.write === "function" && ClipboardItemConstructor) {
        var htmlBlob = new Blob([data.html], { type: "text/html" });
        var textBlob = new Blob([data.text], { type: "text/plain" });
        clipboard.write([
          new ClipboardItemConstructor({ "text/html": htmlBlob, "text/plain": textBlob }),
        ]).catch(function () {
          if (typeof clipboard.writeText === "function") clipboard.writeText(data.text).catch(function () {});
        });
        return;
      }

      if (clipboard && typeof clipboard.writeText === "function") {
        clipboard.writeText(data.text).catch(function () {});
        return;
      }

      var textarea = document.createElement("textarea");
      textarea.value = data.text;
      textarea.setAttribute("readonly", "true");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      root.appendChild(textarea);
      textarea.select();
      try { document.execCommand("copy"); } catch (_e) {}
      root.removeChild(textarea);
    }

    function handleKeyDown(e) {
      var key = String(e.key || "").toLowerCase();
      var hasModifier = e.ctrlKey || e.metaKey;
      var selected = selectedRangeRef.current;

      if (key === "tab" && selected && selected.size > 0) {
        // Отступ всему набору. До поблочного обработчика в EditableInline
        // событие не доводим — иначе сдвинется только один блок.
        e.preventDefault();
        e.stopPropagation();
        commandsRef.current.shiftIndent(e.shiftKey ? -1 : 1);
        return;
      }

      if (hasModifier && !e.altKey && (key === "z" || key === "y")) {
        // Свой undo всегда вместо браузерного: нативный откатил бы DOM мимо
        // модели, и следующий onInput затёр бы откат обратно.
        e.preventDefault();
        if (key === "y" || e.shiftKey) commandsRef.current.redo();
        else commandsRef.current.undo();
        return;
      }

      if (hasModifier && key === "a" && !e.altKey) {
        // Если блоки уже выбраны мышью, повторный Cmd/Ctrl+A просто расширяет
        // выделение до всего документа.
        if (selected && selected.size > 0) {
          e.preventDefault();
          selectAllBlocks();
          return;
        }

        var activeElement = document.activeElement;
        var focusedEntry = null;
        editableRefs.current.forEach(function (el, id) {
          if (!focusedEntry && el && (el === activeElement || el.contains(activeElement))) {
            focusedEntry = { id: id, el: el };
          }
        });

        if (focusedEntry) {
          var current = blocksRef.current.filter(function (block) {
            return String(block.id) === String(focusedEntry.id);
          })[0];
          var charRange = getSelectionCharRange(focusedEntry.el);
          var currentLength = current ? plainLength(current.content) : 0;
          var fullBlockSelected = Boolean(
            charRange && charRange.start === 0 && charRange.end === currentLength && currentLength > 0,
          );

          if (selectAllStageRef.current === 1 || fullBlockSelected) {
            e.preventDefault();
            selectAllBlocks();
          } else {
            // Первый Cmd/Ctrl+A оставляем браузеру: он выделит текст текущего
            // contenteditable-блока.
            selectAllStageRef.current = 1;
          }
        }
        return;
      }

      if (
        selected &&
        selected.size > 0 &&
        (key === "backspace" || key === "delete")
      ) {
        e.preventDefault();
        handleRemoveSelectedBlocks();
        return;
      }

      // Копируем мульти-выделение напрямую по Ctrl+C/Cmd+C, не снимая его.
      if (selected && selected.size > 0 && hasModifier && key === "c") {
        e.preventDefault();
        copySelectedBlocks();
        return;
      }

      if (key === "shift" || key === "control" || key === "meta" || key === "alt") return;
      selectAllStageRef.current = 0;
      if (selected && selected.size > 0) {
        selectedRangeRef.current = null;
        setSelectedRange(null);
      }
    }

    function handleBeforeInput(e) {
      var type = String(e.inputType || "");
      if (type === "historyUndo" || type === "historyRedo") {
        // Прилетает из меню «Правка» и трекпад-жеста, мимо keydown.
        e.preventDefault();
        if (type === "historyRedo") commandsRef.current.redo();
        else commandsRef.current.undo();
        return;
      }
      // Каретка до того, как браузер применил ввод: в onInput она уже сдвинута.
      preInputSelectionRef.current = readLiveSelectionRef.current();
    }

    root.addEventListener("beforeinput", handleBeforeInput, true);
    root.addEventListener("mousedown", handleMouseDown, true);
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    root.addEventListener("copy", handleCopy, true);
    root.addEventListener("keydown", handleKeyDown, true);
    return function () {
      root.removeEventListener("beforeinput", handleBeforeInput, true);
      root.removeEventListener("mousedown", handleMouseDown, true);
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      root.removeEventListener("copy", handleCopy, true);
      root.removeEventListener("keydown", handleKeyDown, true);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(
    ref,
    function () {
      return {
        save: function () { saveNow(); },
        getHTML: function () { return buildOutputs(blocksRef.current).html; },
        getJSON: function () { return buildOutputs(blocksRef.current).json; },
        focus: function () {
          const first = blocksRef.current[0];
          if (first) {
            const el = editableRefs.current.get(first.id);
            if (el) focusEnd(el);
          }
        },
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const markers = computeMarkers(blocks);
  const activeBlock = blocks.filter(function (b) { return b.id === activeBlockId; })[0];

  // Состояния тулбара считаем по тому же набору, на который подействует клик:
  // выделенные блоки, иначе активный.
  const selectedBlocks =
    selectedRange && selectedRange.size > 0
      ? blocks.filter(function (b) { return selectedRange.has(String(b.id)); })
      : [];
  const scopeBlocks = selectedBlocks.length > 0
    ? selectedBlocks
    : (activeBlock ? [activeBlock] : []);

  // Кнопка подсвечена, только если ВЕСЬ набор уже этого типа.
  const isTypeActive = function (type, level) {
    const text = scopeBlocks.filter(isTextBlock);
    if (text.length === 0) return false;
    return text.every(function (b) {
      return type === "heading"
        ? b.type === "heading" && b.level === level
        : b.type === type;
    });
  };
  const isH = function (lvl) { return isTypeActive("heading", lvl); };
  const sortableItems = blocks.map(function (block) { return String(block.id); });

  function runMenuAction(fn) {
    return function () {
      fn();
      setOpenMenu(null);
    };
  }

  // Правки строк/колонок доступны, только когда курсор стоит в ячейке таблицы.
  const inTableCell = Boolean(activeTableCell);
  const hasSelectedBlocks = Boolean(selectedRange && selectedRange.size > 0);
  const tableMenuItems = [
    {
      key: "insert-table",
      label: t("components.blockEditor.blockEditor.toolbar.insertTable", "Insert table"),
      icon: <TableCellsIcon className="h-4 w-4" />,
      onClick: runMenuAction(insertTable),
    },
    {
      key: "add-row",
      label: t("components.blockEditor.blockEditor.toolbar.addRowAfter", "Add row below"),
      icon: <TbRowInsertBottom className="h-4 w-4" />,
      disabled: !inTableCell,
      onClick: runMenuAction(addTableRow),
    },
    {
      key: "add-column",
      label: t("components.blockEditor.blockEditor.toolbar.addColumnAfter", "Add column to the right"),
      icon: <TbColumnInsertRight className="h-4 w-4" />,
      disabled: !inTableCell,
      onClick: runMenuAction(addTableColumn),
    },
    {
      key: "delete-row",
      label: t("components.blockEditor.blockEditor.toolbar.deleteRow", "Delete row"),
      icon: <TbRowRemove className="h-4 w-4" />,
      disabled: !inTableCell,
      onClick: runMenuAction(removeTableRow),
    },
    {
      key: "delete-column",
      label: t("components.blockEditor.blockEditor.toolbar.deleteColumn", "Delete column"),
      icon: <TbColumnRemove className="h-4 w-4" />,
      disabled: !inTableCell,
      onClick: runMenuAction(removeTableColumn),
    },
  ];

  // Сдвиг работает по элементам списков — как Tab/Shift+Tab.
  const indentableBlocks = scopeBlocks.filter(isListBlock);
  const canIndent = indentableBlocks.length > 0;
  // Кнопка активна, пока хоть одному блоку в наборе есть куда двигаться:
  // «увеличить» смотрит на минимальный отступ, «уменьшить» — на максимальный.
  const minIndent = indentableBlocks.reduce(function (min, b) {
    const indent = b.indent || 0;
    return indent < min ? indent : min;
  }, 8);
  const maxIndent = indentableBlocks.reduce(function (max, b) {
    const indent = b.indent || 0;
    return indent > max ? indent : max;
  }, 0);
  // Режим панели: базовая — для обычного текста, иначе вторичная под конкретную маркировку.
  const scopeKinds = scopeBlocks.map(function (b) {
    if (b.type === "heading") return "heading";
    if (isListBlock(b)) return "list";
    if (b.type === "table") return "table";
    if (isTextBlock(b)) return "text";
    return "block";
  });
  const panelMode =
    scopeKinds.length > 0 && scopeKinds.every(function (k) { return k === scopeKinds[0]; }) && scopeKinds[0] !== "text"
      ? scopeKinds[0]
      : "base";
  function clearMarker() { convertActive("paragraph"); }
  function deleteScope() {
    if (hasSelectedBlocks) {
      handleRemoveSelectedBlocks();
      return;
    }
    if (!activeBlock) return;
    handleRemoveBlock(activeBlock.id, activeBlock);
  }
  const tableItem = function (key) {
    return tableMenuItems.filter(function (i) { return i.key === key; })[0];
  };
  const tableBtn = function (key) {
    const item = tableItem(key);
    return (
      <ToolbarButton key={key} title={item.label} disabled={item.disabled} onClick={item.onClick}>
        {item.icon}
      </ToolbarButton>
    );
  };
  const deleteBtn = function (title, onClick) {
    return (
      <ToolbarButton title={title} onClick={onClick}>
        <MdDeleteOutline className="h-4 w-4 text-red-500 dark:text-red-400" />
      </ToolbarButton>
    );
  };
  const clearBtn = function (title, onClick) {
    return (
      <ToolbarButton title={title} onClick={onClick}>
        <MdClose className="h-4 w-4 text-red-500 dark:text-red-400" />
      </ToolbarButton>
    );
  };

  // Escape по слоям: сначала гасим то, что внутри редактора (фокус в блоке, выделение
  // блоков), и только когда гасить нечего — событие идёт дальше и закрывает окно задачи.
  function handleRootKeyDown(event) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const target = event.target;
    if (target && target.isContentEditable) {
      event.preventDefault();
      event.stopPropagation();
      target.blur();
      return;
    }
    if (selectedRangeRef.current && selectedRangeRef.current.size > 0) {
      event.preventDefault();
      event.stopPropagation();
      selectedRangeRef.current = null;
      setSelectedRange(null);
    }
  }

  return (
    <div
      ref={rootRef}
      className="be-root relative w-full"
      onKeyDown={handleRootKeyDown}
      onDragEnter={handleFileDragEnter}
      onDragOver={handleFileDragOver}
      onDragLeave={handleFileDragLeave}
      onDrop={handleFileDrop}
    >
      <style>{EDITOR_STYLE}</style>

      {fileOverContainer ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-50/70 text-sm font-medium text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200">
          {t("components.blockEditor.blockEditor.dropzone.hint", "Drop files here")}
        </div>
      ) : null}

      {allowAttachments !== false ? (
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          multiple
          onChange={async function (e) {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            await uploadAndInsert(files);
            e.target.value = "";
          }}
        />
      ) : null}

      <div className="flex items-stretch gap-3">
        <div className="be-content flex min-w-0 flex-1 flex-col space-y-1.5 px-1 text-gray-900 dark:text-gray-300">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragOver={handleDragOverBlock}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext
              items={sortableItems}
              strategy={verticalListSortingStrategy}
            >
              {blocks.map(function (block) {
                // Подзадачи теперь отдельный раздел под описанием (TaskSubtasks); старый блок в документе не рисуем
                if (block.type === "linked_tasks") return null;
                return (
                  <BlockRow
                    key={block.id}
                    block={block}
                    handlers={handlers}
                    editable={!isReadOnly}
                    generation={generation}
                    marker={markers[block.id]}
                    dragOver={
                      activeDragId !== null &&
                      overDragId === String(block.id) &&
                      activeDragId !== String(block.id)
                    }
                    isDragging={
                      activeDragId === String(block.id) ||
                      (activeDragId !== null &&
                        selectedRange !== null &&
                        selectedRange.size > 1 &&
                        selectedRange.has(activeDragId) &&
                        selectedRange.has(String(block.id)))
                    }
                    isSelected={selectedRange !== null && selectedRange.has(String(block.id))}
                    t={t}
                  />
                );
              })}
            </SortableContext>
          </DndContext>

          {!isReadOnly ? (
            <div
              className="min-h-16 flex-1 cursor-text"
              onClick={insertEmptyBlockAtEnd}
              aria-label={t(
                "components.blockEditor.blockEditor.addBlockBelow",
                "Add a block below",
              )}
            />
          ) : null}
        </div>

        {!isReadOnly && editorFocused
          ? createPortal(
          <div className="pointer-events-none fixed bottom-6 z-[10050] flex justify-center px-3" style={dockRect ? { left: dockRect.left, width: dockRect.width } : { left: 0, right: 0 }} data-be-floating-toolbar="true">
            <div
              ref={toolbarRef}
              className="pointer-events-auto flex max-w-full flex-row flex-wrap items-center gap-1 rounded-2xl border border-gray-200 bg-white/95 p-1.5 shadow-xl backdrop-blur dark:border-gray-700 dark:bg-gray-900/95"
            >
              {panelMode === "heading" ? (
                <>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading1", "Heading 1")} active={isH(1)} onClick={function () { convertActive("heading", { level: 1 }); }}>H1</ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading2", "Heading 2")} active={isH(2)} onClick={function () { convertActive("heading", { level: 2 }); }}>H2</ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading3", "Heading 3")} active={isH(3)} onClick={function () { convertActive("heading", { level: 3 }); }}>H3</ToolbarButton>
                  <ToolbarDivider />
                  {clearBtn(t("components.blockEditor.blockEditor.toolbar.clearMarker", "Remove formatting"), clearMarker)}
                </>
              ) : null}
              {panelMode === "list" ? (
                <>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.bulletList", "Bulleted list")} active={isTypeActive("bullet_list_item")} onClick={function () { convertActive("bullet_list_item"); }}>
                    <MdFormatListBulleted />
                  </ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.orderedList", "Numbered list")} active={isTypeActive("ordered_list_item")} onClick={function () { convertActive("ordered_list_item"); }}>
                    <MdFormatListNumbered />
                  </ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.taskList", "Checklist")} active={isTypeActive("to_do")} onClick={function () { convertActive("to_do"); }}>
                    <MdCheckBox />
                  </ToolbarButton>
                  <ToolbarDivider />
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.decreaseIndent", "Decrease indent")} disabled={!(canIndent && maxIndent > 0)} onClick={function () { shiftIndent(-1); }}>
                    <MdFormatIndentDecrease className="h-4 w-4" />
                  </ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.increaseIndent", "Increase indent")} disabled={!(canIndent && minIndent < 8)} onClick={function () { shiftIndent(1); }}>
                    <MdFormatIndentIncrease className="h-4 w-4" />
                  </ToolbarButton>
                  <ToolbarDivider />
                  {clearBtn(t("components.blockEditor.blockEditor.toolbar.clearMarker", "Remove formatting"), clearMarker)}
                </>
              ) : null}
              {panelMode === "table" ? (
                <>
                  {tableBtn("add-row")}
                  {tableBtn("delete-row")}
                  <ToolbarDivider />
                  {tableBtn("add-column")}
                  {tableBtn("delete-column")}
                  <ToolbarDivider />
                  {deleteBtn(t("components.blockEditor.blockEditor.actions.removeBlock", "Delete block"), deleteScope)}
                </>
              ) : null}
              {panelMode === "block" ? (
                deleteBtn(t("components.blockEditor.blockEditor.actions.removeBlock", "Delete block"), deleteScope)
              ) : null}
              {panelMode === "base" ? (
                <>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading1", "Heading 1")} onClick={function () { convertActive("heading", { level: 1 }); }}>H1</ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading2", "Heading 2")} onClick={function () { convertActive("heading", { level: 2 }); }}>H2</ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.heading3", "Heading 3")} onClick={function () { convertActive("heading", { level: 3 }); }}>H3</ToolbarButton>
                  <ToolbarDivider />
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.bulletList", "Bulleted list")} onClick={function () { convertActive("bullet_list_item"); }}>
                    <MdFormatListBulleted />
                  </ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.orderedList", "Numbered list")} onClick={function () { convertActive("ordered_list_item"); }}>
                    <MdFormatListNumbered />
                  </ToolbarButton>
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.taskList", "Checklist")} onClick={function () { convertActive("to_do"); }}>
                    <MdCheckBox />
                  </ToolbarButton>
                  <ToolbarDivider />
                  {allowAttachments !== false ? (
                    <ToolbarButton title={t("components.blockEditor.blockEditor.attachments.attachFile", "Attach file")} onClick={function () { if (fileInputRef.current) fileInputRef.current.click(); }}>
                      <MdAttachFile />
                    </ToolbarButton>
                  ) : null}
                  <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.insertTable", "Insert table")} onClick={insertTable}>
                    <TableCellsIcon className="h-4 w-4" />
                  </ToolbarButton>
                  {allowAttachments !== false ? (
                    <ToolbarButton title={t("components.blockEditor.blockEditor.toolbar.diagram", "Diagram")} onClick={function () { void insertDiagram(); }}>
                      <MdAccountTree className="h-4 w-4" />
                    </ToolbarButton>
                  ) : null}
                  <ToolbarDivider />
                  <ToolbarButton title={t("components.blockEditor.blockEditor.actions.save", "Save")} onClick={saveNow}>
                    <MdSave />
                  </ToolbarButton>
                </>
              ) : null}
            </div>
          </div>,
          document.body,
        )
          : null}
      </div>

      {!isReadOnly ? (
        <FloatingToolbar
          position={floating}
          activeMarks={activeMarks}
          onToggleMark={applyInlineMark}
          onApplyColor={applyColor}
        />
      ) : null}
    </div>
  );
});

export default BlockEditor;

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon, ChevronRightIcon, PlusIcon } from "@heroicons/react/24/outline";
import enUS from "date-fns/locale/en-US";
import ruLocale from "date-fns/locale/ru";
import Checkbox from "../../../Components/Checkbox";
import DatePickerTW from "../../../Components/DatePickerTW";
import ModalView from "../../../Components/ModalView";
import { isRowPress, rippleRow } from "../../../Components/ripple";
import { AvatarStack, PeoplePickerCell, StatusPickerCell } from "../shared/inlineEdit.jsx";
import PlannedAvatar from "../../Task/Subscribers/PlannedAvatar.jsx";
import StatusBadge from "../shared/StatusBadge";
import { ResizeHandle, SortLabel, StatusFilter, TextFilter, buildTaskTree, expandTaskTree, useResizableWidth } from "../shared/trackShared.jsx";
import StageDoneIndicator from "../shared/StageDoneIndicator";
import NewTaskMark from "../shared/NewTaskMark";
import { useBulkPendingClass } from "../shared/bulkPending";
import UnreadMessagePreview from "../shared/UnreadMessagePreview";
import { findMessageAuthor } from "../shared/messageAuthor";
import { barColor } from "../shared/barColor";
import { phaseColor, phaseRange } from "../../Phases/phaseUtils";

// Если текст не влезает и обрезан многоточием, при наведении полный текст показывается поверх соседних полей.
function useOverflowHover() {
  const ref = useRef(null);
  const [full, setFull] = useState(false);
  return { ref, full, onMouseEnter: () => { const el = ref.current; setFull(Boolean(el && el.scrollWidth > el.clientWidth)); }, onMouseLeave: () => setFull(false) };
}
function NameCell({ task, openTask }) {
  const { ref, full, onMouseEnter, onMouseLeave } = useOverflowHover();
  return <span className="relative block min-w-0 flex-1" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
    <button type="button" ref={ref} data-opens-task onClick={() => openTask(task.id)} style={{ fontWeight: 500 }} className="block w-full cursor-pointer truncate text-left sm:text-sm text-base text-gray-900 dark:text-gray-300 hover:underline">{task.name}</button>
    {full && <span aria-hidden="true" className="pointer-events-none absolute -left-2 -top-2 z-10 box-border w-max min-w-[calc(100%+16px)] max-w-[420px] whitespace-normal break-words rounded-lg bg-white p-2 sm:text-sm text-base font-medium text-gray-900 shadow-lg ring-1 ring-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:ring-gray-700">{task.name}</span>}
  </span>;
}
function BarLabel({ name, bg, cursor }) {
  const { ref, full, onMouseEnter, onMouseLeave } = useOverflowHover();
  return <>
    <span ref={ref} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} className="block h-full overflow-hidden px-3 py-1.5 sm:text-sm text-base font-medium truncate" style={{ cursor }}>{name}</span>
    {full && <span aria-hidden="true" className={"pointer-events-none absolute left-0 top-0 z-[6] box-border w-max min-w-full max-w-[420px] whitespace-normal break-words rounded px-3 py-1.5 sm:text-sm text-base font-medium text-white shadow-lg " + bg}>{name}</span>}
  </>;
}

const DAY_WIDTH = 22;
const DAY = 86400000;
function parse(value) { if (!value) return null; const d = new Date(value.slice(0, 10) + "T00:00:00"); return Number.isNaN(d.getTime()) ? null : d; }
function iso(d) { return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); }
function add(d, n) { const result = new Date(d); result.setDate(result.getDate() + n); return result; }
function diff(a, b) { return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / DAY); }

function initials(name) {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join("");
}
const MAX_AVATARS = 3;
export default function GanttView({ groupPhases, onOpenPhase, edit, selection, tasks, canEdit, openTask, savePeriod, toggleChildren, savingCollapse, onAdd, groupLabels, statusOptions, statusFilter, onStatusFilterChange, statusDefaultHidesClosed, sort, onSort, nameQuery, onNameQueryChange, dependencies, projectId, compact, narrow, editFor }) {
  const pendingClass = useBulkPendingClass();
  const { t, i18n } = useTranslation();
  const ru = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru");
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const [nameWidth, nameDown] = useResizableWidth(compact ? "branzy.subtaskGanttNameWidth" : "branzy.ganttNameWidth", compact ? 200 : 256, compact ? 140 : 160, 720);
  const statusColors = useMemo(() => new Map((statusOptions || []).map(option => [String(option.id), option.color])), [statusOptions]);
  const [statusWidth, statusDown] = useResizableWidth(compact ? "branzy.subtaskGanttStatusWidth" : "branzy.ganttStatusWidth", compact ? 130 : 150, 100, 400);
  const [periodWidth, periodDown] = useResizableWidth(compact ? "branzy.subtaskGanttPeriodWidth" : "branzy.ganttPeriodWidth", compact ? 130 : 168, 100, 400);
  const [drag, setDrag] = useState(null);
  const [hoverDay, setHoverDay] = useState(null);
  const leftHeaderRef = useRef(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ start: "", end: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Группировка: сначала по первому ярлыку (группы с ярлыком сверху, без ярлыка — в конце),
  // внутри группы — по фактической дате начала; нет её — по дате создания. Явная сортировка колонок сохраняется внутри группы.
  const groups = useMemo(() => {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    // Группы заводятся и для ярлыков без задач (и «Без ярлыка»), чтобы в них можно было добавить задачу.
    // С этапами (обзор «Все этапы») группы — этапы со сводным баром.
    const map = new Map(groupPhases
      ? groupPhases.filter(phase => phase.status === "active").map(phase => ["p:" + phase.id, { key: "p:" + phase.id, phase, tasks: [] }])
      : (groupLabels || []).map(label => { const key = label ? "l:" + label.id : "none"; return [key, { key, label, tasks: [] }]; }));
    const { roots, children } = buildTaskTree(tasks);
    roots.forEach(task => {
      if (groupPhases) {
        const phase = task.phase ? groupPhases.find(item => item.id === task.phase.id) || null : null;
        const key = phase ? "p:" + phase.id : "none";
        if (!map.has(key)) map.set(key, { key, phase, tasks: [] });
        map.get(key).tasks.push(task);
        return;
      }
      const label = Array.isArray(task.labels) ? task.labels.find(item => item && item.name) : null;
      const key = label ? "l:" + (label.id != null ? label.id : label.name) : "none";
      if (!map.has(key)) map.set(key, { key, label: label || null, tasks: [] });
      map.get(key).tasks.push(task);
    });
    const startOf = task => { const d = parse(task.dateFrom) || parse(task.createdAt); return d ? d.getTime() : Infinity; };
    const list = Array.from(map.values());
    if (!sort) list.forEach(group => { group.tasks = group.tasks.map((task, index) => ({ task, index })).sort((a, b) => (startOf(a.task) - startOf(b.task)) || a.index - b.index).map(item => item.task); });
    // Подзадачи идут сразу под главной задачей со сдвигом (группа и порядок определяются главной).
    list.forEach(group => {
      const rows = group.tasks.flatMap(task => expandTaskTree(task, children));
      group.count = rows.length;
      let hiddenBelow = null;
      group.rows = rows.filter(row => {
        if (hiddenBelow != null && row.depth > hiddenBelow) return false;
        hiddenBelow = row.task.childrenCollapsed ? row.depth : null;
        row.hasChildren = (children.get(row.task.id) || []).length > 0;
        row.hiddenCount = row.task.childrenCollapsed ? expandTaskTree(row.task, children).length - 1 : 0;
        return true;
      });
    });
    if (groupPhases) {
      const order = new Map(groupPhases.map((phase, index) => ["p:" + phase.id, index]));
      return list.sort((a, b) => (order.has(a.key) ? order.get(a.key) : 1e9) - (order.has(b.key) ? order.get(b.key) : 1e9));
    }
    list.sort((a, b) => (a.label ? 0 : 1) - (b.label ? 0 : 1) || (a.label && b.label ? collator.compare(a.label.name, b.label.name) : 0));
    return list;
  }, [tasks, groupLabels, groupPhases, sort, locale]);

  // Блокирующие задачи (в том числе из других проектов) показываем строками под зависимой задачей.
  const blockersByTask = useMemo(() => {
    const map = new Map();
    (dependencies || []).forEach(item => {
      if (!item || !item.blocker) return;
      if (!map.has(item.blockedId)) map.set(item.blockedId, []);
      map.get(item.blockedId).push(item.blocker);
    });
    return map;
  }, [dependencies]);

  const timelineRef = useRef(null);
  const dragRef = useRef(null);
  const dragMoved = useRef(false);
  const range = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const blockers = (dependencies || []).map(item => item && item.blocker).filter(Boolean);
    const dates = tasks.concat(blockers).flatMap(task => [parse(task.createdAt), parse(task.dateFrom), parse(task.dateTo)]).filter(Boolean)
      .concat((groupPhases || []).filter(phase => phase.status === "active").flatMap(phase => [parse(phaseRange(phase).from), parse(phaseRange(phase).to)]).filter(Boolean));
    const first = dates.reduce((a, b) => a < b ? a : b, today);
    const last = dates.reduce((a, b) => a > b ? a : b, today);
    const start = new Date(first.getFullYear(), first.getMonth() - 1, 1);
    const end = new Date(last.getFullYear(), last.getMonth() + 2, 1);
    const months = [];
    for (let d = start; d < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
    return { start, end, months, today, width: diff(end, start) * DAY_WIDTH };
  }, [tasks, dependencies, groupPhases]);
  useEffect(() => {
    const container = timelineRef.current && timelineRef.current.parentElement;
    if (!container) return;
    const todayPosition = diff(range.today, range.start) * DAY_WIDTH;
    container.scrollLeft = Math.max(0, todayPosition - Math.max(0, container.clientWidth - leftWidth) / 2);
  }, []);
  useEffect(() => {
    function move(event) {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      const delta = Math.round((event.clientX - current.x) / DAY_WIDTH);
      const from = parse(current.task.dateFrom), to = parse(current.task.dateTo);
      let nextStart = from, nextEnd = to;
      if (current.mode === "move") { nextStart = add(from, delta); nextEnd = add(to, delta); }
      if (current.mode === "start") { nextStart = add(from, delta); if (to && nextStart > to) nextStart = to; }
      if (current.mode === "end") { nextEnd = add(to, delta); if (nextEnd < from) nextEnd = from; }
      current.nextStart = nextStart ? iso(nextStart) : null; current.nextEnd = nextEnd ? iso(nextEnd) : null;
      if (Math.abs(event.clientX - current.x) > 3) dragMoved.current = true;
      setDrag({ id: current.task.id, mode: current.mode, start: current.nextStart, end: current.nextEnd });
    }
    async function finish(event) {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      dragRef.current = null; setDrag(null);
      if (!dragMoved.current || !current.nextStart || (current.nextStart === current.task.dateFrom && current.nextEnd === current.task.dateTo)) return;
      try { await savePeriod(current.task, current.nextStart, current.nextEnd); setError(""); }
      catch (_) { setError(ru ? "Не удалось сохранить период. Данные обновлены — повторите попытку." : "Could not save the period. Data was refreshed; please retry."); }
    }
    function cancel() { dragRef.current = null; setDrag(null); }
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", finish); window.addEventListener("pointercancel", cancel);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", finish); window.removeEventListener("pointercancel", cancel); };
  }, [savePeriod, ru]);
  const periodText = (from, to) => {
    const f = d => d.toLocaleDateString(locale, { day: "numeric", month: "short" });
    const a = parse(from), b = parse(to);
    if (!a && !b) return "—";
    return (a ? f(a) : "…") + " – " + (b ? f(b) : "…");
  };
  const todayX = diff(range.today, range.start) * DAY_WIDTH + DAY_WIDTH / 2;
  const leftWidth = narrow ? nameWidth : nameWidth + statusWidth + periodWidth;
  const resizeLabel = ru ? "Изменить ширину колонки" : "Resize column";
  function trackPointer(event) {
    const left = leftHeaderRef.current;
    const root = timelineRef.current;
    if (!left || !root) return;
    const leftRect = left.getBoundingClientRect();
    const rootRect = root.getBoundingClientRect();
    const x = event.clientX - (rootRect.left + leftWidth);
    const day = Math.floor(x / DAY_WIDTH);
    if (event.clientX < leftRect.right || x < 0 || day >= diff(range.end, range.start)) { setHoverDay(null); return; }
    setHoverDay(prev => prev === day ? prev : day);
  }
  function startDrag(event, task, mode) {
    if (!canEdit || task.readOnly || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    dragMoved.current = false;
    dragRef.current = { task, mode, x: event.clientX, pointerId: event.pointerId };
  }
  function openPeriodEditor(task) {
    setEditing(task.id); setForm({ start: task.dateFrom || "", end: task.dateTo || "" }); setError("");
  }
  async function submit(event, task) {
    event.preventDefault(); if (saving) return;
    if (form.start && form.end && form.start > form.end) { setError(ru ? "Начало не может быть позже окончания." : "Start must not be after end."); return; }
    setSaving(true);
    try { await savePeriod(task, form.start || null, form.end || null); setEditing(null); setError(""); }
    catch (_) { setError(ru ? "Не удалось сохранить период. Данные обновлены — повторите попытку." : "Could not save the period. Data was refreshed; please retry."); }
    finally { setSaving(false); }
  }
  // Строка блокирующей задачи под зависимой и стрелка «блокирующая -> зависимая».
  const ROW_HEIGHT = 56;
  function renderBlockerRow(blocker, k, dependent, depth) {
    const from = parse(blocker.dateFrom), to = parse(blocker.dateTo), created = parse(blocker.createdAt);
    const valid = from && to && from <= to;
    const x = date => diff(date, range.start) * DAY_WIDTH + DAY_WIDTH / 2;
    const fromX = from ? x(from) : null, toX = to ? x(to) : null, createdX = created ? x(created) : null;
    const endX = valid ? toX : (toX != null ? toX : (fromX != null ? fromX : createdX));
    const startX = dependent.validRange || dependent.openRange ? dependent.fromX : (dependent.toX != null ? dependent.toX : dependent.createdX);
    const bar = barColor(blocker);
    // Блокирующая закончилась раньше, чем началась зависимая: связь слева (идёт к началу зависимой).
    // Закончилась позже начала зависимой: связь справа (заходит в конец зависимой, красная).
    const lateBlocker = endX != null && startX != null && endX > startX;
    const stroke = lateBlocker ? "#ef4444" : blocker.isFinished ? "#10b981" : "#6366f1";
    const markerId = "dep-arrow-" + dependent.id + "-" + blocker.id;
    let path = null;
    if (endX != null && startX != null) {
      const yB = k * ROW_HEIGHT;
      if (lateBlocker) {
        const targetX = dependent.validRange ? dependent.toX : startX;
        const outerX = Math.max(endX, targetX) + 12;
        path = "M" + endX + "," + yB + " H" + outerX + " V0 H" + (targetX + 1);
      } else {
        const midX = Math.max(endX + 10, Math.min(endX + 14, startX - 10));
        path = "M" + endX + "," + yB + " H" + midX + " V0 H" + Math.max(startX - 1, 0);
      }
    }
    const foreign = String(blocker.projectId) !== String(dependent.projectId);
    return <div key={dependent.id + ":b:" + blocker.id} data-dependency-row className="flex min-h-14 border-b border-gray-200 bg-gray-50/40 hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900/30 dark:hover:bg-gray-900">
      <div className="sticky left-0 z-10 flex shrink-0 cursor-pointer hover:z-20 border-r border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900" style={{ width: leftWidth }} onPointerDown={rippleRow} onClick={event => { if (isRowPress(event)) openTask(blocker.id); }}>
        <div className="flex min-w-0 items-center gap-2 px-4" style={{ width: nameWidth, paddingLeft: 16 + (depth + 1) * 20 }}>
          <span aria-hidden="true" title={ru ? "Блокирует задачу выше" : "Blocks the task above"} className="shrink-0 text-gray-400">↳</span>
          <NameCell task={blocker} openTask={openTask} />
          {!narrow && foreign && blocker.projectName && <span title={blocker.projectName} className="max-w-[110px] shrink-0 truncate rounded-full bg-gray-200 px-2 py-0.5 text-[10px] text-gray-600 dark:bg-gray-800 dark:text-gray-400">{blocker.projectName}</span>}
          <StageDoneIndicator done={blocker.columnSuccessStatus} />
        </div>
        {!narrow && <>
          <div className="flex min-w-0 items-center gap-2 border-l border-gray-200 px-4 dark:border-gray-800" style={{ width: statusWidth }}>
            <StatusBadge name={blocker.columnName} color={foreign ? undefined : statusColors.get(String(blocker.columnId))} />
          </div>
          <div className="flex items-center border-l border-gray-200 px-2 dark:border-gray-800" style={{ width: periodWidth }}>
            <span className="truncate px-2 text-xs text-gray-500">{periodText(blocker.dateFrom, blocker.dateTo)}</span>
          </div>
        </>}
      </div>
      <div className="relative isolate" style={{ width: range.width, backgroundImage: "linear-gradient(to right, rgba(128,128,128,0.1) 1px, transparent 1px)", backgroundSize: DAY_WIDTH + "px 100%" }}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-0 w-px bg-red-500/70" style={{ left: todayX }} />
        {valid && <button type="button" onClick={() => openTask(blocker.id)} title={iso(from) + " — " + iso(to)} className={"absolute top-3 h-8 overflow-hidden rounded opacity-75 ring-1 ring-dashed ring-white/70 " + bar.bg + " text-white transition-[filter] hover:brightness-125"} style={{ left: fromX, width: Math.max(8, toX - fromX) }}>
          <BarLabel name={blocker.name} bg={bar.bg} cursor="pointer" />
        </button>}
        {!valid && from && !to && <span className={"absolute top-[27px] h-0.5 " + bar.bg} style={{ left: fromX, width: 24 }} />}
        {!from && to && <button type="button" onClick={() => openTask(blocker.id)} title={(ru ? "Окончание: " : "End: ") + iso(to)} className={"absolute top-5 h-3 w-3 cursor-pointer rotate-45 rounded-sm " + bar.bg} style={{ left: toX - 6 }} />}
        {!from && !to && <span className="absolute left-3 top-5 text-xs text-gray-400">{ru ? "Без дат" : "No dates"}</span>}
        {path && <svg aria-hidden="true" className="pointer-events-none absolute left-0 z-[4] overflow-visible" width={range.width} height={k * ROW_HEIGHT + 1} style={{ top: ROW_HEIGHT / 2 - k * ROW_HEIGHT }}>
          <defs><marker id={markerId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={stroke} /></marker></defs>
          <path d={path} fill="none" stroke={stroke} strokeWidth="1.5" markerEnd={"url(#" + markerId + ")"} />
        </svg>}
      </div>
    </div>;
  }

  const addContext = group => !groupPhases ? { label: group.label } : group.phase ? { phaseId: group.phase.id } : {};
  // Сводный бар этапа с долей готовых задач; клик открывает этап.
  function renderPhaseBar(phase) {
    const dates = phaseRange(phase);
    const from = parse(dates.from || dates.to), to = parse(dates.to || dates.from);
    if (!from || !to) return null;
    const left = diff(from, range.start) * DAY_WIDTH + DAY_WIDTH / 2;
    const width = Math.max(8, diff(to, from) * DAY_WIDTH);
    const percent = phase.totalTasks ? Math.round((phase.doneTasks / phase.totalTasks) * 100) : 0;
    return <button type="button" onClick={() => onOpenPhase(phase.id)} title={phase.name + " · " + phase.doneTasks + "/" + phase.totalTasks} aria-label={phase.name} className="absolute top-2.5 h-4 cursor-pointer overflow-hidden rounded transition-[filter] hover:brightness-110" style={{ left, width }}>
      <span className="absolute inset-0 opacity-35" style={{ backgroundColor: phaseColor(phase) }} />
      <span className="absolute inset-y-0 left-0" style={{ width: percent + "%", backgroundColor: phaseColor(phase) }} />
    </button>;
  }

  // При перетаскивании бара трекер показывает тянущийся край (при переносе целиком — начало).
  const dragEdge = drag ? parse(drag.mode === "end" ? drag.end : drag.start) : null;
  const trackDay = dragEdge ? diff(dragEdge, range.start) : hoverDay;
  const hoverDate = trackDay != null ? add(range.start, trackDay) : null;
  return <div ref={timelineRef} className="relative min-w-max text-sm" onMouseMove={trackPointer} onMouseLeave={() => setHoverDay(null)}>
    {hoverDate && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-[5] bg-indigo-500/10 dark:bg-indigo-400/10" style={{ left: leftWidth + trackDay * DAY_WIDTH, width: DAY_WIDTH }} />}
    {error && <div role="alert" className="sticky left-0 z-30 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>}
    <div className="sticky top-0 z-20 flex border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900">
      <div ref={leftHeaderRef} className="sticky left-0 z-30 flex shrink-0 border-r border-gray-200 bg-gray-50 text-xs font-medium text-gray-500 dark:border-gray-800 dark:bg-gray-900" style={{ width: leftWidth }}>
        <div className="relative flex min-w-0 items-center justify-between px-4 py-2" style={{ width: nameWidth }}>
          {selection && <Checkbox variant="round" className="mr-2" ariaLabel={ru ? "Выбрать все" : "Select all"} checked={tasks.length > 0 && tasks.every(task => selection.selectedIds.has(String(task.id)))} onChange={checked => tasks.forEach(task => { if (checked !== selection.selectedIds.has(String(task.id))) selection.onToggleSelect(task.id, task.columnId); })} />}
          {compact ? <span className="uppercase">{ru ? "Задачи" : "Tasks"}</span> : <SortLabel label={ru ? "Задачи" : "Tasks"} sortKey="name" sort={sort} onSort={onSort} />}
          <span className="ml-auto flex items-center">{onNameQueryChange && <TextFilter value={nameQuery || ""} onChange={onNameQueryChange} ru={ru} />}</span>
          <ResizeHandle onPointerDown={nameDown} label={resizeLabel} />
        </div>
        {!narrow && <><div className="relative flex items-center justify-between border-l border-gray-200 px-4 py-2 dark:border-gray-800" style={{ width: statusWidth }}>
          {compact ? <span className="uppercase">{ru ? "Статус" : "Status"}</span> : <SortLabel label={ru ? "Статус" : "Status"} sortKey="status" sort={sort} onSort={onSort} />}
          {!compact && statusOptions && statusOptions.length > 0 && <StatusFilter options={statusOptions} selected={statusFilter} onChange={onStatusFilterChange} defaultHidesClosed={statusDefaultHidesClosed} ru={ru} />}
          <ResizeHandle onPointerDown={statusDown} label={resizeLabel} />
        </div>
        <div className="relative flex items-center border-l border-gray-200 px-4 py-2 dark:border-gray-800" style={{ width: periodWidth }}>{compact ? <span className="uppercase">{ru ? "Период" : "Period"}</span> : <SortLabel label={ru ? "Период" : "Period"} sortKey="period" sort={sort} onSort={onSort} />}<ResizeHandle onPointerDown={periodDown} label={resizeLabel} /></div></>}
      </div>
      <div className="relative flex h-11" style={{ width: range.width }}>{range.months.map(month => { const next = new Date(month.getFullYear(), month.getMonth() + 1, 1); return <div key={iso(month)} className="border-r border-gray-200 px-2 py-3 text-xs font-medium text-gray-500 dark:border-gray-800" style={{ width: diff(next, month) * DAY_WIDTH }}>{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</div>; })}{hoverDate && <><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 bg-indigo-500/15" style={{ left: trackDay * DAY_WIDTH, width: DAY_WIDTH }} /><span aria-hidden="true" className="pointer-events-none absolute bottom-0.5 z-[2] -translate-x-1/2 whitespace-nowrap rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium normal-case leading-none tracking-normal text-white shadow" style={{ left: trackDay * DAY_WIDTH + DAY_WIDTH / 2 }}>{hoverDate.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}</span></>}<span aria-hidden="true" title={ru ? "Сегодня" : "Today"} className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-red-500" style={{ left: todayX }}><span className="absolute -left-[3px] bottom-0 h-[7px] w-[7px] rounded-full bg-red-500" /></span></div>
    </div>
    {groups.flatMap(group => compact ? group.rows : [<div key={"g:" + group.key} className="flex h-9 border-b border-gray-200 bg-gray-50/70 dark:border-gray-800 dark:bg-gray-900/60">
      <div className="sticky left-0 z-10 flex shrink-0 border-r border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200" style={{ width: leftWidth }}>
        <div className="flex min-w-0 shrink-0 items-center gap-2 px-4" style={{ width: nameWidth }}>
          {groupPhases
            ? <><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.phase ? phaseColor(group.phase) : "#9ca3af" }} />
              <button type="button" onClick={() => onOpenPhase(group.phase ? group.phase.id : "none")} className="min-w-0 cursor-pointer truncate hover:underline">{group.phase ? group.phase.name : t("phases.none", "No phase")}</button></>
            : <><span className={"h-2.5 w-2.5 shrink-0 rounded-full " + (group.label ? barColor({ labels: [group.label] }).bg : "bg-gray-300 dark:bg-gray-600")} />
              <span className="truncate">{group.label ? group.label.name : (ru ? "Без ярлыка" : "No label")}</span></>}
          <span className="font-normal text-gray-400">{group.count}</span>
          {onAdd && <button type="button" onClick={() => onAdd(addContext(group))} title={ru ? "Добавить задачу" : "Add task"} aria-label={ru ? "Добавить задачу" : "Add task"} className="ml-auto shrink-0 cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"><PlusIcon className="h-4 w-4" aria-hidden="true" /></button>}
        </div>
      </div>
      <div className="relative" style={{ width: range.width }}>{group.phase && renderPhaseBar(group.phase)}</div>
    </div>].concat(group.rows.length || !onAdd ? group.rows : [<div key={"new:" + group.key} className="flex min-h-14 border-b border-gray-200 dark:border-gray-800">
      <div className="sticky left-0 z-10 flex shrink-0 border-r border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950" style={{ width: leftWidth }}>
        <button type="button" onClick={() => onAdd(addContext(group))} className="flex w-full cursor-pointer items-center gap-2 px-4 text-left text-base text-gray-400 transition-colors hover:bg-gray-50 hover:text-gray-700 sm:text-sm dark:hover:bg-gray-900 dark:hover:text-gray-200"><PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{ru ? "Новая задача" : "New task"}</button>
      </div>
      <div style={{ width: range.width }} />
    </div>])).map(item => {
      if (React.isValidElement(item)) return item;
      const task = item.task, depth = item.depth;
      const rowEdit = editFor ? editFor(task) : edit;
      const rowCanEdit = canEdit && !task.readOnly;
      const selected = drag && drag.id === task.id ? drag : null;
      const from = parse(selected ? selected.start : task.dateFrom), to = parse(selected ? selected.end : task.dateTo);
      const created = parse(task.createdAt);
      const bar = barColor(task);
      const people = (task.subscribers || []).filter(person => person.active);
      const hasPreview = Number(task.messsageNtfc) > 0 && task.lastMessage;
      const author = hasPreview ? findMessageAuthor(people, task.lastMessage) : null;
      const otherPeople = author ? people.filter(person => person !== author) : people;
      const validRange = from && to && from <= to;
      const openRange = from && !to;
      const x = date => diff(date, range.start) * DAY_WIDTH + DAY_WIDTH / 2;
      const createdX = created ? x(created) : null;
      const fromX = from ? x(from) : null;
      const toX = to ? x(to) : null;
      // Без единой даты пометка стоит у линии «сегодня»: начало диапазона прокручено за экран.
      const noDatesX = compact ? todayX + 8 : 12;
      const connectorLeft = created && from ? Math.min(createdX, fromX) : 0;
      const connectorWidth = created && from ? Math.abs(fromX - createdX) : 0;
      // Участники — в конце бара; у задач без полного периода — рядом с тем, что есть (срок, начало, дата создания).
      const peopleX = validRange ? Math.max(toX, fromX + 8) + 4 : (toX != null ? toX + 12 : fromX != null ? fromX + 12 : createdX != null ? createdX + 12 : noDatesX + (compact ? 68 : 0));
      return <React.Fragment key={task.id}>
        <div className={"flex min-h-14 border-b border-gray-200 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900" + pendingClass(task.id)}>
          <div data-owl-task={task.id} className="sticky left-0 z-10 flex shrink-0 cursor-pointer hover:z-20 border-r border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950" style={{ width: leftWidth }} onPointerDown={rippleRow} onClick={event => { if (isRowPress(event)) openTask(task.id); }}>
            <div className="flex min-w-0 items-center gap-2 px-4" style={{ width: nameWidth, paddingLeft: 16 + depth * 20 }}>
              {depth > 0 && <span aria-hidden="true" className="shrink-0 text-gray-400">↳</span>}
              {selection && <Checkbox variant="round" ariaLabel={task.name} checked={selection.selectedIds.has(String(task.id))} onChange={() => selection.onToggleSelect(task.id, task.columnId)} />}
              <NameCell task={task} openTask={openTask} />
              <NewTaskMark isNew={task.isNew} />
              <StageDoneIndicator done={task.columnSuccessStatus} />
              {item.hiddenCount > 0 && <span className="shrink-0 text-sm text-slate-400">({item.hiddenCount})</span>}
              {item.hasChildren && <button type="button" onClick={() => toggleChildren(task)} disabled={savingCollapse.has(task.id)} aria-expanded={!task.childrenCollapsed} aria-label={(task.childrenCollapsed ? (ru ? "Развернуть подзадачи: " : "Expand subtasks: ") : (ru ? "Свернуть подзадачи: " : "Collapse subtasks: ")) + task.name} className="shrink-0 cursor-pointer rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200">
                {task.childrenCollapsed ? <ChevronRightIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}
              </button>}
            </div>
            {!narrow && <>
            <div className="flex min-w-0 items-center gap-2 border-l border-gray-200 px-4 dark:border-gray-800" style={{ width: statusWidth }}>
              {rowEdit && rowEdit.columns.length ? <StatusPickerCell task={task} columns={rowEdit.columns} onChange={rowEdit.setStatus} className="flex min-h-[28px] w-full min-w-0 cursor-pointer items-center rounded px-1.5 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800"><StatusBadge name={task.columnName} color={statusColors.get(String(task.columnId))} /></StatusPickerCell> : <StatusBadge name={task.columnName} color={statusColors.get(String(task.columnId))} />}
            </div>
            <div className="flex items-center border-l border-gray-200 px-2 dark:border-gray-800" style={{ width: periodWidth }}>
              {rowCanEdit ? <button type="button" aria-label={(ru ? "Изменить период: " : "Edit period: ") + task.name} onClick={() => openPeriodEditor(task)} className="w-full cursor-pointer truncate rounded px-2 py-1 text-left text-xs text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">{periodText(task.dateFrom, task.dateTo)}</button> : <span className="truncate px-2 text-xs text-gray-500">{periodText(task.dateFrom, task.dateTo)}</span>}
            </div>
            </>}
          </div>
          <div className="relative isolate" style={{ width: range.width, backgroundImage: `linear-gradient(to right, rgba(128,128,128,0.1) 1px, transparent 1px)`, backgroundSize: `${DAY_WIDTH}px 100%` }}><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-0 w-px bg-red-500/70" style={{ left: todayX }} />
            {created && <button type="button" title={(ru ? "Дата создания: " : "Created: ") + iso(created)} aria-label={task.name + ": " + (ru ? "Дата создания: " : "Created: ") + iso(created)} onClick={() => (!validRange && rowCanEdit ? openPeriodEditor(task) : openTask(task.id))} className="absolute top-[23px] z-[3] h-2.5 w-2.5 cursor-pointer rounded-full bg-gray-500 ring-2 ring-white transition hover:brightness-150 dark:ring-gray-950" style={{left: createdX - 5}} />}
            {created && from && connectorWidth > 0 && <span aria-hidden="true" className="absolute top-7 h-px bg-gray-400" style={{left: connectorLeft, width: connectorWidth}} />}
            {validRange && <div className={"absolute top-3 h-8 select-none rounded " + bar.bg + " text-white"+" transition-[filter] hover:brightness-125"} style={{ left: fromX, width: Math.max(8, toX - fromX), touchAction: "none" }} onPointerDown={event => startDrag(event, task, "move")} title={`${iso(from)} — ${iso(to)}`}>
              <BarLabel name={task.name} bg={bar.bg} cursor={rowCanEdit ? "grab" : "default"} />
              {rowCanEdit && <><span role="presentation" onPointerDown={event => startDrag(event, task, "start")} className="absolute inset-y-0 left-0 z-10 w-2 cursor-ew-resize rounded-l bg-black/25" /><span role="presentation" onPointerDown={event => startDrag(event, task, "end")} className="absolute inset-y-0 right-0 z-10 w-2 cursor-ew-resize rounded-r bg-black/25" /></>}
            </div>}
            <div className="absolute top-2 z-[4] flex h-10 items-center" style={{ left: peopleX }}>
              {rowEdit ? <PeoplePickerCell task={task} members={rowEdit.members} ensureMembers={rowEdit.ensureMembers} onToggle={rowEdit.toggleMember} title={ru ? "Изменить участников" : "Edit people"} className="flex h-8 shrink-0 cursor-pointer items-center rounded-full pl-1 pr-1 hover:bg-gray-100 dark:hover:bg-gray-800">
                {(hasPreview ? otherPeople : people).length ? <AvatarStack people={hasPreview ? otherPeople : people} max={MAX_AVATARS} /> : task.assignment ? null : <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-gray-400 text-sm leading-none text-gray-400">+</span>}
              </PeoplePickerCell> : (hasPreview ? otherPeople : people).length > 0 && (task.readOnly ? <span className="flex h-8 shrink-0 items-center pl-1"><AvatarStack people={hasPreview ? otherPeople : people} max={MAX_AVATARS} clickable /></span> : <button type="button" onClick={() => openTask(task.id)} title={people.map(person => person.username).join(", ")} aria-label={people.map(person => person.username).join(", ")} className="flex h-8 shrink-0 cursor-pointer items-center pl-1"><AvatarStack people={hasPreview ? otherPeople : people} max={MAX_AVATARS} /></button>)}
              {task.assignment && <PlannedAvatar assignment={task.assignment} clickable={Boolean(task.readOnly)} arrow={people.length > 0} />}
              <UnreadMessagePreview task={task} openTask={openTask} overlap={Boolean(hasPreview && otherPeople.length)} />
            </div>
            {openRange && <div className={"absolute top-[27px] h-0.5 " + bar.bg} style={{left: fromX, width: Math.max(0, range.width - fromX)}} title={(ru ? "Открытый процесс с " : "Open process since ") + iso(from)}>
              <span className={"absolute right-0 top-[-3px] h-2 w-2 rotate-45 border-r border-t border-current " + bar.fg} />
            </div>}
            {openRange && <span role="presentation" title={(ru ? "Начало: " : "Start: ") + iso(from)} onPointerDown={event => startDrag(event, task, "start")} className={"absolute top-[19px] z-[4] h-[18px] w-1 rounded " + bar.bg + " transition hover:brightness-125 " + (rowCanEdit ? "cursor-ew-resize" : "")} style={{left: fromX - 2, touchAction: "none"}} />}
            {!from && to && <button type="button" title={(ru ? "Окончание: " : "End: ") + iso(to)} aria-label={task.name + ": " + (ru ? "Окончание: " : "End: ") + iso(to)} onClick={() => (rowCanEdit ? openPeriodEditor(task) : openTask(task.id))} className={"absolute top-5 h-3 w-3 cursor-pointer rotate-45 rounded-sm " + bar.bg + " transition hover:brightness-125"} style={{left: toX - 6}} />}
            {from && to && !validRange && <span title={ru ? "Начало позже окончания" : "Start is after end"} className="absolute top-4 text-xs text-red-600" style={{left: fromX}}>{ru ? "Проверьте даты" : "Check dates"}</span>}
            {!created && !from && !to && (rowCanEdit
              ? <button type="button" onClick={() => openPeriodEditor(task)} style={{ left: noDatesX }} className="absolute top-5 cursor-pointer text-xs text-gray-400 hover:text-gray-700 hover:underline dark:hover:text-gray-200">{ru ? "Без дат" : "No dates"}</button>
              : <span style={{ left: noDatesX }} className="absolute top-5 text-xs text-gray-400">{ru ? "Без дат" : "No dates"}</span>)}
          </div>
        </div>
        {(blockersByTask.get(task.id) || []).map((blocker, index) => renderBlockerRow(blocker, index + 1,
          { id: task.id, projectId, validRange, openRange, fromX, toX, createdX }, depth))}
      </React.Fragment>;
    })}
    {editing != null && (() => { const task = tasks.find(item => item.id === editing); if (!task) return null; return <ModalView
      onClose={() => setEditing(null)}
      title={(ru ? "Период: " : "Period: ") + task.name}
      variant="auto"
      maxWidthClass="max-w-3xl"
      footer={<div className="flex items-center gap-3">
        {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
        <button type="button" disabled={saving} onClick={event => submit(event, task)} className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors duration-200 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600">{ru ? "Сохранить" : "Save"}</button>
      </div>}
    >
      <div className="grid max-h-[70vh] grid-cols-1 gap-6 overflow-y-auto py-5 md:grid-cols-2">
        {[["start", ru ? "Начало" : "Start"], ["end", ru ? "Окончание" : "End"]].map(([key, label]) => <div key={key}>
          <div className="mb-2 text-sm font-medium text-gray-700 dark:text-slate-200">{label}: {form[key] ? parse(form[key]).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : "—"}</div>
          <DatePickerTW
            className="w-full"
            value={form[key] ? parse(form[key]) : null}
            initialMonth={form[key] ? parse(form[key]) : (form[key === "start" ? "end" : "start"] ? parse(form[key === "start" ? "end" : "start"]) : undefined)}
            onChange={date => { setForm(prev => ({ ...prev, [key]: iso(date) })); setError(""); }}
            onClear={() => setForm(prev => ({ ...prev, [key]: "" }))}
            clearLabel={ru ? "Без даты" : "No date"}
            rangeStart={form.start ? parse(form.start) : null}
            rangeEnd={form.end ? parse(form.end) : null}
            minDate={key === "end" && form.start ? parse(form.start) : null}
            locale={ru ? ruLocale : enUS}
            weekStartsOn={1}
          />
        </div>)}
      </div>
    </ModalView>; })()}
  </div>;
}

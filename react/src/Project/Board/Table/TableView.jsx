import React, { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon, ChevronRightIcon, PlusIcon } from "@heroicons/react/24/outline";
import { PeopleFilter, ResizeHandle, SortLabel, StatusFilter, TextFilter, buildTaskTree, expandTaskTree, useResizableWidth } from "../shared/trackShared.jsx";
import { pillPalette } from "../../Task/Label/pillPalette";
import Checkbox from "../../../Components/Checkbox";
import { AvatarStack, LabelPickerCell, PeoplePickerCell, PriorityPickerCell, StatusPickerCell } from "../shared/inlineEdit.jsx";
import { normalizeTaskPriority } from "../../../utils/taskPriority";
import "./TableView.css";
import { rippleRow } from "../../../Components/ripple";
import ColumnNameEditor from "../shared/ColumnNameEditor";
import { phaseColor } from "../../Phases/phaseUtils";
import StageDoneIndicator from "../shared/StageDoneIndicator";
import { useBulkPendingClass } from "../shared/bulkPending";
import StatusBadge, { StatusDot } from "../shared/StatusBadge";
import UnreadMessagePreview from "../shared/UnreadMessagePreview";
import NewTaskMark from "../shared/NewTaskMark";
import { findMessageAuthor } from "../shared/messageAuthor";

// Цвета плашек — те же акценты, что у подсветки карточки по приоритету.
const PRIORITY_PILL = {
  1: "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10",
  2: "bg-[#FFF3C7] text-[#8A5F00] ring-[#F6AB00]/30 dark:bg-[#3C341C] dark:text-[#FFD45A] dark:ring-[#FFD45A]/25",
  3: "bg-[#FFE0CB] text-[#B23C00] ring-[#FA590B]/30 dark:bg-[#40291F] dark:text-[#FF944E] dark:ring-[#FF944E]/25",
  4: "bg-[#FFE0DB] text-[#B3122A] ring-[#ED2C44]/30 dark:bg-[#40232B] dark:text-[#FF718A] dark:ring-[#FF718A]/25",
};
const PRIORITY_LABELS = {
  ru: { 1: "Стандартный", 2: "Средний", 3: "Высокий", 4: "Критический" },
  en: { 1: "Standard", 2: "Medium", 3: "High", 4: "Critical" },
};

function initials(name) {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join("");
}

// Название задачи: если не влезает в колонку, при наведении полный текст показывается поверх соседних полей.
function TitleCell({ name }) {
  const ref = useRef(null);
  const [full, setFull] = useState(false);
  return <span className="track-table-title-wrap" onMouseEnter={() => { const el = ref.current; setFull(Boolean(el && el.scrollWidth > el.clientWidth)); }} onMouseLeave={() => setFull(false)}>
    <button type="button" ref={ref} data-opens-task className="track-table-title">{name}</button>
    {full && <span className="track-table-title-full" aria-hidden="true">{name}</span>}
  </span>;
}

const MIN_COL = 80;
const MAX_COL = 800;

export default function TableView({ groupPhases, onOpenPhase, edit, selection, tasks, dateText, openTask, toggleChildren, savingCollapse, onAdd, footer, groupStatuses, columnEditor, statusOptions, statusFilter, onStatusFilterChange, statusDefaultHidesClosed, sort, onSort, nameQuery, onNameQueryChange, peopleOptions, peopleFilter, onPeopleFilterChange }) {
  const pendingClass = useBulkPendingClass();
  const { t, i18n } = useTranslation();
  const isRu = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru");
  const [nameW, nameDown] = useResizableWidth("branzy.tableColWidth.name", 320, MIN_COL, MAX_COL);
  const [peopleW, peopleDown] = useResizableWidth("branzy.tableColWidth.people", 120, MIN_COL, MAX_COL);
  const [statusW, statusDown] = useResizableWidth("branzy.tableColWidth.status", 170, MIN_COL, MAX_COL);
  const [dateW, dateDown] = useResizableWidth("branzy.tableColWidth.date", 160, MIN_COL, MAX_COL);
  const [priorityW, priorityDown] = useResizableWidth("branzy.tableColWidth.priority", 140, MIN_COL, MAX_COL);
  const [labelsW, labelsDown] = useResizableWidth("branzy.tableColWidth.labels", 280, MIN_COL, MAX_COL);
  const resizeLabel = isRu ? "Изменить ширину колонки" : "Resize column";
  const columns = [
    { key: "name", sortKey: "name", label: isRu ? "Задачи" : "Tasks", width: nameW, down: nameDown },
    { key: "status", sortKey: "status", label: t("tracks.status", "Status"), width: statusW, down: statusDown },
    { key: "people", sortKey: "people", label: t("tracks.people", "People"), width: peopleW, down: peopleDown },
    { key: "date", sortKey: "due", label: t("tracks.due", "Due date"), width: dateW, down: dateDown },
    { key: "priority", sortKey: "priority", label: isRu ? "Приоритет" : "Priority", width: priorityW, down: priorityDown },
    { key: "labels", sortKey: "labels", label: isRu ? "Метки" : "Labels", width: labelsW, down: labelsDown },
  ];
  // Группировка по статусам: порядок групп — как порядок колонок проекта, внутри группы сохраняется сортировка.
  const groups = useMemo(() => {
    // Группы заводятся и для статусов без задач, чтобы в них можно было добавить задачу.
    // С этапами (обзор «Все этапы») группой служит этап, а статус остаётся колонкой.
    const map = new Map(groupPhases
      ? groupPhases.filter(phase => phase.status === "active").map(phase => ["p:" + phase.id, { key: "p:" + phase.id, phase, name: phase.name, add: { phaseId: phase.id }, tasks: [] }])
      : (groupStatuses || []).map(option => [String(option.id), { key: String(option.id), name: option.name, add: { columnId: option.id }, tasks: [] }]));
    // В группы по статусам раскладываются только корневые задачи; подзадачи идут под своей главной задачей со сдвигом.
    const { roots, children } = buildTaskTree(tasks);
    // Подзадачи внутри главной — по порядку статусов (от меньшего к большему), если нет своей сортировки; Array.sort стабилен.
    if (!sort) {
      const statusOrder = new Map((statusOptions || []).map((option, index) => [String(option.id), index]));
      const rank = task => (statusOrder.has(String(task.columnId)) ? statusOrder.get(String(task.columnId)) : 1e9);
      children.forEach(list => list.sort((a, b) => rank(a) - rank(b)));
    }
    let ordered = roots;
    if (groupPhases && !sort) {
      const statusOrder = new Map((statusOptions || []).map((option, index) => [String(option.id), index]));
      const rank = task => (statusOrder.has(String(task.columnId)) ? statusOrder.get(String(task.columnId)) : 1e9);
      ordered = roots.slice().sort((a, b) => rank(a) - rank(b));
    }
    ordered.forEach(task => {
      const phase = groupPhases && task.phase ? groupPhases.find(item => item.id === task.phase.id) || task.phase : null;
      const key = !groupPhases ? String(task.columnId) : phase ? "p:" + phase.id : "p:none";
      if (!map.has(key)) map.set(key, !groupPhases
        ? { key, name: task.columnName || "—", add: { columnId: task.columnId }, tasks: [] }
        : { key, phase, name: phase ? phase.name : t("phases.none", "No phase"), add: phase ? { phaseId: phase.id } : {}, tasks: [] });
      expandTaskTree(task, children).forEach(entry => map.get(key).tasks.push(entry));
    });
    map.forEach(group => {
      group.count = group.tasks.length;
      let hiddenBelow = null;
      group.tasks = group.tasks.filter(row => {
        if (hiddenBelow != null && row.depth > hiddenBelow) return false;
        hiddenBelow = row.task.childrenCollapsed ? row.depth : null;
        row.hasChildren = (children.get(row.task.id) || []).length > 0;
        row.hiddenCount = row.task.childrenCollapsed ? expandTaskTree(row.task, children).length - 1 : 0;
        return true;
      });
    });
    const order = new Map(groupPhases
      ? groupPhases.map((phase, index) => ["p:" + phase.id, index])
      : (statusOptions || []).map((option, index) => [String(option.id), index]));
    return Array.from(map.values()).sort((a, b) => (order.has(a.key) ? order.get(a.key) : 1e9) - (order.has(b.key) ? order.get(b.key) : 1e9));
  }, [tasks, groupStatuses, groupPhases, statusOptions, sort, t]);

  const statusColors = useMemo(() => new Map((statusOptions || []).map(option => [String(option.id), option.color])), [statusOptions]);
  const priorityOptions = [4, 3, 2, 1].map(value => ({ value, label: PRIORITY_LABELS[isRu ? "ru" : "en"][value], pill: PRIORITY_PILL[value] }));
  // Название статуса в заголовке группы: с правами на правку клик открывает редактор.
  const statusName = group => {
    const option = columnEditor && (statusOptions || []).find(item => String(item.id) === group.key);
    if (!option) return <span className="truncate">{group.name}</span>;
    return <ColumnNameEditor key={option.id} projectId={columnEditor.projectId} columnId={option.id} name={option.name} color={option.color} type={option.type} hasTasks={columnEditor.hasTasks(option.id)} onRenamed={columnEditor.onRenamed} onColorChanged={columnEditor.onColorChanged} onDeleted={columnEditor.onDeleted} className="min-w-0 cursor-pointer truncate text-left hover:underline" inputClassName="py-0.5 font-semibold">{option.name}</ColumnNameEditor>;
  };
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  return <div className="track-table-wrap" style={{ width: totalWidth, minWidth: "100%" }}>
    <table className="track-table" style={{ width: totalWidth }}>
      <colgroup>{columns.map(column => <col key={column.key} style={{ width: column.width }} />)}</colgroup>
      <thead><tr>{columns.map(column => <th key={column.key} scope="col" className="relative">
        <div className="flex items-center justify-between">
          {column.key === "name" && selection && <Checkbox variant="round" className="mr-2" ariaLabel={isRu ? "Выбрать все" : "Select all"} checked={tasks.length > 0 && tasks.every(task => selection.selectedIds.has(String(task.id)))} onChange={checked => tasks.forEach(task => { if (checked !== selection.selectedIds.has(String(task.id))) selection.onToggleSelect(task.id, task.columnId); })} />}
          <SortLabel label={column.label} sortKey={column.sortKey} sort={sort} onSort={onSort} />
          {column.key === "name" && onNameQueryChange && <span className="ml-auto"><TextFilter value={nameQuery || ""} onChange={onNameQueryChange} ru={isRu} /></span>}
          {column.key === "people" && peopleOptions && peopleOptions.length > 0 && <PeopleFilter options={peopleOptions} selected={peopleFilter} onChange={onPeopleFilterChange} ru={isRu} />}
          {column.key === "status" && statusOptions && statusOptions.length > 0 && <StatusFilter options={statusOptions} selected={statusFilter} onChange={onStatusFilterChange} defaultHidesClosed={statusDefaultHidesClosed} ru={isRu} />}
        </div>
        <ResizeHandle onPointerDown={column.down} label={resizeLabel} />
      </th>)}</tr></thead>
      <tbody>{groups.flatMap(group => [<tr key={"g:" + group.key} className="track-table-group"><td><span className="track-table-group-inner">{groupPhases ? <span className="track-table-group-dot h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.phase ? phaseColor(group.phase) : "#9ca3af" }} /> : <StatusDot className="track-table-group-dot" color={statusColors.get(group.key)} />}{groupPhases ? <button type="button" onClick={() => onOpenPhase(group.phase ? group.phase.id : "none")} className="min-w-0 cursor-pointer truncate hover:underline">{group.name}</button> : statusName(group)}<span className="track-table-group-count">{group.count}</span>{onAdd && <button type="button" onClick={event => { event.stopPropagation(); onAdd(group.add); }} title={isRu ? "Добавить задачу" : "Add task"} aria-label={isRu ? "Добавить задачу" : "Add task"} className="ml-auto shrink-0 cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"><PlusIcon className="h-4 w-4" aria-hidden="true" /></button>}</span></td><td colSpan={columns.length - 1} /></tr>].concat(group.tasks.length || !onAdd ? group.tasks : [<tr key={"new:" + group.key} onClick={() => onAdd(group.add)}><td><button type="button" className="track-table-new"><PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{isRu ? "Новая задача" : "New task"}</button></td>{columns.slice(1).map(column => <td key={column.key} />)}</tr>])).map(item => {
        if (React.isValidElement(item)) return item;
        const task = item.task, depth = item.depth;
        const people = (task.subscribers || []).filter(person => person.active);
        const hasPreview = Number(task.messsageNtfc) > 0 && task.lastMessage;
        const author = hasPreview ? findMessageAuthor(people, task.lastMessage) : null;
        const otherPeople = author ? people.filter(person => person !== author) : people;
        const priority = normalizeTaskPriority(task.priority);
        const labels = Array.isArray(task.labels) ? task.labels : [];
        const priorityPill = <span className={"inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 whitespace-nowrap " + PRIORITY_PILL[priority]}>{PRIORITY_LABELS[isRu ? "ru" : "en"][priority]}</span>;
        const labelsView = <div className="track-table-tags">{labels.length ? labels.map(label => <span key={label.id} title={label.name} className={"inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 whitespace-nowrap " + pillPalette(label.color)}>{label.name}</span>) : <span className="track-table-empty">—</span>}</div>;
        const toggle = () => selection.onToggleTree(task.id, task.columnId);
        return <tr key={task.id} data-owl-task={task.id} className={pendingClass(task.id).trim() || undefined} onClick={() => openTask(task.id)} onPointerDown={event => rippleRow(event, event.currentTarget.closest(".track-table-wrap"))}>
          <td><div className="flex min-w-0 items-center gap-2" style={depth ? { paddingLeft: depth * 24 } : undefined}>{depth > 0 && <span aria-hidden="true" className="shrink-0 text-slate-400">↳</span>}{selection && <Checkbox variant="round" ariaLabel={task.name} checked={selection.selectedIds.has(String(task.id))} onChange={toggle} />}<TitleCell name={task.name} /><NewTaskMark isNew={task.isNew} /><StageDoneIndicator done={task.columnSuccessStatus} />{item.hiddenCount > 0 && <span className="shrink-0 text-sm text-slate-400">({item.hiddenCount})</span>}{item.hasChildren && <button type="button" onClick={event => { event.stopPropagation(); toggleChildren(task); }} disabled={savingCollapse.has(task.id)} aria-expanded={!task.childrenCollapsed} aria-label={(task.childrenCollapsed ? (isRu ? "Развернуть подзадачи: " : "Expand subtasks: ") : (isRu ? "Свернуть подзадачи: " : "Collapse subtasks: ")) + task.name} className="shrink-0 cursor-pointer rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200">{task.childrenCollapsed ? <ChevronRightIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}</button>}</div></td>
          <td>{edit && edit.columns.length ? <StatusPickerCell task={task} columns={edit.columns} onChange={edit.setStatus}><StatusBadge name={task.columnName} color={statusColors.get(String(task.columnId))} /></StatusPickerCell> : <StatusBadge name={task.columnName} color={statusColors.get(String(task.columnId))} />}</td>
          <td>{hasPreview ? <div className="flex min-w-0 items-center">
            {edit ? <PeoplePickerCell task={task} members={edit.members} ensureMembers={edit.ensureMembers} onToggle={edit.toggleMember} title={isRu ? "Изменить участников" : "Edit people"} className="shrink-0 cursor-pointer rounded-full hover:bg-gray-100 dark:hover:bg-gray-800">{otherPeople.length ? <AvatarStack people={otherPeople} ring="ring-white dark:ring-gray-950" /> : <span className="inline-flex h-5 w-5 items-center justify-center rounded-full text-gray-400">+</span>}</PeoplePickerCell> : otherPeople.length > 0 && <AvatarStack people={otherPeople} ring="ring-white dark:ring-gray-950" />}
            <UnreadMessagePreview task={task} openTask={openTask} overlap={otherPeople.length > 0} />
          </div> : <div className="flex min-w-0 items-center gap-1">{edit ? <PeoplePickerCell task={task} members={edit.members} ensureMembers={edit.ensureMembers} onToggle={edit.toggleMember} title={isRu ? "Изменить участников" : "Edit people"}>{people.length ? <AvatarStack people={people} ring="ring-white dark:ring-gray-950" /> : <span className="track-table-empty">—</span>}</PeoplePickerCell> : <div className="track-table-avatars">{people.length ? people.slice(0, 3).map(person => <span key={person.userId} className="track-table-avatar" title={person.username} aria-label={person.username}>{person.userPic ? <img src={person.userPic} alt="" /> : initials(person.username)}</span>) : <span className="track-table-empty">—</span>}{people.length > 3 && <span className="track-table-more">+{people.length - 3}</span>}</div>}<UnreadMessagePreview task={task} openTask={openTask} /></div>}</td>
          <td className="track-table-date-cell">{edit && edit.canDate ? <input type="date" value={task.dateTo ? String(task.dateTo).slice(0, 10) : ""} onClick={event => event.stopPropagation()} onChange={event => edit.setDueDate(task, event.target.value)} aria-label={isRu ? "Срок" : "Due date"} className="w-full cursor-pointer rounded bg-transparent px-1 py-1 text-sm outline-none hover:bg-gray-100 focus:ring-1 focus:ring-indigo-500 dark:hover:bg-gray-800" /> : dateText(task.dateTo)}</td>
          <td>{edit && edit.setPriority ? <PriorityPickerCell task={task} options={priorityOptions} current={priority} onChange={edit.setPriority}>{priorityPill}</PriorityPickerCell> : priorityPill}</td>
          <td>{edit && edit.toggleLabel ? <LabelPickerCell task={task} labelsList={edit.labelsList} ensureLabels={edit.ensureLabels} onToggle={edit.toggleLabel} title={isRu ? "Изменить метки" : "Edit labels"} emptyText={isRu ? "В проекте пока нет меток" : "The project has no labels yet"}>{labelsView}</LabelPickerCell> : labelsView}</td>
        </tr>;
      })}</tbody>
    </table>
    {/* Подвал внутри обёртки: она растянута на всю высоту, и всё после неё уезжает за экран. */}
    {footer}
  </div>;
}

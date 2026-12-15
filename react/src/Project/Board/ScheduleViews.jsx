import { isClosedColumnType, readIdsParam, writeIdsParam } from "./shared/filterParams.js";
import usePageTiming from "../../performance/usePageTiming";
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";
import useSocket from "../../socket/useSocket";
import BasicContext from "../../Context/BasicContext";
import { useProject } from "../ProjectContext";
import { useOpenTask } from "../Task/useOpenTask";
import { useTaskManagerViewContext } from "./TaskManagerViewContext";
import { subscribeProjectTaskEvents } from "../taskEvents";
import useBoardRealtime from "./shared/useBoardRealtime";
import AddTaskModal from "../AddTaskModal";
import AddStatusRow from "./Table/AddStatusRow.jsx";
import TableView from "./Table/TableView.jsx";
import GanttView from "./Gantt/GanttView.jsx";
import CalendarView from "./Calendar/CalendarView.jsx";
import ScheduleSkeleton from "./ScheduleSkeleton.jsx";
import { useProjectMembers, useProjectLabels } from "./shared/inlineEdit.jsx";
import { normalizeTaskPriority } from "../../utils/taskPriority";
import { runBulkStageAction } from "./shared/bulkStageActions";
import { selectionStageStatus } from "./shared/selectionStageStatus.mjs";
import { useProjectPhases } from "../Phases/ProjectPhaseContext";
import { readScheduleCache, writeScheduleCache } from "./viewCache";
import { assignPhase } from "../Phases/phaseUtils";
import { extractErrorText, isPaywallError } from "../../utils/errorText";

function parseDate(value) { if (!value) return null; const d = new Date(String(value).slice(0, 10) + "T00:00:00"); return Number.isNaN(d.getTime()) ? null : d; }
function readSort(key) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) || "null");
    return parsed && typeof parsed.key === "string" && (parsed.dir === "asc" || parsed.dir === "desc") ? parsed : null;
  } catch (e) { return null; }
}
function firstName(task) { const p = (task.subscribers || []).find(item => item.active); return p ? String(p.username || "") : ""; }
function firstLabel(task) { const l = Array.isArray(task.labels) && task.labels[0]; return l ? String(l.name || "") : ""; }
function sortTasks(list, sort, statusOptions, locale) {
  if (!sort) return list;
  const order = new Map(statusOptions.map((option, index) => [option.id, index]));
  const text = { name: task => task.name || "", people: firstName, labels: firstLabel };
  const date = { due: task => task.dateTo || null, period: task => task.dateFrom || task.dateTo || null };
  const sign = sort.dir === "desc" ? -1 : 1;
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const decorated = list.map((task, index) => ({ task, index }));
  decorated.sort((a, b) => {
    let result = 0;
    if (text[sort.key]) {
      const x = text[sort.key](a.task), y = text[sort.key](b.task);
      // Пустые значения всегда в конце, независимо от направления.
      if (!x && y) return 1; if (x && !y) return -1;
      result = collator.compare(x, y) * sign;
    } else if (date[sort.key]) {
      const x = date[sort.key](a.task), y = date[sort.key](b.task);
      if (!x && y) return 1; if (x && !y) return -1;
      result = x === y ? 0 : (x < y ? -1 : 1) * sign;
      if (result === 0 && sort.key === "period") { const ex = a.task.dateTo || "", ey = b.task.dateTo || ""; result = ex === ey ? 0 : (ex < ey ? -1 : 1) * sign; }
    } else if (sort.key === "priority") {
      result = (normalizeTaskPriority(a.task.priority) - normalizeTaskPriority(b.task.priority)) * sign;
    } else if (sort.key === "status") {
      const x = order.has(Number(a.task.columnId)) ? order.get(Number(a.task.columnId)) : 1e9;
      const y = order.has(Number(b.task.columnId)) ? order.get(Number(b.task.columnId)) : 1e9;
      result = (x - y) * sign;
    }
    return result || a.index - b.index;
  });
  return decorated.map(item => item.task);
}
export default function ScheduleViews({ view }) {
  const { t, i18n } = useTranslation();
  const { projectId, permissions, columnsMeta, addColumnMeta, updateColumnMeta, removeColumnMeta } = useProject();
  const { showSnackbar } = useContext(BasicContext);
  const { filterStr, reportSelection, applyFilterStr } = useTaskManagerViewContext();
  const { socket } = useSocket();
  const openTaskRaw = useOpenTask();
  const phaseScope = useProjectPhases();
  const scheduleQuery = phaseScope.query(filterStr);
  // «Все этапы» в проекте с этапами — обзор: таблица и Гант группируются по этапам.
  const groupPhases = phaseScope.selected == null && phaseScope.phases.length ? phaseScope.phases : null;
  // Кэш хранит только ответ без фильтров и этапа; с фильтром всегда ждём сервер.
  const [cached] = useState(() => scheduleQuery ? null : readScheduleCache(projectId));
  const [data, setData] = useState(cached || { tasks: [], total: 0, openColumnIds: [] });
  // Открытая задача перестаёт быть «новой» сразу, не дожидаясь ответа сервера.
  const openTask = useCallback((taskId, options) => {
    setData(prev => (prev.tasks || []).some(task => task.isNew && String(task.id) === String(taskId))
      ? { ...prev, tasks: prev.tasks.map(task => String(task.id) === String(taskId) ? { ...task, isNew: false } : task) }
      : prev);
    openTaskRaw(taskId, options);
  }, [openTaskRaw]);
  const [state, setState] = useState(cached ? "ready" : "loading");
  const [timedProjectId, setTimedProjectId] = useState(null);
  usePageTiming(view, `${projectId}:${view}`, state === "ready" && timedProjectId === projectId);
  const [addOpen, setAddOpen] = useState(false);
  const [addCtx, setAddCtx] = useState(null); // откуда создаём: { columnId } из группы таблицы или { label } из группы ганта
  const [addDate, setAddDate] = useState(null); // день, выбранный кликом в календаре
  const requestId = useRef(0);
  const pendingCollapse = useRef(new Map());
  const [savingCollapse, setSavingCollapse] = useState(() => new Set());
  // Фильтры по статусам и участникам — части единого filterStr (его же правит панель фильтров): отдельных копий нет.
  const statusFilter = useMemo(() => { const ids = readIdsParam(filterStr, "statuses"); return ids.length ? ids : null; }, [filterStr]);
  const setStatusFilter = useCallback(next => { applyFilterStr(writeIdsParam(filterStr, "statuses", next || [])); }, [applyFilterStr, filterStr]);
  // Reuse the board's unread-message handling for the flat schedule data.
  const updateUnreadTasks = useCallback(update => {
    setData(prev => {
      const columns = [{ tasks: prev.tasks || [] }];
      const next = update(columns);
      return next === columns ? prev : { ...prev, tasks: next[0].tasks };
    });
  }, []);
  useBoardRealtime(updateUnreadTasks);
  const refreshTimer = useRef(null);
  // silent: обновить данные без экрана «Загрузка…» (после правок, чтобы не мигало и не терялась прокрутка).
  const reload = useCallback((silent) => {
    if (!projectId) return;
    const hit = silent !== true && !scheduleQuery ? readScheduleCache(projectId) : null;
    if (hit) { setData(hit); setState("ready"); } else if (silent !== true) setState("loading");
    const params = new URLSearchParams(scheduleQuery); params.set("all", "1");
    const id = ++requestId.current;
    return rest.get("/load_task_schedule/" + projectId + "?" + params.toString()).then(r => { if (id === requestId.current) { const next = r.data || { tasks: [] }; if (!scheduleQuery) writeScheduleCache(projectId, next); setData({ ...next, tasks: (next.tasks || []).map(task => pendingCollapse.current.has(task.id) ? { ...task, childrenCollapsed: pendingCollapse.current.get(task.id) } : task) }); setTimedProjectId(projectId); setState("ready"); } }).catch(() => { if (id === requestId.current && silent !== true && !hit) setState("error"); });
  }, [projectId, scheduleQuery]);
  useEffect(() => { reload(); return () => { requestId.current += 1; }; }, [reload]);
  useEffect(() => {
    if (!socket) return;
    const onCollapse = payload => {
      if (Number(payload.projectId) !== Number(projectId) || pendingCollapse.current.has(payload.taskId)) return;
      setData(prev => ({ ...prev, tasks: (prev.tasks || []).map(task => task.id === payload.taskId ? { ...task, childrenCollapsed: payload.collapsed } : task) }));
    };
    const onDependencies = () => reload(true);
    socket.on("task_children_collapsed", onCollapse);
    socket.on("update_task_dependencies", onDependencies);
    return () => { socket.off("task_children_collapsed", onCollapse); socket.off("update_task_dependencies", onDependencies); };
  }, [socket, projectId, reload]);
  useEffect(() => () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); }, []);
  useEffect(() => subscribeProjectTaskEvents((type, payload) => {
    if (payload && payload.projectId != null && Number(payload.projectId) !== Number(projectId)) return;
    if (type === "update_task_column_success_status" && payload && (payload._optimistic || payload._rollback)) {
      setData(prev => ({ ...prev, tasks: (prev.tasks || []).map(task =>
        String(task.id) === String(payload.taskId) && String(task.columnId) === String(payload.columnId)
          ? { ...task, columnSuccessStatus: payload.status } : task) }));
      return;
    }
    if (type === "update_task_labels" && payload && Array.isArray(payload.labels)) {
      // Событие приходит раньше, чем сервер записал ярлыки, поэтому сразу правим задачу у себя
      // (цвет бара меняется мгновенно), а затем сверяемся с сервером.
      setData(prev => ({ ...prev, tasks: (prev.tasks || []).map(task => String(task.id) === String(payload.taskId) ? { ...task, labels: payload.labels } : task) }));
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => reload(true), 1000);
      return;
    }
    reload(true);
  }), [projectId, reload]);
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const allTasks = data.tasks || [];
  const statusOptions = useMemo(() => {
    if (Array.isArray(data.columns)) return data.columns.map(column => ({ id: Number(column.id), name: column.name, color: column.color, type: column.type, closed: isClosedColumnType(column.type) }));
    if (Array.isArray(columnsMeta) && columnsMeta.length) return columnsMeta.map(column => ({ id: Number(column.id), name: column.name, color: column.color, type: column.type, closed: isClosedColumnType(column.type) }));
    const seen = new Map();
    allTasks.forEach(task => { if (!seen.has(task.columnId)) seen.set(task.columnId, task.columnName); });
    return Array.from(seen, ([id, name]) => ({ id: Number(id), name }));
  }, [columnsMeta, data.columns, data.tasks]);
  // Выбор из удалённых колонок игнорируем: тогда показываем все статусы.
  const activeFilter = useMemo(() => {
    if (!statusFilter) return null;
    const known = new Set(statusOptions.map(option => option.id));
    const valid = statusFilter.filter(id => known.has(id));
    return valid.length ? valid : null;
  }, [statusFilter, statusOptions]);
  // Фильтр по названию (не запоминается) и по участникам (запоминается по проекту).
  const [nameQuery, setNameQuery] = useState("");
  // Участники для заголовка «Люди» — все участники проекта (как в панели фильтров), выбор хранится в user_ids общего фильтра.
  const [projectUsers, setProjectUsers] = useState([]);
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    rest.get("/load_filter_options/" + projectId).then(r => { if (!cancelled) setProjectUsers(Array.isArray(r.data && r.data.usersInfo) ? r.data.usersInfo : []); }).catch(() => {});
    return () => { cancelled = true; };
  }, [projectId]);
  const peopleOptions = useMemo(() => projectUsers.map(user => ({ id: Number(user.id), name: [user.name, user.surname].filter(Boolean).join(" "), pic: user.userPic || "" })).sort((a, b) => String(a.name).localeCompare(String(b.name), locale)), [projectUsers, locale]);
  const activePeople = useMemo(() => { const ids = readIdsParam(filterStr, "user_ids"); return ids.length ? ids : null; }, [filterStr]);
  const setPeopleFilter = useCallback(next => { applyFilterStr(writeIdsParam(filterStr, "user_ids", next || [])); }, [applyFilterStr, filterStr]);
  // Фильтр не задан → закрытые колонки не показываем (календарь без фильтра статусов — как раньше показывает всё).
  const hideClosedByDefault = view !== "calendar";
  const closedColumnIds = useMemo(() => new Set(statusOptions.filter(option => option.closed).map(option => option.id)), [statusOptions]);
  const filteredTasks = useMemo(() => {
    const query = nameQuery.trim().toLowerCase();
    return allTasks.filter(task => {
      if (activeFilter) { if (activeFilter.indexOf(Number(task.columnId)) < 0) return false; }
      else if (hideClosedByDefault && (closedColumnIds.has(Number(task.columnId)) || isClosedColumnType(task.columnType))) return false;
      if (query && String(task.name || "").toLowerCase().indexOf(query) < 0) return false;
      return true;
    });
  }, [allTasks, activeFilter, nameQuery, hideClosedByDefault, closedColumnIds]);
  const hasFilters = Boolean(activeFilter || activePeople || nameQuery.trim());
  // Сортировка по клику на заголовок колонки: возрастание → убывание → исходный порядок.
  const sortKeyStore = "branzy.tasksSort." + projectId;
  const [sort, setSortState] = useState(function () { return readSort(sortKeyStore); });
  useEffect(() => { setSortState(readSort(sortKeyStore)); }, [sortKeyStore]);
  const onSort = useCallback(key => {
    setSortState(prev => {
      const next = !prev || prev.key !== key ? { key, dir: "asc" } : prev.dir === "asc" ? { key, dir: "desc" } : null;
      try { if (next) window.localStorage.setItem(sortKeyStore, JSON.stringify(next)); else window.localStorage.removeItem(sortKeyStore); } catch (e) {}
      return next;
    });
  }, [sortKeyStore]);
  const tasks = useMemo(() => sortTasks(filteredTasks, sort, statusOptions, locale), [filteredTasks, sort, statusOptions, locale]);
  const filterProps = { statusOptions, statusDefaultHidesClosed: hideClosedByDefault, statusFilter: activeFilter, onStatusFilterChange: setStatusFilter, sort, onSort, nameQuery, onNameQueryChange: setNameQuery, peopleOptions, peopleFilter: activePeople, onPeopleFilterChange: setPeopleFilter };
  // ── Мультивыбор (как на доске): id задачи → id колонки ───────────────────
  const [selected, setSelected] = useState(() => new Map());
  const selectedIds = useMemo(() => new Set(Array.from(selected.keys(), String)), [selected]);
  const onToggleSelect = useCallback((taskId, columnId) => {
    setSelected(prev => { const next = new Map(prev); if (next.has(taskId)) next.delete(taskId); else next.set(taskId, columnId); return next; });
  }, []);
  const onToggleTree = useCallback((taskId, columnId) => {
    const children = new Map();
    allTasks.forEach(task => {
      if (task.parentId == null) return;
      const key = String(task.parentId);
      if (!children.has(key)) children.set(key, []);
      children.get(key).push(task);
    });
    setSelected(prev => {
      const next = new Map(prev);
      const selecting = !prev.has(taskId);
      const pending = [{ id: taskId, columnId }];
      const seen = new Set();
      while (pending.length) {
        const task = pending.pop();
        const key = String(task.id);
        if (seen.has(key)) continue;
        seen.add(key);
        if (selecting) next.set(task.id, task.columnId); else next.delete(task.id);
        pending.push(...(children.get(key) || []));
      }
      return next;
    });
  }, [allTasks]);
  // Ждём и ответ, и перезагрузку списка, чтобы подсветка не гасла раньше, чем задачи изменятся на экране.
  const finishBulk = useCallback(async request => {
    try { await request; setSelected(new Map()); }
    catch (error) {
      console.error("Bulk action error", error);
      if (typeof showSnackbar === "function") showSnackbar(t("project.shell.bulkStageError", "Some tasks could not be updated. Please try again."), "error");
    }
    await reload(true);
  }, [reload, showSnackbar, t]);
  const bulkDelete = useCallback(() => {
    const byColumn = {};
    selected.forEach((columnId, taskId) => { if (columnId == null) return; (byColumn[columnId] = byColumn[columnId] || []).push(taskId); });
    const keys = Object.keys(byColumn);
    if (!keys.length) return;
    return finishBulk(Promise.all(keys.map(key => rest.post("/delete_multiple_tasks", { projectId, columnId: Number(key), taskIds: byColumn[key], clientSocketId: socket && socket.id ? socket.id : null }))));
  }, [selected, projectId, socket, finishBulk]);
  const bulkMigrate = useCallback(targetProjectId => {
    if (!selected.size || !targetProjectId) return;
    return finishBulk(rest.post("/migrate_tasks", { taskIds: Array.from(selected.keys()), targetProjectId, clientSocketId: socket && socket.id ? socket.id : null }));
  }, [selected, socket, finishBulk]);
  const bulkPhase = useCallback(async phaseId => {
    try { await assignPhase(projectId, Array.from(selected.keys()), phaseId, socket && socket.id); setSelected(new Map()); }
    catch (error) { if (!isPaywallError(error)) showSnackbar(extractErrorText(error, t("phases.assignError", "Could not change the phase")), "error"); }
  }, [selected, projectId, socket, showSnackbar, t]);
  const bulkStage = useCallback(async (targetColumnId, status) => {
    const tasks = Array.from(selected, ([taskId, columnId]) => ({ taskId, columnId }));
    const failed = await runBulkStageAction({ projectId, tasks, targetColumnId, status, socketId: socket && socket.id ? socket.id : null });
    const processed = new Set(tasks.map(task => String(task.taskId)));
    const failedIds = new Set(failed.map(task => String(task.taskId)));
    setSelected(prev => new Map(Array.from(prev).filter(([id]) => !processed.has(String(id)) || failedIds.has(String(id)))));
    if (failed.length && typeof showSnackbar === "function") showSnackbar(t("project.shell.bulkStageError", "Some tasks could not be updated. Please try again."), "error");
    await reload(true);
  }, [selected, projectId, socket, showSnackbar, t, reload]);
  const bulkMove = useCallback(columnId => bulkStage(columnId), [bulkStage]);
  const bulkComplete = useCallback(status => bulkStage(null, status), [bulkStage]);
  useEffect(() => { if (reportSelection) reportSelection({ count: selected.size, ids: selectedIds, onDelete: bulkDelete, onMigrate: bulkMigrate, onSetPhase: permissions && permissions.createTask ? bulkPhase : null, onMove: permissions && permissions.updateColumn ? bulkMove : null, onComplete: permissions && permissions.updateColumn ? bulkComplete : null, stageStatus: selectionStageStatus(selectedIds, allTasks) }); }, [selected, selectedIds, allTasks, bulkDelete, bulkMigrate, bulkMove, bulkComplete, bulkPhase, permissions, reportSelection]);
  useEffect(() => () => { if (reportSelection) reportSelection({ count: 0, onDelete: null, onMigrate: null }); }, [reportSelection]);
  const selection = { selectedIds, onToggleSelect, onToggleTree };
  const canAdd = Boolean(permissions && permissions.createTask && data.openColumnIds && data.openColumnIds.length > 0);
  const dateText = value => { const date = parseDate(value); return date ? date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "—"; };
  const savePeriod = useCallback(async (task, startDate, endDate) => {
    setData(prev => ({ ...prev, tasks: prev.tasks.map(item => item.id === task.id ? { ...item, dateFrom: startDate, dateTo: endDate } : item) }));
    try {
      await rest.post("/update_track_period", { projectId, taskId: task.id, startDate, endDate,
        expectedStartDate: task.dateFrom || null, expectedEndDate: task.dateTo || null });
      reload(true);
    } catch (error) {
      if (typeof showSnackbar === "function") showSnackbar(String(locale).startsWith("ru") ? "Не удалось сохранить период. Данные обновлены." : "Could not save the period. Data has been refreshed.", "error");
      reload(true); throw error;
    }
  }, [projectId, reload, showSnackbar, locale]);
  // ── Правки прямо в таблице/Ганте: статус, участники, срок ───────────────
  const { members, ensureMembers } = useProjectMembers(projectId);
  const { labelsList, ensureLabels } = useProjectLabels(projectId);
  const isTimeline = view !== "table" && view !== "calendar";
  useEffect(() => { if (isTimeline) ensureLabels(); }, [isTimeline, ensureLabels]);
  // Группы, которые видны даже без задач: в таблице — статусы с учётом фильтра, в ганте — ярлыки проекта.
  const groupStatuses = useMemo(() => statusOptions.filter(option => activeFilter ? activeFilter.indexOf(option.id) >= 0 : !option.closed), [statusOptions, activeFilter]);
  const groupLabels = useMemo(() => {
    const filtered = readIdsParam(filterStr, "labels");
    const list = (labelsList || []).filter(label => filtered.length ? filtered.indexOf(label.id) >= 0 : label.visible !== false);
    return filtered.length ? list : list.concat([null]);
  }, [labelsList, filterStr]);
  const patchTask = useCallback((taskId, patch) => setData(prev => ({ ...prev, tasks: (prev.tasks || []).map(item => item.id === taskId ? { ...item, ...patch } : item) })), []);
  const toggleChildren = useCallback(async task => {
    if (pendingCollapse.current.has(task.id)) return;
    const collapsed = !task.childrenCollapsed;
    pendingCollapse.current.set(task.id, collapsed);
    setSavingCollapse(prev => new Set(prev).add(task.id));
    patchTask(task.id, { childrenCollapsed: collapsed });
    try {
      await rest.post("/update_task_children_collapsed", { projectId, taskId: task.id, collapsed });
    } catch (error) {
      patchTask(task.id, { childrenCollapsed: task.childrenCollapsed });
      if (typeof showSnackbar === "function") showSnackbar(String(locale).startsWith("ru") ? "Не удалось сохранить состояние задачи." : "Could not save the task's collapse state.", "error");
    } finally {
      pendingCollapse.current.delete(task.id);
      setSavingCollapse(prev => { const next = new Set(prev); next.delete(task.id); return next; });
      reload(true);
    }
  }, [projectId, patchTask, showSnackbar, locale, reload]);
  const persistEdit = useCallback(async request => {
    try { await request(); } catch (error) {
      if (typeof showSnackbar === "function") showSnackbar(String(locale).startsWith("ru") ? "Не удалось сохранить изменение. Данные обновлены." : "Could not save the change. Data has been refreshed.", "error");
    }
    reload(true);
  }, [reload, showSnackbar, locale]);
  const socketId = socket && socket.id ? socket.id : null;
  const addStatus = useCallback(async name => {
    const ru = String(locale).startsWith("ru");
    try {
      const { data: created } = await rest.post("/add_column", { name, projectId });
      const column = { id: created.id, name, color: created.color, type: null };
      addColumnMeta(column);
      setData(prev => ({ ...prev, columns: Array.isArray(prev.columns) ? prev.columns.concat([column]) : prev.columns, openColumnIds: (prev.openColumnIds || []).concat([column.id]) }));
      // При фильтре по статусам новый статус включаем в выбор, иначе его не будет видно.
      if (activeFilter) setStatusFilter(activeFilter.concat([Number(column.id)]));
      return true;
    } catch (error) {
      if (typeof showSnackbar === "function") showSnackbar(ru ? "Не удалось добавить статус" : "Could not add the status", "error");
      return false;
    }
  }, [projectId, locale, activeFilter, setStatusFilter, addColumnMeta, showSnackbar]);
  // Правка статуса из заголовка группы таблицы.
  const patchColumn = (columnId, patch) => {
    setData(prev => ({ ...prev,
      columns: Array.isArray(prev.columns) ? prev.columns.map(column => Number(column.id) === Number(columnId) ? { ...column, ...patch } : column) : prev.columns,
      tasks: patch.name ? (prev.tasks || []).map(task => Number(task.columnId) === Number(columnId) ? { ...task, columnName: patch.name } : task) : prev.tasks }));
    if (updateColumnMeta) updateColumnMeta(columnId, patch);
  };
  const columnEditor = permissions && permissions.createTask ? {
    projectId,
    hasTasks: columnId => allTasks.some(task => Number(task.columnId) === Number(columnId)),
    onRenamed: (columnId, name) => patchColumn(columnId, { name }),
    onColorChanged: (columnId, color) => patchColumn(columnId, { color }),
    onDeleted: columnId => {
      setData(prev => ({ ...prev,
        columns: Array.isArray(prev.columns) ? prev.columns.filter(column => Number(column.id) !== Number(columnId)) : prev.columns,
        openColumnIds: (prev.openColumnIds || []).filter(id => Number(id) !== Number(columnId)) }));
      if (removeColumnMeta) removeColumnMeta(columnId);
    },
  } : null;
  const edit = useMemo(() => ({
    columns: statusOptions, members, ensureMembers, labelsList, ensureLabels, canDate: Boolean(permissions && permissions.updateDates),
    setStatus: (task, column) => { patchTask(task.id, { columnId: column.id, columnName: column.name }); persistEdit(() => rest.post("/update_task_column", { projectId, taskId: task.id, targetColumnId: Number(column.id), currentColumnId: task.columnId, destinationPosition: 0, clientSocketId: socketId })); },
    setDueDate: (task, value) => { patchTask(task.id, { dateTo: value || null }); persistEdit(() => rest.post("/update_task_date_to", { projectId, taskId: task.id, dateTo: value || null, clientSocketId: socketId })); },
    setPriority: (task, value) => {
      patchTask(task.id, { priority: value });
      persistEdit(() => rest.post("/update_task_priority", { projectId, columnId: task.columnId, taskId: task.id, priority: { value }, clientSocketId: socketId }));
    },
    toggleLabel: (task, label) => {
      const current = Array.isArray(task.labels) ? task.labels : [];
      const has = current.some(l => l.id === label.id);
      const next = has ? current.filter(l => l.id !== label.id) : current.concat([{ id: label.id, name: label.name, color: label.color }]);
      patchTask(task.id, { labels: next });
      persistEdit(() => rest.post("/update_task_labels", { projectId, taskId: task.id, labelIds: next.map(l => l.id) }));
    },
    toggleMember: (task, person) => {
      const active = (task.subscribers || []).some(item => item.active && Number(item.userId) === Number(person.id));
      const next = active ? (task.subscribers || []).filter(item => Number(item.userId) !== Number(person.id)) : (task.subscribers || []).filter(item => Number(item.userId) !== Number(person.id)).concat([{ userId: person.id, userPic: person.userPic, username: person.userName, active: true }]);
      patchTask(task.id, { subscribers: next });
      persistEdit(() => rest.post(active ? "/remove_subscriber" : "/add_subscriber", { projectId: Number(projectId), taskId: Number(task.id), columnId: task.columnId, userId: Number(person.id), userPic: person.userPic, userName: person.userName, action: active ? "remove" : "add", clientSocketId: socketId }));
    },
  }), [statusOptions, members, ensureMembers, labelsList, ensureLabels, permissions, patchTask, persistEdit, projectId, socketId]);
  return <div className="flex h-full min-h-0 flex-col overflow-hidden">
    {state === "error" ? <div className="p-6 text-sm text-red-600">{t("tracks.loadError", "Could not load tasks") } <button onClick={reload} className="underline">{t("tracks.retry", "Retry")}</button></div> : state === "loading" ? <ScheduleSkeleton view={view} label={t("tracks.loading", "Loading…")} /> : <div className="min-h-0 flex-1 overflow-auto">
      {view === "calendar" ? <CalendarView selection={selection} tasks={tasks} openTask={openTask} onAddOnDay={canAdd ? (day => { setAddCtx(null); setAddDate(day); setAddOpen(true); }) : null} /> : view === "table" ? <TableView groupPhases={groupPhases} onOpenPhase={phaseScope.setSelected} footer={!groupPhases && permissions && permissions.createTask ? <AddStatusRow ru={String(locale).startsWith("ru")} onAdd={addStatus} /> : null} groupStatuses={groupStatuses} columnEditor={columnEditor} edit={edit} selection={selection} tasks={tasks} dateText={dateText} openTask={openTask} toggleChildren={toggleChildren} savingCollapse={savingCollapse} onAdd={canAdd ? (ctx => { setAddCtx(ctx || null); setAddOpen(true); }) : null} {...filterProps} /> : <GanttView groupPhases={groupPhases} onOpenPhase={phaseScope.setSelected} groupLabels={groupLabels} edit={edit} selection={selection} tasks={tasks} dependencies={data.dependencies || []} projectId={projectId} canEdit={Boolean(permissions && permissions.updateDates)} openTask={openTask} savePeriod={savePeriod} toggleChildren={toggleChildren} savingCollapse={savingCollapse} onAdd={canAdd ? (ctx => { setAddCtx(ctx || null); setAddOpen(true); }) : null} {...filterProps} />}
      {!tasks.length && !(canAdd && view !== "calendar" && !(allTasks.length && hasFilters)) && <div className="p-6 text-sm text-slate-500">{allTasks.length && hasFilters ? (String(locale).startsWith("ru") ? "Нет задач, подходящих под фильтры" : "No tasks match the filters") : t("tracks.empty", "No tasks yet")}</div>}
    </div>}
    {addOpen && <AddTaskModal columnId={addCtx && addCtx.columnId != null ? addCtx.columnId : data.openColumnIds[0]} initialLabel={addCtx ? addCtx.label : null} initialPhaseId={addCtx ? addCtx.phaseId : undefined} initialDueDate={addDate} onClose={() => { setAddOpen(false); setAddDate(null); setAddCtx(null); }} onTaskCreated={() => reload(true)} />}
  </div>;
}

import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { XMarkIcon } from "@heroicons/react/24/outline";

import rest from "../../http/axios";
import { searchEntities } from "../../http/searchService";
import useSocketEvent from "../../socket/useSocketEvent";
import { publishProjectTaskEvent, subscribeProjectTaskEvents } from "../../Project/taskEvents";
import { ProjectContext } from "../../Project/ProjectContext";
import { useOpenTask } from "../../Project/Task/useOpenTask";
import { PickerCell } from "../AnchoredPopover";
import ModalView from "../ModalView";
import PlannedAvatar from "../../Project/Task/Subscribers/PlannedAvatar";
import { AvatarStack } from "../../Project/Board/shared/inlineEdit";

const CELL_INPUT = "w-full rounded bg-transparent px-1.5 py-1 text-sm outline-none hover:bg-gray-100 focus:bg-white focus:ring-1 focus:ring-indigo-500 dark:hover:bg-gray-800 dark:focus:bg-gray-900";
const CELL_BUTTON = "flex min-h-[28px] w-full cursor-pointer items-center rounded px-1.5 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800";
const DEFAULT_WIDTHS = [240, 110, 130, 130];
const MIN_WIDTHS = [120, 72, 80, 80];

function normalizeWidths(widths) {
  return DEFAULT_WIDTHS.map(function (fallback, index) {
    const width = Number(Array.isArray(widths) ? widths[index] : NaN);
    return Number.isFinite(width) ? Math.max(MIN_WIDTHS[index], Math.min(1200, Math.round(width))) : fallback;
  });
}

function initials(name) {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(function (part) { return part[0].toUpperCase(); }).join("");
}

// Блок «Связанные задачи»: родитель и подзадачи текущей задачи в виде таблицы (как «Таблица» проекта)
// с редактированием прямо в ячейках. Связи живут на сервере, в JSON документа лежит только место блока.
export default function LinkedTasksBlock({ block, taskId, editable, hideAdd, onFocus, onColumnWidthsChange, onOpenSubtask }) {
  const { t, i18n } = useTranslation();
  const isRu = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru");
  const project = useContext(ProjectContext);
  const openTask = useOpenTask(taskId);
  const [items, setItems] = useState([]);
  const [projectId, setProjectId] = useState(null);
  const [columnsByProject, setColumnsByProject] = useState({}); // статусы подзадач из других проектов
  const [parentColumnId, setParentColumnId] = useState(null);
  const [state, setState] = useState("loading");
  const [error, setError] = useState("");
  const [members, setMembers] = useState({}); // { projectId: участники }
  const requestedMembersRef = useRef(new Set());
  const [draft, setDraft] = useState(null); // null | строка названия новой подзадачи
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState(null); // подзадача, у которой просят подтвердить снятие связи
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const requestRef = useRef(0);
  const savingRef = useRef(false);
  const [widths, setWidths] = useState(function () { return normalizeWidths(block && block.columnWidths); });
  const resizeRef = useRef(null);
  useEffect(function () {
    if (!resizeRef.current) setWidths(normalizeWidths(block && block.columnWidths));
  }, [block && block.columnWidths]);

  function resizeWidth(index, width, commit) {
    const next = widths.slice();
    next[index] = Math.max(MIN_WIDTHS[index], Math.min(1200, Math.round(width)));
    setWidths(next);
    if (commit && onColumnWidthsChange) onColumnWidthsChange(next);
    return next;
  }

  function resizeHandle(index, label) {
    if (!editable) return null;
    return <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={(isRu ? 'Изменить ширину: ' : 'Resize column: ') + label}
      aria-valuemin={MIN_WIDTHS[index]} aria-valuemax={1200} aria-valuenow={widths[index]}
      className="absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none hover:bg-indigo-400/40 focus-visible:bg-indigo-400/40 focus-visible:outline-none"
      onPointerDown={function (event) {
        if (event.button !== 0) return;
        event.preventDefault(); event.stopPropagation();
        resizeRef.current = { index: index, startX: event.clientX, startWidth: widths[index], widths: widths };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={function (event) {
        const drag = resizeRef.current;
        if (!drag || drag.index !== index) return;
        const next = drag.widths.slice();
        next[index] = Math.max(MIN_WIDTHS[index], Math.min(1200, Math.round(drag.startWidth + event.clientX - drag.startX)));
        drag.current = next;
        setWidths(next);
      }}
      onPointerUp={function (event) {
        const drag = resizeRef.current;
        if (!drag || drag.index !== index) return;
        resizeRef.current = null;
        if (drag.current && onColumnWidthsChange) onColumnWidthsChange(drag.current);
      }}
      onPointerCancel={function () { const drag = resizeRef.current; resizeRef.current = null; if (drag) setWidths(drag.widths); }}
      onKeyDown={function (event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault(); event.stopPropagation();
        resizeWidth(index, widths[index] + (event.key === 'ArrowRight' ? 10 : -10), true);
      }} />;
  }

  const columns = (project && project.columnsMeta) || [];

  const load = useCallback(function () {
    if (!taskId) { setState("ready"); return Promise.resolve(); }
    const id = ++requestRef.current;
    return rest.get("/load_linked_tasks/" + taskId).then(function (response) {
      if (id !== requestRef.current) return;
      const data = response.data || {};
      setItems(data.tasks || []);
      setProjectId(data.projectId || null);
      setColumnsByProject(data.columnsByProject || {});
      setParentColumnId(data.columnId || null);
      setState("ready");
    }).catch(function () {
      if (id === requestRef.current) setState("error");
    });
  }, [taskId]);

  useEffect(function () { load(); return function () { requestRef.current += 1; }; }, [load]);
  // Чужие изменения (другой пользователь, MCP) перечитываем по сокету; свои сервер сюда не возвращает.
  useSocketEvent("update_task_links", load);
  useSocketEvent("link_task_to_task", load);
  useSocketEvent("add_task_in_project", load);
  useSocketEvent("delete_task_from_project", load);
  useSocketEvent("update_task_name", load);
  useSocketEvent("update_task_date_to", load);
  useSocketEvent("update_task_column", load);
  useSocketEvent("update_task_column_success_status", load);
  useSocketEvent("approval_changed", load);

  // Списки меток и участников нужны только для выпадающих списков, грузим при первом показе таблицы с подзадачами.
  const memberProjectIds = Array.from(new Set(items
    .filter(function (item) { return item.role === "child" && item.hasAccess !== false; })
    .map(function (item) { return Number(item.projectId); }))).sort().join(",");
  useEffect(function () {
    memberProjectIds.split(",").filter(Boolean).forEach(function (id) {
      if (requestedMembersRef.current.has(id)) return;
      requestedMembersRef.current.add(id);
      rest.get("/load_project_members/" + id).then(function (response) {
        setMembers(function (prev) { return Object.assign({}, prev, { [id]: Array.isArray(response.data) ? response.data : [] }); });
      }).catch(function () {
        setMembers(function (prev) { return Object.assign({}, prev, { [id]: [] }); });
      });
    });
  }, [memberProjectIds]);

  useEffect(function () {
    if (!linking) return undefined;
    const text = query.trim();
    if (text.length < 2) { setResults([]); return undefined; }
    let cancelled = false;
    const timer = setTimeout(function () {
      searchEntities("tasks", text, { limit: 8 }).then(function (res) {
        if (!cancelled) setResults(res.items);
      }).catch(function () { if (!cancelled) setResults([]); });
    }, 250);
    return function () { cancelled = true; clearTimeout(timer); };
  }, [query, linking]);

  function notifyChanged() {
    if (projectId) publishProjectTaskEvent("task_link_changed", { projectId: projectId, taskId: taskId });
  }

  const patchItem = useCallback(function (id, patch) {
    setItems(function (list) {
      return list.map(function (item) { return item.id === id ? Object.assign({}, item, patch) : item; });
    });
  }, []);

  useEffect(() => subscribeProjectTaskEvents((type) => {
    if (type === "task_assignment_changed") load();
  }), [load]);

  useEffect(() => subscribeProjectTaskEvents((type, payload, { origin }) => {
    if (type === "update_task_name" && origin === "local" && typeof payload.taskName === "string") {
      patchItem(Number(payload.taskId), { name: payload.taskName });
    }
  }), [patchItem]);

  // Общая обёртка правки: оптимистично меняем строку, при ошибке возвращаем данные с сервера.
  async function save(request) {
    setError("");
    try {
      await request();
      notifyChanged();
    } catch (e) {
      setError(t("components.blockEditor.linkedTasks.saveFailed", "Could not save the change."));
      load();
    }
  }

  function setDate(item, value) {
    patchItem(item.id, { dateTo: value || null });
    save(function () { return rest.post("/update_task_date_to", { projectId: item.projectId, taskId: item.id, dateTo: value || null }); });
  }

  function setStatus(item, column) {
    patchItem(item.id, { columnId: column.id, columnName: column.name });
    save(function () {
      return rest.post("/update_task_column", {
        projectId: item.projectId,
        taskId: item.id,
        targetColumnId: Number(column.id),
        currentColumnId: item.columnId,
        destinationPosition: 0,
      });
    });
  }

  function toggleMember(item, person) {
    const active = (item.subscribers || []).some(function (s) { return s.active && Number(s.userId) === Number(person.id); });
    const next = active
      ? (item.subscribers || []).filter(function (s) { return Number(s.userId) !== Number(person.id); })
      : (item.subscribers || []).concat([{ userId: person.id, userPic: person.userPic, username: person.userName, active: true }]);
    patchItem(item.id, { subscribers: next });
    save(function () {
      return rest.post(active ? "/remove_subscriber" : "/add_subscriber", {
        projectId: Number(item.projectId),
        taskId: Number(item.id),
        columnId: item.columnId,
        userId: Number(person.id),
        userPic: person.userPic,
        userName: person.userName,
        action: active ? "remove" : "add",
      });
    });
  }

  async function createSubtask() {
    const name = String(draft || "").trim();
    if (!name || savingRef.current) return;
    const columnId = parentColumnId || (columns[0] && columns[0].id) || null;
    if (!projectId || !columnId) return;
    savingRef.current = true;
    setError("");
    try {
      await rest.post("/add_task", {
        projectId: projectId,
        columnId: columnId,
        parentTaskId: Number(taskId),
        taskObj: {
          id: null, name: name, daysTo: null, dateTo: null, dueTime: null, notifyBefore: null,
          priority: 1, color: "grey", changeNtfc: 0, messsageNtfc: 0, countFiles: 0, subscribers: [], labels: [],
        },
      });
      setDraft(null);
      await load();
      notifyChanged();
    } catch (e) {
      setError(t("components.blockEditor.linkedTasks.addFailed", "Could not add the subtask."));
    } finally {
      savingRef.current = false;
    }
  }

  async function linkExisting(candidate) {
    setError("");
    try {
      await rest.post("/add_link_between_tasks", {
        projectId: projectId,
        masterTaskId: Number(taskId),
        slaveTaskId: Number(candidate.taskId || candidate.id),
      });
      setLinking(false); setQuery(""); setResults([]);
      await load();
      notifyChanged();
    } catch (e) {
      setError(t("components.blockEditor.linkedTasks.linkFailed", "Could not link the task: it may already have a parent task."));
    }
  }

  async function removeLink(item) {
    setError("");
    try {
      await rest.post("/remove_link_between_tasks", { firstTaskId: Number(taskId), secondTaskId: Number(item.id) });
      await load();
      notifyChanged();
    } catch (e) {
      setError(t("components.blockEditor.linkedTasks.removeFailed", "Could not remove the link."));
    }
  }

  async function confirmUnlink() {
    if (!unlinking || unlinkBusy) return;
    setUnlinkBusy(true);
    await removeLink(unlinking);
    setUnlinkBusy(false);
    setUnlinking(null);
  }

  const takenIds = new Set(items.map(function (item) { return Number(item.id); }));
  takenIds.add(Number(taskId));
  const candidates = results.filter(function (item) { return !takenIds.has(Number(item.taskId || item.id)); });
  const parent = items.find(function (item) { return item.role === "parent"; });
  const children = items.filter(function (item) { return item.role === "child"; });
  const rows = (parent ? [parent] : []).concat(children);

  function renderRow(item) {
    const isChild = item.role === "child";
    const hasAccess = item.hasAccess !== false;
    const openRow = () => {
      if (isChild && onOpenSubtask) onOpenSubtask(item.id);
      else openTask(item.id, { parent: true });
    };
    const canEdit = editable && isChild && hasAccess;
    const isForeign = Number(item.projectId) !== Number(projectId);
    const itemColumns = isForeign ? columnsByProject[item.projectId] || [] : columns;
    const itemMembers = members[item.projectId];
    const people = (item.subscribers || []).filter(function (person) { return person.active; });

    // clickable — там, где участников менять нельзя: зато каждому можно написать.
    const renderPeople = (clickable) => people.length || item.assignment ? (
      <span className="flex items-center gap-1">
        {people.length ? <AvatarStack people={people} clickable={clickable} /> : null}
        <PlannedAvatar assignment={item.assignment} clickable={clickable} arrow={people.length > 0} />
      </span>
    ) : <span className="text-gray-400">—</span>;

    return (
      <tr key={item.id}>
        <td className="px-2 py-1.5">
          <div className="flex items-center gap-1" style={isChild ? { paddingLeft: 12 } : undefined}>
            {isChild ? <span aria-hidden="true" className="shrink-0 text-gray-400">↳</span> : null}
            <button
              type="button"
              disabled={!hasAccess}
              onClick={openRow}
              className="min-w-0 flex-1 truncate px-1.5 py-1 text-left font-medium enabled:cursor-pointer enabled:hover:underline"
              title={item.name}
            >
              {item.name}
            </button>
            {!isChild ? <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-500 dark:bg-gray-800 dark:text-gray-400">{t("components.blockEditor.linkedTasks.parent", "Parent")}</span> : null}
          </div>
          {/* подзадача из другого проекта: отдельной строкой, чтобы не сжимать название */}
          {isForeign && item.projectName ? <div title={item.projectName} className="truncate pl-9 text-[11px] text-gray-500 dark:text-gray-400">{item.projectName}</div> : null}
        </td>

        <td className="px-2 py-1.5">
          {canEdit ? (
            <PickerCell button={renderPeople(false)} width={240}>
              {function () {
                return !itemMembers ? <div className="px-2 py-1.5 text-xs text-gray-500">…</div> : itemMembers.length === 0 ? <div className="px-2 py-1.5 text-xs text-gray-500">{t("components.blockEditor.linkedTasks.noMembers", "No people to add")}</div> : itemMembers.map(function (person) {
                  const on = people.some(function (s) { return Number(s.userId) === Number(person.id); });
                  return (
                    <button key={person.id} type="button" onClick={function () { toggleMember(item, person); }} className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[9px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-200">{person.userPic ? <img src={person.userPic} alt="" className="h-full w-full object-cover" /> : initials(person.userName)}</span>
                      <span className="min-w-0 flex-1 truncate">{person.userName}</span>
                      {on ? <span className="text-indigo-600">✓</span> : null}
                    </button>
                  );
                });
              }}
            </PickerCell>
          ) : <div className="px-1.5 py-1">{renderPeople(true)}</div>}
        </td>

        <td className="px-2 py-1.5">
          {canEdit && itemColumns.length ? (
            <PickerCell button={<span className="truncate text-xs text-gray-600 dark:text-gray-300">{item.columnName || "—"}</span>} width={200}>
              {function (close) {
                return itemColumns.map(function (column) {
                  return (
                    <button key={column.id} type="button" onClick={function () { close(); if (Number(column.id) !== Number(item.columnId)) setStatus(item, column); }} className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
                      <span className="truncate">{column.name}</span>
                      {Number(column.id) === Number(item.columnId) ? <span className="text-indigo-600">✓</span> : null}
                    </button>
                  );
                });
              }}
            </PickerCell>
          ) : <div className="truncate px-1.5 py-1 text-xs text-gray-600 dark:text-gray-300">{item.columnName || "—"}</div>}
        </td>

        <td className="px-2 py-1.5">
          {canEdit ? (
            <input
              type="date"
              value={item.dateTo ? String(item.dateTo).slice(0, 10) : ""}
              onChange={function (event) { setDate(item, event.target.value); }}
              className={CELL_INPUT + " text-xs"}
            />
          ) : <div className="px-1.5 py-1 text-xs text-gray-600 dark:text-gray-300">{item.dateTo ? String(item.dateTo).slice(0, 10) : "—"}</div>}
        </td>

        <td className="w-8 px-1 py-1.5 text-right">
          {editable && isChild ? (
            <button type="button" title={t("components.blockEditor.linkedTasks.unlink", "Remove link")} aria-label={t("components.blockEditor.linkedTasks.unlink", "Remove link")} onClick={function () { setUnlinking(item); }} className="cursor-pointer rounded p-1 text-gray-400 hover:bg-gray-200/60 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white">
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </td>
      </tr>
    );
  }

  const headStyle = "px-3 py-2 text-left text-[11px] font-medium uppercase tracking-[0.025em] text-gray-500";

  return (
    <div className="my-2 text-sm" onMouseDown={onFocus}>

      {error ? <div role="alert" className="px-3 py-2 text-xs text-red-600">{error}</div> : null}

      {state === "loading" ? (
        <div className="px-3 py-3 text-xs text-gray-500">{t("components.blockEditor.linkedTasks.loading", "Loading…")}</div>
      ) : state === "error" ? (
        <div className="px-3 py-3 text-xs text-red-600">{t("components.blockEditor.linkedTasks.loadError", "Could not load linked tasks")}</div>
      ) : !taskId ? (
        <div className="px-3 py-3 text-xs text-gray-500">{t("components.blockEditor.linkedTasks.noTask", "Available after the task is created")}</div>
      ) : (
        <>
          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table-fixed" style={{ width: widths.reduce(function (sum, width) { return sum + width; }, 32) }}>
                <colgroup>{widths.map(function (width, index) { return <col key={index} style={{ width: width }} />; })}<col style={{ width: 32 }} /></colgroup>
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900">
                    {(isRu ? ['Задачи', 'Участники', 'Статус', 'Срок'] : ['Tasks', 'People', 'Status', 'Due date']).map(function (label, index) {
                      return <th key={index} className={headStyle + ' relative'}>{label}{resizeHandle(index, label)}</th>;
                    })}
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-gray-800">{rows.map(renderRow)}</tbody>
              </table>
            </div>
          ) : (
            <div className="px-3 py-3 text-xs text-gray-500">{t("components.blockEditor.linkedTasks.empty", "No linked tasks yet")}</div>
          )}

          {editable && !hideAdd ? (
            <div className="px-0 py-1">
              {draft !== null ? (
                <div className="flex items-center gap-2 px-1">
                  <input
                    autoFocus
                    value={draft}
                    onChange={function (event) { setDraft(event.target.value); }}
                    onKeyDown={function (event) {
                      if (event.key === "Enter") { event.preventDefault(); createSubtask(); }
                      if (event.key === "Escape") setDraft(null);
                    }}
                    placeholder={t("components.blockEditor.linkedTasks.newPlaceholder", "Subtask name, Enter to create")}
                    className={CELL_INPUT + " border border-gray-200 dark:border-gray-700"}
                  />
                  <button type="button" onClick={createSubtask} className="shrink-0 cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">{t("components.blockEditor.linkedTasks.create", "Create")}</button>
                  <button type="button" onClick={function () { setDraft(null); }} className="shrink-0 cursor-pointer rounded-lg px-2 py-1.5 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">{t("components.blockEditor.linkedTasks.cancel", "Cancel")}</button>
                </div>
              ) : linking ? (
                <div className="px-1">
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      value={query}
                      onChange={function (event) { setQuery(event.target.value); }}
                      onKeyDown={function (event) { if (event.key === "Escape") { setLinking(false); setQuery(""); setResults([]); } }}
                      placeholder={t("components.blockEditor.linkedTasks.searchPlaceholder", "Find an existing task to make it a subtask")}
                      className={CELL_INPUT + " border border-gray-200 dark:border-gray-700"}
                    />
                    <button type="button" onClick={function () { setLinking(false); setQuery(""); setResults([]); }} className="shrink-0 cursor-pointer rounded-lg px-2 py-1.5 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">{t("components.blockEditor.linkedTasks.cancel", "Cancel")}</button>
                  </div>
                  {candidates.length ? (
                    <ul className="mt-1 max-h-48 overflow-auto">
                      {candidates.map(function (item) {
                        return (
                          <li key={item.taskId || item.id}>
                            <button type="button" onClick={function () { linkExisting(item); }} className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
                              <span className="truncate">{item.taskName || item.name}</span>
                              <span className="shrink-0 text-xs text-gray-400">{[item.projectName, item.columnName].filter(Boolean).join(" · ")}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={function () { setDraft(""); }} className="inline-flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15">
                    + {t("components.blockEditor.linkedTasks.addSubtask", "New subtask")}
                  </button>
                  <button type="button" onClick={function () { setLinking(true); }} className="inline-flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm text-gray-500 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">
                    {t("components.blockEditor.linkedTasks.linkExisting", "Link existing task")}
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </>
      )}
      {unlinking ? (
        <ModalView
          title={t("components.blockEditor.linkedTasks.unlinkTitle", "Remove subtask link")}
          closeLabel={t("common.cancel", "Cancel")}
          closeOnBackdrop={!unlinkBusy}
          onClose={function () { setUnlinking(null); }}
          footer={
            <button type="button" onClick={confirmUnlink} disabled={unlinkBusy}
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600">
              {unlinkBusy ? t("common.loading", "Loading...") : t("components.blockEditor.linkedTasks.unlinkConfirm", "Yes, remove the link")}
            </button>
          }
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("components.blockEditor.linkedTasks.unlinkText", "“{{name}}” will stop being a subtask of this task. The task itself is not deleted: it stays in the project as a regular task.", { name: unlinking.name })}
          </p>
        </ModalView>
      ) : null}
    </div>
  );
}

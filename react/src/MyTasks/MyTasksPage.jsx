import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import RippleSurface from "../Components/RippleSurface";
import Avatar, { getInitials } from "../Components/Avatar";
import { CheckIcon, CheckCircleIcon, ArrowsRightLeftIcon, ClockIcon, ChevronRightIcon, ChevronDownIcon, ChevronUpIcon, UserGroupIcon } from "@heroicons/react/24/outline";
import { FloatingIsland, FloatingButton } from "../Components/FloatingElements";
import { normalizeTaskColumns } from "../Project/Task/taskColumnsStore";
import rest from "../http/axios";
import BasicContext from "../Context/BasicContext";
import AppContext from "../Context/AppContext";
import GreetingSky from "./GreetingSky";
import useSocket from "../socket/useSocket";
import useSocketEvent from "../socket/useSocketEvent";
import { useOpenTask } from "../Project/Task/useOpenTask";
import { subscribeProjectTaskEvents } from "../Project/taskEvents";
import { runBulkStageAction } from "../Project/Board/shared/bulkStageActions";
import { PendingLabel, pendingClassName } from "../Project/Board/shared/bulkPending";
import { PriorityShape } from "../Project/Task/Header/TaskPriorityBackground";
import { normalizeTaskPriority } from "../utils/taskPriority";
import { readRecentTasks } from "../Home/recentTasksStorage";
import TodayApprovals from "../Approvals/TodayApprovals";
import TodayAssignments from "../Approvals/TodayAssignments";
import useIncomingAssignments from "../Approvals/useIncomingAssignments";
import { useApprovalList } from "../Project/Task/Approval/approvalData";

// Те же три блока, что на главном экране native («Сегодня»), по всем проектам:
// кому ответить, что сделать и чего ждать от других. Данные — /api/load_today.
const COLLAPSED = { waiting: 2, todo: 10, overdue: 10, delegated: 5 };

function pad(n) { return String(n).padStart(2, "0"); }
function localDate(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }

function parseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

// Include the next seven days regardless of the day of the week.
function horizon() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
}

function daysFromToday(date) {
  const now = new Date();
  const base = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - base) / 86400000);
}

export default function MyTasksPage() {
  const { t, i18n } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);
  const { currentUser } = useContext(AppContext);
  const { socket } = useSocket();
  const openTask = useOpenTask();
  const approvals = useApprovalList("pending");
  const assignments = useIncomingAssignments();
  const [recentTasks, setRecentTasks] = useState([]);
  useEffect(function () {
    function refresh() { setRecentTasks(readRecentTasks(currentUser?.id)); }
    refresh();
    window.addEventListener("branzy:recent-tasks", refresh);
    window.addEventListener("storage", refresh);
    return function () { window.removeEventListener("branzy:recent-tasks", refresh); window.removeEventListener("storage", refresh); };
  }, [currentUser?.id]);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [taskTab, setTaskTab] = useState("today");
  const [overdueOpen, setOverdueOpen] = useState(false);
  const [delegatedOpen, setDelegatedOpen] = useState(false);
  const [completed, setCompleted] = useState(() => new Map());
  const [attempt, setAttempt] = useState(0);
  const requestRef = useRef(0);
  const pendingRef = useRef(0);
  const deferredRef = useRef(false);

  // Пока отмеченные задачи доживают анимацию, перезагрузку откладываем: иначе сервер
  // уже не вернёт задачу, и она пропадёт из списка мгновенно, не дожидаясь плавного ухода.
  const reload = useCallback(function () {
    if (pendingRef.current > 0) { deferredRef.current = true; return; }
    setAttempt(function (n) { return n + 1; });
  }, []);

  useSocketEvent("unread_messages", function (event) {
    if (event && event.taskId) reload();
  });

  useEffect(function () {
    const id = ++requestRef.current;
    rest.get("/load_today", { params: { today: localDate(new Date()), until: localDate(horizon()) } })
      .then(function (response) {
        if (id !== requestRef.current) return;
        setData(response.data || {});
        setFailed(false);
      })
      .catch(function () {
        if (id === requestRef.current) setFailed(true);
      });
  }, [attempt]);

  useEffect(function () {
    let timer = null;
    const soon = function () {
      clearTimeout(timer);
      timer = setTimeout(reload, 400);
    };
    const unsubscribe = subscribeProjectTaskEvents(soon);
    window.addEventListener("focus", soon);
    return function () {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("focus", soon);
    };
  }, [reload]);

  function dueText(date) {
    const days = daysFromToday(date);
    if (days === 0) return t("myTasks.dueToday", "Today");
    if (days > 0) {
      const sameYear = date.getFullYear() === new Date().getFullYear();
      return date.toLocaleDateString(i18n.language, sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" });
    }
    return t("myTasks.overdue", { count: -days, defaultValue: "Overdue by {{count}} d." });
  }

  // Выделенные задачи (чекбокс) — над ними работает остров с действиями внизу экрана.
  const [selected, setSelected] = useState(() => new Set());
  const [pending, setPending] = useState(null);
  const busy = pending != null;
  const pendingKind = pending ? pending.kind : null;
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [columnTargetId, setColumnTargetId] = useState(null);
  const columnButtonRef = useRef(null);

  function toggleSelect(id) {
    setSelected(function (prev) {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
    setColumnMenuOpen(false);
  }

  const selectedTasks = useMemo(function () {
    if (!data || selected.size === 0) return [];
    const byId = new Map();
    [data.todo, data.delegated, data.waiting].forEach(function (list) {
      (list || []).forEach(function (task) { if (!byId.has(task.id)) byId.set(task.id, task); });
    });
    return Array.from(selected).map(function (id) { return byId.get(id); }).filter(Boolean);
  }, [data, selected]);

  // Выделение, из которого пропала задача (перезагрузка, чужая правка), не должно висеть пустым островом.
  useEffect(function () {
    if (selected.size > 0 && selectedTasks.length !== selected.size) {
      setSelected(new Set(selectedTasks.map(function (task) { return task.id; })));
    }
  }, [selected, selectedTasks]);

  const canAct = selectedTasks.length > 0 && selectedTasks.every(function (task) { return task.canMove !== undefined ? task.canMove : task.canComplete; });
  const projectIds = new Set(selectedTasks.map(function (task) { return task.projectId; }));
  // Колонки у проектов разные, поэтому «Переместить» доступно, когда выделены задачи одного проекта.
  const columnOptions = canAct && projectIds.size === 1
    ? normalizeTaskColumns(data && data.columns ? data.columns[String(selectedTasks[0].projectId)] : [])
    : [];
  const allDone = selectedTasks.length > 0 && selectedTasks.every(function (task) { return task.isDone; });
  const mixedDone = !allDone && selectedTasks.some(function (task) { return task.isDone; });

  async function runBulk(targetColumnId, status) {
    if (busy || !canAct) return;
    setColumnMenuOpen(false);
    const tasks = selectedTasks;
    setPending({ kind: targetColumnId == null ? "complete" : "move", ids: new Set(tasks.map(function (task) { return String(task.id); })) });
    const byProject = new Map();
    tasks.forEach(function (task) {
      if (!byProject.has(task.projectId)) byProject.set(task.projectId, []);
      byProject.get(task.projectId).push({ taskId: task.id, columnId: task.columnId });
    });
    const failedIds = new Set();
    try {
      for (const [projectId, list] of byProject) {
        const failedTasks = await runBulkStageAction({ projectId: projectId, tasks: list, targetColumnId: targetColumnId, status: status, socketId: socket ? socket.id : null });
        failedTasks.forEach(function (task) { failedIds.add(task.taskId); });
      }
    } finally {
      setPending(null);
    }
    const okIds = tasks.map(function (task) { return task.id; }).filter(function (id) { return !failedIds.has(id); });
    setSelected(new Set(failedIds));
    if (failedIds.size && showSnackbar) showSnackbar(t("myTasks.bulkFailed", "Some tasks could not be updated. Please try again."), "error");
    if (status === true && targetColumnId == null) dismiss(okIds); else reload();
  }

  // Завершённые задачи держатся ~3 секунды, затем плавно гаснут и схлопываются.
  function dismiss(ids) {
    if (!ids.length) { reload(); return; }
    setCompleted(function (prev) { const next = new Map(prev); ids.forEach(function (id) { next.set(id, "done"); }); return next; });
    const setPhase = function (phase) {
      setCompleted(function (prev) { const next = new Map(prev); ids.forEach(function (id) { if (next.has(id)) next.set(id, phase); }); return next; });
    };
    pendingRef.current += 1;
    setTimeout(function () { setPhase("leaving"); }, 3000);
    setTimeout(function () {
      setPhase("gone");
      pendingRef.current -= 1;
      if (pendingRef.current === 0 && deferredRef.current) { deferredRef.current = false; reload(); }
    }, 3800);
    reload();
  }

  function dueGroup(task) {
    const date = parseDay(task.dateTo);
    const days = date ? daysFromToday(date) : 0;
    return days < 0 ? "overdue" : days === 0 ? "today" : days === 1 ? "tomorrow" : "week";
  }

  const groups = { overdue: [], today: [], tomorrow: [], week: [] };
  (data?.todo || []).filter(function (task) { return completed.get(task.id) !== "gone"; }).forEach(function (task) { groups[dueGroup(task)].push(task); });
  function section(key, title, rows) {
    const shown = expanded[key] ? rows : rows.slice(0, COLLAPSED[key]);
    return { key, title, rows: shown, hidden: rows.length - shown.length };
  }
  const hasTasks = !!data && ((data.waiting || []).length > 0 || (data.delegated || []).length > 0 || Object.values(groups).some(function (list) { return list.length > 0; }));
  const sections = hasTasks ? [
    ...((data.waiting || []).length ? [section("waiting", t("myTasks.needsReply", "Needs your reply"), data.waiting)] : []),
    section("todo", t("myTasks.yourTasks", "Your tasks"), groups[taskTab]),
    ...(groups.overdue.length ? [section("overdue", t("myTasks.group.overdue", "Overdue"), overdueOpen ? groups.overdue : [])] : []),
    ...((data.delegated || []).length ? [section("delegated", t("myTasks.delegated", "Waiting on others"), delegatedOpen ? data.delegated.filter(function (task) { return completed.get(task.id) !== "gone"; }) : [])] : []),
  ] : [];

  function renderRow(section, task) {
    const date = parseDay(task.dateTo);
    let detail;
    let overdue = false;
    if (section.key === "waiting") {
      const message = task.lastMessage && task.lastMessage.text
        ? [task.lastMessage.userName, task.lastMessage.text].filter(Boolean).join(": ")
        : "";
      detail = message || task.projectName;
    } else if (section.key === "todo" || section.key === "overdue") {
      overdue = !!date && daysFromToday(date) < 0;
      detail = [date ? dueText(date) : task.columnName, task.projectName].filter(Boolean).join(" · ");
    } else {
      detail = [task.responsibleName, date ? dueText(date) : task.columnName].filter(Boolean).join(" · ");
    }
    const phase = completed.get(task.id);
    const isDone = !!phase;
    const isSelected = selected.has(task.id);
    const leaving = phase === "leaving";
    return (
      <li key={task.id} className={"grid transition-[grid-template-rows,opacity] duration-700 ease-in-out " + (section.key === "waiting" ? "overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-800 " : "") + (leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100")}>
       <div className={"min-h-0 overflow-hidden" + pendingClassName(pending, task.id)}>
        <RippleSurface
          onClick={function () { openTask(task.id, section.key === "waiting" ? { chat: true } : undefined); }}
          className={"flex cursor-pointer items-center gap-3 px-4 py-4 " + (isSelected ? "bg-indigo-50 dark:bg-indigo-900/20" : section.key === "waiting" && task.unread > 0 ? "bg-indigo-600/[0.025] dark:bg-indigo-400/[0.06]" : "hover:bg-slate-50 dark:hover:bg-white/5")}
        >
        {section.key === "todo" || section.key === "overdue" ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            onPointerDown={function (event) { event.stopPropagation(); }}
            onClick={function (event) { event.stopPropagation(); toggleSelect(task.id); }}
            disabled={isDone}
            aria-label={t("myTasks.select", "Select task")}
            className={"group flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition " + (isDone ? "cursor-default border-emerald-500 bg-emerald-500 text-white" : isSelected ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-400 text-transparent hover:border-indigo-500 hover:text-indigo-500 dark:border-slate-500")}
          >
            <CheckIcon className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
          </button>
        ) : section.key === "waiting" ? (
          <Avatar src={task.lastMessage?.userPic || ""} alt={task.lastMessage?.userName || ""} fallback={getInitials(task.lastMessage?.userName, "?")} size={40} noLightRing />
        ) : section.key === "delegated" ? (
          <ClockIcon className="h-6 w-6 shrink-0 text-slate-400" aria-hidden="true" />
        ) : null}
        <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] text-slate-900 dark:text-slate-100">{task.name}</span>
            <span className={"mt-1 block truncate text-[13px] " + (overdue ? "text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-slate-400")}>{detail}</span>
          </span>
          {section.key === "waiting" && task.unread > 0 ? (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-600 dark:bg-indigo-400" />
          ) : null}
        </div>
        {(section.key === "todo" || section.key === "overdue") && normalizeTaskPriority(task.priority) > 1 ? (
          <PriorityShape priority={task.priority} align="xMaxYMax" className="h-10 w-10 shrink-0 opacity-40" />
        ) : null}
        <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        </RippleSurface>
       </div>
      </li>
    );
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className={"mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-10" + (selectedTasks.length ? " pb-28" : "")}>
        <GreetingSky name={currentUser?.firstName} />

        <TodayAssignments items={assignments.items} onChange={assignments.reload} />
        {approvals.items?.length ? <TodayApprovals items={approvals.items} users={approvals.users} /> : null}

        {sections.map(function (section) {
          const isOverdue = section.key === "overdue";
          const isCollapsible = isOverdue || section.key === "delegated";
          const isOpen = isOverdue ? overdueOpen : delegatedOpen;
          return (
            <section key={section.key} className="mt-8">
              {isCollapsible ? (
                <button type="button" aria-expanded={isOpen} onClick={function () { if (isOverdue) setOverdueOpen(!overdueOpen); else setDelegatedOpen(!delegatedOpen); }} className={"flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-4 text-left font-semibold " + (isOverdue ? "bg-rose-600/[0.06] text-rose-700 dark:bg-rose-400/[0.1] dark:text-rose-300" : "bg-indigo-600/[0.05] text-indigo-700 dark:bg-indigo-400/[0.08] dark:text-indigo-300")}>
                  {isOverdue ? <ClockIcon className="h-5 w-5" /> : <UserGroupIcon className="h-5 w-5" />} <span className="flex-1">{section.title} · {isOverdue ? groups.overdue.length : data.delegatedTotal}</span>{isOpen ? <ChevronUpIcon className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" /> : <ChevronDownIcon className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />}
                </button>
              ) : <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{section.title}{section.key === "waiting" ? ` — ${data.waiting.length}` : null}</h2>}
              {section.key === "todo" ? <div role="tablist" className="mb-3 flex rounded-2xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-slate-800/50">{["today", "tomorrow", "week"].map(function (tab) {
                const label = tab === "week" ? t("myTasks.upcoming", "Next 7 days") : t("myTasks.group." + tab, tab);
                return <button key={tab} type="button" role="tab" aria-selected={taskTab === tab} onClick={function () { setTaskTab(tab); setExpanded(function (prev) { return { ...prev, todo: false }; }); }} className={"flex-1 cursor-pointer rounded-xl px-2 py-2 text-sm font-semibold " + (taskTab === tab ? "bg-indigo-600/[0.05] text-indigo-700 dark:bg-indigo-400/[0.08] dark:text-indigo-300" : "text-slate-500 dark:text-slate-400")}><span className="min-w-0 truncate">{label}</span><span className={"ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs " + (taskTab === tab ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300")}>{groups[tab].length}</span></button>;
              })}</div> : null}
              {section.key === "todo" && !section.rows.length ? <p className="py-3 text-sm text-slate-500 dark:text-slate-400">{taskTab === "today" && groups.overdue.length ? t("myTasks.nothingToday", { count: groups.overdue.length, defaultValue: "Nothing due today. Overdue: {{count}}" }) : t("myTasks.noTasks", "No tasks for this period")}</p> : null}
              {section.rows.length ? <div className={(section.key === "waiting" ? "" : "overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-slate-800/50 ") + (isCollapsible ? "mt-3" : "")}>
                {section.key === "todo" && taskTab === "week" ? <div className="divide-y divide-slate-200 dark:divide-white/10">{Array.from(new Set(section.rows.map(function (task) { return task.dateTo; }))).map(function (day) {
                  return <div key={day}><h3 className="px-4 pt-3 text-sm font-semibold text-slate-500 dark:text-slate-400">{dueText(parseDay(day))}</h3><ul className="divide-y divide-slate-200 dark:divide-white/10">{section.rows.filter(function (task) { return task.dateTo === day; }).map(function (task) { return renderRow(section, task); })}</ul></div>;
                })}</div> : <ul className={section.key === "waiting" ? "space-y-2" : "divide-y divide-slate-200 dark:divide-white/10"}>{section.rows.map(function (task) { return renderRow(section, task); })}</ul>}
                {section.hidden > 0 ? <button type="button" onClick={function () { setExpanded(function (prev) { return { ...prev, [section.key]: true }; }); }} className="w-full cursor-pointer border-t border-slate-200 px-4 py-3 text-left text-sm font-semibold text-indigo-700 hover:underline dark:border-white/10 dark:text-indigo-300">{t("myTasks.more", "Show more: {{total}}", { total: section.hidden })}</button> : null}
              </div> : null}
            </section>
          );
        })}

        {data && sections.length === 0 && !approvals.items?.length && !assignments.items.length ? (
          <div className="mt-8">
            <p className="text-xl font-bold text-slate-900 dark:text-white">{t("myTasks.emptyTitle", "All clear for today")}</p>
            <p className="mt-2 text-slate-500 dark:text-slate-400">{t("myTasks.emptyText", "Nothing is waiting for you right now.")}</p>
          </div>
        ) : null}
        {approvals.items?.length ? null : <TodayApprovals items={approvals.items} users={approvals.users} />}
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">{t("myTasks.lastActivity", "Last Activity")}</h2>
          {recentTasks.length ? <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200 dark:border-white/10 dark:bg-slate-800/50 dark:divide-white/10">
            {recentTasks.map(function (task) { return <li key={task.taskId}><button type="button" onClick={function () { openTask(task.taskId); }} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5"><ClockIcon className="h-5 w-5 shrink-0 text-slate-400" /><span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">{task.taskName}</span><ChevronRightIcon className="h-5 w-5 text-slate-400" /></button></li>; })}
          </ul> : <p className="text-sm text-slate-500 dark:text-slate-400">{t("myTasks.noRecentTasks", "Tasks you open will appear here.")}</p>}
        </section>
        {!data && failed ? (
          <div className="mt-8" role="alert">
            <p className="text-xl font-bold text-slate-900 dark:text-white">{t("myTasks.errorTitle", "Could not load tasks")}</p>
            <button type="button" onClick={reload} className="mt-2 cursor-pointer text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">{t("myTasks.retry", "Try again")}</button>
          </div>
        ) : null}
      </div>
      {selectedTasks.length > 0 && canAct ? (
        <FloatingIsland
          isStatic
          className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-40"
          menuAnchorRef={columnButtonRef}
          isMenuOpen={columnMenuOpen}
          onCloseMenu={function () { setColumnMenuOpen(false); }}
          menuContent={
            <div className="flex flex-col gap-2">
              <p className="px-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{t("project.shell.moveToColumn", "Move to column")}</p>
              <div className="max-h-56 overflow-y-auto flex flex-col gap-1">
                {columnOptions.map(function (column) {
                  return <button key={column.id} type="button" onClick={function () { setColumnTargetId(column.id); }} className={"rounded-xl px-3 py-2 text-sm text-left cursor-pointer " + (column.id === columnTargetId ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-medium" : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200")}>{column.name}</button>;
                })}
              </div>
              <FloatingButton disabled={!columnTargetId || busy} onClick={function () { runBulk(columnTargetId); }}>{t("project.shell.moveToColumn", "Move to column")}</FloatingButton>
            </div>
          }
        >
          <div className="flex max-w-[calc(100vw-3rem)] items-center gap-2 overflow-x-auto">
            {columnOptions.length > 0 ? (
              <FloatingButton buttonRef={columnButtonRef} className={"shrink-0" + (pendingKind === "move" ? " !opacity-100" : "")} disabled={busy} isPressed={columnMenuOpen} onClick={function () { setColumnTargetId(null); setColumnMenuOpen(!columnMenuOpen); }}>
                <ArrowsRightLeftIcon className="h-4 w-4" aria-hidden="true" />
                {pendingKind === "move" ? <PendingLabel kind="move" /> : t("project.shell.moveToColumn", "Move to column")}
              </FloatingButton>
            ) : null}
            <FloatingButton className={"shrink-0" + (pendingKind === "complete" ? " !opacity-100" : "")} disabled={busy || mixedDone} onClick={function () { runBulk(null, !allDone); }}>
              <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
              {pendingKind === "complete" ? <PendingLabel kind="complete" /> : allDone ? t("project.task.header.reopenStage", "Reopen current stage") : t("project.task.header.completeStage", "Mark current stage as done")}
            </FloatingButton>
          </div>
        </FloatingIsland>
      ) : null}
    </div>
  );
}

import { useSyncExternalStore } from "react";

// Открытые окна задач: развёрнутый стек и свёрнутые окна.
// Чат агента живёт отдельно (AgentDock) и только отмечает здесь, что по задаче идёт ответ.
// Полное закрытие задачи — closeOpenTask — этот ответ останавливает.
let items = [];
let activeTaskId = null;
// Название и проект задачи: TaskView может сообщить их раньше, чем окно зарегистрировано.
const info = new Map();
const listeners = new Set();

function emit(next) {
  items = next;
  listeners.forEach(function (fn) { fn(); });
}

function patch(taskId, changes) {
  const id = Number(taskId);
  let touched = false;
  const next = items.map(function (item) {
    if (item.taskId !== id) return item;
    for (const key in changes) {
      if (item[key] !== changes[key]) { touched = true; break; }
    }
    return touched ? Object.assign({}, item, changes) : item;
  });
  if (touched) emit(next);
}

// Окна текущего стека не входят в лимит свёрнутых.
export const MAX_MINIMIZED = 10;

export function registerTaskWindows(taskIds) {
  const missingIds = taskIds.filter((id) => !items.some((item) => item.taskId === id));
  if (missingIds.length) {
    emit(items.concat(missingIds.map((taskId) => ({ taskId, name: "", projectId: 0, ...info.get(taskId), busy: false, completed: false, cancel: null }))));
  }

  const minimized = items.filter((item) => !taskIds.includes(item.taskId));
  const excess = minimized.length - MAX_MINIMIZED;
  if (excess <= 0) return;
  const evictable = minimized.filter((item) => !item.busy).concat(minimized.filter((item) => item.busy));
  evictable.slice(0, excess).forEach((item) => closeOpenTask(item.taskId));
}

// Закрыть все свёрнутые окна; развёрнутое (keepTaskId) остаётся.
export function closeAllMinimizedTasks(keepTaskId) {
  const keep = Number(keepTaskId) || null;
  items.filter(function (it) { return it.taskId !== keep; }).forEach(function (it) {
    closeOpenTask(it.taskId);
  });
}

export function setActiveOpenTask(taskId) {
  activeTaskId = Number(taskId) || null;
  if (activeTaskId) patch(activeTaskId, { completed: false });
}

export function setOpenTaskInfo(taskId, name, projectId) {
  const value = { name: name || "", projectId: Number(projectId) || 0 };
  info.set(Number(taskId), value);
  patch(taskId, value);
}

export function setOpenTaskAgent(taskId, busy, cancel) {
  const id = Number(taskId);
  const item = items.find(function (entry) { return entry.taskId === id; });
  if (!item) return;
  const completed = busy ? false : item.completed || (item.busy && id !== activeTaskId && !!cancel);
  patch(id, { busy: !!busy, completed: !!completed, cancel: cancel || null });
}

export function closeOpenTask(taskId) {
  const id = Number(taskId);
  const item = items.find(function (it) { return it.taskId === id; });
  if (!item) return;
  if (item.busy && typeof item.cancel === "function") {
    try {
      Promise.resolve(item.cancel()).catch(function () {});
    } catch (e) { /* агент мог уже завершиться */ }
  }
  emit(items.filter(function (it) { return it.taskId !== id; }));
}

function subscribe(fn) {
  listeners.add(fn);
  return function () { listeners.delete(fn); };
}

function getSnapshot() { return items; }

export function useOpenTasks() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

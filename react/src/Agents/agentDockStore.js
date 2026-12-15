import { useSyncExternalStore } from "react";

// Где показывать чат агента внутри задачи: в плавающем окне или вкладкой в правой колонке.
// Выбор общий для всех задач и хранится в браузере. Сами разговоры живут в AgentDock:
// TaskView только даёт место под вкладку, и окно чата переезжает туда без перемонтирования.
const STORAGE_KEY = "branzy.agentDock.inTab";

function readInTab() {
  try { return window.localStorage.getItem(STORAGE_KEY) === "1"; } catch (e) { return false; }
}

let state = {
  inTab: readInTab(),
  agent: "",     // подключённый агент; пусто — вкладки нет
  tasks: {},     // задачи, у окна которых есть правая колонка
  slots: {},     // taskId -> { node, shown }
  request: 0,    // задача, которой надо открыть вкладку агента
};
const listeners = new Set();

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach(function (fn) { fn(); });
}

function without(map, key) {
  const next = { ...map };
  delete next[key];
  return next;
}

export function setAgentInTab(inTab, taskId) {
  try { window.localStorage.setItem(STORAGE_KEY, inTab ? "1" : "0"); } catch (e) { /* выбор проживёт до перезагрузки */ }
  set({ inTab: inTab, request: inTab ? Number(taskId) || 0 : 0 });
}

export function getAgentInTab() { return state.inTab; }

export function setDockAgent(agent) {
  if (state.agent !== agent) set({ agent: agent });
}

export function setDockableTask(taskId, dockable) {
  if (!!state.tasks[taskId] === dockable) return;
  set({ tasks: dockable ? { ...state.tasks, [taskId]: true } : without(state.tasks, taskId) });
}

export function setAgentSlot(taskId, node, shown) {
  set({ slots: node ? { ...state.slots, [taskId]: { node: node, shown: shown } } : without(state.slots, taskId) });
}

export function requestAgentTab(taskId) { set({ request: Number(taskId) || 0 }); }

export function clearAgentTabRequest() {
  if (state.request) set({ request: 0 });
}

function subscribe(fn) {
  listeners.add(fn);
  return function () { listeners.delete(fn); };
}

function getSnapshot() { return state; }

export function useAgentDockState() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

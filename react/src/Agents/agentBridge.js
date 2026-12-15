import { useCallback, useEffect, useState } from "react";

// Клиент локального моста (desktop_branzy/bridge/branzy-agent.mjs): CLI-агенты на этом компьютере.
export const BRIDGE_URL = "http://127.0.0.1:47821";
const ACTIVE_KEY = "branzy.agent.active";
const CHANGE_EVENT = "branzy-agent-change";

export const AGENTS = [
  { id: "claude", name: "Claude Code", mark: "CC", loginCmd: "claude auth login" },
  { id: "codex", name: "ChatGPT", mark: "Cx", loginCmd: "codex login" },
];

// Модели, которые можно передать мосту (пустой id = дефолт самого CLI).
export const AGENT_MODELS = {
  claude: [
    { id: "", name: "Default" },
    { id: "opus", name: "Opus" },
    { id: "sonnet", name: "Sonnet" },
    { id: "haiku", name: "Haiku" },
  ],
  codex: [{ id: "", name: "Default" }],
};
const MODEL_KEY = "branzy.agent.model.";
export function getAgentModel(agent) {
  try {
    const saved = localStorage.getItem(MODEL_KEY + agent);
    if (saved !== null) return saved;
  } catch (e) { /* ignore */ }
  return agent === "claude" ? "sonnet" : "";
}
export function setAgentModel(agent, id) {
  try { localStorage.setItem(MODEL_KEY + agent, id || ""); } catch (e) { /* ignore */ }
}
// Свои скиллы, коннекторы и Chrome в чате Branzy (только Claude). По умолчанию выключены:
// с ними стартовый контекст в несколько раз больше.
const USER_TOOLS_KEY = "branzy.agent.userTools";
export function getAgentUserTools() {
  try { return localStorage.getItem(USER_TOOLS_KEY) === "1"; } catch (e) { return false; }
}
export function setAgentUserTools(value) {
  try { localStorage.setItem(USER_TOOLS_KEY, value ? "1" : "0"); } catch (e) { /* ignore */ }
}
const PERMISSION_MODE_KEY = "branzy.agent.permissionMode.";
export function getAgentPermissionMode(agent) {
  try { const mode = localStorage.getItem(PERMISSION_MODE_KEY + agent); return ["ask", "auto", "full"].includes(mode) ? mode : "ask"; } catch (e) { return "ask"; }
}
export function setAgentPermissionMode(agent, mode) {
  try { localStorage.setItem(PERMISSION_MODE_KEY + agent, mode); } catch (e) { /* ignore */ }
}
export function bridgeSupportsPermissionMode(version) {
  const parts = String(version || "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!parts) return false;
  const [major, minor, patch] = parts.slice(1).map(Number);
  return major > 0 || minor > 9 || (minor === 9 && patch >= 4);
}

export function getActiveAgent() {
  try { return localStorage.getItem(ACTIVE_KEY) || null; } catch (e) { return null; }
}
export function setActiveAgent(id) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id); else localStorage.removeItem(ACTIVE_KEY);
  } catch (e) { /* ignore */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  if (liveListeners.size) pollLive(); // чтобы чат открылся сразу, а не на следующем опросе
}

// Выбранный пользователем агент (флаг в localStorage), без оглядки на мост.
export function useChosenAgent() {
  const [agent, setAgent] = useState(getActiveAgent);
  useEffect(function () {
    function sync() { setAgent(getActiveAgent()); }
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return function () {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return agent;
}

// Общий опрос моста для всех, кому нужно знать, доступен ли агент прямо сейчас.
const liveListeners = new Set();
let liveStatus = null; // null — мост недоступен или ещё не ответил
let liveTimer = null;
let liveChecked = false; // был ли уже хоть один ответ (или отказ) от моста
function pollLive() {
  fetchStatus().then(
    function (s) { liveStatus = s; },
    function () { liveStatus = null; }
  ).then(function () { liveChecked = true; liveListeners.forEach(function (fn) { fn(); }); });
}
function subscribeLive(fn) {
  liveListeners.add(fn);
  if (liveListeners.size === 1) { pollLive(); liveTimer = setInterval(pollLive, 5000); }
  return function () {
    liveListeners.delete(fn);
    if (liveListeners.size === 0 && liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  };
}

function useLiveStatus() {
  const [, bump] = useState(0);
  useEffect(function () {
    return subscribeLive(function () { bump(function (n) { return n + 1; }); });
  }, []);
  return liveStatus;
}

// Рабочий агент: выбран пользователем И мост запущен И CLI установлен и авторизован.
export function useActiveAgent() {
  const chosen = useChosenAgent();
  const liveStatus = useLiveStatus();
  if (!chosen || !liveStatus || !liveStatus.agents) return null;
  const st = liveStatus.agents[chosen];
  return st && st.installed && st.loggedIn ? chosen : null;
}

// Подключён ли Branzy MCP у агента. Проверка идёт секунды, поэтому итог помним, пока агент на связи.
// undefined — не проверяли; checking | ok | missing | auth | failed | unknown; unsupported — мост старый.
const MCP_EVENT = "branzy-agent-mcp-change";
const mcpStates = {};
function setMcpState(agent, state) {
  if (mcpStates[agent] === state) return;
  mcpStates[agent] = state;
  window.dispatchEvent(new Event(MCP_EVENT));
}
export function checkMcp(agent) {
  if (mcpStates[agent] === "checking") return;
  setMcpState(agent, "checking");
  fetch(BRIDGE_URL + "/mcp?agent=" + encodeURIComponent(agent)).then(function (res) {
    if (res.status === 404) return { state: "unsupported" };
    if (!res.ok) throw new Error("bridge " + res.status);
    return res.json();
  }).then(
    function (data) { setMcpState(agent, data.state); },
    function () { setMcpState(agent, "unknown"); }
  );
}
export function mcpReady(state) { return state === "ok" || state === "unsupported"; }

// Для персонажа агента и окна подключения: кого выбрали, работает ли он, что с MCP и проверен ли уже мост.
export function useAgentConnection() {
  const chosen = useChosenAgent();
  const agent = useActiveAgent();
  const [, bump] = useState(0);
  useEffect(function () {
    function sync() { bump(function (n) { return n + 1; }); }
    window.addEventListener(MCP_EVENT, sync);
    return function () { window.removeEventListener(MCP_EVENT, sync); };
  }, []);
  const mcp = agent ? mcpStates[agent] : undefined;
  useEffect(function () {
    if (agent && !mcpStates[agent]) checkMcp(agent);
  }, [agent]);
  // Агент отвалился (вышли из аккаунта, выключили мост) — при возвращении проверяем заново.
  useEffect(function () {
    if (chosen && liveChecked && !agent) delete mcpStates[chosen];
  });
  return { chosen: chosen, agent: agent, mcp: mcp, checked: liveChecked };
}

async function call(path, opts) {
  const res = await fetch(BRIDGE_URL + path, opts);
  if (!res.ok) throw new Error("bridge " + res.status);
  return res.json();
}

export function fetchStatus() { return call("/status"); }
export function fetchAgentModels(agent, projectId) { return call("/models?agent=" + encodeURIComponent(agent) + (projectId ? "&projectId=" + encodeURIComponent(projectId) : "")); }
export function startLogin(agent) {
  return call("/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent: agent }) });
}
export function cancelLogin(agent) {
  return call("/login/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent: agent }) });
}
export function logoutAgent(agent) {
  return call("/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent: agent }) });
}
function chatQuery(agent, taskId, projectId, threadId) {
  return "agent=" + encodeURIComponent(agent) + (taskId ? "&taskId=" + encodeURIComponent(taskId) : "&projectId=" + encodeURIComponent(projectId)) + (threadId ? "&threadId=" + encodeURIComponent(threadId) : "");
}
// taskId необязателен: с ним треды принадлежат задаче, без него — проекту.
export function fetchThreads(agent, projectId, taskId) { return call("/threads?" + chatQuery(agent, taskId, projectId)); }
export function createThread(agent, projectId, taskId) {
  return call("/threads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, projectId, taskId }) });
}
export function archiveThread(agent, projectId, threadId, taskId) {
  return call("/threads/archive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, projectId, taskId, threadId }) });
}
export function fetchHistory(agent, taskId, projectId, threadId) {
  return call("/history?" + chatQuery(agent, taskId, projectId, threadId));
}
export function clearHistory(agent, taskId, projectId, threadId) {
  return call("/history?" + chatQuery(agent, taskId, projectId, threadId), { method: "DELETE" });
}
export function rewindChat(agent, taskId, projectId, threadId, index) {
  return call("/rewind", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, taskId, projectId, threadId, index }) });
}
export function cancelChat(agent, taskId, projectId, threadId) {
  return call("/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, taskId, projectId, threadId }) });
}
export function answerPermission(agent, taskId, id, allow, projectId, threadId, answers) {
  return call("/permission", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agent, taskId, projectId, threadId, id, allow, answers }) });
}
export function fetchProjectFolder(projectId) {
  return call("/project-folder?projectId=" + encodeURIComponent(projectId));
}
export function chooseProjectFolder(projectId) {
  return call("/project-folder/choose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId }) });
}
export function clearProjectFolder(projectId) {
  return call("/project-folder?projectId=" + encodeURIComponent(projectId), { method: "DELETE" });
}

// Загрузка вложения в мост: сырые байты, имя в query. Возвращает {id, name, size}.
export async function uploadAttachment(file, signal) {
  const res = await fetch(BRIDGE_URL + "/attachments?name=" + encodeURIComponent(file.name || "file"), {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
    signal: signal,
  });
  if (!res.ok) throw new Error(res.status === 413 ? "too large" : "bridge " + res.status);
  return res.json();
}

// Стрим ответа (SSE поверх fetch). onEvent получает {type: text|tool|done|error}.
export async function streamChat(payload, onEvent, signal) {
  const res = await fetch(BRIDGE_URL + "/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: signal,
  });
  if (!res.ok) throw new Error(res.status === 409 ? "busy" : "bridge " + res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    buf += dec.decode(r.value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
      if (chunk.indexOf("data: ") === 0) {
        try { onEvent(JSON.parse(chunk.slice(6))); } catch (e) { /* ignore */ }
      }
    }
  }
}

// Статус моста с опросом: bridge === null — не запущен.
export function useBridgeStatus(intervalMs) {
  const [state, setState] = useState({ loading: true, bridge: null });
  const refresh = useCallback(function () {
    return fetchStatus().then(
      function (s) { setState({ loading: false, bridge: s }); return s; },
      function () { setState({ loading: false, bridge: null }); return null; }
    );
  }, []);
  useEffect(function () {
    refresh();
    if (!intervalMs) return;
    const t = setInterval(refresh, intervalMs);
    return function () { clearInterval(t); };
  }, [refresh, intervalMs]);
  return { loading: state.loading, bridge: state.bridge, refresh: refresh };
}

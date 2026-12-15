import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdAdd, MdClose, MdPictureInPictureAlt, MdSettings } from "react-icons/md";
import AgentChat from "./AgentChat";
import { archiveThread, cancelChat, createThread, fetchThreads } from "./agentBridge";

// Чат с агентом с несколькими тредами: для задачи, проекта (taskId пуст) и без контекста (projectId "general").
// Треды — вкладки сверху; при открытии выбирается самая последняя.
export default function AgentThreadsChat({ agent, projectId, taskId, title, location, onAgentState, onAttention, onUndock, onSettings }) {
  const { t } = useTranslation();
  const [threadId, setThreadId] = useState(null);
  const [threads, setThreads] = useState([]);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [initialAttempt, setInitialAttempt] = useState(0);
  const [hasMessages, setHasMessages] = useState(false);
  const [error, setError] = useState("");
  const activeTab = useRef(null);

  // Сообщаем окну, работает ли агент и как его остановить (нужно свёрнутой плашке задачи).
  useEffect(function () {
    if (!onAgentState) return;
    onAgentState(busy, function () { return cancelChat(agent, taskId, projectId, threadId); });
  }, [busy, agent, taskId, projectId, threadId, onAgentState]);
  useEffect(function () { return function () { if (onAgentState) onAgentState(false, null); }; }, [onAgentState]);

  const reload = useCallback(function () {
    return fetchThreads(agent, projectId, taskId).then(function (result) {
      setThreads(result.threads || []); return result.threads || [];
    }, function () { return null; });
  }, [agent, projectId, taskId]);

  useEffect(function () {
    let active = true;
    fetchThreads(agent, projectId, taskId).then(function (result) {
      if (!active) return;
      const items = result.threads || [];
      setThreads(items);
      if (items.length) setThreadId(items[items.length - 1].id);
      setError(""); setInitialized(true);
    }, function () { if (active) setError(t("agentThreadsLoadError", "Could not load history. Restart or update the bridge.")); });
    return function () { active = false; };
  }, [agent, projectId, taskId, t, initialAttempt]);

  // Название вкладки берётся из первого сообщения: обновляем список, когда оно появилось.
  useEffect(function () { if (initialized && hasMessages) reload(); }, [hasMessages, initialized, reload]);

  useEffect(function () {
    if (activeTab.current && activeTab.current.scrollIntoView) activeTab.current.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [threadId, threads.length]);

  async function create() {
    if (!hasMessages || busy || creating) return;
    setCreating(true); setError("");
    try {
      const result = await createThread(agent, projectId, taskId);
      setHasMessages(false); setThreadId(result.id); await reload();
    } catch (e) { setError(t("agentThreadsCreateError", "Could not create a thread. Restart or update the bridge.")); }
    finally { setCreating(false); }
  }

  async function archive(id) {
    if (busy || creating || archiving) return;
    setArchiving(true); setError("");
    try {
      const result = await archiveThread(agent, projectId, id, taskId);
      await reload();
      if (id === threadId) { setHasMessages(false); setThreadId(result.nextId); }
    } catch (e) { setError(t("agentThreadArchiveError", "Could not archive the chat.")); }
    finally { setArchiving(false); }
  }

  function select(id) {
    if (id === threadId) return;
    setHasMessages(false); setThreadId(id);
  }

  if (!initialized) return <div className="p-4 text-sm text-slate-500" role={error ? "alert" : "status"}>
    {error || t("messages.loading", "Loading...")}
    {error ? <button type="button" className="ml-2 underline" onClick={function () { setError(""); setInitialAttempt(function (value) { return value + 1; }); }}>{t("projectsPage.retry", "Try again")}</button> : null}
  </div>;

  const locked = busy || creating || archiving;
  return <div className="flex h-full min-h-0 w-full flex-col">
    <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 px-3 pt-2 dark:border-slate-700">
      <div role="tablist" className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto">
        {threads.map(function (thread) {
          const on = thread.id === threadId;
          return <div key={thread.id || "default"} ref={on ? activeTab : null} className={"group flex shrink-0 items-center rounded-t-lg border border-b-0 " + (on ? "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900" : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800")}>
            <button type="button" role="tab" aria-selected={on} disabled={archiving} onClick={function () { select(thread.id); }} className={"max-w-[11rem] truncate py-1.5 pl-3 pr-1 text-left text-sm " + (on ? "font-medium text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-300")}>{thread.title || <MdAdd className="h-4 w-4" aria-label={t("agentThreadUntitled", "New chat")} />}</button>
            <button type="button" disabled={locked} onClick={function () { archive(thread.id); }} aria-label={t("agentThreadArchive", "Archive chat")} title={t("agentThreadArchive", "Archive chat")} className="mr-1 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-40 dark:hover:bg-slate-700 dark:hover:text-slate-100"><MdClose className="h-4 w-4" /></button>
          </div>;
        })}
      </div>
      <button type="button" disabled={locked || !hasMessages} onClick={create} aria-label={t("agentThreadCreate", "New Chat")} title={t("agentThreadCreate", "New Chat")} className="mb-1 shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"><MdAdd className="h-5 w-5" /></button>
      {onSettings ? <button type="button" aria-haspopup="menu" onClick={onSettings} aria-label={t("agentDockSettings", "Agent settings")} title={t("agentDockSettings", "Agent settings")} className="mb-1 shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><MdSettings className="h-5 w-5" /></button> : null}
      {onUndock ? <button type="button" onClick={onUndock} aria-label={t("agentDockFloat", "Open in floating window")} title={t("agentDockFloat", "Open in floating window")} className="mb-1 shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"><MdPictureInPictureAlt className="h-5 w-5" /></button> : null}
    </div>
    {error ? <p role="alert" className="px-4 pt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    <div className="min-h-0 w-full flex-1"><AgentChat key={threadId || "default"} agent={agent} taskId={taskId} projectId={projectId} threadId={threadId} title={title} location={location} onAttention={onAttention} onBusyChange={setBusy} onHistoryChange={setHasMessages} /></div>
  </div>;
}

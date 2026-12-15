import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MdArrowBack, MdClose, MdFace, MdLink, MdSettings } from "react-icons/md";
import AgentThreadsChat from "./AgentThreadsChat";
import AgentIcon from "./AgentIcon";
import SplitViewIcon from "./SplitViewIcon";
import { clearAgentTabRequest, requestAgentTab, setAgentInTab, setDockAgent, useAgentDockState } from "./agentDockStore";
import AgentConnect, { AvatarPicker } from "./AgentConnect";
import ContextMenu from "../Components/ContextMenu";
import PixelBuddy, { useAvatar } from "./PixelBuddy";
import { AGENTS, mcpReady, useAgentConnection } from "./agentBridge";
import "../AI/connection-page.css";
import "./agent-page.css";
import { useProject } from "../Project/ProjectContext";
import { setOpenTaskAgent, useOpenTasks } from "../Project/Task/openTasksStore";

// Страницы, на которых человек работает с конкретным проектом.
const PROJECT_PATHS = ["/web_app/tasks", "/web_app/project-settings"];
// Сколько простаивающих разговоров держим смонтированными, чтобы не терять набранный текст.
const IDLE_SESSIONS = 2;

// С чем сейчас работает человек: открытая задача важнее проекта под ней.
function useAgentContext(projects) {
  const { t } = useTranslation();
  const location = useLocation();
  const projectContext = useProject() || {};
  const openTasks = useOpenTasks();
  const params = new URLSearchParams(location.search);
  const taskId = Number(params.get("task")) || 0;
  // Только «где мы»: остальное агент читает сам через MCP.
  const place = { page: location.pathname };

  if (taskId) {
    const task = openTasks.find(function (item) { return item.taskId === taskId; }) || {};
    return {
      key: "task:" + taskId,
      kind: t("agentDockTask", "Task"),
      name: task.name || "#" + taskId,
      title: task.name || "",
      taskId: taskId,
      projectId: task.projectId || 0,
      ready: !!task.projectId,
      location: place,
    };
  }
  const projectId = PROJECT_PATHS.indexOf(location.pathname) >= 0 ? Number(projectContext.projectId) || 0 : 0;
  if (projectId) {
    const project = projects.find(function (item) { return Number(item.id) === projectId; });
    const name = project && project.isMyTasks
      ? t("navigation.leftMenu.work.myTasks", "My tasks")
      : (project && project.name) || "";
    return { key: "project:" + projectId, kind: t("agentDockProject", "Project"), name: name || "#" + projectId, title: name, projectId: projectId, ready: true,
      location: { ...place, view: params.get("view"), phaseId: params.get("phase") } };
  }
  // Мост различает разговор без проекта по projectId "general".
  return { key: "general", kind: "", name: t("agentDockNoContext", "No context"), title: "", projectId: "general", ready: true, location: place };
}

// Узел, в котором живёт разговор. Он переезжает между плавающим окном и вкладкой задачи,
// а React внутри не перемонтируется: ответ агента и набранный текст не теряются.
function useMovableHost(target) {
  const [host] = useState(function () {
    const node = document.createElement("div");
    node.addEventListener("scroll", function (e) {
      const el = e.target;
      el.agentScroll = { top: el.scrollTop, bottom: el.scrollHeight - el.scrollTop - el.clientHeight <= 2 };
    }, true);
    return node;
  });
  useLayoutEffect(function () {
    if (!target || host.parentNode === target) return;
    target.appendChild(host);
    // Перенос узла сбрасывает прокрутку — возвращаем.
    host.querySelectorAll("*").forEach(function (el) {
      if (el.agentScroll) el.scrollTop = el.agentScroll.bottom ? el.scrollHeight : el.agentScroll.top;
    });
  }, [host, target]);
  useEffect(function () { return function () { host.remove(); }; }, [host]);
  return host;
}

function Session({ session, location, visible, target, onState, onUndock, onSettings, onEscape }) {
  const { key, agent: sessionAgent, taskId, projectId, title } = session;
  const reportState = useCallback(function (busy, cancel) {
    if (taskId) setOpenTaskAgent(taskId, busy, cancel);
    onState(key, { busy: busy });
  }, [key, taskId, onState]);
  const reportAttention = useCallback(function (waiting) { onState(key, { waiting: waiting }); }, [key, onState]);
  const host = useMovableHost(target);
  host.className = visible ? "h-full" : "hidden";
  return createPortal(
    <div className="h-full" onKeyDown={onEscape}>
      <AgentThreadsChat agent={sessionAgent} taskId={taskId} projectId={projectId} title={title} location={location} onAgentState={reportState} onAttention={reportAttention} onUndock={onUndock} onSettings={onSettings} />
    </div>,
    host,
  );
}

// Персонаж агента (только во второй колонке) и плавающее окно справа от него: чат, а без подключённого агента — подключение.
// Без колонки всё прячется, но не размонтируется: разговоры и работающий агент остаются. Разговор свой у каждой задачи, проекта и «без контекста».
export default function AgentDock({ projects, panelShown }) {
  const { t } = useTranslation();
  const { chosen, agent, mcp, checked } = useAgentConnection();
  const avatar = useAvatar(chosen);
  const [view, setView] = useState(null); // null — чат или подключение; "connection" | "avatar" — выбрано в меню настроек
  const [menuAnchor, setMenuAnchor] = useState(null);
  const closeMenu = useCallback(function () { setMenuAnchor(null); }, []);
  const context = useAgentContext(projects);
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [states, setStates] = useState({});
  const statesRef = useRef(states);
  statesRef.current = states;
  const visibleRef = useRef(null);
  const ready = !!agent && mcpReady(mcp);
  const showChat = ready && !view;
  const showAvatar = view === "avatar";
  const sessionKey = chosen + "|" + context.key;
  const dock = useAgentDockState();
  const slot = dock.inTab && ready ? dock.slots[context.taskId] : null;
  const inTab = !!slot;
  // Пока чат во вкладке, окно показывает только настройки, выбранные из её шестерёнки.
  const windowOpen = open && (inTab ? !!view : panelShown);
  const chatShown = inTab ? slot.shown : windowOpen && showChat;
  const closeWindow = function () { setOpen(false); if (inTab) setView(null); };
  const openMenu = function (e) { const rect = e.currentTarget.getBoundingClientRect(); setMenuAnchor({ x: rect.right, y: rect.bottom }); };
  const openView = function (next) { setView(next); setOpen(true); };
  const canDock = showChat && !!dock.tasks[context.taskId];
  const [body, setBody] = useState(null);
  visibleRef.current = chatShown ? sessionKey : null;
  const windowRef = useRef(null);
  const meta = AGENTS.find(function (a) { return a.id === chosen; }) || AGENTS[0];
  const mcpBroken = !!agent && !ready && !!mcp && mcp !== "checking";
  const disconnected = !chosen || (checked && !agent) || mcpBroken;
  const connectLabel = mcpBroken ? t("agentDockConnectMcp", "Connect Branzy MCP") : t("agentDockConnect", "Connect agent");

  useEffect(function () { setDockAgent(ready ? chosen : ""); }, [ready, chosen]);
  // Чат уехал во вкладку — плавающее окно закрываем, чтобы оно не всплыло в проекте.
  useEffect(function () { if (inTab) setOpen(false); }, [inTab]);
  useEffect(function () { if (dock.request && dock.request !== context.taskId) clearAgentTabRequest(); }, [dock.request, context.taskId]);

  // Сменили агента — возвращаемся в чат и забываем отметки прежнего.
  useEffect(function () {
    setView(null);
    setStates({});
  }, [chosen]);

  const onState = useCallback(function (key, patch) {
    setStates(function (prev) {
      const current = prev[key] || {};
      const next = { ...current, ...patch };
      // Ответ пришёл, пока разговор не на экране, — отмечаем на персонаже.
      if (patch.busy === false && current.busy && visibleRef.current !== key) next.done = true;
      if (patch.busy) next.done = false;
      if (next.busy === current.busy && next.waiting === current.waiting && next.done === current.done) return prev;
      return { ...prev, [key]: next };
    });
  }, []);

  useEffect(function () {
    if (!(inTab ? slot.shown : open && showChat) || !context.ready) return;
    setSessions(function (prev) {
      const session = { key: sessionKey, agent: chosen, taskId: context.taskId, projectId: context.projectId, title: context.title };
      const others = prev.filter(function (s) { return s.agent === chosen && s.key !== sessionKey; });
      const isBusy = function (s) { const state = statesRef.current[s.key]; return !!(state && (state.busy || state.waiting)); };
      const idle = others.filter(function (s) { return !isBusy(s); }).slice(-IDLE_SESSIONS);
      return others.filter(function (s) { return isBusy(s) || idle.indexOf(s) >= 0; }).concat([session]);
    });
  }, [inTab, chatShown, open, showChat, chosen, sessionKey, context.ready, context.taskId, context.projectId, context.title]);

  useEffect(function () {
    if (!chatShown) return;
    setStates(function (prev) {
      return prev[sessionKey] && prev[sessionKey].done ? { ...prev, [sessionKey]: { ...prev[sessionKey], done: false } } : prev;
    });
  }, [chatShown, sessionKey, states]);

  const all = Object.values(states);
  const busy = all.some(function (s) { return s.busy; });
  const badge = all.some(function (s) { return s.waiting; }) ? "!" : busy ? "…" : all.some(function (s) { return s.done; }) ? "✓" : "";
  const openLabel = disconnected ? connectLabel : t("agentDockOpen", "Chat with {{name}}", { name: meta.name });
  const current = sessions.some(function (s) { return s.key === sessionKey; });
  const bubbleKind = disconnected ? t("agentDockNotConnected", "Not connected") : context.kind;
  const bubbleName = disconnected ? connectLabel : context.name;
  const bubbleTitle = (bubbleKind ? bubbleKind + ": " : "") + bubbleName;
  const headerButton = "cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <>
      {panelShown ? <div className="pointer-events-none absolute bottom-0 left-20 flex w-60 flex-col items-center px-2 pb-3">
        <button type="button" onClick={function () { if (inTab) requestAgentTab(context.taskId); else setOpen(function (value) { return !value; }); }}
          aria-label={disconnected ? bubbleTitle : openLabel + ". " + bubbleTitle} aria-expanded={inTab ? slot.shown : open}
          title={bubbleTitle}
          className="group pointer-events-auto flex max-w-full cursor-pointer flex-col items-center rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
          <span className="relative mb-2 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-center shadow-sm dark:border-white/15 dark:bg-gray-800">
            {bubbleKind ? <span className="block text-[10px] leading-3 text-slate-400 dark:text-slate-500">{bubbleKind}</span> : null}
            <span className={"block truncate text-xs font-medium " + (disconnected ? "text-indigo-600 dark:text-indigo-400" : "text-slate-700 dark:text-slate-200")}>{bubbleName}</span>
            <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-slate-200 bg-white dark:border-white/15 dark:bg-gray-800" aria-hidden="true" />
          </span>
          <span className="relative">
            <PixelBuddy avatar={avatar} busy={busy} className="h-[68px] w-16 transition-transform duration-150 group-hover:-translate-y-0.5" />
            {badge ? <span role="status" className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold leading-4 text-white">{badge}</span> : null}
          </span>
          <span className="h-0.5 w-20 max-w-full rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
        </button>
      </div> : null}

      {createPortal(
        <div ref={windowRef} role="dialog" aria-label={openLabel}
          onKeyDown={function (e) { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); if (menuAnchor) closeMenu(); else closeWindow(); } }}
          style={{ left: "20.5rem", width: "min(31rem, calc(100vw - 21rem))", height: "min(42rem, calc(100dvh - 1.5rem))" }}
          className={"fixed bottom-3 z-[121] hidden flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-gray-900 shadow-2xl md:flex dark:border-slate-700 dark:bg-gray-900 dark:text-slate-300 " + (windowOpen ? "" : "invisible")}>
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 pl-4 pr-2 dark:border-slate-700">
            {!inTab && (showAvatar || (ready && view)) ? <button type="button" onClick={function () { setView(null); }} aria-label={t("agentDockBack", "Back")} title={t("agentDockBack", "Back")} className={"-ml-2 " + headerButton}><MdArrowBack className="h-5 w-5" /></button> : null}
            {showChat ? <AgentIcon agent={chosen} /> : null}
            <span className="shrink-0 text-sm font-semibold">{showChat ? meta.name : showAvatar ? t("agentAvatarTitle", "Avatar") : ready ? t("agentDockConnector", "Connector") : connectLabel}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-500 dark:text-slate-400">{showChat ? (context.kind ? context.kind + ": " : "") + context.name : ""}</span>
            <button type="button" aria-haspopup="menu" aria-expanded={!!menuAnchor} aria-label={t("agentDockSettings", "Agent settings")} title={t("agentDockSettings", "Agent settings")} className={headerButton}
              onClick={openMenu}><MdSettings className="h-5 w-5" /></button>
            {canDock ? <button type="button" onClick={function () { setAgentInTab(true, context.taskId); }} aria-label={t("agentDockToTab", "Show in task tab")} title={t("agentDockToTab", "Show in task tab")} className={headerButton}><SplitViewIcon className="h-5 w-5" /></button> : null}
            <button type="button" onClick={closeWindow} aria-label={t("agentDockClose", "Close chat")} title={t("agentDockClose", "Close chat")} className={headerButton}><MdClose className="h-5 w-5" /></button>
          </div>
          <div className="min-h-0 flex-1">
            <div ref={setBody} className="contents" />
            {windowOpen && showChat && !current ? <p role="status" className="p-4 text-sm text-slate-500">{t("messages.loading", "Loading...")}</p> : null}
            {windowOpen && !showChat && !showAvatar ? (
              <div className="ai-connection-page agent-page agent-connect-window">
                <div>
                  <h2 className="agent-connect-title">{t("agentDockConnectTitle", "Work with an AI agent in Branzy")}</h2>
                  <p>{t("agentDockConnectText", "Turn on Branzy Bridge, choose Claude Code or Codex and connect Branzy MCP.")}</p>
                  <AgentConnect onNavigate={function () { setOpen(false); }} />
                </div>
              </div>
            ) : null}
            {windowOpen && showAvatar ? (
              <div className="ai-connection-page agent-page agent-connect-window">
                <div>
                  <h2 className="agent-connect-title">{t("agentAvatarHeading", "Choose your agent’s avatar")}</h2>
                  <p>{t("agentAvatarText", "It sits in the left column and opens this window.")}</p>
                  <AvatarPicker />
                </div>
              </div>
            ) : null}
          </div>
          {/* Окно лежит выше обычного меню (z-120), поэтому поднимаем его. */}
          <ContextMenu isOpen={!!menuAnchor && (windowOpen || inTab)} anchorPoint={menuAnchor} onClose={closeMenu} closeOnScroll={false} className="!z-[130]"
            items={[
              { id: "connection", label: t("agentDockConnector", "Connector"), icon: <MdLink className="h-4 w-4" />, onClick: function () { openView("connection"); } },
              { id: "avatar", label: t("agentAvatarTitle", "Avatar"), icon: <MdFace className="h-4 w-4" />, onClick: function () { openView("avatar"); } },
            ]} />
        </div>,
        document.body,
      )}

      {sessions.filter(function (s) { return s.agent === chosen; }).map(function (session) {
        const isCurrent = session.key === sessionKey;
        const taskSlot = dock.inTab && ready && session.taskId ? dock.slots[session.taskId] : null;
        return <Session key={session.key} session={session} location={isCurrent ? context.location : undefined}
          target={taskSlot ? taskSlot.node : body} visible={taskSlot ? true : showChat && isCurrent} onState={onState}
          onUndock={taskSlot ? function () { setAgentInTab(false); setView(null); setOpen(true); } : undefined}
          onSettings={taskSlot ? openMenu : undefined}
          onEscape={taskSlot ? undefined : function (e) { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); setOpen(false); } }} />;
      })}
    </>
  );
}

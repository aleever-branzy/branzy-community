import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdFolderOpen, MdSend, MdStop, MdExpandMore, MdUndo, MdMic, MdAttachFile, MdClose, MdSecurity } from "react-icons/md";
import AgentMarkdown from "./AgentTaskCards";
import AgentIcon from "./AgentIcon";
import AgentQuestionCard from "./AgentQuestionCard";
import { AGENTS, getAgentModel, setAgentModel, getAgentPermissionMode, setAgentPermissionMode, getAgentUserTools, setAgentUserTools, bridgeSupportsPermissionMode, fetchAgentModels, fetchHistory, streamChat, cancelChat, rewindChat, answerPermission, uploadAttachment, fetchProjectFolder, chooseProjectFolder, clearProjectFolder, useBridgeStatus } from "./agentBridge";
import { startVoiceCapture } from "./voiceInput";

// Чат с CLI-агентом в плавающем окне (AgentDock). Агент получает контекст от моста
// и сам ходит в Branzy MCP — повторять «найди задачу» не нужно.
// Пульсирующая точка во вкладке браузера (favicon + заголовок), пока агент работает.
let busyCount = 0;
let busyTimer = null;
let savedTitle = "";
let savedIcons = null;
function setFavicon(href) {
  let link = document.querySelector("link[rel~='icon']");
  if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
  link.href = href;
}
function startTabPulse() {
  savedTitle = document.title.replace(/^[●○] /, "");
  const link = document.querySelector("link[rel~='icon']");
  savedIcons = link ? { href: link.href, created: false } : { href: "", created: true };
  const base = new Image();
  let ready = false;
  base.onload = function () { ready = true; };
  if (savedIcons.href) base.src = savedIcons.href;
  let on = true;
  function tick() {
    const c = document.createElement("canvas");
    c.width = 32; c.height = 32;
    const g = c.getContext("2d");
    if (ready) g.drawImage(base, 0, 0, 32, 32);
    if (on) { g.fillStyle = "#6366f1"; g.beginPath(); g.arc(23, 9, 8, 0, Math.PI * 2); g.fill(); }
    try { setFavicon(c.toDataURL("image/png")); } catch (e) { /* tainted canvas */ }
    document.title = (on ? "● " : "○ ") + savedTitle;
    on = !on;
  }
  tick();
  busyTimer = setInterval(tick, 700);
}
function stopTabPulse() {
  clearInterval(busyTimer); busyTimer = null;
  document.title = savedTitle;
  if (savedIcons && savedIcons.href) setFavicon(savedIcons.href);
}
function useTabPulse(active) {
  useEffect(function () {
    if (!active) return undefined;
    if (busyCount++ === 0) startTabPulse();
    return function () { if (--busyCount === 0) stopTabPulse(); };
  }, [active]);
}

function AgentElapsedTime({ startedAt, label }) {
  const [now, setNow] = useState(Date.now);
  useEffect(function () {
    setNow(Date.now());
    const timer = setInterval(function () { setNow(Date.now()); }, 1000);
    return function () { clearInterval(timer); };
  }, [startedAt]);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const time = (hours ? hours + ":" + String(minutes).padStart(2, "0") : String(minutes)) + ":" + String(seconds % 60).padStart(2, "0");
  return <div className="px-1 pb-1 text-xs text-slate-500 dark:text-slate-400">{label} · {time}</div>;
}

export default function AgentChat({ agent, taskId, projectId, threadId, title, location, onBusyChange, onHistoryChange, onAttention }) {
  const { t } = useTranslation();
  const { loading, bridge } = useBridgeStatus(5000);
  const [messages, setMessages] = useState([]);
  const [historyState, setHistoryState] = useState({ key: null, status: "loading" });
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const editorRef = useRef(null);
  const folderMenuRef = useRef(null);
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [folder, setFolder] = useState(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderError, setFolderError] = useState("");
  const modelMenuRef = useRef(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [model, setModel] = useState(function () { return getAgentModel(agent); });
  const permissionMenuRef = useRef(null);
  const [permissionMenuOpen, setPermissionMenuOpen] = useState(false);
  const [permissionMode, setPermissionMode] = useState(function () { return getAgentPermissionMode(agent); });
  const [userTools, setUserTools] = useState(getAgentUserTools);
  const [codexModels, setCodexModels] = useState([]);
  const [modelsStatus, setModelsStatus] = useState("idle");
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(null);
  const [stopping, setStopping] = useState(false);
  const [tools, setTools] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [permissionError, setPermissionError] = useState("");
  // Голосовой ввод (Soniox): idle | starting | recording | finishing
  const [voicePhase, setVoicePhase] = useState("idle");
  const [voiceNote, setVoiceNote] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [attachError, setAttachError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const voiceRef = useRef(null);
  const voiceBaseRef = useRef("");
  const mountedRef = useRef(true);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const followBottomRef = useRef(true);
  const meta = AGENTS.find(function (a) { return a.id === agent; }) || AGENTS[0];
  const st = bridge && bridge.agents ? bridge.agents[agent] : null;
  const historyKey = JSON.stringify([agent, taskId, projectId, threadId]);
  const historyStatus = historyState.key === historyKey ? historyState.status : "loading";

  useEffect(function () {
    let dead = false;
    followBottomRef.current = true;
    setMessages([]);
    setBusy(false);
    setStartedAt(null);
    setPermissions([]);
    setHistoryState({ key: historyKey, status: "loading" });
    fetchHistory(agent, taskId, projectId, threadId).then(function (h) {
      if (!dead) {
        const history = h.messages || [];
        const lastUser = [...history].reverse().find(function (m) { return m.role === "user"; });
        setMessages(history); setBusy(!!h.busy); setStartedAt(h.busy ? (lastUser && lastUser.at) || Date.now() : null); setPermissions(h.permissions || []); setHistoryState({ key: historyKey, status: "loaded" });
      }
    }, function () {
      if (!dead) setHistoryState({ key: historyKey, status: "error" });
    });
    return function () { dead = true; };
  }, [agent, taskId, projectId, threadId, historyKey, historyAttempt]);

  useEffect(function () {
    mountedRef.current = true;
    return function () {
      mountedRef.current = false;
      if (voiceRef.current) { voiceRef.current.cancel(); voiceRef.current = null; }
    };
  }, []);

  useEffect(function () { if (!busy) setStopping(false); }, [busy]);
  useTabPulse(busy);
  useEffect(function () { if (onBusyChange) onBusyChange(busy); }, [busy, onBusyChange]);
  const waiting = permissions.length > 0;
  useEffect(function () { if (onAttention) onAttention(waiting); }, [waiting, onAttention]);
  useEffect(function () { if (onHistoryChange) onHistoryChange(historyStatus === "loaded" && messages.length > 0); }, [historyStatus, messages.length, onHistoryChange]);

  useEffect(function () {
    if (!busy || abortRef.current) return undefined;
    let active = true;
    const timer = setInterval(function () {
      fetchHistory(agent, taskId, projectId, threadId).then(function (h) {
        if (active) { setMessages(h.messages || []); setPermissions(h.permissions || []); setBusy(!!h.busy); }
      }).catch(function () { /* retry on the next poll */ });
    }, 2000);
    return function () { active = false; clearInterval(timer); };
  }, [busy, agent, taskId, projectId, threadId]);

  useLayoutEffect(function () {
    const el = scrollRef.current;
    if (el && followBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, busy, tools, permissions, historyStatus]);

  useEffect(function () {
    const editor = editorRef.current;
    if (!editor) return;
    editor.style.height = "auto";
    editor.style.height = Math.min(editor.scrollHeight, 260) + "px";
  }, [draft]);

  useEffect(function () {
    let dead = false;
    setFolder(null);
    setFolderError("");
    function refreshFolder() {
      if (projectId) fetchProjectFolder(projectId).then(function (value) {
        if (!dead) { setFolder(value); setFolderError(""); }
      }, function () {
        if (!dead) setFolderError(t("agentFolderLoadError", "Could not load the project folder. Update or restart the bridge."));
      });
    }
    refreshFolder();
    window.addEventListener("focus", refreshFolder);
    window.addEventListener("branzy-project-folder-change", refreshFolder);
    return function () { dead = true; window.removeEventListener("focus", refreshFolder); window.removeEventListener("branzy-project-folder-change", refreshFolder); };
  }, [projectId, bridge && bridge.version, t]);

  useEffect(function () {
    if (!folderMenuOpen) return undefined;
    function dismiss(event) {
      if (folderMenuRef.current && !folderMenuRef.current.contains(event.target)) setFolderMenuOpen(false);
    }
    document.addEventListener("mousedown", dismiss);
    return function () { document.removeEventListener("mousedown", dismiss); };
  }, [folderMenuOpen]);

  useEffect(function () { setModel(getAgentModel(agent)); setCodexModels([]); setModelsStatus("idle"); setPermissionMode(getAgentPermissionMode(agent)); setPermissionMenuOpen(false); }, [agent]);

  useEffect(function () {
    if (!permissionMenuOpen) return undefined;
    function dismiss(event) { if (permissionMenuRef.current && !permissionMenuRef.current.contains(event.target)) setPermissionMenuOpen(false); }
    document.addEventListener("mousedown", dismiss);
    return function () { document.removeEventListener("mousedown", dismiss); };
  }, [permissionMenuOpen]);

  useEffect(function () {
    if (!modelMenuOpen) return undefined;
    let active = true;
    setModelsStatus("loading");
    setCodexModels([]);
    fetchAgentModels(agent, projectId).then(function (result) {
      if (active) { setCodexModels(Array.isArray(result.models) ? result.models : []); setModelsStatus("loaded"); }
    }, function () { if (active) { setCodexModels([]); setModelsStatus("error"); } });
    return function () { active = false; };
  }, [agent, modelMenuOpen, projectId, folder && folder.path]);

  useEffect(function () {
    if (!modelMenuOpen) return undefined;
    function dismiss(event) {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target)) setModelMenuOpen(false);
    }
    document.addEventListener("mousedown", dismiss);
    return function () { document.removeEventListener("mousedown", dismiss); };
  }, [modelMenuOpen]);

  const defaultModel = { id: "", name: "Default" };
  const modelOptions = codexModels.some(function (m) { return !m.id; }) ? codexModels : [defaultModel].concat(codexModels);
  const modelMeta = modelOptions.find(function (m) { return m.id === model; }) || (model ? { id: model, name: model } : modelOptions[0]);
  function modelLabel(m) { return m.id ? m.name : t("agentModelDefault", "Default model"); }
  function pickModel(id) { setModel(id); setAgentModel(agent, id); setModelMenuOpen(false); }
  const permissionModes = [
    { id: "ask", label: t("agentModeAsk", "Ask me"), description: t("agentModeAskDescription", "Show permission requests in chat.") },
    { id: "auto", label: t("agentModeAuto", "Automatic review"), description: agent === "claude" ? t("agentModeAutoClaudeDescription", "Claude Code checks actions automatically and may block them.") : t("agentModeAutoCodexDescription", "Codex reviews requests automatically and may reject them.") },
    { id: "full", label: t("agentModeFull", "Full access"), description: agent === "codex" ? t("agentModeFullCodexDescription", "Runs commands and changes files without approval or sandbox restrictions.") : t("agentModeFullClaudeDescription", "Claude Code bypasses permission checks; configured sandbox rules may still apply.") },
  ];
  const selectedPermissionMode = permissionModes.find(function (m) { return m.id === permissionMode; }) || permissionModes[0];
  const needsBridgeUpdate = !!bridge && !bridgeSupportsPermissionMode(bridge.version);
  function pickPermissionMode(id) { setPermissionMode(id); setAgentPermissionMode(agent, id); setPermissionMenuOpen(false); }

  async function updateFolder(clear) {
    setFolderBusy(true);
    setFolderError("");
    try {
      const value = clear ? await clearProjectFolder(projectId) : await chooseProjectFolder(projectId);
      setFolder(value);
      if (!value.cancelled) window.dispatchEvent(new Event("branzy-project-folder-change"));
      setFolderMenuOpen(false);
    } catch (e) {
      setFolderError(t("agentFolderChooseError", "Could not select the project folder."));
    } finally { setFolderBusy(false); }
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setAttachError("");
    for (const file of files) {
      const key = Math.random().toString(36).slice(2);
      setAttachments(function (a) { return a.concat([{ key: key, name: file.name || "file", status: "uploading" }]); });
      try {
        const r = await uploadAttachment(file);
        if (!mountedRef.current) return;
        setAttachments(function (a) { return a.map(function (x) { return x.key === key ? { ...x, status: "done", id: r.id, name: r.name } : x; }); });
      } catch (e) {
        if (!mountedRef.current) return;
        setAttachments(function (a) { return a.filter(function (x) { return x.key !== key; }); });
        setAttachError(e && e.message === "too large"
          ? t("agentAttachTooLarge", "The file is too large (limit 50 MB).")
          : t("agentAttachFailed", "Could not attach the file. Update or restart the bridge."));
      }
    }
  }

  function removeAttachment(key) {
    setAttachments(function (a) { return a.filter(function (x) { return x.key !== key; }); });
  }

  const uploading = attachments.some(function (a) { return a.status === "uploading"; });
  const readyFiles = attachments.filter(function (a) { return a.status === "done"; });
  const canSend = (!!draft.trim() || readyFiles.length > 0) && !uploading;

  async function send() {
    const text = draft.trim();
    if (!canSend || busy || folderBusy || needsBridgeUpdate || voicePhase !== "idle" || (folder && !folder.available) || historyStatus !== "loaded") return;
    followBottomRef.current = true;
    const sentFiles = readyFiles;
    setDraft("");
    setAttachments([]);
    setAttachError("");
    setBusy(true);
    setStartedAt(Date.now());
    setTools([]);
    setPermissions([]);
    setPermissionError("");
    setMessages(function (m) { return m.concat([{ role: "user", text: text, files: sentFiles.map(function (f) { return { name: f.name }; }) }, { role: "assistant", text: "", streaming: true }]); });
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    function patch(fn) {
      setMessages(function (m) {
        const copy = m.slice();
        const last = copy[copy.length - 1];
        if (last && last.streaming) copy[copy.length - 1] = fn(last);
        return copy;
      });
    }
    try {
      await streamChat({ agent: agent, taskId: taskId, projectId: projectId, threadId: threadId, title: title, message: text, location: location, userTools: getAgentUserTools(), attachments: sentFiles.map(function (f) { return { id: f.id }; }), model: model || undefined, permissionMode: permissionMode }, function (ev) {
        if (ev.type === "text") patch(function (l) { return { ...l, text: l.text + ev.delta }; });
        else if (ev.type === "image") patch(function (l) { return { ...l, images: (l.images || []).concat([ev.data]) }; });
        else if (ev.type === "tool") setTools(function (x) { return x.concat([ev.name]); });
        else if (ev.type === "permission") setPermissions(function (x) { return x.concat([ev]); });
        else if (ev.type === "permission_resolved") setPermissions(function (x) { return x.filter(function (p) { return p.id !== ev.id; }); });
        else if (ev.type === "error") patch(function (l) { return { role: "error", text: ev.message }; });
      }, ctrl.signal);
    } catch (e) {
      if (e.name !== "AbortError") patch(function () { return { role: "error", text: t("agents.chat.failed", "Could not reach the agent bridge") }; });
    }
    patch(function (l) { return { ...l, streaming: false }; });
    abortRef.current = null;
    setBusy(false);
    setTools([]);
    setPermissions([]);
  }

  async function respondPermission(id, allow, answers) {
    setPermissionError("");
    try {
      await answerPermission(agent, taskId, id, allow, projectId, threadId, answers);
      setPermissions(function (items) { return items.filter(function (p) { return p.id !== id; }); });
    } catch (e) {
      setPermissionError(t("agentPermissionError", "Could not respond. The request may have expired."));
    }
  }

  async function rewindTo(index) {
    if (busy || historyStatus !== "loaded") return;
    try {
      const r = await rewindChat(agent, taskId, projectId, threadId, index);
      followBottomRef.current = true;
      setMessages(r.messages || []);
      setTools([]);
      setPermissions([]);
      setDraft(r.text || "");
      if (editorRef.current) editorRef.current.focus();
    } catch (e) {
      setFolderError(t("agents.chat.rewindError", "Could not rewind the conversation. Update or restart the bridge."));
    }
  }

  function joinDictation(base, text) {
    return base + (base && text && !/\s$/.test(base) ? " " : "") + text;
  }

  function voiceFailureText(e) {
    if (e && e.name === "NotAllowedError") return t("agentVoiceDenied", "Microphone access was denied. Allow it in the browser site settings.");
    if (e && e.code === "voice_unavailable") return t("agentVoiceUnavailable", "Voice input is not configured on the server.");
    if (e && e.code === "unsupported") return t("agentVoiceUnsupported", "This browser cannot record audio.");
    return t("agentVoiceFailed", "Voice input failed. Try again or type the message.");
  }

  async function toggleVoice() {
    if (voicePhase === "recording") {
      const cap = voiceRef.current;
      voiceRef.current = null;
      setVoicePhase("finishing");
      setVoiceNote(t("agentVoiceTranscribing", "Transcribing…"));
      try {
        const final = cap ? await cap.stop() : null;
        if (final !== null && mountedRef.current) setDraft(joinDictation(voiceBaseRef.current, final));
      } catch (e) {
        if (mountedRef.current) setVoiceError(voiceFailureText(e));
      }
      if (mountedRef.current) { setVoicePhase("idle"); setVoiceNote(""); if (editorRef.current) editorRef.current.focus(); }
      return;
    }
    if (voicePhase !== "idle") return;
    setVoiceError("");
    setVoiceNote("");
    setVoicePhase("starting");
    try {
      voiceBaseRef.current = draft;
      const cap = await startVoiceCapture({
        onText: function (text) { if (mountedRef.current) setDraft(joinDictation(voiceBaseRef.current, text)); },
        onError: function (err) {
          if (voiceRef.current === cap) voiceRef.current = null;
          if (cap) cap.cancel();
          if (mountedRef.current) { setVoicePhase("idle"); setVoiceNote(""); setVoiceError(voiceFailureText(err)); }
        },
      });
      if (!mountedRef.current) { cap.cancel(); return; }
      voiceRef.current = cap;
      setVoicePhase("recording");
      setVoiceNote(t("agentVoiceListening", "Recording… tap the microphone when you are done."));
    } catch (e) {
      if (!mountedRef.current) return;
      setVoicePhase("idle");
      setVoiceNote("");
      setVoiceError(voiceFailureText(e));
    }
  }

  function stop() {
    if (stopping) return;
    setStopping(true);
    if (abortRef.current) abortRef.current.abort();
    cancelChat(agent, taskId, projectId, threadId).catch(function () { /* ignore */ });
  }

  if (!loading && !bridge) {
    return <Notice>{t("agents.chat.bridgeUnavailable", "Branzy Bridge is offline.")}</Notice>;
  }
  if (st && !st.installed) {
    return <Notice>{t("agents.chat.notReady", "The agent is not ready.")}</Notice>;
  }

  const composerStatus = attachError ? { error: true, text: attachError }
    : voiceError ? { error: true, text: voiceError }
    : (folderError || (folder && !folder.available)) ? { error: true, text: folderError || t("agentFolderMissing", "The selected folder is unavailable. Choose another folder or disconnect it.") }
    : voiceNote ? { error: false, text: voiceNote } : null;

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div ref={scrollRef} onScroll={function (e) {
        const el = e.currentTarget;
        followBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
      }} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {historyStatus !== "loaded" || messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-end px-6 pb-2">
            <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-[color:var(--studio-border-subtle)] bg-[var(--studio-bg-card)] px-8 py-8 text-center shadow-sm">
              <AgentIcon agent={agent} className="h-8 w-8" />
              <div className="text-base font-medium text-slate-700 dark:text-slate-200">
                {projectId === "general" ? t("agentGeneralChatEmpty", "Ask {{name}} about your work", { name: agent === "claude" ? "Claude" : meta.name }) : taskId ? t("agentChatEmpty", "Work through this task with {{name}}", { name: agent === "claude" ? "Claude" : meta.name }) : t("agentProjectChatEmpty", "Work on this project with {{name}}", { name: agent === "claude" ? "Claude" : meta.name })}
              </div>
              {historyStatus === "loading" ? (
                <div role="status" aria-label={t("messages.loading", "Loading...")} className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-400" />
              ) : historyStatus === "error" ? (
                <div className="text-sm text-red-600 dark:text-red-400">
                  {t("agentChatHistoryError", "Could not load conversation history.")} {" "}
                  <button type="button" onClick={function () { setHistoryAttempt(function (attempt) { return attempt + 1; }); }} className="underline">{t("projectsPage.retry", "Try again")}</button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {historyStatus === "loaded" && messages.map(function (m, i) {
          const mine = m.role === "user";
          return (
            <div key={i} className={(mine ? "group flex items-center justify-end gap-1" : "flex justify-start")}>
              {mine && !busy ? <button type="button" onClick={function () { rewindTo(i); }} title={t("agents.chat.rewind", "Rewind to here")} aria-label={t("agents.chat.rewind", "Rewind to here")} className="shrink-0 cursor-pointer rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200 md:opacity-0 md:group-hover:opacity-100"><MdUndo className="h-4 w-4" /></button> : null}
              <div className={"min-w-0 max-w-[90%] overflow-x-auto rounded-2xl px-3 py-2 text-sm " + (mine ? "whitespace-pre-wrap break-words bg-indigo-600 text-white" : m.role === "error" ? "whitespace-pre-wrap break-words bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-200" : "bg-gray-100 text-gray-900 dark:bg-slate-800 dark:text-gray-100")}>
                {mine && m.files && m.files.length ? <div className={"flex flex-wrap gap-1 " + (m.text ? "mb-1.5" : "")}>{m.files.map(function (f, fi) {
                  return <span key={fi} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-white/20 px-2 py-0.5 text-xs"><MdAttachFile className="h-3.5 w-3.5 shrink-0" /><span className="max-w-[200px] truncate">{f.name}</span></span>;
                })}</div> : null}
                {m.role === "assistant" && m.text ? <AgentMarkdown text={m.text} /> : (m.text || (m.streaming && !(m.images && m.images.length) ? "…" : ""))}
                {m.role === "assistant" && m.images && m.images.map(function (src, imageIndex) {
                  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src) ? <img key={imageIndex} src={src} alt={t("agents.chat.generatedImage", "Generated image")} className="mt-2 max-h-[70vh] max-w-full rounded-xl object-contain" /> : null;
                })}
              </div>
            </div>
          );
        })}
        {busy && tools.length ? <p className="text-xs text-gray-400">⚙ {tools[tools.length - 1]}</p> : null}
        {permissions.map(function (p) {
          if (p.tool === "AskUserQuestion" && p.input && Array.isArray(p.input.questions)) return <AgentQuestionCard key={p.id} agent={agent} questions={p.input.questions} error={permissionError} onSubmit={function (answers) { respondPermission(p.id, true, answers); }} onSkip={function () { respondPermission(p.id, false); }} />;
          return <div key={p.id} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-800 dark:border-amber-700 dark:bg-slate-800 dark:text-slate-100">
            <div className="font-medium">{agent === "codex" ? t("agentCodexPermissionTitle", "Codex requests permission") : t("agentPermissionTitle", "Claude requests permission")}</div>
            {p.title ? <div className="mt-1">{p.title}</div> : null}
            <div className="mt-1 break-all font-mono text-xs">{p.tool}</div>
            {p.description ? <div className="mt-1 whitespace-pre-wrap break-words">{p.description}</div> : null}
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded bg-white p-2 text-xs dark:bg-slate-900">{JSON.stringify(p.input, null, 2)}</pre>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={function () { respondPermission(p.id, true); }} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-white hover:bg-indigo-700">{t("agentPermissionAllow", "Allow once")}</button>
              <button type="button" onClick={function () { respondPermission(p.id, false); }} className="rounded-lg border border-slate-300 px-3 py-1.5 dark:border-slate-600">{t("agentPermissionDeny", "Deny")}</button>
            </div>
            {permissionError ? <div role="alert" className="mt-2 text-red-600">{permissionError}</div> : null}
          </div>;
        })}
      </div>
      <div className="px-3 pb-3 pt-2">
        {busy && startedAt ? <AgentElapsedTime startedAt={startedAt} label={t("agentWorking", "Agent is working")} /> : null}
        <div
          onDragOver={function (e) { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) { e.preventDefault(); setDragOver(true); } }}
          onDragLeave={function () { setDragOver(false); }}
          onDrop={function (e) { setDragOver(false); if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } }}
          className={"relative rounded-2xl border bg-white shadow-sm transition-colors duration-200 dark:bg-gray-900 " + (dragOver ? "border-indigo-500" : "border-gray-200 dark:border-gray-700")}>
          {attachments.length ? <div className="flex flex-wrap gap-1.5 px-3 pt-2">
            {attachments.map(function (a) {
              return <span key={a.key} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 py-1 pl-2 pr-1 text-xs text-slate-700 dark:bg-gray-800 dark:text-slate-300">
                {a.status === "uploading" ? <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" /> : <MdAttachFile className="h-3.5 w-3.5 shrink-0" />}
                <span className="max-w-[180px] truncate">{a.name}</span>
                <button type="button" onClick={function () { removeAttachment(a.key); }} aria-label={t("agentAttachRemove", "Remove attachment")} className="cursor-pointer rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><MdClose className="h-3.5 w-3.5" /></button>
              </span>;
            })}
          </div> : null}
          {needsBridgeUpdate ? <div role="alert" className="px-3 pt-2 text-xs text-red-600 dark:text-red-400">{t("agentModeUpdateBridge", "Update and restart Bridge to use permission modes.")}</div> : null}
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={function (e) { addFiles(e.target.files); e.target.value = ""; }} />
          <textarea
            ref={editorRef}
            value={draft}
            rows={2}
            readOnly={voicePhase === "recording" || voicePhase === "finishing"}
            onChange={function (e) { setDraft(e.target.value); }}
            onPaste={function (e) {
              const files = e.clipboardData ? Array.from(e.clipboardData.files || []) : [];
              if (files.length) { e.preventDefault(); addFiles(files); }
            }}
            onKeyDown={function (e) {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!e.ctrlKey && !e.metaKey) send();
              }
            }}
            placeholder={t("agents.chat.placeholder", "Message to {{name}}", { name: meta.name })}
            aria-label={t("agents.chat.placeholder", "Message to {{name}}", { name: meta.name })}
            className="block min-h-[60px] max-h-[260px] w-full resize-none overflow-y-auto bg-transparent px-3 py-2 text-base text-gray-900 outline-none placeholder:text-sm placeholder:text-gray-400 dark:text-gray-300 dark:placeholder:text-slate-500"
          />
          <div className="flex h-12 items-center justify-between gap-2 px-2 pb-1">
            <button type="button" disabled={busy} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { if (fileInputRef.current) fileInputRef.current.click(); }}
              title={t("agentAttach", "Attach file")} aria-label={t("agentAttach", "Attach file")}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-700 shadow transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700">
              <MdAttachFile className="h-5 w-5" />
            </button>
            <div ref={folderMenuRef} className="relative min-w-0">
              {folderMenuOpen ? <div className="absolute bottom-[48px] left-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                <div className="px-2 py-1 text-xs text-slate-500">{t("agentFolderCurrent", "Code project for this Branzy project")}</div>
                <div className="break-all px-2 py-1 text-xs text-slate-700 dark:text-slate-300">{folder && folder.path ? folder.path : t("agentFolderNone", "No folder selected")}</div>
                {folder && folder.path ? <div className="px-2 py-1 text-xs text-slate-500">{t("agentFolderSessionHint", "Changing the folder starts a new agent session; chat history stays visible.")}</div> : null}
                <button type="button" disabled={folderBusy} onClick={function () { updateFolder(false); }} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">{t("agentFolderChoose", "Choose folder…")}</button>
                {folder && folder.path ? <button type="button" disabled={folderBusy} onClick={function () { updateFolder(true); }} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">{t("agentFolderClear", "Disconnect folder")}</button> : null}
              </div> : null}
              <button type="button" disabled={busy || folderBusy || !projectId} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { setFolderMenuOpen(function (open) { return !open; }); }}
                className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-2xl bg-slate-100 px-2.5 py-1.5 text-sm font-medium text-slate-700 shadow transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
                title={folder && folder.path ? folder.path : t("agentFolderChoose", "Choose folder…")} aria-label={t("agentFolderCurrent", "Code project for this Branzy project")} aria-expanded={folderMenuOpen}>
                <MdFolderOpen className="h-5 w-5 shrink-0" />
                <span className="max-w-[140px] truncate">{folder && folder.path ? folder.path.split(/[\\/]/).filter(Boolean).pop() : t("agentFolderSelect", "Project")}</span>
              </button>
            </div>
            <div ref={modelMenuRef} className="relative min-w-0">
              {modelMenuOpen ? <div className="absolute bottom-[48px] left-0 z-30 max-h-72 w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                {modelOptions.map(function (m) {
                  return <button key={m.id || "default"} type="button" onClick={function () { pickModel(m.id); }} className={"block w-full rounded-lg px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 " + (m.id === model ? "font-semibold" : "")}>{modelLabel(m)}</button>;
                })}
                {modelsStatus === "loading" ? <div className="px-2 py-2 text-xs text-slate-500 dark:text-slate-400">{t("agentModelsLoading", "Loading models…")}</div> : null}
                {modelsStatus === "error" ? <div role="alert" className="px-2 py-2 text-xs text-red-600 dark:text-red-400">{t("agentModelsError", "Could not load the model list. Update or restart the bridge, then reopen this menu.")}</div> : null}
              </div> : null}
              <button type="button" disabled={busy} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { setModelMenuOpen(function (open) { return !open; }); }}
                className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-2xl bg-slate-100 px-2.5 py-1.5 text-sm font-medium text-slate-700 shadow transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
                title={t("agentModel", "Model")} aria-label={t("agentModel", "Model")} aria-expanded={modelMenuOpen}>
                <span className="max-w-[120px] truncate">{modelLabel(modelMeta)}</span>
                <MdExpandMore className="h-5 w-5 shrink-0" />
              </button>
            </div>
            <div ref={permissionMenuRef} className="relative min-w-0">
              {permissionMenuOpen ? <div className="absolute bottom-[48px] left-0 z-30 w-72 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-1 text-sm text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                <div className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400">{t("agentPermissionMode", "Permissions")}</div>
                {permissionModes.map(function (option) { return <button key={option.id} type="button" aria-pressed={option.id === permissionMode} onClick={function () { pickPermissionMode(option.id); }} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  <span className={"block " + (option.id === permissionMode ? "font-semibold text-indigo-600 dark:text-indigo-300" : "font-medium")}>{option.label}</span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{option.description}</span>
                </button>; })}
                {agent === "claude" ? <label className="mt-1 flex cursor-pointer gap-2 border-t border-slate-200 px-2 py-2 dark:border-slate-700">
                  <input type="checkbox" className="mt-0.5 cursor-pointer" checked={userTools} onChange={function (e) { setUserTools(e.target.checked); setAgentUserTools(e.target.checked); }} />
                  <span>
                    <span className="block font-medium">{t("agentUserTools", "My Claude tools")}</span>
                    <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t("agentUserToolsDescription", "Your skills, connectors and Chrome. Replies use more of your limit.")}</span>
                  </span>
                </label> : null}
              </div> : null}
              <button type="button" disabled={busy} onMouseDown={function (e) { e.preventDefault(); }} onClick={function () { setPermissionMenuOpen(function (open) { return !open; }); }}
                className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-2xl bg-slate-100 px-2.5 py-1.5 text-sm font-medium text-slate-700 shadow transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
                title={t("agentPermissionMode", "Permissions")} aria-label={t("agentPermissionMode", "Permissions")} aria-expanded={permissionMenuOpen}>
                <MdSecurity className="h-4 w-4 shrink-0" /><span className="max-w-[125px] truncate">{selectedPermissionMode.label}</span><MdExpandMore className="h-5 w-5 shrink-0" />
              </button>
            </div>
            {composerStatus ? <div role={composerStatus.error ? "alert" : "status"} title={composerStatus.text} className={"min-w-0 flex-1 truncate px-1 text-xs " + (composerStatus.error ? "text-red-600 dark:text-red-400" : "text-gray-500 dark:text-slate-400")}>{composerStatus.text}</div> : <div className="flex-1" />}
            <button type="button" onClick={toggleVoice} disabled={voicePhase === "finishing" || voicePhase === "starting"}
              title={voicePhase === "recording" ? t("agentVoiceStop", "Finish dictation") : t("agentVoiceStart", "Dictate")}
              aria-label={voicePhase === "recording" ? t("agentVoiceStop", "Finish dictation") : t("agentVoiceStart", "Dictate")} aria-pressed={voicePhase === "recording"}
              className={"inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full shadow-md transition-colors active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 " + (voicePhase === "recording" ? "animate-pulse bg-red-600 text-white hover:bg-red-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700")}>
              {voicePhase === "recording" ? <MdStop className="h-[18px] w-[18px]" /> : voicePhase === "finishing" || voicePhase === "starting" ? <span className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" /> : <MdMic className="h-[18px] w-[18px]" />}
            </button>
            {busy ? (
              <button type="button" onClick={stop} disabled={stopping} aria-busy={stopping} title={t("agents.chat.stop", "Stop")} aria-label={t("agents.chat.stop", "Stop")}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-indigo-600 text-white shadow-md transition-colors hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80">
                {stopping ? <span className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-indigo-300 border-t-white" /> : <MdStop className="h-[18px] w-[18px]" />}
              </button>
            ) : (
              <button type="button" onClick={send} disabled={!canSend || folderBusy || needsBridgeUpdate || voicePhase !== "idle" || (folder && !folder.available) || historyStatus !== "loaded"} title={t("agents.chat.send", "Send")} aria-label={t("agents.chat.send", "Send")}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-indigo-600 text-white shadow-md transition-colors hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400 dark:disabled:bg-gray-800 dark:disabled:text-slate-500">
                <MdSend className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Notice({ children }) {
  return <div className="p-4 text-sm text-gray-600 dark:text-gray-300">{children}</div>;
}

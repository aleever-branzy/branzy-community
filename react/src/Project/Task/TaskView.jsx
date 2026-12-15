import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { leftMenuHasPanel } from "../../utils/navRoutes";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon } from "@heroicons/react/24/outline";

import TaskDescription from "./TaskDescription/TaskDescription";
import TaskDescriptionReadOnly from "./TaskDescription/TaskDescriptionReadOnly";
import TaskViewSkeleton from "./TaskViewSkeleton";
import TaskHeader from "./Header/TaskHeader";
import ShareTask from "./ShareTask/ShareTask";
import SettingsView from "./Settings/SettingsView";
import TaskProjectButton from "./TaskProjectButton";
import TaskPhaseButton from "../Phases/TaskPhaseButton";
import MarkAsDoneButton from "./TaskColumn/MarkAsDoneButton";
import ChatButton from "./ChatButton";
import TaskUpdatesPanel from "./TaskUpdatesPanel";
import RecurrenceHistoryPanel from "./Recurrence/RecurrenceHistoryPanel";
import ApprovalPanel from "./Approval/ApprovalPanel";
import ApprovalRouteEditor from "./Approval/ApprovalRouteEditor";
import { useTaskApproval } from "./Approval/approvalData";
import { useTaskColumns } from "./taskColumnsStore";
import useTaskData from "./useTaskData";
import usePageTiming from "../../performance/usePageTiming";
import useTaskSession from "./useTaskSession";
import useTaskWindow from "./useTaskWindow";
import { setOpenTaskInfo } from "./openTasksStore";
import { pushRecentTask } from "../../Home/recentTasksStorage";
import {
  clampTaskRightColumnWidth,
  readTaskRightColumnWidth,
  writeTaskRightColumnWidth,
} from "./taskRightColumnWidthStorage";

import AppContext from "../../Context/AppContext";
import BasicContext from "../../Context/BasicContext";
import { ProjectContext } from "../ProjectContext";

// Chat (embedded on desktop)
import ChatView from "../../Messenger/ChatView";
import ChatMessageSearchPanel from "../../Messenger/ChatMessageSearchPanel.jsx";
import ChatSettingsModal from "../../Messenger/settings/ChatSettingsModal.jsx";
import MobileChatSheet from "../../Components/MobileChatSheet";
import AgentSlot from "../../Agents/AgentSlot";
import AgentIcon from "../../Agents/AgentIcon";
import { AGENTS } from "../../Agents/agentBridge";
import { clearAgentTabRequest, getAgentInTab, setDockableTask, useAgentDockState } from "../../Agents/agentDockStore";

/**
 * Полное окно задачи (режим проекта): выезжает поверх зоны проекта, слева задача целиком,
 * справа чат. Объединяет бывшие TaskShell (окно, мета, чат) и TaskView (содержимое задачи);
 * данные и мутации — в useTaskData, мета/контекст проекта — в useTaskSession,
 * анимация и закрытие — в useTaskWindow.
 */
function TaskView({ taskId, stackDepth, stackSize }) {
  const { t } = useTranslation();
  const { currentUser } = useContext(AppContext);
  const { isLeftMenuCollapsed, showSnackbar } = useContext(BasicContext);
  const { pathname: menuPathname, search: taskLocationSearch } = useLocation();

  const isWindowActive = stackDepth === 0;
  const inStack = stackDepth != null;
  const stackLevel = inStack ? stackSize - 1 - stackDepth : 0;
  const hasParent = stackLevel > 0;
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const { visible, hiddenFromView, minimizeTaskModal, closeTaskModal, onModalTransitionEnd } = useTaskWindow({
    taskId,
    active: isWindowActive,
    expanded: inStack,
    disableEscapeClose: isMobileChatOpen,
  });
  const taskCardRef = useRef(null);
  const lastFocusedRef = useRef(null);
  useEffect(() => {
    const card = taskCardRef.current;
    if (!isWindowActive || !visible || !card || card.contains(document.activeElement)) return;
    const lastFocused = lastFocusedRef.current;
    if (card.contains(lastFocused)) lastFocused.focus({ preventScroll: true });
    if (!card.contains(document.activeElement)) card.focus({ preventScroll: true });
  }, [isWindowActive, visible]);

  const {
    taskMeta,
    setTaskMeta,
    subscribers,
    setSubscribers,
    canEditSubscribers,
    resolvedChatId,
    resolvedTaskProjectId,
    taskProjectContextValue,
    updateTaskPublicAccess,
  } = useTaskSession({ taskId: taskId });

  // Чат: на десктопе колонка справа, на узком экране — выезжающий лист.
  const [isDesktopTaskColumns, setIsDesktopTaskColumns] = useState(function () {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(min-width: 1024px)").matches;
  });
  const [chatPanel, setChatPanel] = useState(null);
  const [activeChatTab, setActiveChatTab] = useState("internal");
  // "auto" — пользователь вкладку ещё не выбирал
  const [chatMode, setChatMode] = useState("auto");
  useEffect(function () { setChatMode("auto"); }, [taskId]);
  const { approval, isApprovalLoaded, setApproval, reload: reloadApproval } = useTaskApproval(taskId);
  // Не участник проекта и задачи, видит её только как согласующий: без переписки и действий.
  const approvalOnly = Boolean(taskMeta && taskMeta.approvalOnly);
  // Настройка маршрута занимает вкладку «Согласование» в правой колонке.
  const [isRouteEditorOpen, setIsRouteEditorOpen] = useState(false);
  useEffect(function () { setIsRouteEditorOpen(false); }, [taskId]);
  // Идущее согласование открываем сразу, но один раз: позже вкладку из-под рук не меняем.
  useEffect(function () {
    if (!isApprovalLoaded) return;
    setChatMode(function (prev) {
      if (prev !== "auto") return prev;
      return approval && approval.status !== "approved" ? "approval" : getAgentInTab() ? "agent" : "team";
    });
  }, [isApprovalLoaded, taskId]);
  useEffect(function () {
    if (Number(new URLSearchParams(taskLocationSearch).get("taskChat")) !== taskId) return;
    setChatMode("team");
    if (!isDesktopTaskColumns) setIsMobileChatOpen(true);
  }, [taskId, taskLocationSearch, isDesktopTaskColumns]);
  useEffect(function () {
    if (Number(new URLSearchParams(taskLocationSearch).get("taskRepeats")) !== taskId) return;
    setChatMode("repeats");
    if (!isDesktopTaskColumns) setIsMobileChatOpen(true);
  }, [taskId, taskLocationSearch, isDesktopTaskColumns]);
  // Чат агента во вкладке: только в задаче и только когда есть правая колонка.
  const agentDock = useAgentDockState();
  const dockable = isDesktopTaskColumns && !approvalOnly;
  const agentTabId = dockable && agentDock.inTab ? agentDock.agent : "";
  useEffect(function () {
    setDockableTask(taskId, dockable);
    return function () { setDockableTask(taskId, false); };
  }, [taskId, dockable]);
  useEffect(function () {
    if (agentDock.request !== taskId) return;
    setChatMode("agent");
    clearAgentTabRequest();
  }, [agentDock.request, taskId]);
  const mobileChatOpen = isMobileChatOpen;
  const chatViewRef = useRef(null);
  const scrollContainerRef = useRef(null);

  useEffect(function () {
    if (typeof window === "undefined" || !window.matchMedia) return;

    const media = window.matchMedia("(min-width: 1024px)");
    function onChange(event) {
      setIsDesktopTaskColumns(event.matches);
    }

    setIsDesktopTaskColumns(media.matches);
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
      return function () {
        media.removeEventListener("change", onChange);
      };
    }

    if (typeof media.addListener === "function") {
      media.addListener(onChange);
      return function () {
        media.removeListener(onChange);
      };
    }
  }, []);

  useEffect(
    function () {
      setIsMobileChatOpen(Number(new URLSearchParams(taskLocationSearch).get("taskChat")) === taskId && !isDesktopTaskColumns);
      setChatPanel(null);
    },
    [taskId],
  );

  useEffect(
    function () {
      if (isDesktopTaskColumns) {
        setIsMobileChatOpen(false);
      }
    },
    [isDesktopTaskColumns],
  );

  function openChatModal() {
    setIsMobileChatOpen(true);
    setTaskMeta(function (prev) {
      if (!prev) return prev;
      if (!prev.unreadMessagesCount) return prev;
      return {
        ...prev,
        unreadMessagesCount: 0,
      };
    });
  }

  function closeChatModal() {
    setIsMobileChatOpen(false);
  }

  function openChatPanel(panel) {
    if (!resolvedChatId) return;
    setChatPanel(panel);
    if (!isDesktopTaskColumns) setIsMobileChatOpen(true);
  }

  function closeChatPanel() {
    setChatPanel(null);
  }

  // Контент задачи живёт внутри контекста проекта задачи (taskProjectContextValue).
  const { projectId, permissions, columnsMeta } = taskProjectContextValue;
  const canStartApproval = !approvalOnly && Boolean(permissions.createTask) && !(approval && approval.status === "active");
  const openSendApproval = canStartApproval ? function () { setIsRouteEditorOpen(true); showApproval(); } : null;
  // Отозванный маршрут автор сразу видит в редакторе — поправить и отправить заново.
  const routeDraft = approval && approval.status === "withdrawn" ? approval : null;
  const showRouteEditor = (isRouteEditorOpen || Boolean(routeDraft)) && canStartApproval;

  function showApproval() {
    setChatMode("approval");
    if (!isDesktopTaskColumns) setIsMobileChatOpen(true);
  }
  const columns = useTaskColumns(projectId, columnsMeta);
  const projectIdNum = projectId ? Number(projectId) : 0;

  const columnsRef = useRef(null);
  const [chatWidth, setChatWidth] = useState(function () {
    return readTaskRightColumnWidth(projectIdNum);
  });
  const [isResizing, setIsResizing] = useState(false);

  function clampChatWidth(width) {
    const container = columnsRef.current;
    const total = container ? container.getBoundingClientRect().width : 0;
    let next = clampTaskRightColumnWidth(width);
    // левая часть (Task View) не должна сжиматься меньше 360px
    if (total > 0) next = Math.min(next, Math.max(420, total - 360));
    return next;
  }

  function startResize(event) {
    event.preventDefault();
    const container = columnsRef.current;
    if (!container) return;
    const right = container.getBoundingClientRect().right;
    let last = chatWidth;
    setIsResizing(true);
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    function onMove(e) {
      last = clampChatWidth(right - e.clientX);
      setChatWidth(last);
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      setIsResizing(false);
      writeTaskRightColumnWidth(projectIdNum, last);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  const {
    task,
    isReady,
    subscribeMeOnTask,
    confirmTaskColumnMove,
    rollbackTaskColumn,
    updateTaskDescription,
    updateTaskDescriptionMeta,
    updateTaskDocuments,
    updateTaskDate,
    updateTaskRecurrence,
    addTaskDependency,
    removeTaskDependency,
    updateTaskColumn,
    updateTaskSubscribers,
    updateTaskName,
    updateTaskLabels,
    updateTaskColumnSuccessStatus,
    updateTaskPriority,
    updateTaskResponsible,
    uploadFileToTask,
    deleteFileHandler,
  } = useTaskData({
    taskId: taskId,
    projectId: projectId,
    subscribers: subscribers,
    setSubscribers: setSubscribers,
    closeTaskModal: closeTaskModal,
    shouldManageDocumentTitle: false,
  });

  usePageTiming("task", taskId, isReady);

  const returnLabel = hasParent
    ? t("project.task.modal.backToParent", "Back to parent task")
    : t("project.task.modal.minimize", "Minimize");
  const taskShellHeader = (
    <div className="relative z-10 flex shrink-0 items-center gap-2 border-b border-gray-200 h-14 px-3 dark:border-gray-800 sm:px-4">
      <button
        type="button"
        onClick={minimizeTaskModal}
        className="inline-flex cursor-pointer items-center rounded-md p-1.5 text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
        title={returnLabel}
        aria-label={returnLabel}
      >
        <ChevronDownIcon className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="flex min-w-0 flex-1 items-center">
        <TaskProjectButton
          taskId={taskId}
          projectId={resolvedTaskProjectId}
          projectName={taskProjectContextValue.project ? taskProjectContextValue.project.name : ""}
          columnId={taskMeta ? taskMeta.columnId : null}
          canMove={Boolean(permissions.createTask)}
          onMoved={closeTaskModal}
        />
        <TaskPhaseButton
          taskId={taskId}
          projectId={resolvedTaskProjectId}
          phase={taskMeta ? taskMeta.phase : null}
          canEdit={Boolean(permissions.createTask)}
        />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        {permissions.updateColumn && !task.isFinished ? <MarkAsDoneButton projectId={projectId} taskId={taskId}
          columnId={task.columnId} columnSuccessStatus={task.columnSuccessStatus}
          updateTaskColumnSuccessStatus={updateTaskColumnSuccessStatus} /> : null}
        {approvalOnly ? null : <ShareTask
          taskId={taskId}
          taskName={taskMeta ? taskMeta.taskName : ""}
          publicName={taskMeta ? taskMeta.publicName : null}
          publicUrl={taskMeta ? taskMeta.publicUrl : null}
          canShare={Boolean(taskMeta && taskMeta.canShare)}
          onPublicAccessChange={updateTaskPublicAccess}
        />}
        {approvalOnly ? null : <SettingsView
          taskId={taskId}
          projectId={resolvedTaskProjectId}
          columnId={taskMeta ? taskMeta.columnId : null}
          dateFrom={task.dateFrom}
          closeTaskModalEvent={closeTaskModal}
          currentUserId={currentUser?.id}
          subscribers={subscribers}
          onSendForApproval={openSendApproval}
        />}
      </div>
    </div>
  );


  const taskDetailsColumn = (
    <div className="space-y-3">
      {permissions.createTask ? (
        <TaskDescription
          taskId={taskId}
          taskName={task.name}
          descriptionMeta={task.descriptionMeta}
          descriptionContent={task.descriptionContent}
          documents={task.documents}
          updateTaskDocuments={updateTaskDocuments}
          deleteFileFromTask={deleteFileHandler}
          uploadFileToTask={uploadFileToTask}
          updateTaskDescriptionMeta={function (p) {
            updateTaskDescriptionMeta(p);
            subscribeMeOnTask();
          }}
          updateTaskDescription={function (p) {
            updateTaskDescription(p);
            subscribeMeOnTask();
          }}
        />
      ) : (
        <TaskDescriptionReadOnly
          taskId={taskId}
          descriptionMeta={task.descriptionMeta}
          descriptionContent={task.descriptionContent}
          documents={task.documents}
          showSnackbar={showSnackbar}
        />
      )}
    </div>
  );

  const taskHeaderSection = (
    <TaskHeader key={task.id} task={task} columns={columns} permissions={permissions}
      subscribers={subscribers} canEditSubscribers={canEditSubscribers} currentUserId={currentUser?.id}
      updateTaskLabels={updateTaskLabels} updateTaskName={updateTaskName}
      updateTaskDate={updateTaskDate} updateTaskPriority={updateTaskPriority}
      updateTaskRecurrence={updateTaskRecurrence}
      addTaskDependency={addTaskDependency} removeTaskDependency={removeTaskDependency}
      updateTaskColumn={updateTaskColumn} onMoveConfirmed={confirmTaskColumnMove}
      onMoveRejected={rollbackTaskColumn} updateTaskColumnSuccessStatus={updateTaskColumnSuccessStatus}
      updateTaskSubscribers={updateTaskSubscribers} updateTaskResponsible={updateTaskResponsible} />
  );

  const activeChatId = resolvedChatId;

  function closeTaskChatPanel() {
    if (typeof closeChatPanel === "function") closeChatPanel();
  }

  function openTaskChatPanel(panel) {
    if (typeof openChatPanel === "function") openChatPanel(panel);
  }

  function selectTaskChatMessage(messageId) {
    closeTaskChatPanel();
    if (chatViewRef.current && typeof chatViewRef.current.jumpToMessage === "function") {
      chatViewRef.current.jumpToMessage(messageId);
    }
  }

  function closeMobileChat() {
    closeTaskChatPanel();
    if (typeof closeChatModal === "function") closeChatModal();
  }

  function renderTaskChatPanel() {
    if (!chatPanel || !activeChatId) return null;

    const activeChat = {
      chatId: activeChatId,
      taskId: taskId,
      projectId: projectIdNum,
    };

    if (chatPanel === "search") {
      return (
        <ChatMessageSearchPanel
          chatId={activeChatId}
          onClose={closeTaskChatPanel}
          onSelectMessage={selectTaskChatMessage}
        />
      );
    }

    if (chatPanel === "info") {
      return (
        <ChatSettingsModal
          activeChat={activeChat}
          onClose={closeTaskChatPanel}
        />
      );
    }

    return null;
  }

  const taskChatPanelOverlay = renderTaskChatPanel();

  const resolvedChatTabs = null;

  const teamColumn = (
    <div className="relative h-full min-h-0 w-full overflow-hidden bg-white dark:bg-gray-900">
      <ChatView
        ref={chatViewRef}
        key={activeChatId}
        activeChat={{
          chatId: activeChatId,
          taskId: taskId,
          projectId: projectIdNum,
        }}
        onOpenChatSettings={function () { openTaskChatPanel("info"); }}
        onOpenChatMessageSearch={function () { openTaskChatPanel("search"); }}
        showHeader={false}
        showMembersBar={true}
        taskSubscribers={subscribers}
        chatTabs={resolvedChatTabs}
        activeChatTab={activeChatTab}
        onChatTabChange={setActiveChatTab}
      />
      {taskChatPanelOverlay ? (
        <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
          {taskChatPanelOverlay}
        </div>
      ) : null}
    </div>
  );

  const taskDisplayName = taskMeta && taskMeta.taskName ? taskMeta.taskName : "";
  useEffect(function () { setOpenTaskInfo(taskId, taskDisplayName, resolvedTaskProjectId); }, [taskId, taskDisplayName, resolvedTaskProjectId]);
  useEffect(function () {
    if (isWindowActive && currentUser?.id && taskDisplayName && resolvedTaskProjectId) {
      pushRecentTask({ userId: currentUser.id, taskId, projectId: resolvedTaskProjectId, taskName: taskDisplayName });
    }
  }, [isWindowActive, currentUser?.id, taskId, taskDisplayName, resolvedTaskProjectId]);

  function withTaskTabs(teamNode) {
    const tabs = [];
    if (approval || showRouteEditor) tabs.push({ id: "approval", label: t("approvals.tab", "Approval") });
    if (!approvalOnly) {
      if (agentTabId) {
        const meta = AGENTS.find(function (a) { return a.id === agentTabId; });
        tabs.push({ id: "agent", label: meta ? meta.name : "Agent", icon: <AgentIcon agent={agentTabId} /> });
      }
      tabs.push({ id: "team", label: t("agents.tabTeam", "Team Chat") });
      tabs.push({ id: "updates", label: t("project.task.changes.updatesTab", "History") });
      if (task.recurrenceSeriesId) tabs.push({ id: "repeats", label: t("repeats.tab", "Repeats") });
    }
    const isAvailable = tabs.some(function (tab) { return tab.id === chatMode; });
    const mode = isAvailable ? chatMode : approvalOnly ? "approval" : "team";
    return (
      <div className="flex h-full min-h-0 flex-col bg-white dark:bg-gray-900">
        <div className="flex h-14 shrink-0 items-center justify-center border-b border-gray-200 px-3 dark:border-gray-800">
          <div role="tablist" className="inline-flex shrink-0 items-center rounded-lg bg-gray-100 p-0.5 dark:bg-white/[0.06]">
            {tabs.map(function (tab) {
              const on = mode === tab.id;
              return (
                <button key={tab.id} type="button" role="tab" aria-selected={on} onClick={function () { setChatMode(tab.id); }}
                  className={"inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium transition-colors " + (on ? "bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white" : "text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200")}>
                  {tab.icon}{tab.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-h-0 flex-1">
          {showRouteEditor ? (
            // Скрываем, а не размонтируем: заглянув в чат, набранный маршрут не теряешь.
            <div className={mode === "approval" ? "h-full" : "hidden"}>
              <ApprovalRouteEditor key={taskId + ":" + (routeDraft ? routeDraft.id : 0)} taskId={taskId} projectId={projectIdNum}
                draft={routeDraft}
                onClose={routeDraft ? null : function () { setIsRouteEditorOpen(false); }}
                onSent={function (next) { setApproval(next); setIsRouteEditorOpen(false); }} />
            </div>
          ) : null}
          {mode === "approval" && approval && !showRouteEditor ? (
            <ApprovalPanel key={approval.id} approval={approval} projectId={projectIdNum}
              onChange={setApproval} onReload={reloadApproval} onSendAgain={openSendApproval} />
          ) : null}
          {approvalOnly && !approval ? (
            <p className="p-4 text-sm text-gray-500 dark:text-slate-400">
              {t("approvals.panel.sharedForApproval", "This task is shared with you for approval.")}
            </p>
          ) : null}
          {agentTabId ? <AgentSlot key={taskId} taskId={taskId} shown={mode === "agent"} /> : null}
          {mode === "team" ? teamNode : null}
          {mode === "updates" ? <TaskUpdatesPanel key={taskId} taskId={taskId} dateFrom={task.dateFrom} /> : null}
          {mode === "repeats" ? <RecurrenceHistoryPanel key={taskId} taskId={taskId} version={`${task.columnId}:${task.columnSuccessStatus}`} /> : null}
        </div>
      </div>
    );
  }

  const chatColumn = withTaskTabs(teamColumn);

  const taskDetailsScroll = (
    <div
      ref={scrollContainerRef}
      className="relative h-full min-h-0 overflow-y-auto bg-white dark:bg-gray-900 transition-colors duration-300"
      style={{ zIndex: 11 }}
    >
      {taskHeaderSection}
      <div className="relative px-4 sm:px-6 lg:px-8 pt-6 pb-28 sm:pb-24">
        {!isDesktopTaskColumns && approval ? (
          <button type="button" onClick={showApproval}
            className="mb-4 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-950/30 dark:text-indigo-200">
            <span>{t("approvals.tab", "Approval")}</span>
            <span>{approval.my.canDecide ? t("approvals.decision.yourTurn", "Your decision is needed") : t("approvals.open", "Open")}</span>
          </button>
        ) : null}
        {taskDetailsColumn}
      </div>
    </div>
  );

  const mobileChatButton = (
    <ChatButton
      onClick={openChatModal}
      messagesCount={
        taskMeta && typeof taskMeta.messagesCount === "number"
          ? taskMeta.messagesCount
          : null
      }
      unreadCount={
        taskMeta && typeof taskMeta.unreadMessagesCount === "number"
          ? taskMeta.unreadMessagesCount
          : 0
      }
      lastMessagePreview={
        taskMeta && taskMeta.lastMessagePreview
          ? taskMeta.lastMessagePreview
          : null
      }
      mobileVisible={!mobileChatOpen}
    />
  );

  const taskContent = isDesktopTaskColumns ? (
      <div ref={columnsRef} className="flex h-full min-h-0">
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
          {taskShellHeader}
          <div className="min-h-0 flex-1">
            {taskDetailsScroll}
          </div>
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          onPointerDown={startResize}
          onDoubleClick={function () {
            const w = clampChatWidth(500);
            setChatWidth(w);
            writeTaskRightColumnWidth(projectIdNum, w);
          }}
          className="group relative z-30 h-full w-px shrink-0 cursor-col-resize bg-gray-200 dark:bg-gray-800"
        >
          <div className={"absolute inset-y-0 -left-1.5 -right-1.5 transition-colors group-hover:bg-blue-500/30 " + (isResizing ? "bg-blue-500/40" : "")} />
        </div>
        <div className="h-full min-h-0 shrink-0" style={{ width: chatWidth, pointerEvents: isResizing ? "none" : undefined }}>
          {chatColumn}
        </div>
      </div>
  ) : (
    <div className="relative flex h-full min-h-0 flex-col bg-white dark:bg-gray-900">
      {taskShellHeader}
      <div className="min-h-0 flex-1">{taskDetailsScroll}</div>
      {approvalOnly ? null : mobileChatButton}
      <MobileChatSheet isOpen={mobileChatOpen} onClose={isWindowActive ? closeMobileChat : null}>
        {withTaskTabs(
        <div className="relative h-full min-h-0">
          <ChatView
            ref={chatViewRef}
            key={activeChatId}
            activeChat={{
              chatId: activeChatId,
              taskId: taskId,
              projectId: projectIdNum,
            }}
            onOpenChatSettings={function () { openTaskChatPanel("info"); }}
            onOpenChatMessageSearch={function () { openTaskChatPanel("search"); }}
            isMobile={true}
            onCloseMobile={closeMobileChat}
            compactTaskSheetHeader={true}
            taskSubscribers={subscribers}
            chatTabs={resolvedChatTabs}
            activeChatTab={activeChatTab}
            onChatTabChange={setActiveChatTab}
          />
          {taskChatPanelOverlay ? (
            <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
              {taskChatPanelOverlay}
            </div>
          ) : null}
        </div>
        )}
      </MobileChatSheet>
    </div>
  );


  const taskBody = isReady ? taskContent : (
    <div className="flex-1 flex">
      <TaskViewSkeleton />
    </div>
  );

  // ширина как у md:pl-* в AppRouter: узкая колонка (5rem) + вторая панель раздела «Работа» (15rem)
  const projectZoneLeftClass = !isLeftMenuCollapsed && leftMenuHasPanel(menuPathname) ? "md:left-80" : "md:left-20";
  // Insets depend on the card's level, so opening another card never resizes those beneath it.
  const gutter = 24 * stackLevel / (stackLevel + 1);
  const nestedInset = hasParent ? `${gutter}px ${gutter}px 0` : undefined;
  const windowHidden = hiddenFromView || stackDepth > 2;

  return (
    <>
      {/* Карточка живёт в зоне проекта, не перекрывает LeftMenu, без подложки */}
      <ProjectContext.Provider value={taskProjectContextValue}>
        <div
          className={[
            "fixed top-0 bottom-0 right-0 left-0 pointer-events-none",
            projectZoneLeftClass,
          ].join(" ")}
          style={{ zIndex: inStack ? 120 - Math.min(stackDepth, 2) : 110, visibility: windowHidden ? "hidden" : undefined }}
          aria-hidden={isWindowActive ? undefined : true}
          inert={isWindowActive ? undefined : ""}
        >
          <div
            className={[
              "absolute inset-0 flex",
              "transform-gpu will-change-transform",
              "transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
              visible ? "translate-y-0" : "translate-y-[110%]",
              isWindowActive && hasParent && visible ? "pointer-events-auto" : "pointer-events-none",
            ].join(" ")}
            onTransitionEnd={onModalTransitionEnd}
          >
            <div
              ref={taskCardRef}
              tabIndex={-1}
              role="dialog"
              aria-label={taskDisplayName || t("project.task.minimized.untitled", "Task")}
              onFocusCapture={(event) => { lastFocusedRef.current = event.target; }}
              style={nestedInset ? { inset: nestedInset, minHeight: 0 } : undefined}
              className={[
                "pointer-events-auto absolute inset-0 ios-safe-area outline-none",
                "bg-white dark:bg-gray-900 shadow-xl flex flex-col min-h-0 overflow-hidden",
                "transition-colors duration-300 motion-reduce:transition-none",
                hasParent ? "rounded-t-xl ring-1 ring-black/10 dark:ring-white/15 sm:rounded-t-2xl" : "",
              ].join(" ")}
            >
              <div className={[
                "relative z-10 flex-1 min-h-0 overflow-hidden",
                "transition-[filter] duration-200 motion-reduce:transition-none",
                inStack && !isWindowActive ? "blur-[3px]" : "",
              ].join(" ")}>
                {taskBody}
              </div>
            </div>
          </div>
        </div>
      </ProjectContext.Provider>
    </>
  );
}

export default React.memo(TaskView);

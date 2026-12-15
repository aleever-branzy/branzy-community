import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BellIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ContextMenu from "../Components/ContextMenu";
import rest from "../http/axios";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import Avatar from "../Components/Avatar";
import AppContext from "../Context/AppContext";
import BasicContext from "../Context/BasicContext";
import { useProject } from "../Project/ProjectContext";
import { useOpenTask } from "../Project/Task/useOpenTask";
import { usePendingInvitations, acceptInvitation, declineInvitation } from "../ProjectList/invitationsStore";
import { useCompanyInvitations, acceptCompanyInvitation, declineCompanyInvitation } from "../People/companyInvitationsStore";
import { refreshTeams } from "../People/teamsStore";
import { isChatEngaged } from "../Messenger/notifications/soundManager";
import useSocketEvent from "../socket/useSocketEvent";
import { NUDGE_EVENT, muteColumn } from "../Owls/OwlPatrol";
import { snooze } from "../Owls/owlSchedule";
import { owlAvatar } from "../Owls/sprites";

const EMPTY = { items: [], dismissed: [] };
const NARROW = "(max-width: 767px)";
function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && Array.isArray(value.items) && Array.isArray(value.dismissed) ? value : EMPTY;
  } catch (_) { return EMPTY; }
}

export default function NotificationFeed() {
  const { currentUser } = useContext(AppContext);
  const { showSnackbar, refreshSidebarProjects } = useContext(BasicContext);
  const project = useProject() || {};
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // На телефоне стопка закрывает весь экран, поэтому до нажатия видна только кнопка со счётчиком.
  const [narrow, setNarrow] = useState(function () { return window.matchMedia(NARROW).matches; });
  const [opened, setOpened] = useState(false);
  useEffect(function () {
    const media = window.matchMedia(NARROW);
    function change() { setNarrow(media.matches); }
    media.addEventListener("change", change);
    return function () { media.removeEventListener("change", change); };
  }, []);
  useEffect(function () { setOpened(false); }, [location.pathname, location.search]);
  const openTask = useOpenTask();
  const key = currentUser?.id ? "branzy.notification-feed." + currentUser.id : null;
  const [state, setState] = useState(EMPTY);
  const [clearing, setClearing] = useState(false);
  const clearTimer = useRef(null);
  const projects = usePendingInvitations();
  const companies = useCompanyInvitations();

  useEffect(function () {
    setState(key ? read(key) : EMPTY);
    setClearing(false);
    function sync(event) { if (event.key === key) setState(read(key)); }
    window.addEventListener("storage", sync);
    return function () { window.removeEventListener("storage", sync); clearTimeout(clearTimer.current); clearTimer.current = null; };
  }, [key]);
  function update(fn) {
    if (!key) return;
    const next = fn(read(key));
    try { localStorage.setItem(key, JSON.stringify(next)); } catch (_) { /* storage may be unavailable */ }
    setState(next);
  }
  function add(item) {
    update(function (prev) {
      if (prev.dismissed.includes(item.id) || prev.items.some(function (entry) { return entry.id === item.id; })) return prev;
      return { ...prev, items: [item].concat(prev.items) };
    });
  }
  function dismiss(id) {
    update(function (prev) { return { items: prev.items.filter(function (item) { return item.id !== id; }), dismissed: Array.from(new Set(prev.dismissed.concat(id))) }; });
  }
  function dismissRelated(target) {
    update(function (prev) {
      const chatId = Number(target.chatId) || 0;
      const chatTask = chatId && prev.items.find(function (item) { return item.type === "message" && item.chatType === "task" && Number(item.chatId) === chatId && Number(item.taskId); });
      const taskId = Number(target.taskId) || Number(chatTask && chatTask.taskId) || 0;
      const removed = prev.items.filter(function (item) {
        if (item.id === target.id) return true;
        if (chatId && item.type === "message" && Number(item.chatId) === chatId) return true;
        return taskId && Number(item.taskId) === taskId &&
          (item.type === "task" || item.type === "nudge" || (item.type === "message" && item.chatType === "task"));
      });
      if (!removed.length) return prev;
      const ids = new Set(removed.map(function (item) { return item.id; }));
      return { items: prev.items.filter(function (item) { return !ids.has(item.id); }), dismissed: Array.from(new Set(prev.dismissed.concat(Array.from(ids)))) };
    });
  }
  useEffect(function () {
    const overlayTaskId = Number(new URLSearchParams(location.search).get("task")) || 0;
    const taskChat = /^\/web_app\/messages\/id\/(\d+)(?:\/|$)/.exec(location.pathname);
    const chat = /^\/web_app\/messages\/chat\/(\d+)(?:\/|$)/.exec(location.pathname);
    if (overlayTaskId) dismissRelated({ taskId: overlayTaskId });
    else if (taskChat) dismissRelated({ taskId: Number(taskChat[1]) });
    else if (chat) dismissRelated({ chatId: Number(chat[1]) });
  }, [key, location.pathname, location.search]);
  useEffect(function () {
    projects.forEach(function (inv) { add({ ...inv, id: "project:" + inv.id, invitationId: inv.id, type: "project" }); });
    companies.forEach(function (inv) { add({ ...inv, id: "company:" + inv.id, invitationId: inv.id, type: "company" }); });
  }, [key, projects, companies]);
  useSocketEvent("unread_messages", function (p) {
    if (!p || p.action !== "increment" || !p.chatId || isChatEngaged(Number(p.chatId)) || (!p.author && !p.message)) return;
    add({ id: "message:" + (p.messageId || Date.now() + Math.random()), type: "message", chatId: Number(p.chatId), chatType: p.chatType, taskId: Number(p.taskId) || 0, author: p.author || "", authorPic: p.authorPic || "", message: p.message || "" });
  });
  useSocketEvent("task_created_notification", function (p) {
    if (p && p.taskId) add({ id: "task:" + p.taskId, type: "task", taskId: p.taskId, taskName: p.taskName, projectName: p.projectName });
  });
  // Находки совят. Старое напоминание о той же задаче заменяется новым.
  useEffect(function () {
    function onNudge(event) {
      const p = event.detail;
      update(function (prev) {
        const others = prev.items.filter(function (item) { return !(item.type === "nudge" && item.taskId === p.taskId); });
        const item = { id: "nudge:" + p.taskId + ":" + Date.now(), type: "nudge", taskId: p.taskId, taskName: p.name, kind: p.kind, days: p.days, owl: p.owl, projectId: p.projectId, columnId: p.columnId, columnName: p.columnName, canConfigure: p.canConfigure };
        return { ...prev, items: [item].concat(others) };
      });
    }
    window.addEventListener(NUDGE_EVENT, onNudge);
    return function () { window.removeEventListener(NUDGE_EVENT, onNudge); };
  }, [key]);
  // Колокольчик: колонка отключается для всего проекта, её напоминания убираются сразу.
  function muteNudgeColumn(target) {
    rest.post("/owl_settings/" + target.projectId, { muteColumnId: target.columnId }).then(function () {
      muteColumn(target.columnId);
      update(function (prev) {
        return { ...prev, items: prev.items.filter(function (item) { return !(item.type === "nudge" && item.columnId === target.columnId); }) };
      });
    }).catch(function () { showSnackbar(t("owls.settings.error", "Could not save owl settings"), "error"); });
  }
  const [bellMenu, setBellMenu] = useState(null);
  // Пункты запоминаются: ContextMenu пересчитывает позицию при каждом новом массиве.
  const bellItems = useMemo(function () {
    if (!bellMenu) return [];
    return [{ id: "mute", label: t("owls.muteColumn", { name: bellMenu.item.columnName, defaultValue: "Don't notify about “{{name}}”" }), onClick: function () { muteNudgeColumn(bellMenu.item); } }];
  }, [bellMenu]);
  const visible = state.items.filter(function (item) {
    if (item.type === "project") return projects.some(function (inv) { return inv.id === item.invitationId; });
    if (item.type === "company") return companies.some(function (inv) { return inv.id === item.invitationId; });
    return true;
  });
  function clearAll() {
    if (clearing || !visible.length) return;
    const ids = visible.map(function (item) { return item.id; });
    setClearing(true);
    function next() {
      const id = ids.shift();
      if (!id) { clearTimer.current = null; setClearing(false); return; }
      dismiss(id);
      clearTimer.current = setTimeout(next, 100);
    }
    next();
  }
  function resolve(item, accept) {
    const action = item.type === "project" ? (accept ? acceptInvitation : declineInvitation) : (accept ? acceptCompanyInvitation : declineCompanyInvitation);
    action(item.invitationId).then(function (projectId) {
      dismiss(item.id);
      if (accept && item.type === "project") {
        refreshSidebarProjects?.();
        if (projectId) { project.setProjectId?.(projectId); navigate("/web_app/tasks"); }
      } else if (accept) { refreshTeams(); navigate("/web_app/people"); }
    }).catch(function () { showSnackbar(t("people.invitations.errors.resolve", "Could not process the invitation"), "error"); });
  }
  // В чате стопка закрыла бы переписку и поле ввода.
  const inChats = location.pathname.startsWith("/web_app/messages");
  const collapsed = (narrow || inChats) && !opened && visible.length > 0;
  if (collapsed) {
    return <div className={"pointer-events-none fixed right-4 z-[130] " + (inChats ? "bottom-[calc(9rem+env(safe-area-inset-bottom,0px))]" : "bottom-[calc(5rem+env(safe-area-inset-bottom,0px))]")}>
      <button type="button" onClick={function () { setOpened(true); }} aria-expanded="false" className="pointer-events-auto min-h-11 cursor-pointer rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-indigo-700 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300">{t("notificationFeed.show", { count: visible.length, defaultValue: "Notifications: {{count}}" })}</button>
    </div>;
  }
  return <div className="pointer-events-none fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] right-4 z-[130] flex max-h-[calc(100dvh-10rem)] flex-col items-end gap-2 md:bottom-4 md:max-h-[calc(100dvh-6.25rem)]">
    {visible.length > 0 && <button type="button" onClick={clearAll} disabled={clearing} className="pointer-events-auto cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-lg hover:bg-slate-50 disabled:cursor-default disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">{t("notificationFeed.clearAll", "Hide all notifications")}</button>}
    <div className="pointer-events-auto flex min-h-0 flex-col gap-2 overflow-y-auto overflow-x-hidden">
      <AnimatePresence initial={false}>
        {visible.map(function (item) {
          const invitation = item.type === "project" || item.type === "company";
          const nudge = item.type === "nudge";
          const overdue = nudge && item.kind === "overdue";
          const title = nudge ? (overdue ? t("owls.overdueTitle", "Hoot! I found an overdue task. Don't leave it like this!") : t("owls.staleTitle", "Hoot… This one hasn't moved in a while. Is it done already?")) : item.type === "project" ? t("messenger.inviteToast.header.title", "Project invitation") : item.type === "company" ? t("notificationFeed.companyInvitation", "Company invitation") : item.type === "task" ? t("notificationFeed.taskCreated", "New task") : item.author;
          const name = item.type === "task" || nudge ? item.taskName : item.projectName || item.companyName || item.message;
          return <motion.div layout key={item.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 360 }} transition={{ duration: 0.25 }} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.35} onDragEnd={function (_, info) { if (info.offset.x > 80 || info.velocity.x > 500) dismiss(item.id); }} className="pointer-events-auto w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <div className="flex items-start gap-3">
              {nudge ? <span aria-hidden="true" className="shrink-0" dangerouslySetInnerHTML={{ __html: owlAvatar(item.owl) }} /> : <Avatar src={item.authorPic || item.projectPic || ""} fallback={(name || title || "?").charAt(0).toUpperCase()} size={36} />}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={function () { const taskId = item.type === "task" || nudge || (item.type === "message" && item.chatType === "task") ? item.taskId : 0; dismissRelated({ id: item.id, taskId: taskId, chatId: item.type === "message" ? item.chatId : 0 }); if (item.type === "message") { if (taskId) openTask(taskId, { chat: true }); else if (item.chatId) navigate("/web_app/messages/chat/" + item.chatId); } else if (item.type === "task" || nudge) { openTask(item.taskId); } }}>
                {nudge
                  ? <span className={"block w-fit rounded-2xl rounded-tl-sm px-3 py-2 text-sm " + (overdue ? "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-200" : "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-100")}>{title}</span>
                  : <span className="block truncate text-xs font-medium text-indigo-600 dark:text-indigo-400">{title}</span>}
                <span className="mt-1 block break-words text-sm text-slate-900 dark:text-slate-100">{name}</span>
                {nudge && <span className="block text-xs text-slate-500 dark:text-slate-400">{overdue ? t("owls.overdueDays", "Days overdue: {{count}}", { count: item.days }) : t("owls.staleDays", "Days without moving: {{count}}", { count: item.days })}</span>}
                {item.type === "task" && item.projectName && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{item.projectName}</span>}
                {invitation && item.inviterName && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{t("messenger.inviteToast.states.invitedBy", { name: item.inviterName, defaultValue: "Invited by {{name}}" })}</span>}
              </button>
              <div className="flex shrink-0 flex-col items-center gap-1">
                <button type="button" onClick={function () { dismiss(item.id); }} aria-label={t("notificationFeed.close", "Close notification")} className="shrink-0 cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"><XMarkIcon className="h-4 w-4" /></button>
                {nudge && item.canConfigure && <button type="button" onClick={function (event) { const r = event.currentTarget.getBoundingClientRect(); setBellMenu({ anchor: { x: r.right, y: r.bottom }, item: item }); }} title={t("owls.mute", "Notification options")} aria-label={t("owls.mute", "Notification options")} aria-haspopup="menu" className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"><BellIcon className="h-4 w-4" /></button>}
              </div>
            </div>
            {nudge && <div className="mt-2 flex justify-end"><button type="button" onClick={function () { snooze(item.taskId); dismiss(item.id); }} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-600 dark:text-slate-200">{overdue ? t("owls.later", "Remind in a week") : t("owls.stillWorking", "Still working")}</button></div>}
            {invitation && <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={function () { resolve(item, false); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-600 dark:text-slate-200">{t("messenger.inviteToast.actions.decline", "Decline")}</button><button type="button" onClick={function () { resolve(item, true); }} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white">{t("messenger.inviteToast.actions.accept", "Accept")}</button></div>}
          </motion.div>;
        })}
      </AnimatePresence>
    </div>
    <ContextMenu isOpen={!!bellMenu} anchorPoint={bellMenu && bellMenu.anchor} items={bellItems} onClose={function () { setBellMenu(null); }} closeOnScroll={false} style={{ zIndex: 140 }} className="pointer-events-auto" />
  </div>;
}

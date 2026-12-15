import React, { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArchiveBoxIcon, ArrowRightStartOnRectangleIcon, ArrowUpOnSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import rest from "../../http/axios";
import Button from "../../Components/Button";
import BasicContext from "../../Context/BasicContext";
import AppContext from "../../Context/AppContext";
import usePresence from "../../presence/usePresence";
import useSocket from "../../socket/useSocket";
import { useOpenTask } from "../../Project/Task/useOpenTask";
import { useChatTaskMeta } from "../store/messagesStore";
import { getChatImage } from "../chatImage";
import ChatSettingsPanelShell from "./ChatSettingsPanelShell.jsx";
import ChatTranslationRow from "./ChatTranslationRow.jsx";
import {
  ChatMembersList,
  getInitials,
  isParticipantActive,
} from "./chatSettingsShared";

/** Настройки чата задачи. Групповые настройки находятся в GroupSettingsModal. */
export default function ChatSettingsModal({ activeChat, onClose, onChatLeft, meetingActions }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const basicContext = useContext(BasicContext) || {};
  const appContext = useContext(AppContext) || {};
  const currentUser = appContext.currentUser || null;
  const showSnackbar =
    typeof basicContext.showSnackbar === "function"
      ? basicContext.showSnackbar
      : function () {};
  const { socket } = useSocket();
  const openTaskCard = useOpenTask();

  const chatId = Number(activeChat?.chatId || 0);
  const taskMeta = useChatTaskMeta(chatId);
  const isTask = !activeChat?.chatType || activeChat.chatType === "task";
  const projectId = Number(activeChat?.projectId || taskMeta?.projectId || 0);
  const taskId = Number(activeChat?.taskId || taskMeta?.taskId || 0);
  const participants = useMemo(function () {
    const source = taskMeta && Array.isArray(taskMeta.subscribers)
      ? taskMeta.subscribers
      : [];
    return source.filter(isParticipantActive);
  }, [taskMeta]);
  const presenceIds = useMemo(function () {
    return participants
      .map(function (user) { return user?.userId ? Number(user.userId) : 0; })
      .filter(Boolean);
  }, [participants]);
  const presenceMap = usePresence(presenceIds);
  const currentUserId = Number(currentUser?.id || 0);
  const onlineCount = useMemo(function () {
    return participants.filter(function (user) {
      if (user?.self) return true;
      const entry = presenceMap[Number(user?.userId || 0)];
      return Boolean(entry && entry.online);
    }).length;
  }, [participants, presenceMap]);

  const headerTitle =
    taskMeta?.name || activeChat?.taskName || activeChat?.title || t("messages.emptyTaskName", "Untitled");
  const headerAvatarSrc = getChatImage({
    ...(activeChat || {}),
    ...(taskMeta && typeof taskMeta === "object" ? taskMeta : {}),
  });
  const projectName = String(
    taskMeta?.projectName || activeChat?.projectName || "",
  ).trim();
  const canOpenTask = isTask && Boolean(projectId && taskId);
  const [isLeaving, setIsLeaving] = useState(false);

  function openTask() {
    if (canOpenTask) openTaskCard(taskId);
  }

  function startDirectChat(userId) {
    const targetUserId = Number(userId || 0);
    if (!targetUserId) return;
    onClose?.();
    navigate("/web_app/messages?action=start_direct_chat&userId=" + String(targetUserId));
  }

  const isMeetingChat = activeChat?.chatType === "meeting" && Boolean(meetingActions);

  // Чат встречи неотделим от встречи: организатор удаляет её целиком,
  // остальные участники могут только архивировать чат.
  function handleArchiveMeetingChat() {
    if (!chatId || isLeaving) return;
    setIsLeaving(true);
    rest
      .post("/chat/archive", { chatIds: [chatId], archived: true })
      .then(function () {
        onChatLeft?.(chatId);
        onClose?.();
        showSnackbar(t("messages.archiveChatSuccess", "Chat archived"), "success");
      })
      .catch(function () {
        showSnackbar(t("messages.archiveChatError", "Failed to update archive"), "error");
      })
      .finally(function () { setIsLeaving(false); });
  }

  function handleLeave() {
    if (!chatId || !taskId || !projectId || isLeaving) return;
    setIsLeaving(true);
    rest
      .post("/remove_subscriber", {
        projectId,
        taskId,
        userId: currentUserId,
        clientSocketId: socket?.id || null,
      })
      .then(function () {
        onChatLeft?.(chatId);
        onClose?.();
        showSnackbar(
          t("messages.chatSettings.leaveTaskSuccess", {
            defaultValue: "Вы отписались от задачи",
          }),
          "success",
        );
      })
      .catch(function (error) {
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.leaveError", { defaultValue: "Не удалось выйти" }),
          "error",
        );
      })
      .finally(function () { setIsLeaving(false); });
  }

  return (
    <ChatSettingsPanelShell onBack={onClose}>
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          {headerAvatarSrc ? (
            <img src={headerAvatarSrc} alt={headerTitle} className="h-[88px] w-[88px] rounded-full object-cover" />
          ) : (
            <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-slate-200 text-lg font-semibold text-slate-600 dark:bg-gray-700 dark:text-slate-200">
              {getInitials(headerTitle, "#")}
            </div>
          )}
          <div className="mt-4 w-full max-w-full">
            <h1 className="max-w-full break-words text-xl font-semibold text-slate-900 dark:text-slate-100">
              {headerTitle}
            </h1>
          </div>
          {projectName ? (
            <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              {projectName}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("messages.chatSettings.membersSummary", {
              defaultValue: "Участники {{total}}, Онлайн {{online}}",
              total: participants.length,
              online: onlineCount,
            })}
          </p>
        </div>

        <div className="flex justify-center">
          <div className="flex w-full max-w-md gap-3 overflow-x-auto pb-1">
            {canOpenTask ? (
              <Button variant="tile" size="tile" rounded="xl" layout="stacked" onClick={openTask} className="min-h-24 min-w-28 flex-1">
                <ArrowUpOnSquareIcon className="h-6 w-6" />
                <span>{t("messages.openTask", "Open task")}</span>
              </Button>
            ) : null}
            {canOpenTask ? (
              <Button variant="tile" size="tile" rounded="xl" layout="stacked" onClick={handleLeave} disabled={isLeaving} className="min-h-24 min-w-28 flex-1">
                <ArrowRightStartOnRectangleIcon className="h-6 w-6" />
                <span>{t("messages.chatSettings.leaveButton", { defaultValue: "Выйти" })}</span>
              </Button>
            ) : null}
            {isMeetingChat ? (
              <Button
                variant="tile" size="tile" rounded="xl" layout="stacked"
                onClick={meetingActions.isOrganizer ? meetingActions.onDelete : handleArchiveMeetingChat}
                disabled={isLeaving}
                className="min-h-24 min-w-28 flex-1"
              >
                {meetingActions.isOrganizer ? <TrashIcon className="h-6 w-6" /> : <ArchiveBoxIcon className="h-6 w-6" />}
                <span>
                  {meetingActions.isOrganizer
                    ? t("meetings.meetingView.delete", "Удалить встречу")
                    : t("messages.archiveChat", "В архив")}
                </span>
              </Button>
            ) : null}
          </div>
        </div>

        {chatId > 0 ? <ChatTranslationRow chatId={chatId} /> : null}

        <ChatMembersList
          participants={participants}
          presenceMap={presenceMap}
          currentUser={currentUser}
          onStartDirectChat={startDirectChat}
        />
      </div>
    </ChatSettingsPanelShell>
  );
}

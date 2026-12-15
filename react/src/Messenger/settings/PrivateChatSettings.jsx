import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MdEmail, MdOutlineMessage, MdBusiness, MdShare } from "react-icons/md";
import AppContext from "../../Context/AppContext";
import { useChatTaskMeta } from "../store/messagesStore";
import { getInitials } from "./chatSettingsShared";
import ChatSettingsPanelShell from "./ChatSettingsPanelShell.jsx";
import ChatTranslationRow from "./ChatTranslationRow.jsx";
import ShareContactModal from "./ShareContactModal.jsx";

/** Профиль собеседника: фото, контактная информация и переход в личный чат. */
export default function PrivateChatSettings({ activeChat, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const appContext = useContext(AppContext) || {};
  const currentUser = appContext.currentUser || null;
  const chatId = Number(activeChat?.chatId || 0);
  const taskMeta = useChatTaskMeta(chatId);
  const [shareOpen, setShareOpen] = useState(false);

  const counterpart = activeChat?.profileUser
    ? activeChat.counterpart || null
    : taskMeta?.counterpart || activeChat?.counterpart || null;
  const targetUserId = Number(counterpart?.userId || activeChat?.counterpartUserId || 0);
  const headerTitle =
    counterpart?.userName ||
    taskMeta?.name ||
    activeChat?.taskName ||
    activeChat?.title ||
    t("messages.emptyTaskName", "Untitled");
  const headerAvatarSrc = counterpart?.userPic || activeChat?.userPic || "";
  const email = counterpart?.email?.trim() || "";
  const aboutMe = counterpart?.aboutMe?.trim() || "";
  const companyName = counterpart?.companyName?.trim() || "";
  const canStartDirect = targetUserId > 0 && targetUserId !== Number(currentUser?.id);
  const messageLabel = t("project.task.subscribers.messageTooltip", "Send message");
  const shareLabel = t("messenger.settings.privateChat.actions.share", "Поделиться");

  function startDirectChat() {
    if (!canStartDirect) return;
    onClose?.();
    navigate(
      "/web_app/messages?action=start_direct_chat&userId=" + String(targetUserId),
    );
  }

  return (
    <ChatSettingsPanelShell onBack={onClose}>
      <div className="flex items-start gap-4 sm:gap-6">
        {headerAvatarSrc ? (
          <img
            src={headerAvatarSrc}
            alt={headerTitle}
          className="block aspect-square w-1/3 max-w-64 shrink-0 rounded-xl object-cover"
          />
        ) : (
        <div className="flex aspect-square w-1/3 max-w-64 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-6xl font-bold text-slate-400 dark:bg-gray-800 dark:text-slate-500">
            {getInitials(headerTitle, "?")}
          </div>
        )}

        <div className="min-w-0 flex-1 text-left">
          <h1 className="break-words text-xl font-bold text-slate-900 dark:text-slate-100">
            {headerTitle}
          </h1>
          {companyName ? (
            <div className="mt-2 flex items-center gap-2">
              <MdBusiness className="h-[18px] w-[18px] shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <p className="min-w-0 break-words text-base text-slate-600 dark:text-slate-300">{companyName}</p>
            </div>
          ) : null}
          {email ? (
            <div className="mt-2 flex items-center gap-2">
              <MdEmail className="h-[18px] w-[18px] shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <p className="min-w-0 break-words text-base text-slate-600 dark:text-slate-300">{email}</p>
            </div>
          ) : null}
          {aboutMe ? (
            <p className="mt-2 whitespace-pre-wrap break-words text-base leading-6 text-slate-600 dark:text-slate-300">
              {aboutMe}
            </p>
          ) : null}
          {canStartDirect ? (
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={startDirectChat}
                title={messageLabel}
                aria-label={messageLabel}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-500/15 dark:text-indigo-400 dark:hover:bg-indigo-500/25 dark:focus-visible:ring-offset-gray-900"
              >
                <MdOutlineMessage className="h-6 w-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={function () { setShareOpen(true); }}
                title={shareLabel}
                aria-label={shareLabel}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 transition-colors hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:bg-indigo-500/15 dark:text-indigo-400 dark:hover:bg-indigo-500/25 dark:focus-visible:ring-offset-gray-900"
              >
                <MdShare className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {chatId > 0 && !activeChat?.profileUser ? (
        <div className="mt-6">
          <ChatTranslationRow chatId={chatId} />
        </div>
      ) : null}
      {shareOpen ? (
        <ShareContactModal
          contact={{ kind: "contact_card", userId: targetUserId, userName: headerTitle, userPic: headerAvatarSrc || null }}
          onClose={function () { setShareOpen(false); }}
        />
      ) : null}
    </ChatSettingsPanelShell>
  );
}

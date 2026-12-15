import React, { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowsPointingOutIcon, XMarkIcon } from "@heroicons/react/24/outline";

import rest from "../../http/axios";
import BasicContext from "../../Context/BasicContext";
import { buildDraftChat } from "../draftChat";
import { closeChatPopup, useChatPopupTarget } from "./chatPopupStore";

const ChatView = lazy(() => import("../ChatView"));
const ChatSettingsModal = lazy(() => import("../settings/index.jsx"));
const PrivateChatSettings = lazy(() => import("../settings/index.jsx").then((m) => ({ default: m.PrivateChatSettings })));
const ChatMessageSearchPanel = lazy(() => import("../ChatMessageSearchPanel.jsx"));

const BUTTON = "cursor-pointer rounded p-1 text-gray-400 hover:text-gray-600 dark:hover:text-slate-300";

function asActiveChat(chat) {
  return { ...chat, chatType: chat.chatType || "direct", taskName: chat.taskName || chat.title || chat.name || "" };
}

// Окно личного чата в правом нижнем углу: простой контейнер вокруг ChatView.
function ChatPopup({ userId }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const showSnackbar = useContext(BasicContext)?.showSnackbar;
  const chatViewRef = useRef(null);
  const [chat, setChat] = useState(null);
  const [panel, setPanel] = useState(null); // null | "settings" | "search" | { profile }

  const fail = function () {
    showSnackbar?.(t("messages.directChat.startError", "Failed to open the chat"), "error");
  };

  useEffect(function () {
    let cancelled = false;
    rest.post("/open_or_permit_creation", { targetUserId: userId })
      .then(function (response) {
        if (cancelled) return;
        const data = response?.data || {};
        setChat(data.exists && data.chat?.chatId
          ? asActiveChat(data.chat)
          : buildDraftChat(data.draft || { counterpartUserId: userId }));
      })
      .catch(function () {
        if (cancelled) return;
        fail();
        closeChatPopup();
      });
    return function () { cancelled = true; };
  }, [userId]);

  const createChat = function () {
    return rest.post("/open_or_create_direct_chat", { targetUserId: userId })
      .then(function (response) {
        const created = response?.data?.chat;
        return created?.chatId ? asActiveChat(created) : null;
      })
      .catch(function () { fail(); return null; });
  };

  const expand = function () {
    closeChatPopup();
    navigate(chat?.chatId
      ? `/web_app/messages/chat/${chat.chatId}`
      : `/web_app/messages?action=start_direct_chat&userId=${userId}`);
  };

  const openProfile = function (user) {
    if (!user?.userId) return;
    setPanel({
      profile: {
        userId: Number(user.userId),
        userName: user.userName || user.name || user.fullName || user.email || "",
        userPic: user.userPic || "",
        email: user.email || user.userEmail || "",
        aboutMe: user.aboutMe || user.about_me || "",
      },
    });
  };

  const closePanel = function () { setPanel(null); };
  const profile = panel?.profile;
  const title = chat?.counterpart?.userName || chat?.taskName || "";

  return (
    <div
      role="dialog"
      aria-label={title || t("project.task.subscribers.messageTooltip", "Send message")}
      // Escape в поле ввода не должен закрывать задачу под окном.
      onKeyDown={function (event) { if (event.key === "Escape") event.stopPropagation(); }}
      className="fixed bottom-4 right-4 z-[125] flex h-[680px] max-h-[calc(100dvh-6rem)] w-[380px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-gray-200 dark:bg-gray-900 dark:ring-gray-700"
    >
      <div className="flex shrink-0 items-center justify-end gap-1 border-b border-gray-200 px-2 py-1 dark:border-gray-800">
        <button type="button" className={BUTTON} onClick={expand}
          title={t("navigation.leftMenu.navigation.chats", "Chats")} aria-label={t("navigation.leftMenu.navigation.chats", "Chats")}>
          <ArrowsPointingOutIcon className="h-4 w-4" />
        </button>
        <button type="button" className={BUTTON} onClick={closeChatPopup}
          title={t("common.close", "Close")} aria-label={t("common.close", "Close")}>
          <XMarkIcon className="h-4 w-4" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={null}>
          {chat ? (
            <ChatView
              ref={chatViewRef}
              activeChat={chat}
              isMobile={false}
              onCreateDraftChat={createChat}
              onDraftChatCreated={setChat}
              onOpenChatSettings={function () { if (chat.chatId) setPanel("settings"); }}
              onOpenUserProfile={openProfile}
              onOpenChatMessageSearch={function () { if (chat.chatId) setPanel("search"); }}
            />
          ) : null}
          {panel ? (
            <div className="absolute inset-0 z-20 bg-white dark:bg-gray-900">
              {profile ? (
                <PrivateChatSettings
                  activeChat={{ ...chat, chatType: "direct", profileUser: true, title: profile.userName, userPic: profile.userPic, counterpartUserId: profile.userId, counterpart: profile }}
                  onClose={closePanel}
                />
              ) : panel === "settings" ? (
                <ChatSettingsModal activeChat={chat} onChatLeft={closeChatPopup} onClose={closePanel} />
              ) : (
                <ChatMessageSearchPanel
                  chatId={Number(chat.chatId)}
                  onClose={closePanel}
                  onSelectMessage={function (messageId) {
                    closePanel();
                    chatViewRef.current?.jumpToMessage(messageId);
                  }}
                />
              )}
            </div>
          ) : null}
        </Suspense>
      </div>
    </div>
  );
}

export default function ChatPopupHost() {
  const target = useChatPopupTarget();
  const { pathname } = useLocation();
  const inMessenger = pathname.startsWith("/web_app/messages");

  // В мессенджере окно не нужно; после выхода из аккаунта оно не должно всплыть у следующего.
  useEffect(function () { if (inMessenger) closeChatPopup(); }, [inMessenger]);
  useEffect(function () { return closeChatPopup; }, []);

  if (!target || inMessenger) return null;
  return createPortal(<ChatPopup key={target.userId} userId={target.userId} />, document.body);
}

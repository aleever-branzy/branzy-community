import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import ModalView from "./ModalView";
import ChatPicker from "./ChatPicker";
import rest from "../http/axios";
import { webOrigin } from "../desktop/desktopBridge";
import { makeClientId } from "../Messenger/store/messagesStore";
import { refreshChatList } from "../Messenger/store/chatListStore";
import BasicContext from "../Context/BasicContext";

/**
 * Выбор чатов и отправка в них карточки-виджета (задача / встреча).
 * card — снапшот для files_meta сообщения; null, пока вызывающий его готовит
 * (loading) или не смог подготовить (loadError).
 */
export default function SendCardToChatModal({
  title,
  card,
  loading = false,
  loadError = "",
  successMessage,
  onClose,
  onSent,
}) {
  const { t } = useTranslation();
  const basicContext = React.useContext(BasicContext) || {};
  const showSnackbar = typeof basicContext.showSnackbar === "function"
    ? basicContext.showSnackbar
    : function () {};

  const [selectedChats, setSelectedChats] = useState(function () { return new Map(); });
  const [sentChatIds, setSentChatIds] = useState(function () { return new Set(); });
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  // clientId на каждый чат живёт между повторами: сервер отдаёт уже созданное
  // сообщение вместо дубля.
  const clientIdsRef = useRef(new Map());

  function toggleChat(item) {
    if (!item || !item.chatId) return;
    const id = Number(item.chatId);
    setSelectedChats(function (prev) {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, item);
      return next;
    });
  }

  function send() {
    if (!card || selectedChats.size === 0 || isSending) return;

    setIsSending(true);
    setError("");

    const targets = Array.from(selectedChats.values()).filter(function (item) {
      return !sentChatIds.has(Number(item.chatId));
    });

    Promise.allSettled(targets.map(function (item) {
      const id = Number(item.chatId);
      if (!clientIdsRef.current.has(id)) clientIdsRef.current.set(id, makeClientId());

      return rest.post("/add_message", {
        chatId: id,
        taskId: Number(item.taskId || 0),
        projectId: Number(card.projectId || 0),
        message: card.kind === "task_card" && card.taskId
          ? [card.title, `${webOrigin()}/web_app/tasks?task=${card.taskId}${card.projectId ? `&project=${card.projectId}` : ""}`].filter(Boolean).join("\n")
          : card.title || "",
        clientId: clientIdsRef.current.get(id),
        filesMeta: [card],
        // Оптимистичного сообщения здесь нет: сокет-событие должно дойти до
        // уже открытого чата сразу после сохранения карточки сервером.
        clientSocketId: null,
      }).then(function (response) {
        const data = response && response.data ? response.data : {};
        if (data.status !== "ok") throw new Error("Message was not sent");
        setSentChatIds(function (prev) { return new Set(prev).add(id); });
      });
    }))
      .then(function (results) {
        void refreshChatList();
        if (results.some(function (result) { return result.status === "rejected"; })) {
          setError(t(
            "components.sendCardToChat.partialError",
            "Не во все чаты удалось отправить. Нажмите «Отправить», чтобы повторить.",
          ));
          return;
        }
        showSnackbar(successMessage || t("components.sendCardToChat.success", "Отправлено в чат"), "success");
        if (typeof onSent === "function") onSent(Array.from(selectedChats.values()));
        if (typeof onClose === "function") onClose();
      })
      .finally(function () {
        setIsSending(false);
      });
  }

  return (
    <ModalView
      title={title}
      smMinWidth="34rem"
      closeLabel={t("common.cancel", "Отмена")}
      closeOnBackdrop={!isSending}
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={send}
          disabled={!card || selectedChats.size === 0 || isSending}
          className="cursor-pointer rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSending
            ? t("common.loading", "Загрузка...")
            : t("components.sendCardToChat.send", "Отправить")}
        </button>
      }
    >
      <div className="flex h-[60vh] min-h-0 flex-col gap-2">
        {loading ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("common.loading", "Загрузка...")}
          </div>
        ) : !card ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-400">
            {loadError}
          </p>
        ) : (
          <ChatPicker selectedChats={selectedChats} onToggle={toggleChat} />
        )}

        {error && card ? (
          <p className="shrink-0 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : null}
      </div>
    </ModalView>
  );
}

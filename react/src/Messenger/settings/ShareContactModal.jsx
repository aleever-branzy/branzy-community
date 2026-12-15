import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import UserPickerModal from "../../Components/UserPickerModal";
import rest from "../../http/axios";
import BasicContext from "../../Context/BasicContext";
import { makeClientId } from "../store/messagesStore";
import { refreshChatList } from "../store/chatListStore";

/**
 * «Поделиться контактом»: выбор получателей и отправка им карточки контакта
 * в личный чат (чат заводится, если его ещё нет).
 */
export default function ShareContactModal({ contact, onClose }) {
  const { t } = useTranslation();
  const basicContext = React.useContext(BasicContext) || {};
  const showSnackbar = typeof basicContext.showSnackbar === "function"
    ? basicContext.showSnackbar
    : function () {};

  const [selected, setSelected] = useState(function () { return new Map(); });
  const [isSending, setIsSending] = useState(false);
  const sentIdsRef = useRef(new Set());
  // clientId на получателя живёт между повторами: сервер отдаёт уже созданное
  // сообщение вместо дубля.
  const clientIdsRef = useRef(new Map());

  function toggle(user) {
    const id = Number(user && user.id);
    if (!id) return;
    setSelected(function (prev) {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, user);
      return next;
    });
  }

  function send() {
    if (selected.size === 0 || isSending) return;
    setIsSending(true);

    const targets = Array.from(selected.keys()).filter(function (id) {
      return !sentIdsRef.current.has(id);
    });

    Promise.allSettled(targets.map(function (id) {
      if (!clientIdsRef.current.has(id)) clientIdsRef.current.set(id, makeClientId());
      return rest.post("/open_or_create_direct_chat", { targetUserId: id })
        .then(function (response) {
          const chat = response && response.data ? response.data.chat : null;
          if (!chat || !chat.chatId) throw new Error("no_chat");
          return rest.post("/add_message", {
            chatId: Number(chat.chatId),
            taskId: Number(chat.taskId || 0),
            projectId: 0,
            // Карточка рисуется, только когда у сообщения нет текста.
            message: "",
            clientId: clientIdsRef.current.get(id),
            filesMeta: [contact],
            clientSocketId: null,
          });
        })
        .then(function (response) {
          const data = response && response.data ? response.data : {};
          if (data.status !== "ok") throw new Error("Message was not sent");
          sentIdsRef.current.add(id);
        });
    }))
      .then(function (results) {
        void refreshChatList();
        if (results.some(function (result) { return result.status === "rejected"; })) {
          showSnackbar(t(
            "messenger.settings.shareContact.error",
            "Не удалось отправить контакт. Нажмите «Отправить», чтобы повторить.",
          ), "error");
          return;
        }
        showSnackbar(t("messenger.settings.shareContact.success", "Контакт отправлен"), "success");
        if (typeof onClose === "function") onClose();
      })
      .finally(function () {
        setIsSending(false);
      });
  }

  return (
    <UserPickerModal
      title={t("messenger.settings.shareContact.title", "Поделиться контактом")}
      mode="multi"
      selectedUsers={selected}
      onToggle={toggle}
      onClose={onClose}
      onDone={send}
      doneLabel={isSending
        ? t("common.loading", "Загрузка...")
        : t("messenger.settings.shareContact.send", "Отправить")}
    />
  );
}

import React, { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, QuestionMarkCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Avatar, { getInitials } from "./Avatar";
import { getChatImage } from "../Messenger/chatImage";
import { formatUserDisplayName } from "../Messenger/displayName";
import {
  loadNextChatListPage,
  refreshChatList,
  useChatListMeta,
  useChats,
} from "../Messenger/store/chatListStore";

/**
 * Чаты, в которые можно что-то отправить: всё, что есть в списке мессенджера,
 * кроме клиентских переписок (сообщение уйдёт наружу — в Telegram/WhatsApp/почту),
 * архивных и заблокированных личных чатов. Порядок тот же, что в мессенджере.
 *
 * Поиска нет намеренно — это просто список с множественным выбором. Выбор
 * хранится объектами (Map chatId → item), чтобы ряд выбранных не зависел от
 * подгрузки страниц. Страницы догружаются по достижении конца списка.
 */

export function isSendableChat(item) {
  if (!item || !item.chatId) return false;
  const chatType = String(item.chatType || "task").toLowerCase();
  return chatType !== "client" && !item.archived && !item.blocked;
}

export function getChatTitle(item) {
  if (!item) return "";
  if (String(item.chatType || "").toLowerCase() === "direct") {
    return formatUserDisplayName(item.counterpart || item, item.taskName || "");
  }
  return item.taskName || item.title || item.name || "";
}

export default function ChatPicker({
  selectedChats,
  onToggle,
  excludeChatIds,
  listClassName = "",
}) {
  const { t } = useTranslation();
  const chats = useChats();
  const meta = useChatListMeta();

  useEffect(function () {
    void refreshChatList();
  }, []);

  const excluded = useMemo(
    function () {
      return new Set((Array.isArray(excludeChatIds) ? excludeChatIds : []).map(Number));
    },
    [excludeChatIds],
  );

  const items = useMemo(
    function () {
      return (Array.isArray(chats) ? chats : []).filter(function (item) {
        return isSendableChat(item) && !excluded.has(Number(item.chatId));
      });
    },
    [chats, excluded],
  );

  const selectedList = useMemo(
    function () {
      return selectedChats instanceof Map ? Array.from(selectedChats.values()) : [];
    },
    [selectedChats],
  );

  function kindLabel(item) {
    switch (String(item.chatType || "").toLowerCase()) {
      case "task":
        return t("components.chatPicker.kind.task", "Task");
      case "meeting":
        return t("components.chatPicker.kind.meeting", "Meeting");
      case "group":
        return t("components.chatPicker.kind.group", "Group");
      default:
        return "";
    }
  }

  function handleScroll(event) {
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160 && meta.hasMore && !meta.loading) {
      void loadNextChatListPage();
    }
  }

  const isLoading = !meta.ready && items.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Полоса выбранных занимает место всегда: иначе первый выбранный чат
          сдвигал бы список вниз. */}
      <div className="flex shrink-0 gap-3 overflow-x-auto pb-1">
          {selectedList.map(function (item) {
            const title = getChatTitle(item);
            return (
              <button
                key={item.chatId}
                type="button"
                onClick={function () {
                  onToggle(item);
                }}
                className="group flex w-16 shrink-0 flex-col items-center gap-1"
                title={t("components.chatPicker.deselect", "Remove")}
              >
                <span className="relative">
                  <Avatar
                    src={getChatImage(item)}
                    alt={title}
                    fallback={getInitials(title, "#")}
                    size={48}
                  />
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-700 text-white dark:border-slate-900">
                    <XMarkIcon className="h-2.5 w-2.5" />
                  </span>
                </span>
                <span className="w-full truncate text-center text-xs text-slate-600 dark:text-slate-400">
                  {title}
                </span>
              </button>
            );
          })}
        {selectedList.length === 0 ? (
          <div
            className="flex w-16 shrink-0 flex-col items-center gap-1"
            title={t("components.chatPicker.noSelection", "No chat selected")}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-dotted border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-500">
              <QuestionMarkCircleIcon className="h-6 w-6" />
            </span>
            <span className="h-4 w-full" />
          </div>
        ) : null}
      </div>

      <div
        className={"min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 " + listClassName}
        onScroll={handleScroll}
      >
        {isLoading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t("components.chatPicker.loading", "Loading...")}
          </p>
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t("components.chatPicker.empty", "No chats available")}
          </p>
        ) : (
          items.map(function (item) {
            const chatId = Number(item.chatId);
            const title = getChatTitle(item);
            const kind = kindLabel(item);
            const selected = selectedChats instanceof Map && selectedChats.has(chatId);
            return (
              <button
                key={chatId}
                type="button"
                role="checkbox"
                aria-checked={selected}
                onClick={function () {
                  onToggle(item);
                }}
                className={
                  "flex w-full min-w-0 items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " +
                  (selected
                    ? "border-indigo-300 bg-indigo-50 dark:border-indigo-500/60 dark:bg-indigo-950/30"
                    : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")
                }
              >
                <Avatar
                  src={getChatImage(item)}
                  alt={title}
                  fallback={getInitials(title, "#")}
                  size={40}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {title}
                  </span>
                  {kind ? (
                    <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                      {kind}
                    </span>
                  ) : null}
                </span>
                <span
                  className={
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition " +
                    (selected
                      ? "border-indigo-500 bg-indigo-500 text-white"
                      : "border-slate-300 bg-white text-transparent dark:border-slate-600 dark:bg-slate-900")
                  }
                >
                  <CheckIcon className="h-4 w-4" />
                </span>
              </button>
            );
          })
        )}

        {meta.loading && items.length > 0 ? (
          <p className="py-2 text-center text-xs text-slate-400">
            {t("components.chatPicker.loading", "Loading...")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

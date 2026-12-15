import React from "react";
import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { formatDistanceToNowStrict } from "date-fns";
import { enUS, ru } from "date-fns/locale";
import { useTranslation } from "react-i18next";

// Match the Kanban message preview while fitting the existing row height.
export default function UnreadMessagePreview({ task, openTask, overlap = false }) {
  const { i18n } = useTranslation();
  const count = Math.max(0, Number(task.messsageNtfc) || 0);
  if (!count) return null;
  const isRu = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru");
  const message = task.lastMessage;
  const preview = message ? [message.userName, message.text].filter(Boolean).join(": ") : "";
  let ago = "";
  if (message && message.createdAt) {
    try {
      ago = formatDistanceToNowStrict(new Date(message.createdAt), { addSuffix: true, locale: isRu ? ru : enUS });
    } catch (_) { /* Invalid dates should not hide the unread indicator. */ }
  }
  const label = [isRu ? `Непрочитанных сообщений: ${count}` : `Unread messages: ${count}`, preview, ago].filter(Boolean).join(" · ");
  return <button type="button" title={label} aria-label={label} onClick={event => { event.stopPropagation(); openTask(task.id); }} className={"relative flex w-[220px] min-w-0 shrink items-center gap-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 " + (overlap && message ? "-ml-1.5 " : "")}>
    {message ? <>
      {message.userPic ? <img src={message.userPic} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-gray-300 dark:ring-slate-600" /> : <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs font-semibold text-gray-600 dark:bg-gray-700 dark:text-slate-300">{(message.userName || "?").slice(0, 1).toUpperCase()}</span>}
      <span className="relative min-w-0 flex-1 rounded-2xl bg-black/5 px-2 py-1 dark:bg-black/30">
        <span className="flex min-w-0 items-baseline gap-1 pr-2 leading-4">
          <span className="min-w-0 truncate text-xs font-semibold text-gray-900 dark:text-gray-100">{message.userName}</span>
          {ago && <span className="min-w-0 truncate text-[11px] text-gray-500 dark:text-gray-400">{ago}</span>}
        </span>
        <span className="block truncate text-xs leading-4 text-gray-700 dark:text-gray-300">{message.text}</span>
        <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold text-white">{count > 99 ? "99+" : count}</span>
      </span>
    </> : <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300"><EnvelopeIcon className="h-4 w-4" aria-hidden="true" />{count > 99 ? "99+" : count}</span>}
  </button>;
}

import React from "react";
import { MdChecklist } from "react-icons/md";
import { useOpenTask } from "../../Project/Task/useOpenTask";
import { useTranslation } from "react-i18next";
import {
  normalizeTaskPriority,
  TASK_PRIORITY_KEYS,
  TASK_PRIORITY_LABELS,
} from "../../utils/taskPriority";

const PRIORITY_COLORS = {
  low: "bg-gray-400",
  medium: "bg-yellow-400",
  high: "bg-red-500",
  critical: "bg-red-700",
};

function formatDate(dateStr, language) {
  if (!dateStr) return null;
  // Дата без времени: иначе Date разберёт её как UTC и западнее Гринвича
  // покажет предыдущий день.
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString(language, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function TaskCard({ meta, timeLabel }) {
  const { t, i18n } = useTranslation();
  const openTaskCard = useOpenTask();
  const { taskId, title, dateTo, priority, columnName, members, description } = meta || {};

  function openTask() {
    openTaskCard(taskId);
  }

  // priority — число 1–4 (в старых карточках — строка).
  const priorityValue = priority ? normalizeTaskPriority(priority) : null;
  const priorityKey = priorityValue ? TASK_PRIORITY_KEYS[priorityValue] : null;
  const priorityDot = priorityKey && PRIORITY_COLORS[priorityKey];
  const priorityLabel = priorityKey
    ? t(`messenger.widgets.taskCard.priority.${priorityKey}`, {
        defaultValue: TASK_PRIORITY_LABELS[priorityValue],
      })
    : null;

  return (
    <div className="relative w-[420px] max-w-full rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900 shadow-sm overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        onClick={openTask}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openTask();
          }
        }}
        className="cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/60"
      >
        <div className="px-4 pt-4 pb-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-400 dark:text-slate-500">
              <MdChecklist className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
              {t("messenger.widgets.taskCard.header.title", "Task")}
            </div>
            {columnName && (
              <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                {columnName}
              </span>
            )}
          </div>
          <div className="text-lg font-semibold text-gray-900 dark:text-gray-100 leading-snug">
            {title || "—"}
          </div>

          {description && (
            <div className="mt-1.5 line-clamp-4 whitespace-pre-line text-sm leading-snug text-gray-600 dark:text-slate-400">
              {description}
            </div>
          )}

          {members && members.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {members.map((m, i) =>
                m.userPic ? (
                  <img
                    key={m.userId ?? i}
                    src={m.userPic}
                    alt={m.userName || ""}
                    title={m.userName}
                    className="h-6 w-6 rounded-full border border-white object-cover dark:border-gray-900"
                  />
                ) : (
                  <div
                    key={m.userId ?? i}
                    title={m.userName}
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-white bg-indigo-100 text-[10px] font-semibold text-indigo-600 dark:border-gray-900 dark:bg-indigo-900/40 dark:text-indigo-300"
                  >
                    {m.userName ? m.userName.slice(0, 1).toUpperCase() : "?"}
                  </div>
                )
              )}
            </div>
          )}
        </div>

        <div className="px-4 pb-3 space-y-2">
        {dateTo && (
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm text-gray-400 dark:text-slate-500">
              {t("messenger.widgets.taskCard.fields.dueDate", "Due date")}
            </span>
            <span className="text-sm text-gray-700 dark:text-gray-300">
              {formatDate(dateTo, i18n.resolvedLanguage || i18n.language)}
            </span>
          </div>
        )}

        {priorityLabel && (
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 text-sm text-gray-400 dark:text-slate-500">
              {t("messenger.widgets.taskCard.fields.priority", "Priority")}
            </span>
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full shrink-0 ${priorityDot}`} />
              <span className="text-sm text-gray-700 dark:text-gray-300">{priorityLabel}</span>
            </div>
          </div>
        )}

        </div>
      </div>

      <div className="border-t border-gray-100 dark:border-gray-800" />

      <div className="flex items-center justify-end px-4 py-2.5">
        {timeLabel && (
          <span className="text-xs text-gray-400 dark:text-slate-500">{timeLabel}</span>
        )}
      </div>
    </div>
  );
}

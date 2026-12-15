import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../../http/axios";
import useSocketEvent from "../../../socket/useSocketEvent";
import Button from "../../../Components/Button";
import { useOpenTask } from "../useOpenTask";

function parse(value) {
  if (!value) return null;
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime()) ? null : date;
}

function statusOf(item) {
  if (item.columnType === "decline") return { key: "cancelled", label: "Cancelled", tone: "text-gray-400" };
  if (!item.isDone) return { key: "inProgress", label: "In progress", tone: "text-indigo-600 dark:text-indigo-300" };
  if (!item.completedAt || !item.dateTo) return { key: "done", label: "Done", tone: "text-emerald-600 dark:text-emerald-400" };
  return item.completedAt <= item.dateTo
    ? { key: "onTime", label: "Done on time", tone: "text-emerald-600 dark:text-emerald-400" }
    : { key: "late", label: "Done late", tone: "text-amber-600 dark:text-amber-400" };
}

/**
 * Вкладка «Повторы» правой панели задачи: все задачи той же серии.
 * version меняется вместе со статусом открытой задачи — тогда список перечитывается.
 */
export default function RecurrenceHistoryPanel({ taskId, version }) {
  const { t, i18n } = useTranslation();
  const openTask = useOpenTask();
  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const [data, setData] = useState({ items: [], hasMore: false });
  const [state, setState] = useState("loading");
  const pages = useRef(1);
  const requestId = useRef(0);

  // Перечитываем все уже показанные страницы, чтобы обновление не сворачивало список.
  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const responses = await Promise.all(Array.from({ length: pages.current },
        (_, page) => rest.get(`/task/${taskId}/recurrence_history?page=${page}`)));
      if (id !== requestId.current) return;
      setData({
        items: responses.flatMap(response => response.data.items || []),
        hasMore: Boolean(responses[responses.length - 1].data.hasMore),
      });
      setState("ready");
    } catch (error) {
      if (id === requestId.current) setState("error");
    }
  }, [taskId]);

  useEffect(() => { load(); return () => { requestId.current += 1; }; }, [load, version]);
  // Следующая копия появляется на сервере уже после закрытия задачи.
  useSocketEvent("add_task_in_project", load);

  const formatDate = value => {
    const date = parse(value);
    return date ? date.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : null;
  };

  if (state === "loading") return <div className="p-4 text-sm text-gray-500 dark:text-slate-400">{t("repeats.loading", "Loading…")}</div>;
  if (state === "error") return (
    <div className="flex items-center gap-2 p-4 text-sm text-red-600">
      {t("repeats.loadError", "Could not load repeats")}
      <Button variant="ghost" size="sm" onClick={load}>{t("repeats.retry", "Retry")}</Button>
    </div>
  );

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-white p-2 dark:bg-gray-900">
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {data.items.map(item => {
          const status = statusOf(item);
          const opened = Number(item.id) === Number(taskId);
          return (
            <li key={item.id}>
              <button type="button" aria-current={opened ? "true" : undefined} title={item.name}
                onClick={() => { if (!opened) openTask(item.id, { repeats: true }); }}
                className={"flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors " + (opened ? "bg-indigo-50 dark:bg-indigo-500/15" : "cursor-pointer hover:bg-gray-100 dark:hover:bg-white/[0.06]")}>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                    {formatDate(item.dateTo) || t("repeats.noDue", "No due date")}
                  </span>
                  {item.completedAt && item.isDone ? (
                    <span className="block truncate text-xs text-gray-500 dark:text-slate-400">
                      {t("repeats.completedOn", "Completed {{date}}", { date: formatDate(item.completedAt) })}
                    </span>
                  ) : null}
                </span>
                <span className={"shrink-0 text-xs font-medium " + status.tone}>{t("repeats.status." + status.key, status.label)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {data.hasMore ? (
        <div className="flex justify-center py-2">
          <Button variant="ghost" size="sm" onClick={() => { pages.current += 1; load(); }}>{t("repeats.more", "Show earlier")}</Button>
        </div>
      ) : null}
    </div>
  );
}

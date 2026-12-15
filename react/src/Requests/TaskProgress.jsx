import React from "react";
import { useTranslation } from "react-i18next";

import Badge from "../Project/Task/Approval/Badge";
import { formatDay } from "../Project/Task/Approval/approvalData";

/** Ход задачи по заявке: статус на доске и остаток срока. Саму задачу не открываем. */
export default function TaskProgress({ task }) {
  const { t, i18n } = useTranslation();

  let term = null;
  if (task.done) {
    term = <Badge tone="green">{t("requestForms.progress.done", "Done {{date}}", { date: formatDay(task.completedAt, i18n.language) })}</Badge>;
  } else if (task.daysLeft !== null && task.daysLeft !== undefined) {
    term = task.daysLeft < 0 ? (
      <Badge tone="red">{t("requestForms.progress.overdue", "Overdue, days: {{count}}", { count: -task.daysLeft })}</Badge>
    ) : (
      <Badge tone={task.daysLeft > 1 ? "amber" : "red"}>
        {task.daysLeft > 0
          ? t("approvals.panel.daysLeft", "{{count}} days left", { count: task.daysLeft })
          : t("approvals.panel.dueToday", "Due today")}
      </Badge>
    );
  }

  return (
    <section className="mt-4 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-700/60 dark:bg-slate-900/40">
      <h2 className="text-xs text-slate-500 dark:text-slate-400">{t("requestForms.progress.title", "Task progress")}</h2>
      {task.deleted ? (
        <p className="mt-2 text-sm text-slate-900 dark:text-slate-100">{t("requestForms.progress.deleted", "The task was deleted.")}</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1 text-base font-medium text-slate-900 dark:text-white">{task.status || "—"}</span>
            {term}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {task.dueDate
              ? t("requestForms.progress.due", "Due {{date}}", { date: formatDay(task.dueDate + "T00:00:00", i18n.language) })
              : t("requestForms.progress.noDue", "No due date")}
          </p>
        </>
      )}
    </section>
  );
}

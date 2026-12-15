import React from "react";
import { useTranslation } from "react-i18next";
import { BsCheck2Circle } from "react-icons/bs";
import useSuccessStatusToggle from "./useSuccessStatusToggle";

/** Маленькая кнопка «Mark as done» в верхней строке задачи, слева от «Поделиться». */
export default function MarkAsDoneButton({ projectId, taskId, columnId, columnSuccessStatus, updateTaskColumnSuccessStatus }) {
  const { t } = useTranslation();
  const { toggle, busy } = useSuccessStatusToggle({
    projectId, taskId, columnId, columnSuccessStatus, updateTaskColumnSuccessStatus,
  });
  const done = Boolean(columnSuccessStatus);
  const label = done ? t("project.task.header.stageDone", "Done") : t("project.task.header.markAsDone", "Mark as Done");

  return <button type="button" disabled={busy} onClick={() => toggle(!done)} aria-pressed={done}
    title={done ? t("project.task.header.reopenStage", "Reopen current status") : t("project.task.header.completeStage", "Mark current status as done")}
    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${done
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
      : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
    <BsCheck2Circle className="h-4 w-4" aria-hidden="true" />
    {label}
  </button>;
}

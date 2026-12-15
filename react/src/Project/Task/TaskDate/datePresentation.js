import { differenceInCalendarDays, format } from "date-fns";

export const TASK_DATE_PILL_CLASSES = {
  none: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-gray-800 dark:text-slate-200 dark:ring-slate-700",
  future: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-800",
  soon: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:ring-amber-800",
  overdue: "bg-red-50 text-red-800 ring-red-200 dark:bg-red-900/40 dark:text-red-100 dark:ring-red-800",
};

export const TASK_DATE_ICON_CLASSES = {
  none: "text-slate-600 dark:text-slate-300",
  future: "text-emerald-600 dark:text-emerald-300",
  soon: "text-amber-600 dark:text-amber-300",
  overdue: "text-red-600 dark:text-red-300",
};

export function getTaskDatePresentation(date, t) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return { text: "", tone: "none" };
  }

  const daysFromToday = differenceInCalendarDays(date, new Date());

  if (daysFromToday === 2) {
    return {
      text: t("project.task.date.relative.afterTomorrow", "The day after tomorrow"),
      tone: "soon",
    };
  }
  if (daysFromToday === 1) {
    return { text: t("project.task.date.relative.tomorrow", "Tomorrow"), tone: "soon" };
  }
  if (daysFromToday === 0) {
    return { text: t("project.task.date.relative.today", "Today"), tone: "soon" };
  }
  if (daysFromToday === -1) {
    return { text: t("project.task.date.relative.yesterday", "Yesterday"), tone: "overdue" };
  }
  if (daysFromToday < -1) {
    return { text: t("project.task.date.relative.overdue", "Overdue"), tone: "overdue" };
  }

  return { text: format(date, "dd.MM.yyyy"), tone: "future" };
}

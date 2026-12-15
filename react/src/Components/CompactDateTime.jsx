import i18n from "i18next";
import React from "react";
import { format, isToday, isYesterday } from "date-fns";
import ru from "date-fns/locale/ru";

export function formatCompactDateTime(iso) {
  if (typeof iso !== "string" || !iso.trim()) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  try {
    if (isToday(date)) return format(date, "HH:mm");
    if (isYesterday(date)) return "вчера";
    return format(date, "d MMM", { locale: ru });
  } catch (e) {
    return "";
  }
}

function parseChatDate(iso) {
  if (typeof iso !== "string" || !iso.trim()) return null;
  let date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    const match = iso.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}:\d{2}))?$/);
    if (match) {
      date = new Date(`${match[3]}-${match[2]}-${match[1]}T${match[4] || "00:00"}:00`);
    }
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

function appLanguage() {
  return i18n.resolvedLanguage || i18n.language || "en";
}

function dayAndMonth(date) {
  const options = { day: "numeric", month: "short" };
  if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
  return new Intl.DateTimeFormat(appLanguage(), options).format(date);
}

/** Разделитель дней в переписке — на языке приложения. */
export function formatChatDay(iso) {
  const date = parseChatDate(iso);
  if (!date) return "";
  if (isToday(date) || isYesterday(date)) {
    return new Intl.RelativeTimeFormat(appLanguage(), { numeric: "auto" }).format(isToday(date) ? 0 : -1, "day");
  }
  return dayAndMonth(date);
}

/** Время в списке чатов: сегодня — часы, за неделю — день недели, раньше — дата. */
export function formatChatListTime(iso) {
  const date = parseChatDate(iso);
  if (!date) return "";
  if (isToday(date)) return new Intl.DateTimeFormat(appLanguage(), { hour: "2-digit", minute: "2-digit" }).format(date);
  const weekAgo = new Date();
  weekAgo.setHours(0, 0, 0, 0);
  weekAgo.setDate(weekAgo.getDate() - 6);
  if (date >= weekAgo) return new Intl.DateTimeFormat(appLanguage(), { weekday: "short" }).format(date);
  return dayAndMonth(date);
}

export default function CompactDateTime(props) {
  const { iso, className = "" } = props;
  const label = formatCompactDateTime(iso);

  if (!label) return null;

  return (
    <span
      className={
        "shrink-0 text-xs text-gray-400 dark:text-slate-500" +
        (className ? " " + className : "")
      }
    >
      {label}
    </span>
  );
}

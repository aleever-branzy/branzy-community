import React from "react";
import { useTranslation } from "react-i18next";

// Метка «новая»: человека добавили в задачу, а он её ещё не открывал. Снимается при открытии.
// Цвет — акцент проекта (--studio-accent-primary); onColor — для цветных плашек календаря: светлая подложка.
export default function NewTaskMark({ isNew, onColor = false, className = "" }) {
  const { t, i18n } = useTranslation();
  if (!isNew) return null;
  const ru = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru");
  const label = t("project.board.task.new", ru ? "Новая" : "New");
  const hint = t("project.board.task.newHint", ru ? "Вы ещё не открывали эту задачу" : "You haven't opened this task yet");
  const style = onColor
    ? { backgroundColor: "rgba(255,255,255,0.92)", color: "var(--studio-accent-primary)" }
    : { backgroundColor: "var(--studio-accent-primary)", color: "var(--studio-accent-primary-contrast)" };
  return <span title={hint} style={style} className={"inline-flex shrink-0 items-center rounded-full px-1.5 text-[11px] font-semibold leading-[18px] " + className}>{label}</span>;
}

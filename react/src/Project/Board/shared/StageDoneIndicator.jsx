import React from "react";
import { useTranslation } from "react-i18next";
import { BsCheckCircle } from "react-icons/bs";

export default function StageDoneIndicator({ done, onColor = false }) {
  const { t, i18n } = useTranslation();
  if (!done) return null;
  const fallback = String(i18n.resolvedLanguage || i18n.language || "").startsWith("ru")
    ? "Работа в этом статусе завершена"
    : "Work in this status is complete";
  const label = t("project.column.successStatusSet", fallback);
  return <BsCheckCircle role="img" aria-label={label} title={label} className={"h-5 w-5 shrink-0 " + (onColor ? "text-white" : "text-emerald-600 dark:text-emerald-400")} />;
}

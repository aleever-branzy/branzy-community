import React from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";

/** «← О компании»: возврат с внутренней страницы раздела на главную компании. */
export default function BackLink({ label, onClick }) {
  var { t } = useTranslation();
  return <button type="button" onClick={onClick} className="cursor-pointer inline-flex items-center gap-1.5 text-sm text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100">
    <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
    <span className="max-w-[260px] truncate">{label || t("people.overview.back", "О компании")}</span>
  </button>;
}

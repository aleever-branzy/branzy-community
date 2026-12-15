// src/components/Analytics/ValueBarCell.jsx
import React from "react";
import { useTranslation } from "react-i18next";

export default function ValueBarCell({ value, ratio, colorClass }) {
  const { t } = useTranslation();

  const v = typeof value === "number" ? value : 0;
  let r = typeof ratio === "number" ? ratio : 0;
  if (r < 0) r = 0;
  if (r > 100) r = 100;

  const barClass =
    "h-2 rounded-full transition-colors duration-200 " +
    (colorClass ? colorClass : "bg-indigo-500");

  return (
    <div
      className="flex items-center gap-2 text-slate-800 dark:text-slate-200 transition-colors duration-200"
      aria-label={t("project.analytics.valueBarCell.ariaLabel", "Value bar")}
    >
      <span className="w-10 text-right text-sm text-slate-800 dark:text-slate-300 transition-colors duration-200">
        {v}
      </span>
      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-gray-700 overflow-hidden shadow-sm transition-colors duration-200">
        <div className={barClass} style={{ width: String(r) + "%" }} />
      </div>
    </div>
  );
}

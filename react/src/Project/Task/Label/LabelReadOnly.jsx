import React from "react";
import { MdLocalOffer } from "react-icons/md";
import { pillPalette } from "./pillPalette";
import { useTranslation } from "react-i18next";

export default function LabelReadOnly({ activeLabels, variant }) {
  const { t } = useTranslation();
  const labels = Array.isArray(activeLabels) ? activeLabels : [];
  const pillClasses = [
    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors duration-200",
    variant === "header" || variant === "field" ? "task-header-label-pill" : "",
  ];

  if (variant === "field") {
    return (
      <div className="task-field-row">
        <span className="task-field-caption">{t("project.task.labels.fieldCaption", "Labels")}</span>
        <div className="task-field-value flex-wrap gap-2">
          {labels.length === 0 ? <span className="text-sm text-slate-500">{t("project.card.labelReadOnly.noLabel", "No label")}</span>
            : labels.map((label) => (
              <span key={label.id} className={[...pillClasses, pillPalette(label.color)].join(" ")} title={label.name}>
                <span className="truncate max-w-[12rem]">{label.name}</span>
              </span>
            ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {labels.length === 0 ? (
        <span className={[...pillClasses, pillPalette("")].join(" ")}>
          <MdLocalOffer className="h-3.5 w-3.5 opacity-70" />
          <span className="truncate max-w-[12rem]">
            {t("project.card.labelReadOnly.noLabel", "No label")}
          </span>
        </span>
      ) : (
        labels.map((label) => (
          <span key={label.id} className={[...pillClasses, pillPalette(label.color)].join(" ")} title={label.name}>
            <MdLocalOffer className="h-3.5 w-3.5 opacity-70" />
            <span className="truncate max-w-[12rem]">{label.name}</span>
          </span>
        ))
      )}

      {variant !== "header" && variant !== "field" && <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 transition-colors duration-200">
        {t("project.card.labelReadOnly.commentsOnly", "Comments only")}
      </span>}
    </div>
  );
}

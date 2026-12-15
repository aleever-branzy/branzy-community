import TaskStatusCard from "../Header/TaskStatusCard";
import React from "react";
import { useTranslation } from "react-i18next";

// ICONS
import { MdViewWeek } from "react-icons/md";
import { BsCheck2Circle } from "react-icons/bs";
import NavigationButton from "../../../Components/NavigationButton";

export default function TaskColumnReadOnly(props) {
  const { columnName, columnSuccessStatus } = props;
  const { t } = useTranslation();

  if (props.variant === "header") return <TaskStatusCard columnName={columnName} progress={props.progress} complete={props.complete} />;

  return (
    <div className="flex items-center gap-2 text-slate-700 transition-colors duration-200 dark:text-slate-200">
      <MdViewWeek className="h-5 w-5 text-slate-600 transition-colors duration-200 dark:text-slate-300" />
      <span className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-200">
        {t("project.column.label", "Column:")}
        &#8194;
      </span>
      <button
        type="button"
        className="text-sm font-semibold text-indigo-700 underline-offset-2 transition-colors duration-200 dark:text-indigo-300"
        aria-label={t("project.column.nameAria", { defaultValue: "Column: {{name}}", name: columnName })}
      >
        {columnName}
      </button>

      <NavigationButton
        disabled={true}
        className="p-1"
        ariaLabel={t("project.column.markAsDoneAria", { defaultValue: "Mark as done: {{name}}", name: columnName })}
      >
        <BsCheck2Circle
          className={[
            "h-5 w-5 transition-colors duration-200",
            columnSuccessStatus
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-slate-400 dark:text-slate-500",
          ].join(" ")}
        />
      </NavigationButton>
    </div>
  );
}

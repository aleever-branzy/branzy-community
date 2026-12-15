import React from "react";
import { parseISO, isValid } from "date-fns";
import { useTranslation } from "react-i18next";
import { BsCalendarHeart } from "react-icons/bs";
import {
  getTaskDatePresentation,
  TASK_DATE_ICON_CLASSES,
  TASK_DATE_PILL_CLASSES,
} from "./datePresentation";

import TaskDateSummary from "../Header/TaskDateSummary";

export default function TaskDateReadOnly(props) {
  const { dateTo } = props;
  const { t } = useTranslation();

  // Нормализуем значение
  let parsedDate = null;

  if (dateTo instanceof Date) {
    parsedDate = dateTo;
  } else if (typeof dateTo === "string" && dateTo.trim() !== "") {
    // если с сервера приходит строка (обычно ISO)
    parsedDate = parseISO(dateTo);
  }

  const hasValidDate = parsedDate && isValid(parsedDate);
  const datePresentation = hasValidDate
    ? getTaskDatePresentation(parsedDate, t)
    : { text: "—", tone: "none" };

  if (props.variant === "header") return <TaskDateSummary dateTo={parsedDate} now={props.now} />;

  return (
    <div className="flex items-center gap-2 text-slate-700 transition-colors duration-200 dark:text-slate-200">
      <BsCalendarHeart
        className={[
          "h-5 w-5 transition-colors duration-200",
          TASK_DATE_ICON_CLASSES[datePresentation.tone],
        ].join(" ")}
      />
      <div className="text-sm">
        <span className="text-slate-600 dark:text-slate-300">
          {t("project.task.date.readOnly.label", "Due date:")}
          &#8194;
        </span>

        <button
          type="button"
          className="cursor-pointer align-baseline text-indigo-700 underline-offset-2 transition-colors duration-200 dark:text-indigo-400"
          disabled={!hasValidDate}
        >
          <span
            className={[
              "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 transition-colors duration-200 shadow-sm shadow-slate-200/60 dark:shadow-gray-900/40",
              TASK_DATE_PILL_CLASSES[datePresentation.tone],
            ].join(" ")}
          >
            {datePresentation.text}
          </span>
        </button>
      </div>
    </div>
  );
}

import React, { useState } from "react";
import { format } from "date-fns";
import enUS from "date-fns/locale/en-US";
import ru from "date-fns/locale/ru";
import { useTranslation } from "react-i18next";
import { MdAdd } from "react-icons/md";
import DatePickerTW from "../../Components/DatePickerTW";
import ModalView from "../../Components/ModalView";
import DueOptions from "./TaskDate/DueOptions";

function isValidDate(d) {
  return d instanceof Date && !isNaN(d.getTime());
}

/**
 * Срок задачи одной строкой: крупное число дня, рядом день недели и месяц, справа время.
 * Дата и время выбираются одним окном. Время необязательное, как в TaskView.
 *
 * compact — значение строки таблицы полей: одна строка обычным кеглем.
 * onChange(date | null, "HH:mm" | null)
 */
export default function TaskDueField({ dateTo, dueTime, disabled, onChange, className, compact }) {
  const { t, i18n } = useTranslation();
  const dateLocale = String(i18n.resolvedLanguage || i18n.language || "en")
    .toLowerCase()
    .startsWith("ru")
    ? ru
    : enUS;
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [cleared, setCleared] = useState(false);
  const [draftTime, setDraftTime] = useState(null);

  var hasDate = isValidDate(dateTo);
  var time = hasDate ? dueTime || null : null;

  function openModal() {
    if (disabled) return;
    setSelected(hasDate ? dateTo : null);
    setDraftTime(time);
    setCleared(false);
    setOpen(true);
  }

  function save() {
    if (cleared) {
      onChange(null, null);
    } else if (isValidDate(selected)) {
      onChange(selected, draftTime || null);
    }
    setOpen(false);
  }

  var weekday = hasDate ? format(dateTo, "EEEE", { locale: dateLocale }) : "";
  weekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);

  return (
    <div className={compact ? "flex min-w-0 flex-1" : className}>
      {compact ? (
        hasDate ? (
          <button type="button" onClick={openModal} disabled={disabled} className="task-cf-box">
            <span className="font-semibold">{format(dateTo, "d MMMM", { locale: dateLocale })}</span>
            <span className="text-gray-500 dark:text-slate-400">{weekday}</span>
            {time ? <span className="font-semibold tabular-nums">{time}</span> : null}
          </button>
        ) : (
          <button type="button" onClick={openModal} disabled={disabled} className="task-add-date task-labels-add">
            <span className="task-add-date-icon"><MdAdd /></span>
            <span>{t("project.task.header.addDueDate", "Add due date")}</span>
          </button>
        )
      ) : (
      <button
        type="button"
        onClick={openModal}
        disabled={disabled}
        aria-label={t("project.task.dueField.label", "Due date and time")}
        className="flex cursor-pointer items-end gap-3 text-left disabled:cursor-default"
      >
        {hasDate ? (
          <>
            <span className="text-5xl font-bold leading-none tabular-nums text-gray-900 dark:text-slate-100">
              {format(dateTo, "d")}
            </span>
            <span className="pb-0.5">
              <span className="block text-xs text-gray-500 dark:text-slate-400">{weekday}</span>
              <span className="block text-2xl font-bold uppercase leading-tight text-gray-900 dark:text-slate-100">
                {format(dateTo, "LLL", { locale: dateLocale })}
              </span>
            </span>
            {time ? (
              <span className="pb-0.5 text-4xl font-bold leading-none tabular-nums text-gray-500 dark:text-slate-400">
                {time}
              </span>
            ) : null}
          </>
        ) : (
          <span className="text-xl font-bold text-gray-500 dark:text-slate-400">
            {disabled
              ? t("project.task.header.noDueDate", "No due date")
              : t("project.task.header.addDueDate", "Add due date")}
          </span>
        )}
      </button>
      )}

      {open ? (
        <ModalView
          onClose={function () { setOpen(false); }}
          title={t("project.task.date.modal.title", "Select due date")}
          variant="auto"
          maxWidthClass="max-w-3xl"
          footer={
            <button
              type="button"
              className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors duration-200 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
              onClick={save}
              disabled={!(cleared || isValidDate(selected))}
            >
              {t("project.task.date.modal.actions.save", "Save")}
            </button>
          }
        >
          <div className="max-h-[70vh] overflow-y-auto py-5">
            <DatePickerTW
              className="w-full"
              value={isValidDate(selected) ? selected : null}
              onChange={function (date) {
                if (!isValidDate(date)) return;
                setSelected(date);
                setCleared(false);
              }}
              showQuickPicks
              quickPicks={[
                { key: "today", days: 0 },
                { key: "tomorrow", days: 1 },
                { key: "afterTomorrow", days: 2 },
                { key: "inWeek", days: 7 },
                { key: "inTwoWeeks", days: 14 },
                { key: "inMonth", days: 30 },
              ]}
              onClear={function () { setCleared(true); setSelected(null); }}
              clearLabel={t("components.datePickerTW.actions.noDate", "No date")}
              locale={dateLocale}
              weekStartsOn={1}
            />
            <DueOptions
              time={draftTime}
              onTimeChange={setDraftTime}
              dueDate={isValidDate(selected) ? selected : null}
              locale={dateLocale.code || "en"}
              onClear={function () { setCleared(true); setSelected(null); setDraftTime(null); }}
            />
          </div>
        </ModalView>
      ) : null}
    </div>
  );
}

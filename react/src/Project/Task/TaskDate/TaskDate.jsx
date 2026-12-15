import React, { useState, useContext } from "react";
import { differenceInDays, format } from "date-fns";
import rest from "../../../http/axios";
import DatePickerTW from "../../../Components/DatePickerTW";
import ModalView from "../../../Components/ModalView";
import enUS from "date-fns/locale/en-US";
import ru from "date-fns/locale/ru";
import { ProjectContext } from "../../ProjectContext";
import { BsCalendarHeart } from "react-icons/bs";
import { useTranslation } from "react-i18next";
import useSocket from "../../../socket/useSocket";
import DueOptions from "./DueOptions";
import { upcomingDates } from "../Recurrence/RecurrenceEditor";
import {
  getTaskDatePresentation,
  TASK_DATE_ICON_CLASSES,
  TASK_DATE_PILL_CLASSES,
} from "./datePresentation";

import TaskDateSummary from "../Header/TaskDateSummary";

export default function TaskDate(props) {
  const { dateTo, columnId, taskId, updateTaskDate, recurrence, updateTaskRecurrence, dueTime } = props;
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const { t, i18n } = useTranslation();
  const dateLocale = String(i18n.resolvedLanguage || i18n.language || "en")
    .toLowerCase()
    .startsWith("ru")
    ? ru
    : enUS;

  const [showModal, setShowModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState();
  const [cleared, setCleared] = useState(false); // NEW: флаг «снято»
  const [draftTime, setDraftTime] = useState(null); // «HH:mm» или null — срок без времени
  const [draftRule, setDraftRule] = useState(null); // повтор редактируется здесь, сохраняется вместе со сроком

  function isValidDate(d) {
    return d instanceof Date && !isNaN(d.getTime());
  }

  const quickPicks = [
    { key: "today", days: 0 },
    { key: "tomorrow", days: 1 },
    { key: "afterTomorrow", days: 2 },
    { key: "inWeek", days: 7 },
    { key: "inTwoWeeks", days: 14 },
    { key: "inMonth", days: 30 },
  ];

  function openModal() {
    setShowModal(true);
    setDraftRule(recurrence || null);
    setDraftTime(dueTime || null);
    if (isValidDate(dateTo)) {
      setSelectedDate(dateTo);
      setCleared(false);
    } else {
      setSelectedDate(undefined);
      setCleared(false);
    }
  }

  function closeModal() {
    setShowModal(false);
  }

  function saveRecurrence() {
    if (!updateTaskRecurrence) return;
    if (JSON.stringify(draftRule || null) !== JSON.stringify(recurrence || null)) updateTaskRecurrence(draftRule);
  }

  function saveSelectedDateTo() {
    saveRecurrence();
    // два режима: снятие срока или установка даты
    if (cleared) {
      const dateData = {
        projectId,
        columnId,
        taskId,
        dateTo: null,
        dueTime: null,
        daysTo: null,
        clientSocketId: socket && socket.id ? socket.id : null,
      };
      updateTaskDate(dateData);
      rest
        .post("/update_task_date_to", dateData)
        .then(function (response) {
          if (response && response.data) {
            updateTaskDate(Object.assign({}, dateData, response.data, { _serverAck: true }));
          }
        })
        .catch(function () {});
      closeModal();
      return;
    }

    if (!isValidDate(selectedDate)) return;

    const dateData = {
      projectId,
      columnId,
      taskId,
      dateTo: format(selectedDate, "yyyy-MM-dd"),
      dueTime: draftTime || null,
      // +1 потому что differenceInDays считает дни с 0 (на фронте это ок, бэк всё равно пересчитает)
      daysTo: differenceInDays(selectedDate, new Date()) + 1,
      clientSocketId: socket && socket.id ? socket.id : null,
    };
    updateTaskDate(dateData);
    rest
      .post("/update_task_date_to", dateData)
      .then(function (response) {
        if (response && response.data) {
          updateTaskDate(Object.assign({}, dateData, response.data, { _serverAck: true }));
        }
      })
      .catch(function () {});
    closeModal();
  }

  // Отметки в календаре: когда задача повторится
  const repeatMarks = {};
  if (showModal && draftRule && isValidDate(selectedDate)) {
    upcomingDates(draftRule, selectedDate, 24).forEach(function (date) {
      repeatMarks[format(date, "yyyy-MM-dd")] = { count: 1 };
    });
  }

  const hasDate = isValidDate(dateTo);
  const datePresentation = hasDate
    ? getTaskDatePresentation(dateTo, t)
    : { text: t("project.task.date.noDatePlaceholder", "Set due date"), tone: "none" };

  return (
    <div>
      {props.variant === "header" ? <TaskDateSummary dateTo={dateTo} dueTime={dueTime} now={props.now} onClick={openModal} repeating={Boolean(recurrence)} /> : <div className="flex items-center gap-2 text-slate-800 transition-colors duration-200 dark:text-slate-300">
      <BsCalendarHeart
        className={[
          "h-5 w-5 transition-colors duration-200",
          TASK_DATE_ICON_CLASSES[datePresentation.tone],
        ].join(" ")}
      />
      <div className="text-sm">
        <span className="text-slate-600 transition-colors duration-200 dark:text-slate-300">
          {t("project.task.date.label", "Due date:")}&#8194;
        </span>
        <button
          type="button"
          className="cursor-pointer align-baseline text-sm font-semibold text-indigo-700 underline-offset-2 transition-colors duration-200 hover:underline dark:text-indigo-300"
          onClick={openModal}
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

      </div>}

      {showModal && (
        <ModalView
          onClose={closeModal}
          title={t("project.task.date.modal.title", "Select due date")}
          variant="auto"
          maxWidthClass="max-w-3xl"
          footer={
            <button
              type="button"
              className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
              onClick={saveSelectedDateTo}
              // активна, если либо «снято», либо есть валидная дата
              disabled={!(cleared || isValidDate(selectedDate))}
            >
              {t("project.task.date.modal.actions.save", "Save")}
            </button>
          }
        >
          <div className="max-h-[70vh] overflow-y-auto py-5">
            <DatePickerTW
              className="w-full"
              value={isValidDate(selectedDate) ? selectedDate : null}
              onChange={(date) => {
                if (isValidDate(date)) {
                  setSelectedDate(date);
                  setCleared(false);
                } else {
                  setSelectedDate(undefined);
                  // не переключаем cleared автоматически
                }
              }}
              showQuickPicks
              quickPicks={quickPicks}
              onClear={() => {
                setCleared(true);
                setSelectedDate(undefined);
              }}
              clearLabel={t("components.datePickerTW.actions.noDate", "No date")}
              locale={dateLocale}
              weekStartsOn={1}
              dayMetaByIso={repeatMarks}
            />
            <DueOptions time={draftTime} onTimeChange={setDraftTime} rule={draftRule} onRuleChange={setDraftRule}
              dueDate={isValidDate(selectedDate) ? selectedDate : null} locale={dateLocale.code || "en"}
              canRepeat={Boolean(updateTaskRecurrence)}
              onClear={function () {
                // сброс всего: срок, время и повтор
                setCleared(true);
                setSelectedDate(undefined);
                setDraftTime(null);
                setDraftRule(null);
              }} />
          </div>
        </ModalView>
      )}
    </div>
  );
}

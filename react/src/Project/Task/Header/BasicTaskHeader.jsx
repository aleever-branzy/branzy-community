import React, { useContext, useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { BellAlertIcon, BellIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import rest from "../../../http/axios";
import useSocket from "../../../socket/useSocket";
import { ProjectContext } from "../../ProjectContext";
import TaskNameView from "../TaskName/TaskNameView";
import TaskNameReadOnly from "../TaskName/TaskNameReadOnly";
import TaskDueField from "../TaskDueField";
import {
  DEFAULT_DUE_TIME,
  NOTIFY_BEFORE_OPTIONS,
  NOTIFY_FALLBACK_LABELS,
  TASK_COLORS,
  getTaskColor,
} from "../taskColors";

function useDismiss(open, onClose) {
  var ref = useRef(null);
  useEffect(
    function () {
      if (!open) return undefined;
      function onDown(e) {
        if (ref.current && !ref.current.contains(e.target)) onClose();
      }
      document.addEventListener("mousedown", onDown);
      return function () { document.removeEventListener("mousedown", onDown); };
    },
    [open, onClose],
  );
  return ref;
}

/**
 * Шапка простой задачи (режим проекта «list»): название, срок со временем, цвет и напоминание.
 * Ярлыков, приоритета, участников и статуса здесь нет.
 *
 * onColorChange(colorKey | null, originPoint)  — originPoint: центр кружка цвета в окне
 */
export default function BasicTaskHeader({ task, permissions, onColorChange, ...actions }) {
  const { t } = useTranslation();
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const [colorOpen, setColorOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const colorRef = useDismiss(colorOpen, function () { setColorOpen(false); });
  const notifyRef = useDismiss(notifyOpen, function () { setNotifyOpen(false); });
  const dotRef = useRef(null);

  var shared = { taskId: task.id, columnId: task.columnId, variant: "header" };
  var hasDate = task.dateTo instanceof Date && !isNaN(task.dateTo.getTime());
  var canEditDate = permissions.updateDates !== false;
  var canEdit = permissions.createTask !== false;
  var currentColor = getTaskColor(task.color);

  function changeDate(date, time) {
    var payload = {
      projectId: projectId,
      columnId: task.columnId,
      taskId: task.id,
      dateTo: date ? format(date, "yyyy-MM-dd") : null,
      dueTime: date ? time || DEFAULT_DUE_TIME : null,
      daysTo: null,
      clientSocketId: socket && socket.id ? socket.id : null,
    };
    actions.updateTaskDate(payload);
    rest
      .post("/update_task_date_to", payload)
      .then(function (response) {
        if (response && response.data) {
          actions.updateTaskDate(Object.assign({}, payload, response.data, { _serverAck: true }));
        }
      })
      .catch(function () {});
  }

  function pickColor(key) {
    setColorOpen(false);
    var rect = dotRef.current ? dotRef.current.getBoundingClientRect() : null;
    onColorChange(key, rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null);
  }

  function pickNotify(minutes) {
    setNotifyOpen(false);
    actions.updateTaskNotify(minutes);
  }

  function notifyLabel(minutes) {
    return t("project.task.notify.option." + minutes, NOTIFY_FALLBACK_LABELS[minutes]);
  }
  var notifyBefore = task.notifyBefore;
  var notifyValue =
    notifyBefore == null
      ? t("project.task.notify.off", "Off")
      : NOTIFY_BEFORE_OPTIONS.indexOf(notifyBefore) >= 0
        ? notifyLabel(notifyBefore)
        : t("project.task.notify.option.custom", "{{count}} min before", { count: notifyBefore });

  return (
    <section className="px-4 pb-6 pt-8 sm:px-6 lg:px-8">
      <div className="mb-4">
        {canEdit ? (
          <TaskNameView {...shared} name={task.name} updateTaskName={actions.updateTaskName} />
        ) : (
          <TaskNameReadOnly name={task.name} />
        )}
      </div>

      <div className="flex items-end justify-between gap-4">
        <TaskDueField
          dateTo={task.dateTo}
          dueTime={task.dueTime}
          disabled={!canEditDate}
          onChange={changeDate}
        />

        <div ref={colorRef} className="relative">
          <button
            type="button"
            ref={dotRef}
            disabled={!canEdit}
            onClick={function () { setColorOpen(function (v) { return !v; }); }}
            aria-label={t("project.task.color.label", "Color")}
            aria-expanded={colorOpen ? "true" : "false"}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-black/5 disabled:cursor-default dark:hover:bg-white/10"
          >
            <span
              className={"h-6 w-6 rounded-full " + (currentColor ? "" : "border-2 border-gray-400 dark:border-slate-500")}
              style={currentColor ? { backgroundColor: currentColor.swatch } : undefined}
            />
          </button>
          {colorOpen ? (
            <div className="absolute right-0 top-full z-30 mt-2 flex w-56 flex-wrap gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-xl dark:border-gray-700 dark:bg-gray-900">
              <button
                type="button"
                onClick={function () { pickColor(null); }}
                aria-label={t("project.task.color.none", "No color")}
                className={"flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 text-gray-400 " + (!currentColor ? "border-indigo-500" : "border-gray-200 dark:border-gray-700")}
              >
                ✕
              </button>
              {TASK_COLORS.map(function (item) {
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={function () { pickColor(item.key); }}
                    aria-label={item.key}
                    className={"flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 " + (task.color === item.key ? "border-indigo-500" : "border-transparent")}
                  >
                    <span className="h-6 w-6 rounded-full" style={{ backgroundColor: item.swatch }} />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {hasDate ? (
        <div ref={notifyRef} className="relative mt-4 inline-block">
          <button
            type="button"
            disabled={!canEditDate}
            onClick={function () { setNotifyOpen(function (v) { return !v; }); }}
            aria-expanded={notifyOpen ? "true" : "false"}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-black/5 px-4 py-2 text-sm hover:bg-black/10 disabled:cursor-default dark:bg-white/10 dark:hover:bg-white/15"
          >
            {notifyBefore == null ? (
              <BellIcon className="h-4 w-4 text-gray-500 dark:text-slate-400" aria-hidden="true" />
            ) : (
              <BellAlertIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            )}
            <span className="font-semibold text-gray-500 dark:text-slate-400">{t("project.task.notify.title", "Notify")}</span>
            <span className={"font-bold " + (notifyBefore == null ? "text-gray-500 dark:text-slate-400" : "text-indigo-600 dark:text-indigo-400")}>
              {notifyValue}
            </span>
          </button>
          {notifyOpen ? (
            <ul className="absolute left-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-2xl border border-gray-200 bg-white py-1 shadow-xl dark:border-gray-700 dark:bg-gray-900">
              <li>
                <button
                  type="button"
                  onClick={function () { pickNotify(null); }}
                  className={"w-full cursor-pointer px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800 " + (notifyBefore == null ? "font-semibold text-indigo-600" : "text-gray-800 dark:text-slate-200")}
                >
                  {t("project.task.notify.off", "Off")}
                </button>
              </li>
              {NOTIFY_BEFORE_OPTIONS.map(function (minutes) {
                return (
                  <li key={minutes}>
                    <button
                      type="button"
                      onClick={function () { pickNotify(minutes); }}
                      className={"w-full cursor-pointer px-4 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-800 " + (notifyBefore === minutes ? "font-semibold text-indigo-600" : "text-gray-800 dark:text-slate-200")}
                    >
                      {notifyLabel(minutes)}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

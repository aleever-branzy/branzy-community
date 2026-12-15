import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { closeAllMinimizedTasks, closeOpenTask, MAX_MINIMIZED, useOpenTasks } from "./openTasksStore";
import { useOpenTask } from "./useOpenTask";

/**
 * Плавающие плашки свёрнутых задач в правом нижнем углу поверх страницы, но под развёрнутым окном задачи
 * (его z-index = baseZIndex 110 + 10 в TaskView; свёрнутые окна ниже: 100 + 10).
 * Клик по плашке разворачивает задачу, крестик закрывает её полностью.
 * Мигающая точка — агент работает, зелёная — работа завершена.
 */
const CLEAR_STEP_MS = 60;
const CLEAR_DURATION_MS = 220;

export default function MinimizedTasksDock({ activeTaskId }) {
  const { t } = useTranslation();
  const [clearing, setClearing] = useState(false);
  const timerRef = useRef(null);
  useEffect(function () { return function () { clearTimeout(timerRef.current); }; }, []);
  const tasks = useOpenTasks();
  const openTask = useOpenTask();
  const minimized = tasks.filter(function (item) { return item.taskId !== activeTaskId; }).slice(-MAX_MINIMIZED);
  function clearAll() {
    if (clearing) return;
    setClearing(true);
    // Закрываем по-настоящему, когда доанимируется последняя плашка.
    timerRef.current = setTimeout(function () {
      closeAllMinimizedTasks(activeTaskId);
      setClearing(false);
    }, (minimized.length - 1) * CLEAR_STEP_MS + CLEAR_DURATION_MS);
  }

  if (!minimized.length || typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed bottom-4 right-4 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2" style={{ zIndex: 115 }}>
      <button
        type="button"
        onClick={clearAll}
        disabled={clearing}
        className="pointer-events-auto cursor-pointer rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-600 shadow-lg hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700 dark:hover:text-white"
      >
        {t("project.task.minimized.clearAll", "Clear All")}
      </button>
      {minimized.map(function (item, index) {
        const label = item.name || t("project.task.minimized.untitled", "Task") + " #" + item.taskId;
        return (
          <div
            key={item.taskId}
            style={{
              transition: "transform " + CLEAR_DURATION_MS + "ms ease-in, opacity " + CLEAR_DURATION_MS + "ms ease-in",
              transitionDelay: clearing ? index * CLEAR_STEP_MS + "ms" : "0ms",
              transform: clearing ? "translateX(120%)" : "none",
              opacity: clearing ? 0 : 1,
            }}
            className="pointer-events-auto flex w-64 max-w-full items-center rounded-xl border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800">
            <button
              type="button"
              onClick={function () { openTask(item.taskId); }}
              title={label}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-l-xl px-3 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-700/60"
            >
              {item.busy ? (
                <span
                  className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-indigo-500"
                  title={t("project.task.minimized.working", "Agent is working")}
                  aria-label={t("project.task.minimized.working", "Agent is working")}
                />
              ) : item.completed ? (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500"
                  title={t("project.task.minimized.completed", "Agent finished working")}
                  aria-label={t("project.task.minimized.completed", "Agent finished working")}
                />
              ) : null}
              <span className="truncate text-sm text-gray-800 dark:text-slate-100">{label}</span>
            </button>
            <button
              type="button"
              onClick={function () { closeOpenTask(item.taskId); }}
              title={t("project.task.minimized.close", "Close task")}
              aria-label={t("project.task.minimized.close", "Close task")}
              className="mr-1 shrink-0 cursor-pointer rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}

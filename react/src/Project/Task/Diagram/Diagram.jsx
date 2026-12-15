import React, { useEffect, useContext, useState } from "react";
import rest from "../../../http/axios";
import { ProjectContext } from "../../ProjectContext";
import { useTranslation } from "react-i18next";

// ----- Константы и утилиты -----

const barColors = [
  "bg-indigo-600",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-fuchsia-500",
  "bg-rose-500",
  "bg-cyan-600",
  "bg-lime-600",
  "bg-orange-500",
  "bg-violet-600",
  "bg-teal-600",
  "bg-blue-600",
  "bg-pink-500",
  "bg-yellow-500",
  "bg-purple-600",
  "bg-red-600",
];

function prepareDataForUsage(rawData) {
  const totalTime = rawData.reduce(
    (acc, item) => acc + item.accTimeInColumn,
    0,
  );

  if (!totalTime) return [];

  return rawData.reduce((acc, item, idx) => {
    const percentage = (item.accTimeInColumn / totalTime) * 100;
    const formatted = Math.round(percentage);
    if (formatted === 0) return acc;

    acc.push({
      name: item.columnName,
      percentageValue: `${formatted}%`,
      cntTimesInColumn: item.cntTimesInColumn,
      absTimeInDays: Math.round(item.accTimeInColumn / 60 / 60 / 24),
      colorClass: barColors[idx % barColors.length],
    });

    return acc;
  }, []);
}

// ----- Компонент -----

export default function Diagram({ taskId }) {
  const { projectId } = useContext(ProjectContext);
  const { t } = useTranslation();
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    rest
      .get(`/load_task_chart_data/${projectId}/${taskId}`)
      .then((response) => {
        const prepared = prepareDataForUsage(response.data);
        setChartData(prepared);
      })
      .catch(() => setChartData([]));
  }, [projectId, taskId]);

  // ---------- UI ----------

  // состояние загрузки
  if (chartData.length === 0) {
    return (
      <div className="w-full">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-300">
            {t("project.task.changes.spentTitle", "Time spent by status")}
          </h2>
          <div className="mt-4 animate-pulse space-y-2">
            <div className="h-4 w-5/6 rounded bg-gray-200" />
            <div className="h-4 w-2/3 rounded bg-gray-200" />
          </div>
        </div>
      </div>
    );
  }

  // основной рендер
  return (
    <div className="w-full">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-300">
            {t("project.task.changes.spentTitle", "Time spent by status")}
          </h2>
        </div>

        {/* Горизонтальная стек-диаграмма */}
        <div className="mt-4">
          <div className="relative w-full rounded-xl bg-slate-100/60 dark:bg-gray-800/70 transition-colors duration-200 ease-out">
            <div className="flex h-10 w-full rounded-xl">
              {chartData.map((item, idx) => {
                const pct = parseInt(item.percentageValue, 10);

                return (
                  <div
                    key={idx}
                    className={[
                      "group relative flex h-full items-center justify-center text-xs font-medium text-white",
                      item.colorClass,
                      "transition-[filter,transform] duration-200 hover:brightness-110",
                      "first:rounded-l-xl last:rounded-r-xl",
                    ].join(" ")}
                    style={{ width: item.percentageValue }}
                  >
                    {/* Текст внутри бара, если есть место */}
                    {pct >= 10 && (
                      <span className="pointer-events-none px-2">
                        {item.percentageValue}
                      </span>
                    )}

                    {/* Тултип над баром */}
                    <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-11 z-20 hidden group-hover:flex">
                      <div className="relative flex flex-col items-center">
                        <div
                          className={
                            "rounded-lg bg-gray-900/95 px-3 py-2 text-xs text-white shadow-lg whitespace-nowrap " +
                            "opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 " +
                            "transition ease-out duration-150"
                          }
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={[
                                "inline-block h-2 w-2 rounded-full",
                                item.colorClass,
                              ].join(" ")}
                            />
                            <span className="font-semibold">{item.name}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-gray-200">
                            {item.absTimeInDays}{" "}
                            {t("project.task.diagram.daysShort", "d.")} (
                            {item.percentageValue})
                          </div>
                        </div>

                        <div className="mt-[-4px] h-2 w-2 rotate-45 bg-gray-900/95 opacity-0 transition ease-out duration-150 group-hover:opacity-100" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Табличка с абсолютным временем */}
        <div
          className="
          mt-4 divide-y divide-gray-200 rounded-xl border border-gray-200
          dark:divide-slate-800 dark:border-gray-800 dark:bg-gray-900
          transition-colors duration-200 ease-out
        "
        >
          {chartData.map((item, idx) => (
            <div
              key={`row-${idx}`}
              className="group relative flex items-center gap-3 px-3 py-2"
            >
              <span
                className={[
                  "inline-block h-2 w-2 rounded-full ring-2 ring-white dark:ring-gray-900",
                  item.colorClass,
                ].join(" ")}
              />

              <div className="flex-1 truncate text-sm text-gray-900 dark:text-slate-300">
                {item.name}
              </div>

              <div className="text-sm font-semibold text-gray-800 dark:text-gray-300">
                {item.absTimeInDays} {t("project.task.diagram.daysShort", "d.")}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

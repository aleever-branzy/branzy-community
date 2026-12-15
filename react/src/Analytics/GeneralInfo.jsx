import React, { useEffect, useState, useMemo } from "react";
import rest from "../http/axios";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { useTranslation } from "react-i18next";

import { useProject } from "../Project/ProjectContext";

const chartColors = {
  red: "#ef4444",
  blue: "#0ea5e9",
  green: "#10b981",
  orange: "#f97316",
  violet: "#8b5cf6",
  grey: "#6b7280",
  "dark-grey": "#374151",
  "electric-grey": "#e4e4e7",
  "electric-blue": "#6366f1",
  "electric-green": "#84cc16",
  "electric-orange": "#f59e0b",
  "electric-violet": "#a21caf",
};

const chartPalette = [
  chartColors["electric-blue"],
  chartColors["electric-orange"],
  chartColors["electric-green"],
  chartColors["electric-violet"],
  chartColors.red,
  chartColors.blue,
  chartColors.orange,
  chartColors.grey,
  chartColors["dark-grey"],
];

const priorityColors = {
  none: chartColors["electric-grey"],
  low: chartColors["electric-green"],
  medium: chartColors["electric-blue"],
  high: chartColors["electric-orange"],
  critical: chartColors.red,
};

const priorityLabels = {
  none: "No priority",
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

function normalizePriorityKey(priority) {
  if (priority === null || typeof priority === "undefined") return "none";

  if (typeof priority === "number") {
    if (priority === 1) return "low";
    if (priority === 2) return "medium";
    if (priority === 3) return "high";
    if (priority === 4) return "critical";
    return "none";
  }

  if (typeof priority === "string") {
    var raw = priority.trim().toLowerCase();
    if (raw === "") return "none";
    if (
      raw === "none" ||
      raw === "low" ||
      raw === "medium" ||
      raw === "high" ||
      raw === "critical"
    ) {
      return raw;
    }
    var n = Number(raw);
    if (Number.isFinite(n)) return normalizePriorityKey(n);
    return "none";
  }

  return "none";
}

function useIsDarkTheme() {
  const [isDark, setIsDark] = useState(false);

  useEffect(function () {
    function read() {
      const root = document.documentElement;
      setIsDark(root.classList.contains("dark"));
    }

    read();

    const root = document.documentElement;
    const obs = new MutationObserver(function () {
      read();
    });

    obs.observe(root, { attributes: true, attributeFilter: ["class"] });

    return function () {
      obs.disconnect();
    };
  }, []);

  return isDark;
}

function ThemedTooltip(props) {
  const isDark = props.isDark;

  const contentStyle = {
    backgroundColor: isDark ? "rgba(17,24,39,0.95)" : "rgba(255,255,255,0.98)",
    border: isDark
      ? "1px solid rgba(55,65,81,0.9)"
      : "1px solid rgba(229,231,235,1)",
    borderRadius: 12,
    boxShadow: isDark
      ? "0 12px 30px rgba(0,0,0,0.45)"
      : "0 12px 30px rgba(0,0,0,0.12)",
    color: isDark ? "rgba(229,231,235,1)" : "rgba(17,24,39,1)",
    padding: "10px 12px",
    fontSize: 12,
    lineHeight: 1.2,
  };

  const labelStyle = {
    color: isDark ? "rgba(226,232,240,1)" : "rgba(31,41,55,1)",
    fontWeight: 600,
    marginBottom: 6,
  };

  const itemStyle = {
    color: isDark ? "rgba(226,232,240,0.95)" : "rgba(31,41,55,0.95)",
  };

  const cursor = {
    fill: isDark ? "rgba(148,163,184,0.12)" : "rgba(15,23,42,0.06)",
  };

  // не теряем возможные formatter/labelFormatter/other props
  const forwarded = {};
  const keys = Object.keys(props);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k !== "isDark") forwarded[k] = props[k];
  }

  return (
    <Tooltip
      {...forwarded}
      contentStyle={contentStyle}
      labelStyle={labelStyle}
      itemStyle={itemStyle}
      cursor={cursor}
      wrapperStyle={{ outline: "none" }}
    />
  );
}

export default function ProjectAnalyticsDashboard() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { projectId } = useProject();
  const { t } = useTranslation();
  const isDark = useIsDarkTheme();

  useEffect(
    function () {
      setLoading(true);
      setError("");
      rest
        .get("/overview_report/" + projectId)
        .then(function (response) {
          // либо { data: payload }, либо payload сразу
          const d = response.data;
          const payload = d && d.data ? d.data : d;
          setOverview(payload);
        })
        .catch(function (e) {
          setError(String(e));
        })
        .finally(function () {
          setLoading(false);
        });
    },
    [projectId],
  );

  // безопасно подготовим данные для графиков
  const priorityItems =
    overview && overview.priorityDistribution
      ? overview.priorityDistribution.items || []
      : [];
  const priorityTotal =
    overview && overview.priorityDistribution
      ? overview.priorityDistribution.total || 0
      : 0;

  const labelItems =
    overview && overview.labelDistribution
      ? overview.labelDistribution.items || []
      : [];
  const labelTotal =
    overview && overview.labelDistribution
      ? overview.labelDistribution.total || 0
      : 0;

  const priorityPieData = priorityItems.map(function (item) {
    return {
      name: normalizePriorityKey(item.priority), // 0..4 -> 'none/low/medium/high/critical'
      value: item.count,
      percent: item.percent,
    };
  });

  const labelPieData = labelItems.map(function (item) {
    return {
      name: item.labelName || "label",
      value: item.count,
      percent: item.percent,
      color: item.color,
    };
  });

  const overdueData =
    overview && overview.overdueVsNonOverdue
      ? [
          {
            name: "Просроченные",
            value: overview.overdueVsNonOverdue.overdue || 0,
          },
          {
            name: "Непросроченные",
            value: overview.overdueVsNonOverdue.notOverdue || 0,
          },
        ]
      : [];

  const completedByMonth = overview ? overview.completedByMonth || [] : [];
  const daysSpentByMonth = overview ? overview.daysSpentByMonth || [] : [];

  return (
    <div
      className="
        flex-1 overflow-y-auto rounded-2xl border border-gray-200 bg-white p-4
        dark:border-gray-800 dark:bg-gray-900
        transition-colors duration-200 ease-out
      "
    >
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-300">
          {t("project.analytics.general.title", "General project information")}
        </h2>
      </div>

      {loading ? (
        <div className="text-sm text-gray-600 dark:text-slate-300">
          {t("project.analytics.general.loading", "Loading...")}
        </div>
      ) : null}

      {error ? (
        <div className="text-red-600 dark:text-red-400 text-sm">{error}</div>
      ) : null}

      {!overview && !loading && !error ? (
        <div className="text-sm text-gray-500 dark:text-slate-400">
          {t("project.analytics.general.noData", "No data to display.")}
        </div>
      ) : null}

      {overview ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Выполненные задачи помесячно */}
          <div
            className="
              rounded-2xl shadow-sm bg-white border border-gray-200 p-4
              dark:bg-gray-900 dark:border-gray-800
              transition-colors duration-200 ease-out
            "
          >
            <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-300">
              {t("project.analytics.general.completedByMonthTitle", "Completed tasks (current month + previous 12)")}
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" debounce={200}>
                <BarChart data={completedByMonth}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis allowDecimals={false} />
                  <ThemedTooltip
                    isDark={isDark}
                    formatter={function (value) {
                      return [
                        String(value) +
                          " " +
                          t("project.analytics.general.tooltip.tasksWord", "tasks"),
                        t("project.analytics.general.priorityLegendLabel", "Count"),
                      ];
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill={chartColors["electric-blue"]}
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Просроченные vs непросроченные */}
          <div
            className="
              rounded-2xl shadow-sm bg-white border border-gray-200 p-4
              dark:bg-gray-900 dark:border-gray-800
              transition-colors duration-200 ease-out
            "
          >
            <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-300">
              {t("project.analytics.general.overdueTitle", "Overdue items for completed tasks")}
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" debounce={200}>
                <PieChart>
                  <ThemedTooltip isDark={isDark} />
                  <Legend />
                  <Pie
                    data={overdueData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {overdueData.map(function (entry, index) {
                      const color =
                        entry.name === "Просроченные"
                          ? chartColors.red
                          : chartColors["electric-green"];
                      return <Cell key={index} fill={color} />;
                    })}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Круговая диаграмма по приоритетам */}
          <div
            className="
              rounded-2xl shadow-sm bg-white border border-gray-200 p-4
              dark:bg-gray-900 dark:border-gray-800
              transition-colors duration-200 ease-out
            "
          >
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-300">
                {t("project.analytics.general.priorityTitle", "Priorities of completed tasks")}
              </h2>
              <div className="text-xs text-gray-500 dark:text-slate-400">
                {t("project.analytics.general.totalTasks", "Total tasks")}: {priorityTotal}
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" debounce={200}>
                <PieChart>
                  <ThemedTooltip
                    isDark={isDark}
                    formatter={function (value, name, props) {
                      const payload =
                        props && props.payload ? props.payload : null;
                      const percent =
                        payload && payload.percent ? payload.percent : 0;
                      const key = normalizePriorityKey(
                        name || (payload ? payload.name : ""),
                      );
                      const label = t(
                        "project.analytics.general.priority." + key,
                        { defaultValue: priorityLabels[key] || "Priority" },
                      );
                      return [
                        String(value) +
                          " " +
                          t("project.analytics.general.tooltip.tasksWord", "tasks") +
                          " (" +
                          String(percent) +
                          "%)",
                        label,
                      ];
                    }}
                  />
                  <Legend
                    formatter={function (value) {
                      var key = normalizePriorityKey(value);
                      return t("project.analytics.general.priority." + key, {
                        defaultValue: priorityLabels[key] || "Priority",
                      });
                    }}
                  />
                  <Pie
                    data={priorityPieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={40}
                    outerRadius={80}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {priorityPieData.map(function (entry, index) {
                      const key = normalizePriorityKey(entry.name);
                      const color =
                        priorityColors[key] ||
                        chartPalette[index % chartPalette.length];
                      return <Cell key={key} fill={color} />;
                    })}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Метки реализованных задач */}
          <div
            className="
              rounded-2xl shadow-sm bg-white border border-gray-200 p-4
              dark:bg-gray-900 dark:border-gray-800
              transition-colors duration-200 ease-out
            "
          >
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-300">
                {t("project.analytics.general.labelsTitle", "Labels of completed tasks")}
              </h2>
              <div className="text-xs text-gray-500 dark:text-slate-400">
                {t("project.analytics.general.totalTasks", "Total tasks")}: {labelTotal}
              </div>
            </div>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" debounce={200}>
                <PieChart>
                  <ThemedTooltip
                    isDark={isDark}
                    formatter={function (value, _name, props) {
                      const payload =
                        props && props.payload ? props.payload : null;
                      const percent =
                        payload && payload.percent ? payload.percent : 0;
                      const label =
                        payload && payload.name ? String(payload.name) : "";
                      return [
                        String(value) +
                          " " +
                          t("project.analytics.general.tooltip.tasksWord", "tasks") +
                          " (" +
                          String(percent) +
                          "%)",
                        label,
                      ];
                    }}
                  />
                  <Legend />
                  <Pie
                    data={labelPieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={40}
                    outerRadius={80}
                    paddingAngle={2}
                    isAnimationActive={false}
                  >
                    {labelPieData.map(function (entry, index) {
                      const color =
                        entry.color ||
                        chartPalette[index % chartPalette.length];
                      return (
                        <Cell
                          key={String(entry.name) + String(index)}
                          fill={color}
                        />
                      );
                    })}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Среднее количество дней на задачу помесячно */}
          <div
            className="
              rounded-2xl shadow-sm bg-white border border-gray-200 p-4
              dark:bg-gray-900 dark:border-gray-800
              transition-colors duration-200 ease-out
            "
          >
            <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-gray-300">
              {t("project.analytics.general.averageDaysTitle", "Average number of days per task (by month)")}
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%" debounce={200}>
                <LineChart data={daysSpentByMonth}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <ThemedTooltip
                    isDark={isDark}
                    formatter={function (value) {
                      return [
                        String(value) +
                          " " +
                          t("project.analytics.general.tooltip.daysSuffix", "days"),
                        t("project.analytics.general.tooltip.averageTime", "Average time"),
                      ];
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="avgDays"
                    stroke={chartColors["electric-violet"]}
                    strokeWidth={3}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

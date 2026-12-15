// src/components/Analytics/TeamTable.jsx
import React, { useEffect, useState, useMemo } from "react";
import rest from "../http/axios";
import ValueBarCell from "./ValueBarCell";
import { useProject } from "../Project/ProjectContext";
import { useTranslation } from "react-i18next";

export default function TeamInfo() {
  const { projectId } = useProject();
  const { t } = useTranslation();
  const [data, setData] = useState({ rows: [], maxValues: {} });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [sortKey, setSortKey] = useState("activeTasks");
  const [sortDir, setSortDir] = useState("desc");

  useEffect(
    function () {
      console.log("Fetching team report for projectId:", projectId);
      if (!projectId) {
        return;
      }
      setLoading(true);
      setError("");
      rest
        .get("/team_report/" + projectId)
        .then(function (response) {
          console.log("Team report response:", response);
          var d = response.data;
          var payload = d && d.data ? d.data : d;
          if (!payload || !payload.rows) {
            payload = { rows: [], maxValues: {} };
          }
          setData(payload);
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

  var rows = data && data.rows ? data.rows : [];

  function handleSort(key) {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  var sortedRows = useMemo(
    function () {
      var arr = rows.slice();
      var key = sortKey;
      var dir = sortDir === "asc" ? 1 : -1;

      arr.sort(function (a, b) {
        var av = a && typeof a[key] !== "undefined" ? a[key] : 0;
        var bv = b && typeof b[key] !== "undefined" ? b[key] : 0;

        if (key === "userName") {
          var as = av ? String(av).toLowerCase() : "";
          var bs = bv ? String(bv).toLowerCase() : "";
          if (as < bs) return -1 * dir;
          if (as > bs) return 1 * dir;
          return 0;
        }

        var an = typeof av === "number" ? av : parseFloat(av) || 0;
        var bn = typeof bv === "number" ? bv : parseFloat(bv) || 0;

        if (an < bn) return -1 * dir;
        if (an > bn) return 1 * dir;
        return 0;
      });

      return arr;
    },
    [rows, sortKey, sortDir],
  );

  function renderSortIcon(key) {
    if (sortKey !== key) {
      return null;
    }
    return (
      <span className="ml-1 text-[10px] text-gray-500">
        {sortDir === "asc" ? "▲" : "▼"}
      </span>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-auto overscroll-contain">
      <div className="p-4 min-h-full">
        <div
          className="
          rounded-2xl border border-gray-200 shadow-sm bg-white
          dark:border-gray-700 dark:bg-gray-900
          transition-colors duration-200 ease-out
        "
        >
          {/* Заголовок */}
          <div
            className="
            border-b border-gray-200 px-4 py-3 flex items-center justify-between
            dark:border-gray-700
            transition-colors duration-200 ease-out
          "
          >
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-300">
              {t("project.analytics.team.title", "Team workload")}
            </h2>
            {loading ? (
              <span className="text-xs text-gray-500 dark:text-slate-400">
                {t("project.analytics.team.loading", "Loading…")}
              </span>
            ) : null}
          </div>

          {/* Заголовок таблицы (desktop) */}
          <div
            className="
            hidden sm:block sticky top-0 z-10
            bg-white/80 backdrop-blur border-b border-gray-200 text-xs uppercase text-gray-500
            dark:bg-gray-900/90 dark:border-gray-700 dark:text-slate-400
            transition-colors duration-200 ease-out
          "
          >
            <div className="flex items-center gap-3 px-4 py-2">
              <button
                type="button"
                className="cursor-pointer flex-1 min-w-0 text-left hover:text-gray-800 flex items-center dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("userName");
                }}
              >
                {t("project.analytics.team.columns.user", "User")}
                {renderSortIcon("userName")}
              </button>

              <button
                type="button"
                className="cursor-pointer w-[190px] text-left hover:text-gray-800 flex items-center dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("activeTasks");
                }}
              >
                {t("project.analytics.team.columns.activeTasks", "Active tasks")}
                {renderSortIcon("activeTasks")}
              </button>

              <button
                type="button"
                className="cursor-pointer w-[190px] text-left hover:text-gray-800 flex items-center dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("doneThisMonth");
                }}
              >
                {t("project.analytics.team.columns.doneThisMonth", "Done this month")}
                {renderSortIcon("doneThisMonth")}
              </button>

              <button
                type="button"
                className="cursor-pointer w-[120px] text-right hover:text-gray-800 flex items-center justify-end dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("currentOverdues");
                }}
              >
                {t("project.analytics.team.columns.currentOverdues", "Current overdues")}
                {renderSortIcon("currentOverdues")}
              </button>

              <button
                type="button"
                className="cursor-pointer w-[120px] text-right hover:text-gray-800 flex items-center justify-end dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("masterDeps");
                }}
              >
                {t("project.analytics.team.columns.master", "Master")}
                {renderSortIcon("masterDeps")}
              </button>

              <button
                type="button"
                className="cursor-pointer w-[120px] text-right hover:text-gray-800 flex items-center justify-end dark:hover:text-slate-300 transition-colors duration-150"
                onClick={function () {
                  handleSort("slaveDeps");
                }}
              >
                {t("project.analytics.team.columns.slave", "Slave")}
                {renderSortIcon("slaveDeps")}
              </button>
            </div>
          </div>

          {/* Строки (desktop) */}
          <div className="min-h-[40px]">
            {sortedRows.map(function (row, index) {
              var key = row && row.userId ? row.userId : index;
              var pic = row && row.userPic ? row.userPic : "";
              var name = row && row.userName ? row.userName : "—";

              return (
                <div
                  key={key}
                  className={
                    "hidden sm:flex items-center gap-3 px-4 py-2 border-b border-gray-100 dark:border-gray-800 " +
                    "bg-white hover:bg-gray-50 dark:bg-gray-900 dark:hover:bg-slate-800"
                  }
                >
                  <div className="flex-1 min-w-0 flex items-center gap-2">
                    <div
                      className="
                      h-8 w-8 rounded-full bg-gray-200 bg-cover bg-center ring-1 ring-black/10 shrink-0
                      dark:bg-gray-700 dark:ring-black/30
                    "
                      style={
                        pic ? { backgroundImage: 'url("' + pic + '")' } : {}
                      }
                      aria-hidden="true"
                    />
                    <span className="text-sm text-gray-900 dark:text-gray-300 truncate">
                      {name}
                    </span>
                  </div>

                  <div className="w-[190px]">
                    <ValueBarCell
                      value={row.activeTasks}
                      ratio={row.activeTasksRatio}
                      colorClass="bg-indigo-500"
                    />
                  </div>

                  <div className="w-[190px]">
                    <ValueBarCell
                      value={row.doneThisMonth}
                      ratio={row.doneThisMonthRatio}
                      colorClass="bg-emerald-500"
                    />
                  </div>

                  <div className="w-[120px] text-right text-sm text-gray-800 dark:text-slate-300">
                    {row.currentOverdues}
                  </div>

                  <div className="w-[120px] text-right text-sm text-gray-800 dark:text-slate-300">
                    {row.masterDeps}
                  </div>

                  <div className="w-[120px] text-right text-sm text-gray-800 dark:text-slate-300">
                    {row.slaveDeps}
                  </div>
                </div>
              );
            })}

            {sortedRows.length === 0 && !loading && !error ? (
              <div className="px-4 py-6 text-sm text-gray-500 dark:text-slate-400">
                {t("project.analytics.team.empty", "No team data for this project.")}
              </div>
            ) : null}
          </div>

          {/* Ошибка */}
          {error ? (
            <div className="px-4 py-3 text-sm text-red-600 border-t border-gray-200 dark:border-gray-700">
              {error}
            </div>
          ) : null}

          {/* Mobile-вид */}
          <div className="sm:hidden divide-y divide-gray-100 dark:divide-slate-800">
            {sortedRows.map(function (row, index) {
              var key = row && row.userId ? row.userId : index;
              var pic = row && row.userPic ? row.userPic : "";
              var name = row && row.userName ? row.userName : "—";

              return (
                <div
                  key={key}
                  className="
                  px-4 py-3 bg-white
                  dark:bg-gray-900
                  transition-colors duration-200 ease-out
                "
                >
                  <div className="flex items-center gap-2">
                    <div
                      className="
                      h-8 w-8 rounded-full bg-gray-200 bg-cover bg-center ring-1 ring-black/10 shrink-0
                      dark:bg-gray-700 dark:ring-black/30
                    "
                      style={
                        pic ? { backgroundImage: 'url("' + pic + '")' } : {}
                      }
                      aria-hidden="true"
                    />
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-300 truncate">
                      {name}
                    </div>
                  </div>

                  <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {t("project.analytics.team.columns.activeTasksMobile", "Active tasks")}
                      </span>
                      <ValueBarCell
                        value={row.activeTasks}
                        ratio={row.activeTasksRatio}
                        colorClass="bg-indigo-500"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {t(
                          "project.analytics.team.columns.doneThisMonthMobile", "Done (month)",
                        )}
                      </span>
                      <ValueBarCell
                        value={row.doneThisMonth}
                        ratio={row.doneThisMonthRatio}
                        colorClass="bg-emerald-500"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {t("project.analytics.team.columns.overduesMobile", "Overdues")}
                      </span>
                      <span className="text-gray-900 dark:text-slate-300">
                        {row.currentOverdues}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {t("project.analytics.team.columns.masterSlaveMobile", "Master / Slave")}
                      </span>
                      <span className="text-gray-900 dark:text-slate-300">
                        {row.masterDeps} / {row.slaveDeps}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {!loading ? null : (
            <div className="px-4 py-3 text-center text-sm text-gray-500 dark:text-slate-400">
              {t("project.analytics.team.loading", "Loading…")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

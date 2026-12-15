import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckIcon } from "@heroicons/react/24/outline";
import { getInitials } from "../Components/Avatar";
import { refreshTeams, useTeams } from "./teamsStore";

/** Выбор в окне приглашения (проект, группа): вкладки «Пользователи/Команды». */
export function InviteTabs({ value, onChange }) {
  const { t } = useTranslation();
  const tabs = [
    ["users", t("project.settings.team.modal.tabs.users", "Users")],
    ["teams", t("project.settings.team.modal.tabs.teams", "Teams")],
  ];
  return (
    <div className="mb-4 flex gap-2">
      {tabs.map(function ([id, label]) {
        return (
          <button
            key={id}
            type="button"
            onClick={function () {
              onChange(id);
            }}
            className={
              "cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " +
              (value === id
                ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
                : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5")
            }
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Ссылка на страницу команды для тех, кому она видна (участники и админы
 * компании). Остальным вместо ссылки отдаётся fallback.
 */
export function TeamPageLink({ teamId, className, children, fallback }) {
  const { teams } = useTeams();

  useEffect(function () {
    refreshTeams();
  }, []);

  const visible = teams.some(function (team) {
    return team.id === teamId;
  });
  if (!visible) return fallback;
  return (
    <Link to={"/web_app/people?team=" + teamId} className={className}>
      {children}
    </Link>
  );
}

/** Список своих команд с отметкой выбранных. */
export function TeamSelectList({ teams, loaded, selectedIds, onToggle }) {
  const { t } = useTranslation();

  if (!teams.length) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {loaded
          ? t("project.settings.team.modal.teams.empty", "You are not a member of any team yet")
          : t("people.states.loading", "Loading…")}
      </p>
    );
  }

  return (
    <div>
      {teams.map(function (item) {
        const selected = selectedIds.indexOf(item.id) !== -1;
        return (
          <button
            key={item.id}
            type="button"
            role="checkbox"
            aria-checked={selected}
            onClick={function () {
              onToggle(item.id);
            }}
            className={
              "mb-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " +
              (selected
                ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30"
                : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")
            }
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
              {getInitials(item.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</span>
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                {t("people.teams.memberCount", "Members: {{count}}", { count: item.memberCount })}
              </span>
            </span>
            {selected ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckIcon className="h-4 w-4" />
              </span>
            ) : (
              <span className="shrink-0 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-300">
                {t("project.task.subscribers.addButton", "Add")}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

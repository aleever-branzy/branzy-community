import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserGroupIcon } from "@heroicons/react/24/outline";
import { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import BackLink from "./BackLink";
import SearchField from "./SearchField";
import { useTeams } from "./teamsStore";

/**
 * Каталог команд: те, где вы состоите; администратор компании видит все.
 */
export default function TeamsCatalog({ companyName, onBack, onOpen, onCreate }) {
  var { t } = useTranslation();
  var { teams, loaded } = useTeams();
  var [query, setQuery] = useState("");

  var filtered = useMemo(function () {
    var needle = query.trim().toLowerCase();
    return teams.filter(function (team) {
      return !needle || (team.name + " " + (team.description || "")).toLowerCase().indexOf(needle) !== -1;
    });
  }, [teams, query]);

  return <div>
    <BackLink onClick={onBack} />
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{t("people.teams.nav", "Команды")}</h1>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <SearchField value={query} onChange={setQuery} placeholder={t("people.teams.catalog.search", "Поиск по командам")} />
    </div>
    <div className="mt-6 flex items-center gap-3">
      <h2 className="min-w-0 flex-1 text-base font-semibold text-slate-900 dark:text-white">{t("people.teams.catalog.total", "Всего команд")}{loaded ? ": " + teams.length : ""}</h2>
      <Button rounded="xl" onClick={onCreate}><UserGroupIcon className="h-4 w-4" aria-hidden="true" />{t("people.teams.create.title", "Создать команду")}</Button>
    </div>
    {!loaded ? <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</p> : <ul className="mt-3 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
      {filtered.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{teams.length === 0 ? t("people.teams.emptyList", "Команд пока нет") : t("people.members.empty", "Никого не найдено")}</li> : null}
      {filtered.map(function (team) {
        var mine = team.myRole != null;
        return <li key={team.id} className="flex items-center gap-3 px-4 py-3">
          <button type="button" onClick={function () { onOpen(team.id); }} className="cursor-pointer flex min-w-0 flex-1 items-center gap-3 text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">{getInitials(team.name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{team.name}</span>
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{t("people.teams.memberCount", "Участников: {{count}}", { count: team.memberCount })}{team.description ? " · " + team.description : ""}</span>
            </span>
          </button>
          {mine ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">{t("people.teams.catalog.member", "Вы в команде")}</span> : null}
        </li>;
      })}
    </ul>}
  </div>;
}

import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Avatar, { getInitials } from "../Components/Avatar";

function displayName(user) {
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.email || "—";
}

/**
 * Выбор людей для команды из уже загруженного списка участников компании.
 * Общий UserPicker ищет по всем пользователям Branzy, а в команду можно
 * добавить только человека из своей компании, поэтому здесь свой короткий список.
 */
export default function TeamMemberPicker({ members, excludeIds, selectedIds, onChange }) {
  var { t } = useTranslation();
  var [query, setQuery] = useState("");

  var visible = useMemo(function () {
    var excluded = new Set((excludeIds || []).map(Number));
    var needle = query.trim().toLowerCase();
    return members.filter(function (member) {
      if (excluded.has(member.id)) return false;
      if (!needle) return true;
      return (displayName(member) + " " + (member.email || "")).toLowerCase().indexOf(needle) !== -1;
    });
  }, [members, excludeIds, query]);

  function toggle(id) {
    onChange(selectedIds.indexOf(id) === -1 ? selectedIds.concat([id]) : selectedIds.filter(function (value) { return value !== id; }));
  }

  return <div>
    <input
      type="search"
      autoComplete="off"
      aria-label={t("people.teams.picker.search", "Поиск по людям")}
      placeholder={t("people.teams.picker.search", "Поиск по людям")}
      value={query}
      onChange={function (event) { setQuery(event.target.value); }}
      className="min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
    />
    <ul className="mt-2 max-h-56 divide-y divide-slate-200/80 overflow-y-auto rounded-xl border border-slate-200/80 dark:divide-white/10 dark:border-slate-700/60">
      {visible.length === 0 ? <li className="px-3 py-4 text-center text-sm text-slate-500 dark:text-slate-400">{t("people.teams.picker.empty", "Некого добавить")}</li> : null}
      {visible.map(function (member) {
        var checked = selectedIds.indexOf(member.id) !== -1;
        return <li key={member.id}>
          <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/5">
            <input className="cursor-pointer" type="checkbox" checked={checked} onChange={function () { toggle(member.id); }} />
            <Avatar src={member.userPic} alt={displayName(member)} fallback={getInitials(displayName(member))} size={28} />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-800 dark:text-slate-100">{displayName(member)}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{member.email}</span></span>
          </label>
        </li>;
      })}
    </ul>
  </div>;
}

import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdAdd, MdClose } from "react-icons/md";

import Avatar, { getInitials } from "../../../Components/Avatar";
import { Popover } from "../../../Components/AnchoredPopover";
import { matchesQuery, usePeopleSearch } from "./approvalData";

const ROW = "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-slate-800";
export const INPUT = "w-full rounded-lg border border-gray-300 bg-transparent px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-600 dark:text-slate-200";

export function PersonAvatar({ user, size = 24 }) {
  const name = user?.name || "";
  return <Avatar src={user?.userPic || ""} alt={name} fallback={getInitials(name, "?")} size={size} />;
}

/** Выбранный человек, ещё не добавленный в дерево. */
export function ApproverChip({ user, onRemove }) {
  const { t } = useTranslation();
  const remove = t("approvals.picker.remove", "Remove");
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-gray-100 py-1 pl-1 pr-2 text-sm text-gray-800 dark:bg-slate-800 dark:text-slate-200">
      <PersonAvatar user={user} />
      <span className="truncate">{user.name}</span>
      <button type="button" onClick={onRemove} title={remove} aria-label={remove}
        className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white">
        <MdClose className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

function PickerList({ people, excludeUserIds, onPickUser, localOnly = false, placeholder }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  // localOnly: выбирать можно только из people (например, из людей компании).
  const found = usePeopleSearch(people, localOnly ? "" : query);
  const search = localOnly
    ? { people: (people || []).filter(function (user) { return matchesQuery(user, query); }), searching: false }
    : found;
  const shown = search.people.filter(function (user) { return !excludeUserIds.includes(user.userId); }).slice(0, 30);

  return (
    <>
      <input value={query} onChange={function (event) { setQuery(event.target.value); }} autoFocus
        placeholder={placeholder || t("approvals.picker.addPerson", "Add a person…")} className={INPUT + " mb-1"} />
      {shown.map(function (user) {
        return (
          <button key={user.userId} type="button" onClick={function () { onPickUser(user); setQuery(""); }} className={ROW}>
            <PersonAvatar user={user} />
            <span className="min-w-0 flex-1 truncate">{user.name}</span>
          </button>
        );
      })}
      {people === null || search.searching ? <p className="px-2 py-1 text-gray-500">{t("approvals.loading", "Loading...")}</p> : null}
      {people !== null && !search.searching && !shown.length
        ? <p className="px-2 py-1 text-gray-500">{t("approvals.picker.nothing", "No one found")}</p> : null}
    </>
  );
}

/** Кнопка «Добавить согласующего» со списком людей. */
export default function ApproverPicker({ label, compact = false, ...listProps }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(function () { setOpen(false); }, []);
  return (
    <>
      <button ref={ref} type="button" onClick={function () { setOpen(function (value) { return !value; }); }}
        className={"inline-flex cursor-pointer items-center gap-1 rounded-full px-2 font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/30 " + (compact ? "py-0.5 text-xs" : "py-1 text-sm")}>
        <MdAdd className="h-4 w-4" />
        {label}
      </button>
      {open ? (
        <Popover anchorRef={ref} onClose={close} width={300} keepOnResize>
          <PickerList {...listProps} />
        </Popover>
      ) : null}
    </>
  );
}

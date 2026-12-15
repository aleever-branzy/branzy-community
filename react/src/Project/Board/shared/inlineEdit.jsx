import React, { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../../http/axios";
import { pillPalette } from "../../Task/Label/pillPalette";
import { PickerCell } from "../../../Components/AnchoredPopover";
import StatusBadge from "./StatusBadge";
import UserInfo from "../../../Components/UserInfo";

export function initials(name) {
  return String(name || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join("");
}

// Участники проекта для выпадающего списка: грузятся при первом открытии меню.
export function useProjectMembers(projectId) {
  // Список привязан к проекту: после переключения проекта чужие участники не показываются.
  const [loaded, setLoaded] = useState({ projectId: null, members: null });
  const members = loaded.projectId === projectId ? loaded.members : null;
  const ensure = useCallback(() => {
    if (members !== null || !projectId) return;
    rest.get("/load_project_members/" + projectId).then(r => setLoaded({ projectId, members: Array.isArray(r.data) ? r.data : [] })).catch(() => setLoaded({ projectId, members: [] }));
  }, [members, projectId]);
  return { members, ensureMembers: ensure };
}

// Меню выбора участников задачи. children — то, что показано на кнопке.
export function PeoplePickerCell({ task, members, ensureMembers, onToggle, children, className, title }) {
  const { t } = useTranslation();
  const active = (task.subscribers || []).filter(person => person.active);
  return <PickerCell width={240} className={className} title={title} onOpen={ensureMembers} button={children}>
    {() => members === null ? <div className="px-2 py-1.5 text-xs text-gray-500">…</div>
      : members.length === 0 ? <div className="px-2 py-1.5 text-xs text-gray-500">{t("tracks.noMembers", "No people to add")}</div>
      : members.map(person => {
        const on = active.some(item => Number(item.userId) === Number(person.id));
        return <button key={person.id} type="button" onClick={() => onToggle(task, person)} className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[9px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-200">{person.userPic ? <img src={person.userPic} alt="" className="h-full w-full object-cover" /> : initials(person.userName)}</span>
          <span className="min-w-0 flex-1 truncate">{person.userName}</span>
          {on ? <span className="text-indigo-600">✓</span> : null}
        </button>;
      })}
  </PickerCell>;
}

// Меню смены статуса (колонки проекта).
export function StatusPickerCell({ task, columns, onChange, children, className }) {
  return <PickerCell width={200} className={className} button={children}>
    {close => columns.map(column => <button key={column.id} type="button" onClick={() => { close(); if (Number(column.id) !== Number(task.columnId)) onChange(task, column); }} className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
      <StatusBadge name={column.name} color={column.color} />
      {Number(column.id) === Number(task.columnId) ? <span className="text-indigo-600">✓</span> : null}
    </button>)}
  </PickerCell>;
}

// Меню смены приоритета. options: [{ value, label, pill }].
export function PriorityPickerCell({ task, options, current, onChange, children, className }) {
  return <PickerCell width={180} className={className} button={children}>
    {close => options.map(option => <button key={option.value} type="button" onClick={() => { close(); if (option.value !== current) onChange(task, option.value); }} className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
      <span className={"inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 whitespace-nowrap " + option.pill}>{option.label}</span>
      {option.value === current ? <span className="text-indigo-600">✓</span> : null}
    </button>)}
  </PickerCell>;
}

// Список меток проекта для выпадающего списка: грузится при первом открытии меню.
export function useProjectLabels(projectId) {
  // Список привязан к проекту: после переключения проекта чужие ярлыки не показываются.
  const [loaded, setLoaded] = useState({ projectId: null, labels: null });
  const labels = loaded.projectId === projectId ? loaded.labels : null;
  const ensure = useCallback(() => {
    if (labels !== null || !projectId) return;
    rest.get("/get_labels_list/" + projectId).then(r => setLoaded({ projectId, labels: (r.data && r.data.labels) || [] })).catch(() => setLoaded({ projectId, labels: [] }));
  }, [labels, projectId]);
  return { labelsList: labels, ensureLabels: ensure };
}

// Меню выбора меток задачи.
export function LabelPickerCell({ task, labelsList, ensureLabels, onToggle, children, className, title, emptyText }) {
  const current = Array.isArray(task.labels) ? task.labels : [];
  return <PickerCell width={220} className={className} title={title} onOpen={ensureLabels} button={children}>
    {() => labelsList === null ? <div className="px-2 py-1.5 text-xs text-gray-500">…</div>
      : labelsList.length === 0 ? <div className="px-2 py-1.5 text-xs text-gray-500">{emptyText}</div>
      : labelsList.filter(label => label.visible !== false || current.some(l => l.id === label.id)).map(label => {
        const on = current.some(l => l.id === label.id);
        return <button key={label.id} type="button" onClick={() => onToggle(task, label)} className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800">
          <span className={"inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 " + pillPalette(label.color)}>{label.name}</span>
          {on ? <span className="text-indigo-600">✓</span> : null}
        </button>;
      })}
  </PickerCell>;
}

// clickable — по клику на человека открывается его карточка с «написать»; ответственный идёт первым.
export function AvatarStack({ people, max = 3, ring = "ring-white dark:ring-gray-950", clickable = false }) {
  const shown = clickable ? [...people].sort((a, b) => Number(Boolean(b.isResponsible)) - Number(Boolean(a.isResponsible))) : people;
  return <span className="flex items-center -space-x-1.5">
    {shown.slice(0, max).map(person => {
      const avatar = <span key={person.userId} title={person.username} className={"inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[10px] font-semibold text-gray-600 ring-2 dark:bg-gray-700 dark:text-gray-200 " + ring}>{person.userPic ? <img src={person.userPic} alt="" className="h-full w-full object-cover" /> : initials(person.username)}</span>;
      return clickable ? <UserInfo key={person.userId} user={{ userId: person.userId, name: person.username, userPic: person.userPic }} className="inline-flex rounded-full">{avatar}</UserInfo> : avatar;
    })}
    {people.length > max && <span className="pl-2 text-xs text-gray-500">+{people.length - max}</span>}
  </span>;
}

import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellIcon,
  CalendarIcon,
  ChartBarIcon,
  ChatBubbleLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  EllipsisVerticalIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import ContextMenu from "../Components/ContextMenu.jsx";
import KanbanIcon from "../Components/icons/KanbanIcon.jsx";
import { useTopMenuActions } from "../Components/Layout/TopMenuActionsContext.jsx";
import { useProjectView, useProjectViewOptions } from "./ProjectViewContext.jsx";
import { useProjectMenuItems } from "./TopMenu/ProjectMenu.jsx";

const BUTTON = "relative inline-flex h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-full text-slate-900 active:bg-slate-200/70 dark:text-white dark:active:bg-white/10";

function GanttIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" {...props}>
      <path d="M4 6h9M8 12h9M12 18h8" />
    </svg>
  );
}

const VIEW_ICONS = { board: KanbanIcon, table: TableCellsIcon, gantt: GanttIcon, calendar: CalendarIcon, results: ChartBarIcon, chat: ChatBubbleLeftIcon };

// Кнопка, открывающая меню под собой.
function MenuButton({ label, items, children }) {
  const ref = useRef(null);
  const [anchorPoint, setAnchorPoint] = useState(null);

  function toggle() {
    if (anchorPoint) { setAnchorPoint(null); return; }
    const rect = ref.current.getBoundingClientRect();
    setAnchorPoint({ x: rect.left, y: rect.bottom });
  }

  return (
    <>
      <button ref={ref} type="button" className={BUTTON} onClick={toggle} aria-label={label} aria-haspopup="menu" aria-expanded={anchorPoint ? "true" : "false"}>
        {children}
      </button>
      <ContextMenu isOpen={!!anchorPoint} anchorPoint={anchorPoint} items={items} onClose={() => setAnchorPoint(null)} />
    </>
  );
}

function ViewMenu() {
  const { t } = useTranslation();
  const { view, setView, enabledViews, addView } = useProjectView();
  const options = useProjectViewOptions();
  const Current = VIEW_ICONS[view] || KanbanIcon;
  const items = options.map(function (option) {
    const Icon = VIEW_ICONS[option[0]];
    return {
      id: option[0],
      icon: <Icon className="h-5 w-5" />,
      label: <span className="flex items-center gap-2">{!enabledViews.includes(option[0]) ? "+ " : ""}{option[1]}{view === option[0] ? <CheckIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" /> : null}</span>,
      onClick: function () { if (enabledViews.includes(option[0])) setView(option[0]); else addView(option[0]); },
    };
  });

  return (
    <MenuButton label={t("tracks.views", "Project views")} items={items}>
      <Current className="h-[22px] w-[22px]" aria-hidden="true" />
      <ChevronDownIcon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
    </MenuButton>
  );
}

/** Правая часть шапки проекта на телефоне, как в приложении: поиск и меню ⋮. */
export function MobileProjectActions({ onSearch, onFilter, filtersActive, onChanges, hasNewChanges }) {
  const { t } = useTranslation();
  const projectItems = useProjectMenuItems();

  // Пока фильтр включён, остаётся одна активная иконка фильтра — тап сбрасывает его.
  if (filtersActive) {
    return (
      <button type="button" className={BUTTON} onClick={onFilter} aria-label={t("project.shell.clearFilter", "Clear filter")}>
        <FunnelIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
      </button>
    );
  }

  const items = [
    { id: "filter", label: t("project.shell.filter", "Filter"), icon: <FunnelIcon className="h-4 w-4" />, onClick: onFilter },
    {
      id: "notifications",
      label: t("project.shell.notifications", "Notifications"),
      icon: <BellIcon className="h-4 w-4" />,
      onClick: onChanges,
    },
    ...projectItems,
  ];

  return (
    <>
      <button type="button" className={BUTTON} onClick={onSearch} aria-label={t("project.shell.search.placeholder", "Search tasks")}>
        <MagnifyingGlassIcon className="h-6 w-6" aria-hidden="true" />
      </button>
      <MenuButton label={t("project.menu.open", "Project menu")} items={items}>
        <EllipsisVerticalIcon className="h-6 w-6" aria-hidden="true" />
        {hasNewChanges ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" /> : null}
      </MenuButton>
    </>
  );
}

/** Шапка проекта на телефоне: назад, название, вид, действия. */
export default function MobileProjectHeader({ title }) {
  const { t } = useTranslation();
  const { inlineMobileActions } = useTopMenuActions();

  return (
    <header className="shrink-0 pt-[env(safe-area-inset-top)] md:hidden">
      <div className="flex h-14 items-center px-2">
        <Link to="/web_app/projects" className={BUTTON} aria-label={t("components.layout.topMenu.navigation.backToProjectList", "Back to projects")}>
          <ChevronLeftIcon className="h-6 w-6" aria-hidden="true" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-1 pl-1">
          <h1 className="min-w-0 truncate text-[17px] font-semibold text-slate-900 dark:text-white">{title}</h1>
          <ViewMenu />
        </div>
        <div className="flex shrink-0 items-center gap-1">{inlineMobileActions}</div>
      </div>
    </header>
  );
}

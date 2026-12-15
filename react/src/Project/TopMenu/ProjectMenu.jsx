import React, { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Cog6ToothIcon,
  EllipsisVerticalIcon,
  ListBulletIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import KanbanIcon from "../../Components/icons/KanbanIcon.jsx";
import { useProject } from "../ProjectContext";
import { useContext } from "react";
import BasicContext from "../../Context/BasicContext";
import { useTranslation } from "react-i18next";
import { useTopMenuActions } from "../../Components/Layout/TopMenuActionsContext.jsx";
import ContextMenu from "../../Components/ContextMenu.jsx";

// Собираем пункты один раз — их рендерят два места: ContextMenu на десктопе и
// плоский список внутри мобильного поповера TopMenu.
export function useProjectMenuItems(onNavigate) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { boardView, setBoardView } = useProject();
  const { showSnackbar } = useContext(BasicContext);
  const goTo = useCallback(
    function (to) {
      navigate(to);
      if (typeof onNavigate === "function") onNavigate();
    },
    [navigate, onNavigate],
  );

  return useMemo(
    function () {
      return [
        {
          id: "team",
          label: t("project.menu.team", "Team"),
          icon: <UserGroupIcon className="h-4 w-4" />,
          onClick: function () {
            goTo("/web_app/project-settings?tab=team");
          },
        },
        {
          id: "settings",
          label: t("project.menu.settings", "Settings"),
          icon: <Cog6ToothIcon className="h-4 w-4" />,
          onClick: function () {
            goTo("/web_app/project-settings?tab=general");
          },
        },
      ];
    },
    [t, goTo, boardView, setBoardView, showSnackbar, onNavigate],
  );
}

// Десктоп: иконка ⋮ в правом кластере TopMenu + всплывающее контекстное меню.
export function ProjectMenuButton() {
  const { t } = useTranslation();
  const buttonRef = useRef(null);
  const [anchorPoint, setAnchorPoint] = useState(null);

  const items = useProjectMenuItems(function () {
    setAnchorPoint(null);
  });

  function openMenu() {
    if (anchorPoint) {
      setAnchorPoint(null);
      return;
    }
    const node = buttonRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    // Якорим по левому нижнему углу кнопки: ContextMenu сам выберет сторону,
    // если снизу или справа не хватает места.
    setAnchorPoint({ x: rect.left, y: rect.bottom });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={openMenu}
        aria-haspopup="menu"
        aria-expanded={anchorPoint ? "true" : "false"}
        aria-label={t("project.menu.open", "Project menu")}
        className={
          "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium cursor-pointer transition-colors duration-150 " +
          (anchorPoint
            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
            : "text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-slate-400 dark:hover:text-slate-300 dark:hover:bg-gray-800")
        }
      >
        <EllipsisVerticalIcon className="h-5 w-5" aria-hidden="true" />
      </button>

      <ContextMenu
        isOpen={!!anchorPoint}
        anchorPoint={anchorPoint}
        items={items}
        onClose={function () {
          setAnchorPoint(null);
        }}
      />
    </>
  );
}

// Мобильный вариант: те же пункты плоским списком в поповере TopMenu, чтобы не
// плодить вторую иконку ⋮ рядом с действиями вкладки.
export function ProjectMenuMobileItems() {
  const { closeMobileMenu } = useTopMenuActions();
  const items = useProjectMenuItems(closeMobileMenu);
  const visibleItems = items.filter(function (item) {
    return item.visible !== false;
  });

  if (!visibleItems.length) return null;

  return (
    <div className="mt-1 flex flex-col gap-1 border-t border-gray-200 pt-1 dark:border-gray-700">
      {visibleItems.map(function (item) {
        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className="relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium cursor-pointer text-gray-500 transition-colors duration-150 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-gray-800 dark:hover:text-slate-300"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center">
              {item.icon}
            </span>
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

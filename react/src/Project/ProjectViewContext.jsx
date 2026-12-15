import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ContextMenu from "../Components/ContextMenu.jsx";
import rest from "../http/axios";

const VIEWS = ["board", "table", "gantt", "calendar", "results"];
const ProjectViewContext = createContext({ view: "board", setView: function () {} });

// Выбранное представление проекта. Источник правды — ?view= в адресе; без него берётся
// личный вид пользователя в этом проекте, который хранится на сервере (boardView)
// и поэтому одинаков на всех устройствах.
export function ProjectViewProvider({ projectId, initialViews, metaReady, serverView, persistView, syncUrl = true, children }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [override, setOverride] = useState(null);
  const saved = override || (metaReady && VIEWS.indexOf(serverView) >= 0 ? serverView : "board");
  const [enabledViews, setEnabledViews] = useState(null);
  const [updatingViews, setUpdatingViews] = useState(false);
  const viewRequest = useRef(null);
  useEffect(() => () => { viewRequest.current = null; }, []);
  useEffect(function () { setEnabledViews(null); }, [projectId]);
  useEffect(function () {
    if (metaReady && Array.isArray(initialViews) && initialViews.length) setEnabledViews(initialViews.filter(v => VIEWS.includes(v)));
  }, [projectId, initialViews, metaReady]);
  // Пока эффект не переписал список в state, берём его из метаданных: иначе на кадр мелькает канбан.
  const available = enabledViews || (metaReady && Array.isArray(initialViews) ? initialViews.filter(v => VIEWS.includes(v)) : []);
  const urlView = searchParams.get("view");
  const selected = VIEWS.indexOf(urlView) >= 0 ? urlView : saved;
  const view = available.includes(selected) ? selected : (available[0] || "board");

  const persistRef = useRef(persistView);
  persistRef.current = persistView;
  const rememberView = useCallback(function (next) {
    setOverride(next);
    if (persistRef.current) Promise.resolve(persistRef.current(next)).catch(function () {});
  }, []);

  useEffect(function () {
    if (!syncUrl || !enabledViews || urlView === view) return;
    setSearchParams(function (prev) {
      const next = new URLSearchParams(prev);
      next.set("view", view);
      return next;
    }, { replace: true });
  }, [syncUrl, urlView, view, enabledViews, setSearchParams]);

  const setView = useCallback(function (next) {
    rememberView(next);
    setSearchParams(function (prev) {
      const params = new URLSearchParams(prev);
      params.set("view", next);
      return params;
    });
  }, [rememberView, setSearchParams]);

  const updateViews = useCallback(async function (attr, next) {
    if (viewRequest.current) return;
    const request = rest.post("/update_project_settings", { projectId, attr, val: next });
    viewRequest.current = request;
    setUpdatingViews(true);
    try {
      const response = await request;
      if (viewRequest.current !== request) return;
      setEnabledViews(response.data.enabledViews);
      if (attr === "addProjectView") setView(next);
    } catch (e) {
      if (viewRequest.current !== request) return;
      const data = e.response?.data;
      if (data?.error === "last_project_view") {
        setEnabledViews(data.enabledViews);
        window.alert(t("tracks.lastViewError", "Keep at least one task view in the project."));
      } else {
        window.alert(attr === "addProjectView"
          ? t("tracks.addViewError", "Could not add view. Please try again.")
          : t("tracks.closeViewError", "Could not close view. Please try again."));
      }
    } finally {
      if (viewRequest.current === request) {
        viewRequest.current = null;
        setUpdatingViews(false);
      }
    }
  }, [projectId, setView, t]);
  const value = useMemo(function () {
    return {
      view,
      setView,
      enabledViews: enabledViews || [],
      addView: next => updateViews("addProjectView", next),
      removeView: next => updateViews("removeProjectView", next),
      updatingViews,
    };
  }, [view, setView, enabledViews, updateViews, updatingViews]);
  return <ProjectViewContext.Provider value={value}>{children}</ProjectViewContext.Provider>;
}


export function useProjectView() {
  return useContext(ProjectViewContext);
}

// Доступные виды проекта: пары [id, подпись].
export function useProjectViewOptions() {
  const { t } = useTranslation();
  return [
    ["board", t("tracks.kanban", "Kanban")],
    ["table", t("tracks.table", "Table")],
    ["gantt", t("tracks.gantt", "Gantt")],
    ["calendar", t("tracks.calendar", "Calendar")],
    ["results", t("navigation.leftMenu.navigation.results", "Results")],
  ];
}

// Единый блок кнопок для шапки проекта.
export function ProjectViewSwitcher({ className = "ml-3" }) {
  const { t } = useTranslation();
  const { view, setView, enabledViews, addView, removeView, updatingViews } = useProjectView();
  const items = useProjectViewOptions();
  const [anchor, setAnchor] = useState(null);
  const hidden = items.filter(item => !enabledViews.includes(item[0]));
  return (
    <div role="tablist" aria-label={t("tracks.views", "Project views")} className={"inline-flex shrink-0 items-center rounded-lg bg-gray-100 p-0.5 dark:bg-white/[0.06] " + className}>
      {items.filter(item => enabledViews.includes(item[0])).map(function (item) {
        const active = view === item[0];
        // В проекте должен остаться хотя бы один вид задач; «Результаты» и чат им не считаются.
        const canClose = active && enabledViews.some(id => id !== item[0] && id !== "results" && VIEWS.includes(id));
        const closeLabel = canClose ? t("tracks.closeView", "Close {{view}}", { view: item[1] }) : "";
        return (
          <div key={item[0]} className={"inline-flex items-center rounded-md " + (active
              ? "bg-white text-gray-900 shadow-sm dark:bg-white/15 dark:text-white"
              : "text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200")}>
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setView(item[0])}
              className={"cursor-pointer rounded-md py-1 pl-3 text-sm font-medium transition-colors " + (canClose ? "pr-1" : "pr-3")}
            >
              {item[1]}
            </button>
            {canClose && <button
              type="button"
              aria-label={closeLabel}
              title={closeLabel}
              disabled={updatingViews}
              onClick={() => removeView(item[0])}
              className="mr-1 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:cursor-default disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <XMarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>}
          </div>
        );
      })}
      {hidden.length > 0 && <button type="button" aria-label={t("tracks.addView", "Add view")} aria-haspopup="menu" aria-expanded={!!anchor} disabled={updatingViews} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAnchor({ x: r.left, y: r.bottom }); }} className="rounded-md p-1 text-gray-500 hover:bg-white hover:text-gray-900 disabled:opacity-50 dark:hover:bg-white/15 dark:hover:text-white"><PlusIcon className="h-5 w-5" /></button>}
      <ContextMenu isOpen={!!anchor} anchorPoint={anchor} onClose={() => setAnchor(null)} items={hidden.map(item => ({ id: item[0], label: item[1], onClick: () => addView(item[0]) }))} />
    </div>
  );
}

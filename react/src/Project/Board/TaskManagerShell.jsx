import React, { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import {
  BellIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  ArrowsRightLeftIcon,
} from "@heroicons/react/24/outline";
import { FloatingIsland, FloatingButton, FloatingMenu } from "../../Components/FloatingElements.jsx";
import { TrashIcon, ArrowRightCircleIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useProject } from "../ProjectContext";
import { useTopMenuActions } from "../../Components/Layout/TopMenuActionsContext.jsx";
import rest from "../../http/axios";
import { useGlobalSearch, PROJECT_SEARCH_TABS } from "../../Search/GlobalSearchContext";
import { isClosedColumnType } from "./shared/filterParams.js";
import FilterSideModal from "../TopMenu/Filters/FilterSideModal.jsx";
import ChangesSlideModal from "../TopMenu/Changes/ChangesSlideModal";
import { useProjectView } from "../ProjectViewContext.jsx";
import { TaskManagerViewContextProvider } from "./TaskManagerViewContext.jsx";
import { normalizeTaskColumns } from "../Task/taskColumnsStore";
import { useProjectPhases } from "../Phases/ProjectPhaseContext";
import { MobileProjectActions } from "../MobileProjectHeader.jsx";
import { phaseColor } from "../Phases/phaseUtils";
import { BulkPendingContext, PendingLabel } from "./shared/bulkPending.jsx";

// The header field is only an entry point; typing happens in the global
// search overlay (see GlobalSearchContext), so this stays a plain button.
function SearchTrigger({ onClick }) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className="relative flex w-56 items-center rounded-full bg-gray-100 py-1.5 pl-8 pr-8 text-left text-sm text-gray-500 cursor-pointer hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors duration-150 dark:bg-gray-800 dark:text-slate-400 dark:hover:bg-gray-700"
    >
      <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4" aria-hidden="true" />
      <span className="truncate">{t("project.shell.search.placeholder", "Search tasks")}</span>
    </button>
  );
}

// ─── Shell ────────────────────────────────────────────────────────────────────
export default function TaskManagerShell(props) {
  const { projectId, activeTab, columnsMeta, taskFilter, setTaskFilter } = useProject();
  const { view: currentView } = useProjectView();
  const { t } = useTranslation();
  const { setActions, closeMobileMenu } = useTopMenuActions();
  const { openSearch } = useGlobalSearch();

  const parentCtx = props && props.parentContext ? props.parentContext : useOutletContext() || {};
  const hasNewChanges = !!parentCtx.hasNewChanges;
  const clearHasNewChanges = parentCtx.clearHasNewChanges || function () {};

  const [selectionBar, setSelectionBar] = useState({ count: 0, onDelete: null, onMigrate: null });
  const reportSelection = useCallback(function (info) {
    setSelectionBar({
      count: info && typeof info.count === "number" ? info.count : 0,
      ids: info && info.ids ? info.ids : null,
      onDelete: info && typeof info.onDelete === "function" ? info.onDelete : null,
      onMigrate: info && typeof info.onMigrate === "function" ? info.onMigrate : null,
      onSetPhase: info && typeof info.onSetPhase === "function" ? info.onSetPhase : null,
      onMove: info && typeof info.onMove === "function" ? info.onMove : null,
      onComplete: info && typeof info.onComplete === "function" ? info.onComplete : null,
      stageStatus: info ? info.stageStatus : null,
    });
  }, []);

  const [isMigrateMenuOpen, setIsMigrateMenuOpen] = useState(false);
  const [isColumnMenuOpen, setIsColumnMenuOpen] = useState(false);
  const [columnTargetId, setColumnTargetId] = useState(null);
  const [pending, setPending] = useState(null);
  const bulkBusy = pending != null;
  const pendingKind = pending ? pending.kind : null;
  const columnOptions = normalizeTaskColumns(columnsMeta);
  const { phases, selected: selectedPhaseId } = useProjectPhases();
  const activePhases = phases.filter(function (phase) { return phase.status === "active"; });
  const [isPhaseMenuOpen, setIsPhaseMenuOpen] = useState(false);
  const phaseButtonRef = React.useRef(null);
  useEffect(function () { if (!selectionBar.count) setIsPhaseMenuOpen(false); }, [selectionBar.count]);

  async function runBulkAction(kind, action) {
    if (bulkBusy || !action) return;
    setPending({ kind: kind, ids: new Set(selectionBar.ids || []) });
    setIsColumnMenuOpen(false);
    try { await action(); } finally { setPending(null); }
  }
  const [projectList, setProjectList] = useState([]);
  const [migrateTargetId, setMigrateTargetId] = useState(null);
  const migrateButtonRef = React.useRef(null);
  const columnButtonRef = React.useRef(null);

  function openMigrateMenu() {
    setMigrateTargetId(null);
    setIsColumnMenuOpen(false);
    setIsPhaseMenuOpen(false);
    setIsMigrateMenuOpen(true);
    if (!projectList.length) {
      rest.get("/load_project_list_minified").then(function (r) {
        setProjectList(r.data || []);
      });
    }
  }

  function closeMigrateMenu() {
    setIsMigrateMenuOpen(false);
  }

  function handleMigrateConfirm() {
    if (!migrateTargetId || !selectionBar.onMigrate) return;
    const targetId = migrateTargetId;
    runBulkAction("migrate", function () { return selectionBar.onMigrate(targetId); });
    setIsMigrateMenuOpen(false);
    setMigrateTargetId(null);
  }

  // Как и в native: поиск ищет по всем доскам пользователя, а не только по
  // текущему проекту, поэтому projectId сюда не передаётся.
  const showSearchModal = useCallback(function () {
    closeMobileMenu();
    openSearch({ tab: "tasks", tabs: PROJECT_SEARCH_TABS });
  }, [closeMobileMenu, openSearch]);

  // Ссылка с главной (?filter=due_soon) открывает доску сразу с фильтром Due soon.
  const routerLocation = useLocation();
  const routerNavigate = useNavigate();
  // Фильтр проекта хранится на сервере (UserProjectLink.task_filter): одинаков на всех устройствах и во всех видах.
  // Ссылка с главной (?filter=due_soon) временно перекрывает его, пока пользователь сам не изменит фильтр.
  const [filterOverride, setFilterOverride] = useState(function () {
    return new URLSearchParams(routerLocation.search).get("filter") === "due_soon"
      ? { projectId: projectId, value: "user_ids=&task_roles=&labels=&priorities=&overdue=false&due_soon=true" }
      : null;
  });
  const filterStr = filterOverride && filterOverride.projectId === projectId ? filterOverride.value : (taskFilter || "");
  function setFilterStr(qs) {
    setFilterOverride(null);
    setTaskFilter(qs || "");
  }
  useEffect(function () {
    if (new URLSearchParams(routerLocation.search).get("filter") === "due_soon") {
      routerNavigate(routerLocation.pathname, { replace: true });
    }
  }, []);
  const [renderFiltersModal, setRenderFiltersModal] = useState(false);
  function showFiltersModal() { setRenderFiltersModal(true); }
  function closeFiltersModal() { setRenderFiltersModal(false); }
  function applyFilterFromPanel(qs) { setFilterStr(qs || ""); setRenderFiltersModal(false); }
  function clearFilters() { setFilterStr(""); }

  const [renderChangesModal, setRenderChangesModal] = useState(false);
  function showChangesModal() { setRenderChangesModal(true); clearHasNewChanges(); }
  function closeChangesModal() { setRenderChangesModal(false); }

  var filtersActive = filterStr.length > 0;

  var btnBase = "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium cursor-pointer transition-colors duration-150 ";
  var btnActive = "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300";
  var btnIdle = "text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-slate-400 dark:hover:text-slate-300 dark:hover:bg-gray-800";

  useEffect(function () {
    var onFilter = function () { if (filtersActive) clearFilters(); else showFiltersModal(); };

    // Desktop: иконки без текста
    var desktop = (
      <>
        <SearchTrigger onClick={showSearchModal} />



        <button type="button" onClick={onFilter}
          className={btnBase + (filtersActive ? btnActive : btnIdle)}>
          <FunnelIcon className="h-5 w-5" aria-hidden="true" />
        </button>

        <button type="button" onClick={showChangesModal} className={btnBase + btnIdle}>
          <BellIcon className="h-5 w-5" aria-hidden="true" />
          {hasNewChanges ? <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-rose-500" /> : null}
        </button>
      </>
    );

    var mobile = (
      <MobileProjectActions onSearch={showSearchModal} onFilter={onFilter} filtersActive={filtersActive}
        onChanges={showChangesModal} hasNewChanges={hasNewChanges} />
    );

    setActions(desktop, null, mobile);

    return function () { setActions(null); };
  }, [projectId, filtersActive, hasNewChanges, closeMobileMenu, showSearchModal]);

  const viewContextValue = {
    filterStr: filterStr || "",
    reportSelection: reportSelection,
    showFiltersModal: showFiltersModal,
    clearFilters: clearFilters,
    applyFilterStr: function (qs) { setFilterStr(qs || ""); },
    showChangesModal: showChangesModal,
    hasNewChanges: hasNewChanges,
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 min-h-0 pb-20 lg:pb-0">
        <TaskManagerViewContextProvider value={viewContextValue}>
          <BulkPendingContext.Provider value={pending}>
            {props && props.children ? (
              props.children
            ) : (
              <Outlet context={viewContextValue} />
            )}
          </BulkPendingContext.Provider>
        </TaskManagerViewContextProvider>
      </div>

      {selectionBar.count > 0 && (selectionBar.onDelete || selectionBar.onMigrate) ? (
        <FloatingIsland
          isStatic
          className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] md:bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-40"
          menuAnchorRef={isPhaseMenuOpen ? phaseButtonRef : isColumnMenuOpen ? columnButtonRef : migrateButtonRef}
          isMenuOpen={isMigrateMenuOpen || isColumnMenuOpen || isPhaseMenuOpen}
          onCloseMenu={function () { closeMigrateMenu(); setIsColumnMenuOpen(false); setIsPhaseMenuOpen(false); }}
          menuContent={
            isPhaseMenuOpen ? (
              <div className="flex max-h-56 flex-col gap-1 overflow-y-auto">
                {activePhases.concat([null]).map(function (phase) {
                  return (
                    <button key={phase ? phase.id : "none"} type="button" className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                      onClick={function () { setIsPhaseMenuOpen(false); runBulkAction("phase", function () { return selectionBar.onSetPhase(phase ? phase.id : null); }); }}>
                      {phase ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(phase) }} /> : null}
                      <span className="truncate">{phase ? phase.name : t("phases.none", "No phase")}</span>
                    </button>
                  );
                })}
              </div>
            ) : isColumnMenuOpen ? (
              <div className="flex flex-col gap-2">
                <p className="px-1 text-xs font-semibold text-gray-500 dark:text-gray-400">{t("project.shell.moveToColumn", "Change status")}</p>
                <div className="max-h-56 overflow-y-auto flex flex-col gap-1">
                  {columnOptions.map(function (column) {
                    return <button key={column.id} type="button" onClick={function () { setColumnTargetId(column.id); }} className={"rounded-xl px-3 py-2 text-sm text-left cursor-pointer " + (column.id === columnTargetId ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-medium" : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200")}>{column.name}</button>;
                  })}
                </div>
                <FloatingButton disabled={!columnTargetId || bulkBusy} onClick={function () { runBulkAction("move", function () { return selectionBar.onMove(columnTargetId); }); }}>{t("project.shell.moveToColumn", "Change status")}</FloatingButton>
              </div>
            ) : <div className="flex flex-col gap-2">
              <p className="px-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                {t("project.shell.migrateTitle", "Move to project")}
              </p>
              <div className="max-h-56 overflow-y-auto flex flex-col gap-1">
                {projectList.map(function (item) {
                  var selected = item.id === migrateTargetId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={function () { setMigrateTargetId(item.id); }}
                      className={
                        "flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-left transition-colors cursor-pointer " +
                        (selected
                          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 font-medium"
                          : "hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-200")
                      }
                    >
                      {item.pic ? (
                        <span
                          className="h-6 w-6 flex-shrink-0 rounded bg-cover bg-center"
                          style={{ backgroundImage: "url(" + item.pic + ")" }}
                        />
                      ) : null}
                      <span className="truncate">{item.name}</span>
                    </button>
                  );
                })}
              </div>
              <FloatingButton
                disabled={!migrateTargetId || bulkBusy}
                onClick={handleMigrateConfirm}
              >
                {t("project.shell.migrateConfirm", "Move")}
                {selectionBar.count > 1 ? " (" + selectionBar.count + ")" : ""}
              </FloatingButton>
            </div>
          }
        >
          <div className="flex max-w-[calc(100vw-3rem)] items-center gap-2 overflow-x-auto">
            {selectionBar.onMove ? (
              <FloatingButton buttonRef={columnButtonRef} className={"shrink-0" + (pendingKind === "move" ? " !opacity-100" : "")} disabled={bulkBusy} isPressed={isColumnMenuOpen} onClick={function () { setIsMigrateMenuOpen(false); setIsPhaseMenuOpen(false); setColumnTargetId(null); setIsColumnMenuOpen(!isColumnMenuOpen); }}>
                <ArrowsRightLeftIcon className="h-4 w-4" aria-hidden="true" />
                {pendingKind === "move" ? <PendingLabel kind="move" /> : t("project.shell.moveToColumn", "Change status")}
              </FloatingButton>
            ) : null}
            {selectionBar.onSetPhase && phases.length ? (
              <FloatingButton buttonRef={phaseButtonRef} className={"shrink-0" + (pendingKind === "phase" ? " !opacity-100" : "")} disabled={bulkBusy} isPressed={isPhaseMenuOpen} onClick={function () { setIsMigrateMenuOpen(false); setIsColumnMenuOpen(false); setIsPhaseMenuOpen(!isPhaseMenuOpen); }}>
                {pendingKind === "phase" ? <PendingLabel kind="phase" /> : t("phases.assign", "Set phase")}
              </FloatingButton>
            ) : null}
            {selectionBar.onComplete ? (
              <FloatingButton className={"shrink-0" + (pendingKind === "complete" ? " !opacity-100" : "")} disabled={bulkBusy || selectionBar.stageStatus == null} onClick={function () { runBulkAction("complete", function () { return selectionBar.onComplete(!selectionBar.stageStatus); }); }}>
                <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                {pendingKind === "complete" ? <PendingLabel kind="complete" /> : selectionBar.stageStatus === true ? t("project.task.header.reopenStage", "Reopen current status") : t("project.task.header.completeStage", "Mark current status as done")}
              </FloatingButton>
            ) : null}
            {selectionBar.onMigrate ? (
              <FloatingButton buttonRef={migrateButtonRef} className={"shrink-0" + (pendingKind === "migrate" ? " !opacity-100" : "")} disabled={bulkBusy} isPressed={isMigrateMenuOpen} onClick={isMigrateMenuOpen ? closeMigrateMenu : openMigrateMenu}>
                <ArrowRightCircleIcon className="h-4 w-4" aria-hidden="true" />
                {pendingKind === "migrate" ? <PendingLabel kind="migrate" /> : t("project.shell.migrateSelected", "Move selected to")}
              </FloatingButton>
            ) : null}
            {selectionBar.onDelete ? (
              <FloatingButton className={"shrink-0" + (pendingKind === "delete" ? " !opacity-100" : "")} disabled={bulkBusy} variant="danger" onClick={function () { runBulkAction("delete", selectionBar.onDelete); }}>
                <TrashIcon className="h-4 w-4" aria-hidden="true" />
                {pendingKind === "delete" ? <PendingLabel kind="delete" /> : t("project.shell.deleteSelected", "Delete")}
                {selectionBar.count > 1 ? " (" + selectionBar.count + ")" : ""}
              </FloatingButton>
            ) : null}
          </div>
        </FloatingIsland>
      ) : null}

      {renderFiltersModal ? (
        <FilterSideModal phaseOptions={selectedPhaseId == null ? phases : []} projectId={projectId} filterStr={filterStr} statusOptions={(columnsMeta || []).map(function (c) { return { id: Number(c.id), name: c.name, color: c.color, closed: isClosedColumnType(c.type) }; })} statusDefaultHidesClosed={currentView === "table" || currentView === "timeline" || currentView === "gantt"} onApply={applyFilterFromPanel} onClose={closeFiltersModal} />
      ) : null}

      {renderChangesModal ? (
        <ChangesSlideModal projectId={projectId} onClose={closeChangesModal} />
      ) : null}
    </div>
  );
}

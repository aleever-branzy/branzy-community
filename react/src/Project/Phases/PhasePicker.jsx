import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, PlusIcon } from "@heroicons/react/24/outline";
import { Popover } from "../../Components/AnchoredPopover";
import { useProjectPhases } from "./ProjectPhaseContext";
import PhaseForm from "./PhaseForm";
import { phaseColor, phaseDatesText } from "./phaseUtils";

const ROW = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800";

/** «/ Все этапы ▾» рядом с названием проекта: выбор того, на что смотрим. */
export default function PhasePicker({ className = "" }) {
  const { t, i18n } = useTranslation();
  const { projectId, supported, phases, selected, selectedPhase, canManage, setSelected, upsert, reload } = useProjectPhases();
  const [open, setOpen] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [creating, setCreating] = useState(false);
  const ref = useRef(null);
  const close = useCallback(function () { setOpen(false); setCreating(false); }, []);

  // Проект без этапов выглядит как раньше; кнопка нужна только тому, кто может создать первый.
  if (!supported || (!phases.length && !canManage)) return null;

  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const active = phases.filter(phase => phase.status === "active");
  const closed = phases.filter(phase => phase.status !== "active");
  const label = selectedPhase ? selectedPhase.name : selected === "none" ? t("phases.none", "No phase") : t("phases.allShort", "All");

  function pick(value) { setSelected(value); close(); }

  function row(key, value, content) {
    return (
      <button key={key} type="button" className={ROW} onClick={() => pick(value)}>
        {content}
        {selected === value ? <CheckIcon className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" /> : null}
      </button>
    );
  }

  function phaseRow(phase) {
    const dates = phaseDatesText(phase, locale);
    return row(phase.id, phase.id, (
      <>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(phase) }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{phase.name}</span>
          <span className="block truncate text-xs text-gray-500 dark:text-slate-400">
            {phase.doneTasks}/{phase.totalTasks}{dates ? " · " + dates : ""}{phase.status === "archived" ? " · " + t("phases.archived", "Archived") : ""}
          </span>
        </span>
      </>
    ));
  }

  return (
    <div className={"min-w-0 shrink-0 items-center " + (className || "flex")}>
      <span aria-hidden="true" className="mx-1 hidden text-gray-300 sm:inline dark:text-slate-600">/</span>
      <button
        ref={ref}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => { if (open) { close(); return; } setOpen(true); }}
        className="inline-flex min-w-0 max-w-[16rem] cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-white/10"
      >
        {selectedPhase ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(selectedPhase) }} /> : null}
        <span className="truncate">{label}</span>
        <ChevronDownIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      {open ? (
        <Popover anchorRef={ref} onClose={close} width={280} maxHeight="min(70vh, 28rem)" keepOnResize>
          {creating ? (
            <PhaseForm projectId={projectId} onClose={close} onChanged={upsert} onDeleted={reload}
              onCreated={phase => { upsert(phase); setSelected(phase.id); }} />
          ) : (
          <>
          {row("all", null, <span className="flex-1">{t("phases.all", "All phases")}</span>)}
          {active.map(phaseRow)}
          {phases.length ? row("none", "none", <span className="flex-1">{t("phases.none", "No phase")}</span>) : null}
          {closed.length ? (
            <>
              <button type="button" aria-expanded={showClosed} className={ROW + " text-gray-500 dark:text-slate-400"} onClick={() => setShowClosed(value => !value)}>
                <ChevronRightIcon className={"h-4 w-4 shrink-0 transition-transform " + (showClosed ? "rotate-90" : "")} aria-hidden="true" />
                {t("phases.completed", "Completed")} ({closed.length})
              </button>
              {showClosed ? closed.map(phaseRow) : null}
            </>
          ) : null}
          {canManage ? (
            <button type="button" className={ROW + " text-indigo-600 dark:text-indigo-400"} onClick={() => setCreating(true)}>
              <PlusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{t("phases.create", "New phase")}
            </button>
          ) : null}
          </>
          )}
        </Popover>
      ) : null}
    </div>
  );
}

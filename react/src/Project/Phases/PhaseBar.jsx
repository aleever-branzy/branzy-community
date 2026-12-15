import React, { useCallback, useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "../../Components/Button";
import rest from "../../http/axios";
import useSocket from "../../socket/useSocket";
import BasicContext from "../../Context/BasicContext";
import { extractErrorText, extractResponseText, isPaywallError } from "../../utils/errorText";
import { publishProjectTaskEvent } from "../taskEvents";
import { useProjectPhases } from "./ProjectPhaseContext";
import PhaseForm from "./PhaseForm";
import { Popover } from "../../Components/AnchoredPopover";
import { phaseColor, phaseDatesText } from "./phaseUtils";

/** Строка под шапкой: сроки, прогресс и действия выбранного этапа. На телефоне этапы не показываются. */
export default function PhaseBar() {
  const { t, i18n } = useTranslation();
  const { socket } = useSocket();
  const { showSnackbar } = useContext(BasicContext);
  const { projectId, supported, selectedPhase: phase, canManage, setSelected, upsert, reload } = useProjectPhases();
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const editRef = useRef(null);
  const closeEditor = useCallback(function () { setEditingId(null); }, []);

  if (!supported || !phase) return null;

  async function setStatus(status) {
    if (busy) return;
    setBusy(true);
    const fallback = t("phases.saveError", "Could not save the phase");
    try {
      const response = await rest.post("/phases/update", { projectId: Number(projectId), phaseId: phase.id, status: status, clientSocketId: socket && socket.id ? socket.id : null });
      if (!response.data || response.data.status !== "ok") showSnackbar(extractResponseText(response.data, fallback), "error");
      else publishProjectTaskEvent("phases_changed", { projectId: Number(projectId) }, { origin: "local" });
      await reload();
    } catch (error) {
      if (!isPaywallError(error)) showSnackbar(extractErrorText(error, fallback), "error");
    } finally {
      setBusy(false);
    }
  }

  const locale = i18n.resolvedLanguage || i18n.language || "en";
  const dates = phase ? phaseDatesText(phase, locale) : "";
  const percent = phase && phase.totalTasks ? Math.round((phase.doneTasks / phase.totalTasks) * 100) : 0;

  return (
    <div className="hidden shrink-0 items-center gap-3 overflow-x-auto border-b border-gray-200 px-4 py-1.5 text-sm text-gray-600 sm:px-6 md:flex dark:border-gray-800 dark:text-slate-300">
          {dates ? <span className="shrink-0 whitespace-nowrap">{dates}</span> : null}
          <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <span role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("phases.progress", "Progress")} className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <span className="block h-full rounded-full" style={{ width: percent + "%", backgroundColor: phaseColor(phase) }} />
            </span>
            {phase.doneTasks}/{phase.totalTasks}
          </span>
          {phase.status !== "active" ? (
            <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs dark:bg-white/10">
              {phase.status === "done" ? t("phases.done", "Completed phase") : t("phases.archived", "Archived")}
            </span>
          ) : null}
          <span className="min-w-0 flex-1 truncate text-gray-500 dark:text-slate-400" title={phase.description || ""}>{phase.description || ""}</span>
          {canManage ? (
            <span className="flex shrink-0 items-center gap-1">
              <span ref={editRef}>
                <Button variant="ghost" size="xs" aria-haspopup="dialog" aria-expanded={editingId === phase.id} onClick={() => setEditingId(editingId === phase.id ? null : phase.id)}>{t("phases.edit", "Edit")}</Button>
              </span>
              {editingId === phase.id ? (
                <Popover anchorRef={editRef} onClose={closeEditor} width={280} maxHeight="min(70vh, 30rem)" keepOnResize>
                  <PhaseForm key={phase.id} projectId={projectId} phase={phase} onClose={closeEditor} onChanged={upsert}
                    onCreated={upsert} onDeleted={() => { setSelected(null); reload(); }} />
                </Popover>
              ) : null}
              <Button variant="ghost" size="xs" disabled={busy} onClick={() => setStatus(phase.status === "active" ? "done" : "active")}>
                {phase.status === "active" ? t("phases.complete", "Complete phase") : t("phases.reopen", "Reopen phase")}
              </Button>
              {phase.status !== "archived" ? <Button variant="ghost" size="xs" disabled={busy} onClick={() => setStatus("archived")}>{t("phases.archive", "Archive")}</Button> : null}
            </span>
          ) : null}
    </div>
  );
}

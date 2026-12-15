import rest from "../../http/axios";
import { publishProjectTaskEvent } from "../taskEvents";

export const PHASE_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#84cc16", "#f59e0b", "#f97316", "#ef4444", "#ec4899"];
export function phaseColor(phase) { return (phase && phase.color) || PHASE_COLORS[0]; }

// selected: null — все этапы, "none" — задачи без этапа, число — конкретный этап.
export function matchesPhase(selected, phase) {
  if (selected == null) return true;
  if (selected === "none") return !phase;
  return Boolean(phase) && Number(phase.id) === selected;
}

// Свои даты этапа, а если их нет — разброс дат его задач.
export function phaseRange(phase) {
  return { from: phase.dateFrom || phase.tasksDateFrom || null, to: phase.dateTo || phase.tasksDateTo || null };
}

export function phaseDatesText(phase, locale) {
  const format = value => new Date(value + "T00:00:00").toLocaleDateString(locale, { day: "numeric", month: "short" });
  const { from, to } = phaseRange(phase);
  if (!from && !to) return "";
  if (from && to) return format(from) + " – " + format(to);
  return from ? format(from) + " – …" : "… – " + format(to);
}

export async function assignPhase(projectId, taskIds, phaseId, socketId) {
  const response = await rest.post("/set_task_phase", {
    projectId: Number(projectId), taskIds: taskIds.map(Number), phaseId: phaseId, clientSocketId: socketId || null,
  });
  if (!response.data || response.data.status !== "ok") throw new Error((response.data && response.data.message) || "set_task_phase failed");
  publishProjectTaskEvent("update_task_phase", {
    projectId: Number(projectId), taskIds: response.data.taskIds || taskIds.map(Number), phase: response.data.phase || null,
  }, { origin: "local" });
  return response.data;
}

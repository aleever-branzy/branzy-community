import React, { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdAdd, MdCheck } from "react-icons/md";
import rest from "../../http/axios";
import useSocket from "../../socket/useSocket";
import BasicContext from "../../Context/BasicContext";
import { extractErrorText, extractResponseText, isPaywallError } from "../../utils/errorText";
import { publishProjectTaskEvent } from "../taskEvents";
import { PHASE_COLORS } from "./phaseUtils";

const INPUT = "w-full rounded-lg border border-gray-300 bg-transparent px-2 py-1.5 text-base text-gray-900 outline-none focus:border-indigo-500 sm:text-sm dark:border-gray-600 dark:text-slate-200";
const ACTION = "flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-slate-800";

// Значения, которые стоит отправлять: пустое имя и недописанные/перепутанные даты пропускаются.
function changedFields(saved, draft) {
  const changes = {};
  const name = draft.name.trim();
  if (name && name !== saved.name) changes.name = name;
  if (draft.description.trim() !== (saved.description || "")) changes.description = draft.description.trim();
  if (draft.color !== saved.color) changes.color = draft.color;
  const complete = value => !value || value >= "1900-01-01";
  const ordered = !draft.dateFrom || !draft.dateTo || draft.dateFrom <= draft.dateTo;
  if (ordered && complete(draft.dateFrom) && complete(draft.dateTo)) {
    if ((draft.dateFrom || null) !== (saved.dateFrom || null)) changes.dateFrom = draft.dateFrom || null;
    if ((draft.dateTo || null) !== (saved.dateTo || null)) changes.dateTo = draft.dateTo || null;
  }
  return changes;
}

function toDraft(phase) {
  return {
    name: phase.name, description: phase.description || "", color: phase.color || PHASE_COLORS[0],
    dateFrom: phase.dateFrom || "", dateTo: phase.dateTo || "",
  };
}

/**
 * Содержимое всплывашки этапа, по образцу тегов задачи.
 * Без phase — сначала только имя; после создания тут же необязательные даты и цвет.
 * С phase — настройки существующего этапа. Изменения сохраняются при «Готово» и закрытии.
 */
export default function PhaseForm({ projectId, phase, onChanged, onCreated, onDeleted, onClose }) {
  const { t } = useTranslation();
  const { socket } = useSocket();
  const { showSnackbar } = useContext(BasicContext);
  const [query, setQuery] = useState("");
  const [created, setCreated] = useState(null);
  const [draft, setDraft] = useState(() => (phase ? toDraft(phase) : null));
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const savedRef = useRef(phase || null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  async function send(path, body) {
    const fallback = t("phases.saveError", "Could not save the phase");
    try {
      const response = await rest.post(path, Object.assign({ projectId: Number(projectId), clientSocketId: socket && socket.id ? socket.id : null }, body));
      if (!response.data || response.data.status !== "ok") {
        showSnackbar(extractResponseText(response.data, fallback), "error");
        return null;
      }
      return response.data;
    } catch (error) {
      if (!isPaywallError(error)) showSnackbar(extractErrorText(error, fallback), "error");
      return null;
    }
  }

  const announce = () => publishProjectTaskEvent("phases_changed", { projectId: Number(projectId) }, { origin: "local" });

  function flush(next) {
    const saved = savedRef.current;
    if (!saved || !next) return;
    const changes = changedFields(saved, next);
    if (!Object.keys(changes).length) return;
    const updated = Object.assign({}, saved, changes);
    savedRef.current = updated;
    onChanged(updated);
    send("/phases/update", Object.assign({ phaseId: saved.id }, changes)).then(data => {
      if (data) onChanged(data.phase); else savedRef.current = saved;
      announce();
    });
  }

  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(draftRef.current), []);

  async function create() {
    const name = query.trim();
    if (!name || busy) return;
    setBusy(true);
    const data = await send("/phases/create", { name: name, color: PHASE_COLORS[0] });
    setBusy(false);
    if (!data) return;
    savedRef.current = data.phase;
    setCreated(data.phase);
    setDraft(toDraft(data.phase));
    onCreated(data.phase);
    announce();
  }

  async function remove() {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    const saved = savedRef.current;
    setBusy(true);
    const data = await send("/phases/delete", { phaseId: saved.id });
    setBusy(false);
    if (!data) return;
    savedRef.current = null;
    onDeleted(saved.id);
    announce();
    onClose();
  }

  const set = (key, value) => setDraft(prev => Object.assign({}, prev, { [key]: value }));

  if (!draft) {
    return (
      <div className="px-0.5 py-0.5">
        <input autoFocus value={query} maxLength={200} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); create(); } }}
          placeholder={t("phases.namePlaceholder", "Phase name")} aria-label={t("phases.namePlaceholder", "Phase name")} className={INPUT} />
        {query.trim() ? (
          <button type="button" disabled={busy} onClick={create} className={ACTION + " mt-1 text-indigo-600 dark:text-indigo-300"}>
            <MdAdd className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("phases.createFor", "Create phase “{{name}}”", { name: query.trim() })}</span>
          </button>
        ) : null}
      </div>
    );
  }

  const badDates = Boolean(draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo);

  return (
    <div className="space-y-2 px-1 py-0.5">
      {created ? (
        <p className="truncate px-1 text-sm font-semibold">{created.name}</p>
      ) : (
        <>
          <input autoFocus value={draft.name} maxLength={200} onChange={e => set("name", e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); onClose(); } }}
            aria-label={t("phases.name", "Name")} className={INPUT} />
          <textarea value={draft.description} onChange={e => set("description", e.target.value)}
            placeholder={t("phases.description", "Description")} aria-label={t("phases.description", "Description")} className={INPUT + " min-h-[56px]"} />
        </>
      )}
      {[["dateFrom", t("phases.start", "Start")], ["dateTo", t("phases.end", "End")]].map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <span className="w-24 shrink-0 truncate px-1">{label}</span>
          <input type="date" value={draft[key]} onChange={e => set(key, e.target.value)} className={INPUT} />
        </label>
      ))}
      {badDates ? <p role="alert" className="px-1 text-xs text-red-600">{t("phases.badDates", "Start must not be after end")}</p> : null}
      <div className="grid grid-cols-8 gap-1.5 px-1" role="group" aria-label={t("phases.color", "Color")}>
        {PHASE_COLORS.map(color => {
          const active = draft.color.toLowerCase() === color;
          return (
            <button key={color} type="button" aria-label={color} aria-pressed={active}
              onClick={() => { const next = Object.assign({}, draft, { color: color }); setDraft(next); flush(next); }}
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-white" style={{ backgroundColor: color }}>
              {active ? <MdCheck className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={onClose} className={ACTION + " text-indigo-600 dark:text-indigo-300"}>{t("phases.ready", "Done")}</button>
      {!created ? (
        <button type="button" disabled={busy} onClick={remove} className={ACTION + " text-red-600 dark:text-red-400"}>
          {confirmDelete ? t("phases.deleteConfirm", "Delete? Tasks will stay") : t("phases.delete", "Delete phase")}
        </button>
      ) : null}
    </div>
  );
}

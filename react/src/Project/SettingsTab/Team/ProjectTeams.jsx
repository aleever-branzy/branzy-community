import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdChevronRight } from "react-icons/md";
import Checkbox from "../../../Components/Checkbox";
import Button from "../../../Components/Button";
import ModalView from "../../../Components/ModalView";
import { getInitials } from "../../../Components/Avatar";
import rest from "../../../http/axios";
import { PERMISSION_KEYS, permissionText } from "./permissions";
import { TeamPageLink } from "../../../People/TeamSelect";

export default function ProjectTeams({ projectId, reloadKey, showSnackbar, onPermissionsChanged }) {
  const { t } = useTranslation();
  const [teams, setTeams] = useState([]);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => rest.get("/projects/" + projectId + "/teams").then((response) => setTeams(response.data.teams)).catch((error) => console.error("Error loading project teams:", error)), [projectId]);
  useEffect(() => { load(); }, [load, reloadKey]);
  function failed(error) { console.error(error); showSnackbar(t("project.settings.team.linked.error", "Could not update the team"), "error"); }
  function openTeam(item) { setSelected(item); setDraft({ ...item.permissions }); }
  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await rest.patch("/projects/" + projectId + "/teams/" + selected.id, { permissions: draft });
      showSnackbar(t("project.settings.team.linked.updated", "Team permissions updated"), "success");
      setSelected(null);
      onPermissionsChanged();
      await load();
    } catch (error) { failed(error); } finally { setBusy(false); }
  }
  async function disconnect() {
    if (busy) return;
    setBusy(true);
    try {
      await rest.delete("/projects/" + projectId + "/teams/" + selected.id);
      showSnackbar(t("project.settings.team.linked.disconnected", "Team disconnected, its people stayed in the project"), "success");
      setSelected(null);
      await load();
    } catch (error) { failed(error); } finally { setBusy(false); }
  }
  const icon = (item) => <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-sm font-semibold text-orange-800 dark:bg-orange-900/40 dark:text-orange-300">{getInitials(item.name)}</span>;
  const count = (item) => t("people.teams.memberCount", "Members: {{count}}", { count: item.memberCount });
  if (!teams.length) return null;
  return <>
    <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-gray-300">{t("project.settings.team.sections.teams", "Teams")}</h2>
    <div className="mb-6 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      {teams.map((item) => <button type="button" key={item.id} onClick={() => openTeam(item)} className="flex w-full cursor-pointer items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 text-left last:border-b-0 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-gray-900 dark:hover:bg-slate-800">
        {icon(item)}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{item.name}</span><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{count(item)}</span></span><MdChevronRight size={22} className="shrink-0 text-slate-500" />
      </button>)}
    </div>
    {selected && <ModalView title={t("project.settings.team.modal.permissionsLabel", "User permissions")} smWidth="650px" onClose={() => setSelected(null)} footer={<Button rounded="xl" disabled={busy} onClick={save}>{t("common.save", "Save")}</Button>}>
      <div className="mb-5 flex items-center gap-3">{icon(selected)}<div className="min-w-0"><div className="font-semibold text-gray-900 dark:text-gray-100">{selected.name}</div><div className="text-sm text-slate-500 dark:text-slate-400">{count(selected)}</div><TeamPageLink teamId={selected.id} className="text-xs text-indigo-600 hover:underline dark:text-indigo-400" fallback={null}>{t("project.settings.team.linked.openTeam", "Open team")}</TeamPageLink></div></div>
      <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{t("project.settings.team.linked.permissionsHint", "Changes apply to all team members in this project and replace their personal permissions.")}</p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">{PERMISSION_KEYS.map((key) => <Checkbox key={key} checked={!!draft[key]} onChange={() => setDraft((prev) => ({ ...prev, [key]: !prev[key] }))} label={permissionText(t, key)} description={permissionText(t, key, true)} inputClassName="mt-0.5 h-4 w-4" labelClassName="text-sm font-medium text-slate-800 dark:text-slate-300" descriptionClassName="text-xs text-slate-500 dark:text-slate-400" />)}</fieldset>
      <div className="mt-6"><Button rounded="xl" variant="danger" disabled={busy} onClick={disconnect}>{t("project.settings.team.linked.disconnect", "Disconnect team")}</Button></div>
    </ModalView>}
  </>;
}

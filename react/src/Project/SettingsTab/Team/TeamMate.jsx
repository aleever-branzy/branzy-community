import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { MdDeleteOutline as DeleteOutlineIcon } from "react-icons/md";
import Checkbox from "../../../Components/Checkbox";
import ModalView from "../../../Components/ModalView";
import Button from "../../../Components/Button";
import { PERMISSION_KEYS, permissionText } from "./permissions";

export default function TeamMate({ user, removeUserEvent, updateUserPermissionEvent }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const role = user.pProjectSettingsEntrance
    ? t("project.settings.team.teamMate.role.admin", "Administrator")
    : t("project.settings.team.teamMate.role.viewer", "Viewer");

  function openDetails() {
    setDraft(Object.fromEntries(PERMISSION_KEYS.map((key) => [key, !!user[key]])));
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    try {
      await updateUserPermissionEvent(user, draft);
      setOpen(false);
    } catch (error) {
      // The parent reloads persisted values and reports the failure.
    } finally {
      setBusy(false);
    }
  }

  const avatar = <div className="h-14 w-14 shrink-0 rounded-full bg-slate-200 bg-cover bg-center dark:bg-gray-700" style={{ backgroundImage: user.userPic ? `url(${user.userPic})` : undefined }} />;
  return (
    <>
      <button type="button" onClick={openDetails} className="flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition-colors hover:border-indigo-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-gray-900 dark:hover:bg-slate-800">
        {avatar}
        <span className="mt-1 w-full truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{user.userName}</span>
        <span className="w-full truncate text-xs text-slate-600 dark:text-slate-300" title={user.email}>{user.email}</span>
        <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">{role}</span>
      </button>
      {open && <ModalView title={t("project.settings.team.modal.permissionsLabel", "User permissions")} smWidth="650px" onClose={() => setOpen(false)} footer={<Button rounded="xl" disabled={busy} onClick={save}>{t("common.save", "Save")}</Button>}>
        <div className="mb-5 flex items-center gap-3">
          {avatar}
          <div className="min-w-0"><div className="font-semibold text-gray-900 dark:text-gray-100">{user.userName}</div><div className="break-all text-sm text-slate-500 dark:text-slate-400">{user.email}</div><div className="text-xs text-slate-500 dark:text-slate-400">{role}</div><div className="text-xs text-slate-500 dark:text-slate-400">{t("project.settings.team.teamMate.lastActivity", "Last activity:")} {user.lastVisit}</div></div>
        </div>
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          {PERMISSION_KEYS.map((key) => <Checkbox key={key} checked={!!draft[key]} onChange={() => setDraft((prev) => ({ ...prev, [key]: !prev[key] }))} label={permissionText(t, key)} description={permissionText(t, key, true)} inputClassName="mt-0.5 h-4 w-4" labelClassName="text-sm font-medium text-slate-800 dark:text-slate-300" descriptionClassName="text-xs text-slate-500 dark:text-slate-400" />)}
        </fieldset>
        <button type="button" disabled={busy} onClick={() => { removeUserEvent(user); setOpen(false); }} className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50 dark:text-red-300"><DeleteOutlineIcon size={18} />{t("project.settings.team.teamMate.actions.remove", "Remove from project")}</button>
      </ModalView>}
    </>
  );
}

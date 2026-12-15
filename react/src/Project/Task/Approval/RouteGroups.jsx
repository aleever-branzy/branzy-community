import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdArrowBack, MdCheck, MdEdit } from "react-icons/md";
import { UserGroupIcon } from "@heroicons/react/24/outline";

import rest from "../../../http/axios";
import Button from "../../../Components/Button";
import Checkbox from "../../../Components/Checkbox";
import { Popover } from "../../../Components/AnchoredPopover";
import { pillPalette } from "../Label/pillPalette";
import { INPUT } from "./ApproverPicker";
import { approvalErrorText, routePayload, treeIds } from "./approvalData";

const COLORS = ["dark-grey", "red", "blue", "green", "orange", "violet", "grey"];

function GroupIcon({ color }) {
  return (
    <span className={"inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md " + pillPalette(color)}>
      <UserGroupIcon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

/** Название, цвет, доступ и удаление. Сам маршрут меняют, применив группу и сохранив заново. */
function GroupSettings({ group, hasCompany, onSave, onDelete, onBack }) {
  const { t } = useTranslation();
  const [name, setName] = useState(group.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function commitName() {
    const next = name.trim();
    if (next && next !== group.name) onSave({ name: next });
    else setName(group.name);
  }

  return (
    <div className="space-y-2 p-1">
      <div className="flex items-center gap-1">
        <button type="button" onClick={function () { commitName(); onBack(); }}
          title={t("approvals.picker.done", "Done")} aria-label={t("approvals.picker.done", "Done")}
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-gray-100 dark:hover:bg-slate-800">
          <MdArrowBack className="h-4 w-4" />
        </button>
        <input value={name} onChange={function (event) { setName(event.target.value); }} onBlur={commitName}
          onKeyDown={function (event) { if (event.key === "Enter") { event.preventDefault(); commitName(); } }}
          maxLength={100} aria-label={t("approvals.picker.groupName", "Group name")} className={INPUT} />
      </div>
      <div className="flex gap-1.5 px-1">
        {COLORS.map(function (color) {
          return (
            <button key={color} type="button" onClick={function () { onSave({ color }); }} title={color} aria-label={color}
              className={"inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md " + pillPalette(color)}>
              {group.color === color ? <MdCheck className="h-4 w-4" /> : null}
            </button>
          );
        })}
      </div>
      {hasCompany ? (
        <Checkbox className="px-1" checked={group.companyWide}
          label={t("approvals.picker.companyWide", "Available to the whole company")}
          onChange={function () { onSave({ companyWide: !group.companyWide }); }} />
      ) : null}
      <button type="button" onClick={function () { if (confirmDelete) onDelete(); else setConfirmDelete(true); }}
        className="w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/20">
        {confirmDelete ? t("approvals.picker.confirmDelete", "Click again to delete the group") : t("approvals.picker.deleteGroup", "Delete group")}
      </button>
    </div>
  );
}

function GroupList({ groups, hasCompany, send, onApply }) {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState(null);
  const editing = groups.find(function (group) { return group.id === editingId; });

  if (editing) {
    return (
      <GroupSettings key={editing.id} group={editing} hasCompany={hasCompany}
        onSave={function (patch) { send(rest.post(`/approver_groups/${editing.id}`, patch)); }}
        onDelete={function () { send(rest.delete(`/approver_groups/${editing.id}`)).then(function () { setEditingId(null); }); }}
        onBack={function () { setEditingId(null); }} />
    );
  }
  if (!groups.length) return <p className="px-2 py-1 text-gray-500">{t("approvals.groups.empty", "No saved groups yet")}</p>;
  return groups.map(function (group) {
    const people = group.stages.reduce(function (sum, stage) { return sum + treeIds(stage.members).length; }, 0);
    return (
      <div key={group.id} className="flex items-center">
        <button type="button" onClick={function () { onApply(group); }}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-slate-800">
          <GroupIcon color={group.color} />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{group.name}</span>
            <span className="block text-xs text-gray-500">
              {t("approvals.groups.summary", "Stages: {{stages}} · people: {{people}}", { stages: group.stages.length, people })}
            </span>
          </span>
        </button>
        {group.canEdit ? (
          <button type="button" onClick={function () { setEditingId(group.id); }}
            title={t("approvals.picker.editGroup", "Edit group")} aria-label={t("approvals.picker.editGroup", "Edit group")}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800">
            <MdEdit className="h-4 w-4" />
          </button>
        ) : null}
      </div>
    );
  });
}

/** Сохранение текущего маршрута; имя существующей своей группы обновляет её. */
function SaveForm({ groups, stages, projectId, send, onDone }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const trimmed = name.trim();
  const existing = groups.find(function (group) {
    return group.canEdit && group.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase();
  });

  function save(event) {
    event.preventDefault();
    if (!trimmed) return;
    const body = { stages: routePayload(stages), projectId };
    send(existing
      ? rest.post(`/approver_groups/${existing.id}`, body)
      : rest.post("/approver_groups", { ...body, name: trimmed, color: "blue" }))
      .then(function (saved) { if (saved) onDone(); });
  }

  return (
    <form onSubmit={save} className="space-y-2 p-1">
      <input value={name} onChange={function (event) { setName(event.target.value); }} autoFocus maxLength={100}
        placeholder={t("approvals.picker.groupName", "Group name")} className={INPUT} />
      {groups.filter(function (group) { return group.canEdit && !existing; }).map(function (group) {
        return (
          <button key={group.id} type="button" onClick={function () { setName(group.name); }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-gray-100 dark:hover:bg-slate-800">
            <GroupIcon color={group.color} />
            <span className="truncate">{group.name}</span>
          </button>
        );
      })}
      <Button type="submit" size="sm" rounded="xl" disabled={!trimmed} className="w-full">
        {existing ? t("approvals.groups.update", "Update group") : t("approvals.groups.save", "Save as group")}
      </Button>
    </form>
  );
}

/** Группы — сохранённые маршруты: применить готовый или запомнить текущий. */
export default function RouteGroups({ groups, onGroupsChange, stages, ready, projectId, hasCompany, onApply }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");
  const applyRef = useRef(null);
  const saveRef = useRef(null);
  const close = useCallback(function () { setOpen(null); setError(""); }, []);

  function send(request) {
    setError("");
    return request
      .then(function (response) { onGroupsChange(response.data.groups); return true; })
      .catch(function (failure) { setError(approvalErrorText(t, failure)); return false; });
  }

  return (
    <div className="mb-3 flex flex-wrap gap-2">
      <Button ref={applyRef} variant="secondary" size="sm" rounded="xl" onClick={function () { setOpen(open === "apply" ? null : "apply"); }}>
        {t("approvals.groups.apply", "Apply group")}
      </Button>
      <Button ref={saveRef} variant="ghost" size="sm" rounded="xl" disabled={!ready} onClick={function () { setOpen(open === "save" ? null : "save"); }}>
        {t("approvals.groups.save", "Save as group")}
      </Button>
      {open ? (
        <Popover anchorRef={open === "apply" ? applyRef : saveRef} onClose={close} width={300} keepOnResize>
          {error ? <p className="px-2 py-1 text-rose-600 dark:text-rose-300">{error}</p> : null}
          {open === "apply" ? (
            <GroupList groups={groups} hasCompany={hasCompany} send={send}
              onApply={function (group) { onApply(group); close(); }} />
          ) : (
            <SaveForm groups={groups} stages={stages} projectId={projectId} send={send} onDone={close} />
          )}
        </Popover>
      ) : null}
    </div>
  );
}

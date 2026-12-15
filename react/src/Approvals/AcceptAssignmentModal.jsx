import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../http/axios";
import AppContext from "../Context/AppContext";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import useMyProjects from "../Project/useMyProjects";
import { approvalErrorText } from "../Project/Task/Approval/approvalData";

const FIELD = "mt-1 w-full cursor-pointer rounded-xl border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200";

/** Приём поручения: на какую свою доску поставить задачу и кто за неё отвечает. */
export default function AcceptAssignmentModal({ item, onClose, onAccepted }) {
  const { t } = useTranslation();
  const { currentUser } = useContext(AppContext);
  const myId = Number(currentUser?.id);
  const { projects, failed } = useMyProjects(true);
  const targets = (projects || []).filter(function (project) { return project.id !== item.projectId; });
  const [chosen, setChosen] = useState(null);
  const projectId = chosen || targets[0]?.id || null;
  const [members, setMembers] = useState({ projectId: null, items: [] });
  const [responsible, setResponsible] = useState(myId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(function () {
    if (!projectId) return undefined;
    let cancelled = false;
    rest.get(`/load_project_members/${projectId}`)
      .then(function (response) {
        if (cancelled) return;
        setMembers({ projectId, items: Array.isArray(response.data) ? response.data : [] });
        setResponsible(myId);
      })
      .catch(function () { if (!cancelled) setMembers({ projectId, items: [] }); });
    return function () { cancelled = true; };
  }, [projectId, myId]);

  const ready = Boolean(projectId) && members.projectId === projectId && !busy;

  function submit() {
    if (!ready) return;
    setBusy(true);
    setError("");
    rest.post(`/assignments/${item.id}/accept`, { projectId, responsibleId: responsible })
      .then(onAccepted)
      .catch(function (failure) {
        setError(approvalErrorText(t, failure));
        setBusy(false);
      });
  }

  return (
    <ModalView
      title={t("approvals.assignments.acceptTitle", "Take to your board")}
      closeLabel={t("approvals.cancel", "Cancel")}
      onClose={onClose}
      footer={
        <Button rounded="xl" disabled={!ready} onClick={submit}>
          {t("approvals.assignments.accept", "Accept")}
        </Button>
      }
    >
      <p className="mb-3 text-sm text-gray-700 dark:text-slate-300">{item.taskName}</p>
      {projects && !targets.length ? (
        <p className="text-sm text-gray-500 dark:text-slate-400">
          {failed
            ? t("project.task.projectMenu.loadFailed", "Could not load projects")
            : t("approvals.assignments.noProjects", "You have no project to put this task in. Create one first.")}
        </p>
      ) : (
        <>
          <label className="block text-xs font-semibold text-gray-500 dark:text-slate-400">
            {t("approvals.assignments.project", "Project")}
            <select value={projectId || ""} onChange={function (event) { setChosen(Number(event.target.value)); }} className={FIELD}>
              {targets.map(function (project) { return <option key={project.id} value={project.id}>{project.name}</option>; })}
            </select>
          </label>
          <label className="mt-3 block text-xs font-semibold text-gray-500 dark:text-slate-400">
            {t("project.task.subscribers.responsible", "Responsible")}
            <select value={responsible} onChange={function (event) { setResponsible(Number(event.target.value)); }} className={FIELD}>
              {members.items.map(function (user) { return <option key={user.id} value={user.id}>{user.userName}</option>; })}
            </select>
          </label>
        </>
      )}
      {error ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
    </ModalView>
  );
}

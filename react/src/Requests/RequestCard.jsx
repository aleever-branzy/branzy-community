import React, { useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../http/axios";
import Button from "../Components/Button";
import ApprovalPanel from "../Project/Task/Approval/ApprovalPanel";
import { formatDay } from "../Project/Task/Approval/approvalData";
import BackLink from "../People/BackLink";
import RequestFill from "./RequestFill";
import TaskProgress from "./TaskProgress";
import StatusBadge from "./StatusBadge";
import { answeredPath, requestErrorText, useServerData, valuesOf } from "./requestsData";

const CARD = "rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-700/60 dark:bg-slate-900/40";

/** Заявка: ответы, согласование, задача; автору — правка и отправка. */
export default function RequestCard({ requestId, onBack }) {
  const { t, i18n } = useTranslation();
  const { data, error, reload } = useServerData(`/requests/${requestId}`);
  const available = useServerData("/request_forms/available");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const back = <BackLink label={t("requestForms.title", "Requests")} onClick={onBack} />;

  if (!data) {
    return (
      <div>
        {back}
        <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{error ? requestErrorText(t, error) : t("people.states.loading", "Loading…")}</p>
      </div>
    );
  }
  const request = data.request;
  const author = request.approval?.users?.[String(request.authorId)] || data.request.users?.[String(request.authorId)];
  // До отправки вопросы берём из формы: её могли поправить. Отклонённая живёт по снимку.
  const form = (available.data?.forms || []).find(function (item) { return item.id === request.formId; });
  const questions = request.status !== "rejected" && form ? form.questions : request.answers;

  function act(promise, done) {
    setBusy(true);
    setFailure("");
    promise.then(done).catch(function (e) { setFailure(requestErrorText(t, e)); }).finally(function () { setBusy(false); });
  }

  return (
    <div>
      {back}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{request.title || request.formName}</h1>
        <StatusBadge status={request.status} />
      </div>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {[request.formName, author?.name, formatDay(request.submittedAt || request.createdAt, i18n.language)].filter(Boolean).join(" · ")}
      </p>

      <div className={CARD + " mt-5"}>
        {editing ? (
          <RequestFill requestId={request.id} formId={request.formId} questions={questions} initialValues={valuesOf(request.answers)}
            submit={false} onDone={function () { setEditing(false); reload(); }} />
        ) : (
          <dl className="space-y-3">
            {answeredPath(request.answers).map(function (question) {
              return (
                <div key={question.id}>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{question.label}</dt>
                  <dd className="whitespace-pre-wrap break-words text-sm text-slate-900 dark:text-slate-100">{question.value}</dd>
                </div>
              );
            })}
          </dl>
        )}
      </div>

      {request.task ? <TaskProgress task={request.task} /> : null}

      {request.error === "project_unavailable" ? (
        <p className="mt-3 text-sm text-rose-600 dark:text-rose-300">{t("requestForms.projectUnavailable", "The task was not created: the project of this request is not available.")}</p>
      ) : null}
      {failure ? <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-300">{failure}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {request.my.canSubmit && !editing ? (
          <Button rounded="xl" disabled={busy} onClick={function () { act(rest.post(`/requests/${request.id}/submit`), reload); }}>{t("requestForms.submit", "Send request")}</Button>
        ) : null}
        {request.my.canEdit ? (
          <Button rounded="xl" variant="ghost" onClick={function () { setEditing(!editing); }}>
            {editing ? t("requestForms.cancel", "Cancel") : t("requestForms.editAnswers", "Edit answers")}
          </Button>
        ) : null}
        {request.my.canDelete ? (
          <Button rounded="xl" variant="danger" className="ml-auto" disabled={busy}
            onClick={function () { if (confirmDelete) act(rest.delete(`/requests/${request.id}`), onBack); else setConfirmDelete(true); }}>
            {confirmDelete ? t("requestForms.confirmDelete", "Delete? Click again") : t("requestForms.delete", "Delete")}
          </Button>
        ) : null}
      </div>

      {request.approval ? (
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/60">
          <ApprovalPanel approval={request.approval} projectId={request.projectId} onChange={reload} onReload={reload} />
        </div>
      ) : null}
    </div>
  );
}

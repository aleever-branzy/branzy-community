import React, { useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../http/axios";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import Avatar, { getInitials } from "../Components/Avatar";
import { useOpenTask } from "../Project/Task/useOpenTask";
import AcceptAssignmentModal from "./AcceptAssignmentModal";
import { approvalErrorText, formatDay } from "../Project/Task/Approval/approvalData";

/** Блок «Поручения» на главной: что мне поручили; принять на свою доску или вернуть. */
export default function TodayAssignments({ items, onChange }) {
  const { t, i18n } = useTranslation();
  const openTask = useOpenTask();
  const [returning, setReturning] = useState(null);
  const [accepting, setAccepting] = useState(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!items.length) return null;

  function open(item) {
    setReturning(item);
    setComment("");
    setError("");
  }

  function submit() {
    if (!comment.trim() || busy) return;
    setBusy(true);
    setError("");
    rest.post(`/assignments/${returning.id}/return`, { comment })
      .then(function () {
        setReturning(null);
        onChange();
      })
      .catch(function (failure) {
        setError(approvalErrorText(t, failure));
        onChange();
      })
      .finally(function () { setBusy(false); });
  }

  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl font-bold text-slate-900 dark:text-white">
        {t("approvals.assignments.title", "Assignments")} — {items.length}
      </h2>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-slate-800/50">
        {items.map(function (item) {
          const detail = [
            item.authorName,
            item.dateTo ? formatDay(item.dateTo, i18n.language) : "",
            item.parentNames.join(", "),
          ];
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-4">
              <Avatar src={item.authorPic || ""} alt={item.authorName} fallback={getInitials(item.authorName, "?")} size={32} noLightRing />
              <button type="button" onClick={function () { openTask(item.taskId); }} className="min-w-0 flex-1 cursor-pointer text-left">
                <span className="block truncate text-[15px] text-slate-900 dark:text-slate-100">{item.taskName}</span>
                <span className="mt-1 block truncate text-[13px] text-slate-500 dark:text-slate-400">{detail.filter(Boolean).join(" · ")}</span>
                {item.blockedBy.length ? (
                  <span className="mt-1 block truncate text-[13px] text-amber-700 dark:text-amber-300">
                    {t("approvals.assignments.after", "After: {{names}}", { names: item.blockedBy.join(", ") })}
                  </span>
                ) : null}
              </button>
              <Button size="sm" rounded="xl" onClick={function () { setAccepting(item); }}>
                {t("approvals.assignments.accept", "Accept")}
              </Button>
              <Button variant="secondary" size="sm" rounded="xl" onClick={function () { open(item); }}>
                {t("approvals.assignments.return", "Return")}
              </Button>
            </li>
          );
        })}
      </ul>

      {accepting ? (
        <AcceptAssignmentModal
          item={accepting}
          onClose={function () { setAccepting(null); }}
          onAccepted={function () {
            setAccepting(null);
            onChange();
            openTask(accepting.taskId);
          }}
        />
      ) : null}

      {returning ? (
        <ModalView
          title={t("approvals.assignments.returnTitle", "Return with a comment")}
          closeLabel={t("approvals.cancel", "Cancel")}
          onClose={function () { setReturning(null); }}
          footer={
            <Button rounded="xl" disabled={!comment.trim() || busy} onClick={submit}>
              {t("approvals.assignments.return", "Return")}
            </Button>
          }
        >
          <p className="mb-2 text-sm text-gray-700 dark:text-slate-300">{returning.taskName}</p>
          <textarea
            value={comment}
            onChange={function (event) { setComment(event.target.value); }}
            rows={4}
            maxLength={4000}
            placeholder={t("approvals.assignments.returnPlaceholder", "What doesn't work for you…")}
            className="w-full resize-none rounded-xl border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200"
          />
          {error ? <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
        </ModalView>
      ) : null}
    </section>
  );
}

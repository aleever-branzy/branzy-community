import React from "react";
import { useTranslation } from "react-i18next";

import UserInfo from "../../../Components/UserInfo";

/** Кому задача намечена, но ещё не передана: пунктирная рамка вместо участника. */
export default function PlannedAvatar({ assignment, clickable = false, arrow = false }) {
  const { t } = useTranslation();
  if (!assignment) return null;
  const state = {
    on_approval: t("project.task.subscribers.onApproval", "In approval"),
    approved: t("project.task.subscribers.approvedAssignment", "Approved"),
    sent: t("approvals.assignments.sent", "Sent"),
    returned: t("approvals.assignments.returned", "Returned"),
  }[assignment.status] || t("project.task.subscribers.needsApproval", "Needs approval");
  const label = `${assignment.userName} — ${state}`;
  const avatar = (
    <span title={label} aria-label={label} role="img"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-amber-500 bg-white dark:bg-gray-950">
      {assignment.userPic
        ? <img src={assignment.userPic} alt="" className="h-full w-full rounded-full object-cover opacity-70" />
        : <span className="text-[10px] font-semibold text-amber-600">{String(assignment.userName || "?").charAt(0).toUpperCase()}</span>}
    </span>
  );
  const person = clickable ? (
    <UserInfo user={{ userId: assignment.userId, name: assignment.userName, userPic: assignment.userPic }} className="inline-flex rounded-full">
      {avatar}
    </UserInfo>
  ) : avatar;
  if (!arrow) return person;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {/* стрелка «передают этому человеку» от тех, кто в задаче сейчас */}
      <span aria-hidden="true" className="inline-flex items-center text-amber-500">
        <span className="h-px w-2 bg-current" />
        <span className="border-y-4 border-l-[6px] border-y-transparent border-l-current" />
      </span>
      {person}
    </span>
  );
}

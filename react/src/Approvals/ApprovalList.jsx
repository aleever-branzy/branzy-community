import React from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

import RippleSurface from "../Components/RippleSurface";
import Avatar, { getInitials } from "../Components/Avatar";
import Badge from "../Project/Task/Approval/Badge";
import { formatDay } from "../Project/Task/Approval/approvalData";
import { useOpenTask } from "../Project/Task/useOpenTask";

function State({ item }) {
  const { t } = useTranslation();
  if (item.status === "approved") return <Badge tone="green">{t("approvals.panel.approved", "Approved")}</Badge>;
  if (item.status === "rejected") return <Badge tone="red">{t("approvals.panel.rejected", "Not approved")}</Badge>;
  if (item.status === "withdrawn") return <Badge tone="grey">{t("approvals.list.withdrawn", "Withdrawn")}</Badge>;
  if (item.daysLeft == null) return null;
  return (
    <Badge tone={item.daysLeft > 1 ? "amber" : "red"}>
      {item.daysLeft > 0
        ? t("approvals.panel.daysLeft", "{{count}} days left", { count: item.daysLeft })
        : t("approvals.panel.dueToday", "Due today")}
    </Badge>
  );
}

/** Строки согласований; по клику открывается задача с вкладкой согласования. */
export default function ApprovalList({ items, users }) {
  const { i18n } = useTranslation();
  const openTask = useOpenTask();
  const navigate = useNavigate();
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-slate-800/50">
      {items.map(function (item) {
        const author = users[String(item.authorId)];
        const detail = [item.projectName, author?.name, formatDay(item.finishedAt || item.createdAt, i18n.language)];
        return (
          <li key={item.id}>
            <RippleSurface
              onClick={function () {
                if (item.requestId) navigate("/web_app/requests?request=" + item.requestId);
                else openTask(item.taskId);
              }}
              className="flex cursor-pointer items-center gap-3 px-4 py-4 hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <Avatar src={author?.userPic || ""} alt={author?.name || ""} fallback={getInitials(author?.name, "?")} size={32} noLightRing />
              <button type="button" className="min-w-0 flex-1 cursor-pointer text-left">
                <span className="block truncate text-[15px] text-slate-900 dark:text-slate-100">{item.taskName}</span>
                <span className="mt-1 block truncate text-[13px] text-slate-500 dark:text-slate-400">{detail.filter(Boolean).join(" · ")}</span>
                {/* На узком экране срок уходит под строку, чтобы не съедать название. */}
                <span className="mt-1.5 flex sm:hidden"><State item={item} /></span>
              </button>
              <span className="hidden sm:flex"><State item={item} /></span>
              <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </RippleSurface>
          </li>
        );
      })}
    </ul>
  );
}

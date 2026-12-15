import React from "react";
import { useTranslation } from "react-i18next";
import LastSeen from "../../../Components/LastSeen";
import usePresence from "../../../presence/usePresence";
import ResponsibleBadge from "./ResponsibleBadge";
import { MdBlurOn } from "react-icons/md";

export default function SubscribersReadOnly({ subscribers = [], currentUserId, variant }) {
  const { t } = useTranslation();
  const ids = React.useMemo(
    () => (Array.isArray(subscribers) ? subscribers : [])
      .filter((user) => user && user.userId)
      .map((user) => Number(user.userId)),
    [subscribers],
  );
  const presenceMap = usePresence(ids);
  const isHeader = variant === "header";
  const isPanel = variant === "panel";

  if (!isPanel) {
    return (
      <div className={isHeader ? "task-subscribers-scroll" : "flex flex-wrap items-start gap-2"}>
        {(Array.isArray(subscribers) ? subscribers : []).map((user) => (
          <div className={isHeader ? "task-subscriber-item" : "flex w-11 flex-col items-center"} key={user.userId}>
            <div className={`${isHeader ? "task-subscriber-avatar" : "h-8 w-8"} relative`}>
              <div className={`${isHeader ? "task-subscriber-picture" : "h-8 w-8"} rounded-full bg-slate-200 bg-cover bg-center ring-1 ring-black/10 dark:bg-gray-700`} style={{ backgroundImage: `url(${user.userPic})` }} />
              {presenceMap[Number(user.userId)]?.online ? <span className="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900" title="online" /> : null}
              {user.active === false ? <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40"><MdBlurOn className="h-3.5 w-3.5 text-white/90" /></span> : null}
            </div>
            <span className={isHeader ? "task-subscriber-name mt-1" : "mt-1 max-w-11 truncate text-center text-[11px] text-slate-600 dark:text-slate-300"}>
              {user.userName}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-slate-300">
        {t("project.task.subscribers.sectionTitle", "Participants")}
      </h2>
      <div className="space-y-1">
        {(Array.isArray(subscribers) ? subscribers : []).map((user) => (
          <div key={user.userId} className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="relative shrink-0">
              <div className="h-8 w-8 rounded-full bg-slate-200 bg-cover bg-center ring-1 ring-black/10 dark:bg-gray-700" style={{ backgroundImage: `url(${user.userPic})` }} />
              {presenceMap[Number(user.userId)]?.online ? <span className="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900" title="online" /> : null}
              {user.active === false ? <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40"><MdBlurOn className="h-3.5 w-3.5 text-white/90" /></span> : null}
            </div>
            <span className="flex min-w-0 flex-1 items-center truncate text-sm text-gray-900 dark:text-slate-300">
              {user.userName}
              {user.isResponsible ? <ResponsibleBadge title={t("project.task.subscribers.responsible", "Responsible")} /> : null}
            </span>
            <LastSeen iso={user.lastVisit} self={Boolean(user.userId === currentUserId)} variant="activity" />
          </div>
        ))}
      </div>
    </div>
  );
}

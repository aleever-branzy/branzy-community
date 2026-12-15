import React from "react";
import {
  BsCalendarEvent,
  BsFillFastForwardFill,
  BsBell,
  BsFillRewindFill,
  BsArrowDownUp,
} from "react-icons/bs";
import { useTranslation } from "react-i18next";

const NOTIFICATION_STYLES = {
  change_date: {
    icon: BsCalendarEvent,
    liClass:
      "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-200",
    iconClass: "text-blue-500 dark:text-blue-300",
  },
  move_forward: {
    icon: BsFillFastForwardFill,
    liClass:
      "border-green-200 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-900/40 dark:text-green-200",
    iconClass: "text-green-500 dark:text-green-300",
  },
  move_backward: {
    icon: BsFillRewindFill,
    liClass:
      "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-700 dark:bg-purple-900/40 dark:text-purple-200",
    iconClass: "text-purple-500 dark:text-purple-300",
  },
  sort: {
    icon: BsArrowDownUp,
    liClass:
      "border-gray-200 bg-slate-50 text-slate-800 dark:border-gray-700 dark:bg-gray-900/40 dark:text-slate-200",
    iconClass: "text-slate-500 dark:text-slate-300",
  },
  "": {
    icon: BsBell,
    liClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-200",
    iconClass: "text-amber-500 dark:text-amber-300",
  },
};

const NOTIFICATION_TYPE_LABELS = {
  change_date: "Date changed",
  move_forward: "Moved forward",
  move_backward: "Moved backward",
  sort: "Sorted",
  default: "Notification",
};

function NotificationComponent({ notificationType, count }) {
  const { t } = useTranslation();
  const config =
    NOTIFICATION_STYLES[notificationType] || NOTIFICATION_STYLES[""];
  const typeKey = notificationType || "default";
  const typeLabel = t(`project.notification.types.${typeKey}`, {
    defaultValue: NOTIFICATION_TYPE_LABELS[typeKey] || "Notification",
  });

  const Icon = config.icon;

  return (
    <li
      className={
        "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium shadow-sm transition-colors duration-200 " +
        config.liClass
      }
      aria-label={t("project.notification.badgeLabel", { defaultValue: "{{count}} {{type}}",
        type: typeLabel,
        count,
      })}
      title={t("project.notification.badgeTitle", { defaultValue: "{{count}} {{type}}",
        type: typeLabel,
        count,
      })}
    >
      <Icon className={"h-4 w-4 " + config.iconClass} />
      <span aria-hidden="true">{count}</span>
    </li>
  );
}

export default NotificationComponent;

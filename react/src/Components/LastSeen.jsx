import React from "react";
import { useTranslation } from "react-i18next";

function resolveIso(iso) {
  if (typeof iso !== "string" || !iso.trim()) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function resolveStatus(params) {
  const { date, active, self, variant, t } = params;

  if (self) {
    return {
      kind: "now",
      label: t("components.lastSeen.states.now", "now"),
    };
  }

  if (variant === "presence" && active) {
    return {
      kind: "online",
      label: t("components.lastSeen.states.online", "Online now"),
    };
  }

  if (!date) return null;

  const diffMs = Math.max(0, Date.now() - date.getTime());
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);

  if (diffMs < 3_600_000) {
    return {
      kind: "recent",
      label: t("components.lastSeen.states.recently", "Recently"),
    };
  }

  if (days >= 1) {
    return {
      kind: "days",
      label: t("components.lastSeen.relative.daysAgo", {
        defaultValue: "{{count}} d ago",
        count: days,
      }),
    };
  }

  return {
    kind: "hours",
    label: t("components.lastSeen.relative.hoursAgo", {
      defaultValue: "{{count}} h ago",
      count: Math.max(1, hours),
    }),
  };
}

function defaultClassName(kind) {
  if (kind === "online") {
    return "text-emerald-500 dark:text-emerald-400";
  }
  if (kind === "recent" || kind === "now") {
    return "text-sky-500 dark:text-sky-400";
  }
  return "text-slate-400 dark:text-slate-500";
}

export default function LastSeen(props) {
  const {
    iso,
    active = false,
    self = false,
    variant = "activity",
    className = "",
  } = props;
  const { t } = useTranslation();
  const date = resolveIso(iso);
  const status = resolveStatus({
    date,
    active: Boolean(active),
    self: Boolean(self),
    variant: String(variant || "activity"),
    t,
  });

  if (!status) return null;

  return (
    <span
      className={
        "shrink-0 text-xs transition-colors duration-200 " +
        defaultClassName(status.kind) +
        (className ? " " + className : "")
      }
    >
      {status.label}
    </span>
  );
}

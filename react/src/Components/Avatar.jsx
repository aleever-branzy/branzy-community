import React from "react";
import { EyeSlashIcon, UserMinusIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

/**
 * Инициалы для запасного аватара. Живут здесь, а не в настройках чата: тем же
 * запасным вариантом пользуются пикер участников и встречи.
 */
export function getInitials(value, fallback) {
  const source = typeof value === "string" ? value.trim() : "";
  if (!source) return fallback || "?";
  return (
    source
      .split(/\s+/)
      .slice(0, 2)
      .map(function (part) {
        return part.slice(0, 1).toUpperCase();
      })
      .join("") || fallback || "?"
  );
}

function sizeClass(size) {
  if (size <= 20) return "h-5 w-5";
  if (size <= 24) return "h-6 w-6";
  if (size <= 28) return "h-7 w-7";
  if (size <= 32) return "h-8 w-8";
  if (size <= 36) return "h-9 w-9";
  if (size <= 40) return "h-10 w-10";
  if (size <= 44) return "h-11 w-11";
  return "h-12 w-12";
}

function badgeClass(size) {
  if (size <= 20) return "h-2.5 w-2.5";
  if (size <= 32) return "h-3 w-3";
  return "h-3.5 w-3.5";
}

function fallbackTextClass(size) {
  if (size <= 24) return "text-[10px]";
  if (size <= 32) return "text-xs";
  return "text-sm";
}

// Цвет точки присутствия. selfStatus (свой аватар) приоритетнее presence.
// Оффлайн у других точку не рисует (как в мессенджерах).
function presenceDotColor(presence, selfStatus) {
  if (selfStatus === "green") return "bg-emerald-500";
  if (selfStatus === "yellow") return "bg-amber-400";
  if (selfStatus === "red") return "bg-rose-500";
  if (presence === "online") return "bg-emerald-500";
  return null;
}

export default function Avatar(props) {
  var { t } = useTranslation();
  var src = props && props.src ? String(props.src) : "";
  var alt = props && props.alt ? String(props.alt) : "";
  var presence = props && props.presence ? String(props.presence) : "";
  var selfStatus = props && props.selfStatus ? String(props.selfStatus) : "";
  var fallback = props && props.fallback ? String(props.fallback) : "";
  var title = props && props.title ? String(props.title) : "";
  var extraCls = props && props.className ? String(props.className) : "";
  var deleted = !!(props && props.deleted) || /\/user_pics\/deleted\.svg(?:[?#]|$)/.test(src);
  var active = !(props && props.active === false);
  var size = props && props.size ? Number(props.size) : 28;
  if (!size || Number.isNaN(size)) size = 28;

  var ringCls = props && props.noLightRing
    ? "dark:ring-1 dark:ring-slate-700"
    : "ring-1 ring-slate-500/60 dark:ring-slate-700";

  var sizeCls = sizeClass(size);
  var badgeCls = badgeClass(size);
  var iconCls = size <= 20 ? "h-3 w-3" : "h-4 w-4";

  var presenceColor = deleted ? null : presenceDotColor(presence, selfStatus);

  return (
    <div
      className={"relative shrink-0 " + sizeCls + (extraCls ? " " + extraCls : "")}
      title={title || undefined}
    >
      {deleted ? (
        <span
          role="img"
          aria-label={t(
            "components.avatar.accessibility.deletedAccount",
            "Deleted account",
          )}
          title={t(
            "components.avatar.accessibility.deletedAccount",
            "Deleted account",
          )}
          className="flex h-full w-full items-center justify-center rounded-full bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300"
        >
          <UserMinusIcon className="h-3/5 w-3/5" />
        </span>
      ) : src ? (
        <img
          src={src}
          alt={alt}
          className={"h-full w-full rounded-full object-cover " + ringCls}
        />
      ) : (
        <span
          className={
            "flex h-full w-full items-center justify-center rounded-full bg-gray-200 font-semibold text-gray-700 dark:bg-gray-700 dark:text-slate-300 " +
            ringCls +
            " " +
            fallbackTextClass(size)
          }
        >
          {fallback}
        </span>
      )}
      {presenceColor ? (
        <span
          className={
            "absolute -bottom-0.5 -right-0.5 block rounded-full ring-2 ring-white dark:ring-gray-900 " +
            badgeCls +
            " " +
            presenceColor
          }
        />
      ) : null}
      {active === false && !deleted ? (
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 dark:bg-gray-900/70">
          <EyeSlashIcon
            className={iconCls + " text-gray-500 dark:text-gray-400"}
          />
        </span>
      ) : null}
    </div>
  );
}

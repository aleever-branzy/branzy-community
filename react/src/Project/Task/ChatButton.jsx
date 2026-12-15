import React from "react";
import { useTranslation } from "react-i18next";
import { stripHtml } from "../../UsefullFunctions";

function classNames() {
  var classes = Array.prototype.slice.call(arguments);
  return classes.filter(Boolean).join(" ");
}

export default function ChatButton(props) {
  const { t } = useTranslation();

  const onClick = typeof props.onClick === "function" ? props.onClick : null;
  const mobileVisible =
    typeof props.mobileVisible === "boolean" ? props.mobileVisible : true;
  const messagesCount =
    typeof props.messagesCount === "number" ? props.messagesCount : null;
  const unreadCount =
    typeof props.unreadCount === "number" ? props.unreadCount : 0;
  const lastMessagePreview = props.lastMessagePreview || null;

  const defaultTitle =
    unreadCount > 0
      ? t("project.task.chatModal.newMessage", "New message")
      : t("project.task.chatModal.addMessage", "Write a message");

  function buildUnreadPreview() {
    if (!lastMessagePreview) return "";
    const name =
      typeof lastMessagePreview.userName === "string"
        ? lastMessagePreview.userName
        : "";
    const rawText =
      typeof lastMessagePreview.text === "string"
        ? lastMessagePreview.text
        : "";
    const text = stripHtml(String(rawText || ""))
      .replace(/\s+/g, " ")
      .trim();
    if (!name && !text) return "";

    const maxLen = 64;
    const shortText =
      text.length > maxLen ? text.slice(0, maxLen).trimEnd() + "…" : text;

    if (name && shortText) return name + ": " + shortText;
    return name || shortText;
  }

  const unreadPreview = unreadCount > 0 ? buildUnreadPreview() : "";
  const title = unreadPreview || defaultTitle;

  function Counts(p) {
    return (
      <div className="flex items-center gap-2">
        {typeof messagesCount === "number" ? (
          <span className={p.countPillClassName}>{messagesCount}</span>
        ) : null}

        {unreadCount > 0 ? (
          <span className="inline-flex items-center">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={classNames(
                  "absolute inline-flex h-full w-full rounded-full opacity-60",
                  p.unreadDotOuterClassName,
                )}
              />
              <span
                className={classNames(
                  "relative inline-flex rounded-full h-2.5 w-2.5",
                  p.unreadDotInnerClassName,
                )}
              />
            </span>
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <>
      {unreadCount > 0 ? (
        <style>
          {`
            @keyframes calmops-shine {
              0% { transform: translateX(-160%) rotate(12deg); opacity: 0; }
              10% { opacity: 1; }
              55% { opacity: 1; }
              100% { transform: translateX(160%) rotate(12deg); opacity: 0; }
            }

            @media (prefers-reduced-motion: reduce) {
              .calmops-shine {
                animation: none !important;
              }
            }
          `}
        </style>
      ) : null}

      <button
        type="button"
        onClick={function () {
          if (onClick) onClick();
        }}
        className="
          group hidden md:block cursor-pointer w-full
          relative overflow-hidden
          rounded-2xl border border-indigo-200 bg-indigo-600 px-4 py-3 text-left
          shadow-sm transition-colors duration-200 hover:bg-indigo-500
          active:scale-[0.985] transform-gpu
          dark:border-indigo-500/30 dark:bg-indigo-500/20 dark:hover:bg-indigo-500/25
        "
        title={title}
      >
        <div className="pointer-events-none absolute inset-0">
          <div
            className="
              absolute -bottom-45 -left-10 h-50 w-50 rounded-full bg-pink-400/35 blur-2xl
              transform-gpu transition-transform duration-700 ease-out
              group-hover:translate-x-10 group-hover:-translate-y-10
            "
          />
          <div
            className="
              absolute -top-25 -right-10 h-32 w-32 rounded-full bg-emerald-400/30 blur-2xl
              transform-gpu transition-transform duration-700 ease-out
              group-hover:-translate-x-10 group-hover:translate-y-10
            "
          />
        </div>

        {unreadCount > 0 ? (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <div
              className="
                calmops-shine absolute inset-y-[-60%] left-0 w-[45%]
                bg-gradient-to-r from-transparent via-white/45 to-transparent
                blur-[0.5px] mix-blend-soft-light
              "
              style={{
                animation: "calmops-shine 2.2s ease-in-out infinite",
              }}
            />
          </div>
        ) : null}

        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <div
              className={classNames(
                "flex items-center gap-2 min-w-0 font-semibold text-white dark:text-indigo-100",
                unreadCount > 0 ? "text-sm leading-snug" : "text-lg",
              )}
            >
              <span className="truncate min-w-0">{title}</span>
            </div>
          </div>

          <div className="shrink-0">
            <Counts
              countPillClassName="text-[11px] leading-none px-2 py-1 rounded-full bg-white/20 text-white dark:bg-indigo-200/15 dark:text-indigo-100"
              unreadDotOuterClassName="bg-orange-400 opacity-70"
              unreadDotInnerClassName="bg-orange-400"
            />
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={function () {
          if (onClick) onClick();
        }}
        className={classNames(
          "md:hidden fixed left-4 right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[30]",
          "max-w-[300px] mx-auto w-auto",
          "transform-gpu transition-transform ease-[cubic-bezier(.2,.8,.2,1)] will-change-transform",
          mobileVisible ? "duration-300" : "duration-450",
          mobileVisible
            ? "translate-y-0"
            : "translate-y-[180%] pointer-events-none",
          "overflow-hidden",
          "rounded-3xl border border-indigo-200 bg-indigo-600 px-4 py-3 text-left",
          "shadow-sm transition-colors duration-200 hover:bg-indigo-500",
          "dark:border-indigo-500/30 dark:bg-indigo-600 dark:hover:bg-indigo-500/25",
        )}
        title={title}
      >
        {unreadCount > 0 ? (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <div
              className="
                calmops-shine absolute inset-y-[-60%] left-0 w-[55%]
                bg-gradient-to-r from-transparent via-white/45 to-transparent
                blur-[0.5px] mix-blend-soft-light
              "
              style={{
                animation: "calmops-shine 2.2s ease-in-out infinite",
              }}
            />
          </div>
        ) : null}

        <div className="flex items-center gap-3">
          <div className="pointer-events-none absolute inset-0">
            <div
              className="
              absolute -bottom-35 -left-10 h-50 w-50 rounded-full bg-pink-400/35 blur-2xl
              transform-gpu transition-transform duration-700 ease-out
              group-hover:translate-x-10 group-hover:-translate-y-10
            "
            />
            <div
              className="
              absolute -top-15 -right-10 h-32 w-32 rounded-full bg-emerald-400/40 blur-2xl
              transform-gpu transition-transform duration-700 ease-out
              group-hover:-translate-x-10 group-hover:translate-y-10
            "
            />
          </div>
          <div className="flex-1 min-w-0">
            <div
              className={classNames(
                "flex items-center gap-2 min-w-0 font-semibold text-slate-300",
                unreadCount > 0 ? "text-sm leading-snug" : "text-base",
              )}
            >
              <span className="truncate min-w-0">{title}</span>
            </div>
          </div>

          <div className="shrink-0">
            <Counts
              countPillClassName="text-[11px] leading-none px-2 py-1 rounded-full bg-gray-200/70 text-gray-700 dark:bg-slate-700/60 dark:text-slate-200"
              unreadDotOuterClassName="bg-orange-500 opacity-60"
              unreadDotInnerClassName="bg-orange-500"
            />
          </div>
        </div>
      </button>
    </>
  );
}

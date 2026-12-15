import React, { useEffect } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import ProjectListContent from "./ProjectListContent.jsx";

export default function ProjectListDrawer(props) {
  const open = props.open === true;
  const onClose =
    typeof props.onClose === "function" ? props.onClose : function () {};
  const onProjectSelected =
    typeof props.onProjectSelected === "function"
      ? props.onProjectSelected
      : function () {};

  useEffect(
    function () {
      if (!open) return;

      function handleKeyDown(event) {
        if (event.key === "Escape") {
          onClose();
        }
      }

      document.addEventListener("keydown", handleKeyDown);
      return function () {
        document.removeEventListener("keydown", handleKeyDown);
      };
    },
    [onClose, open],
  );

  return (
    <div
      className={
        "fixed inset-0 z-[130] flex h-dvh justify-start overflow-hidden transition-opacity duration-200 " +
        (open ? "" : "pointer-events-none")
      }
      aria-hidden={open ? "false" : "true"}
    >
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-200"
        style={{ opacity: open ? 1 : 0 }}
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Список проектов"
        className="relative z-10 flex h-full min-h-0 w-full max-w-[32rem] transform-gpu flex-col overflow-hidden border-r border-white/10 bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-2xl transition-transform duration-200 dark:bg-slate-900"
        style={{ transform: open ? "translateX(0)" : "translateX(-100%)" }}
      >
        <div className="shrink-0 flex items-center justify-end px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex rounded-full bg-white/90 p-2 text-slate-500 shadow-sm transition hover:bg-white hover:text-slate-900 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Закрыть список проектов"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <ProjectListContent
          selectionOnly={true}
          onProjectSelected={onProjectSelected}
          containerClassName="flex w-full flex-col gap-8"
          gridClassName="grid grid-cols-1 gap-3"
          contentClassName="mobile-nav-clearance w-full flex-1 min-h-0 overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(254,240,208,0.42),transparent_28%),linear-gradient(180deg,#f8fafc_0%,#f5f7fb_100%)] px-5 py-4 text-slate-900 transition-colors duration-200 ease-out sm:px-6 sm:py-5 dark:bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.06),transparent_42%),linear-gradient(180deg,#131d33_0%,#0e1626_48%,#0b1120_100%)] dark:text-slate-100"
        />
      </div>
    </div>
  );
}

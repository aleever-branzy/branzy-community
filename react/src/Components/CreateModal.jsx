import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

export default function CreateModal({
  title,
  onClose,
  onSubmit,
  children,
  closeLabel,
  submitLabel,
  submitDisabled = false,
  submitting = false,
}) {
  const { t } = useTranslation();
  const resolvedCloseLabel =
    closeLabel || t("components.createModal.actions.cancel", "Cancel");
  const resolvedSubmitLabel =
    submitLabel || t("components.createModal.actions.create", "Create");
  const [mounted, setMounted] = useState(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));

    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") handleClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  function handleClose(event) {
    if (event?.preventDefault) event.preventDefault();
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);

    setMounted(false);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      if (typeof onClose === "function") onClose();
    }, 300);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <button
        type="button"
        onClick={handleClose}
        aria-label={t("components.createModal.accessibility.close", "Close dialog")}
        className={
          "absolute inset-0 cursor-pointer bg-black/40 transition-opacity duration-300 " +
          (mounted ? "opacity-100" : "opacity-0")
        }
      />

      <div
        className={
          "relative z-10 w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl " +
          "dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 " +
          "transition-all duration-300 ease-out " +
          (mounted
            ? "translate-y-0 scale-100 opacity-100"
            : "-translate-y-2 scale-95 opacity-0")
        }
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <form onSubmit={onSubmit}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-300">
              {title}
            </h2>
            <button
              type="button"
              className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 transition-colors duration-300 hover:bg-gray-50 active:scale-[0.97] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 sm:inline-flex"
              onClick={handleClose}
              aria-label={t("components.createModal.accessibility.close", "Close dialog")}
            >
              ✕
            </button>
          </div>

          {children}

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-gray-200 pt-4 dark:border-gray-700">
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 transition-colors duration-150 hover:bg-gray-100 dark:border-gray-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {resolvedCloseLabel}
            </button>
            <button
              type="submit"
              disabled={submitDisabled || submitting}
              className="cursor-pointer rounded-md bg-indigo-600 px-4 py-1.5 text-sm text-white transition-colors duration-150 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {resolvedSubmitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

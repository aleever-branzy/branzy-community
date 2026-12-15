import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { extractResponseText } from "../utils/errorText";

export default function TailwindSnackbar({
  open,
  message,
  severity = "info",
  onClose,
  autoHideDuration = 2000,
  anchorOrigin = { vertical: "bottom", horizontal: "right" },
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      onClose && onClose();
    }, autoHideDuration);
    return () => clearTimeout(timer);
  }, [open, autoHideDuration, onClose]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && open) onClose && onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const severityStyles = {
    success: "bg-green-600 text-slate-300",
    error: "bg-red-600 text-slate-300",
    warning: "bg-yellow-600 text-slate-300",
    info: "bg-blue-600 text-slate-300",
  };

  const positionClasses = () => {
    let base =
      "fixed inset-0 flex p-4 pointer-events-none z-[11000] transition-colors duration-300";
    let v = anchorOrigin.vertical === "top" ? "items-start" : "items-end";
    let h = "justify-center";
    if (anchorOrigin.horizontal === "left") h = "justify-start";
    if (anchorOrigin.horizontal === "right") h = "justify-end";
    return `${base} ${v} ${h}`;
  };

  const portalTarget = typeof window !== "undefined" ? document.body : null;

  // Страховка: в message иногда прилетает не строка, а тело ответа API
  // (например {code, message} от nginx при недоступном бэкенде). Объект
  // в JSX — это React error #31 и падение всего приложения, поэтому
  // приводим значение к строке здесь, а не надеемся на вызывающий код.
  const messageText =
    typeof message === "string" || typeof message === "number"
      ? message
      : extractResponseText(message, "");

  if (!open || !portalTarget) return null;

  return createPortal(
    <div className={positionClasses()} aria-live="polite">
      <div className="pointer-events-auto max-w-lg w-full rounded-2xl shadow-md shadow-slate-200/70 dark:shadow-gray-900/60 bg-slate-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 transition-all duration-300 transform opacity-100 translate-y-0">
        <div
          className={`flex items-start gap-3 px-4 py-3 rounded-2xl transition-colors duration-300 ${severityStyles[severity]}`}
        >
          <div className="text-sm font-medium whitespace-pre-wrap flex-1 text-gray-900 dark:text-gray-300">
            {messageText}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer inline-flex items-center justify-center h-6 w-6 rounded-md/50 bg-gray-900/5 hover:bg-gray-900/10 dark:bg-gray-50/10 dark:hover:bg-slate-50/20 focus:outline-none focus:ring-2 focus:ring-slate-200 dark:focus:ring-slate-700 transition-colors duration-200"
            aria-label={t(
              "components.snackBar.accessibility.close",
              "Close notification",
            )}
            title={t(
              "components.snackBar.accessibility.close",
              "Close notification",
            )}
          >
            ✕
          </button>
        </div>
      </div>
    </div>,
    portalTarget,
  );
}

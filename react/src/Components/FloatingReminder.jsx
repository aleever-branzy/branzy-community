import React from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";

export default function FloatingReminder({
  title,
  subtitle,
  primaryLabel,
  primaryIcon,
  onPrimary,
  onClose,
  primaryAriaLabel,
  closeAriaLabel = "Закрыть",
  children,
}) {
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 24, mass: 0.7 }}
      className="pointer-events-auto flex min-h-[58px] items-center gap-3 rounded-3xl border border-black/10 bg-white/50 px-3 py-2 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-white/40 dark:border-white/10 dark:bg-gray-900/60 dark:supports-[backdrop-filter]:bg-gray-900/50"
    >
      <div className="min-w-0 flex-1">
        {children}
        {title ? (
          <div className="text-base font-semibold text-gray-700 dark:text-slate-300">
            {title}
          </div>
        ) : null}
        {subtitle ? (
          <div className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            {subtitle}
          </div>
        ) : null}
      </div>
      {primaryLabel && onPrimary ? (
        <button
          type="button"
          onClick={onPrimary}
          aria-label={primaryAriaLabel}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-slate-50 transition hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
        >
          {primaryIcon}
          {primaryLabel}
        </button>
      ) : null}
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-lg p-1.5 text-gray-500 transition hover:bg-black/5 hover:text-gray-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
          aria-label={closeAriaLabel}
          title={closeAriaLabel}
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      ) : null}
    </motion.div>
  );
}

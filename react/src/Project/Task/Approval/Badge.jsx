import React from "react";

export const TONES = {
  green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200",
  red: "bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
  indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200",
  grey: "bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300",
};

export default function Badge({ tone, children }) {
  return <span className={"shrink-0 rounded-full px-2 py-0.5 text-xs font-medium " + TONES[tone]}>{children}</span>;
}

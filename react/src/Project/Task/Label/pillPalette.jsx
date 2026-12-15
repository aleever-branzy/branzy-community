import React from "react";

export function pillPalette(color) {
  switch (color) {
    // БАЗОВЫЕ
    case "red":
      return "bg-red-100 text-red-700 ring-1 ring-red-200 dark:bg-red-900 dark:text-red-100 dark:ring-red-700 transition-colors duration-200 shadow-sm";
    case "blue":
      return "bg-sky-100 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-900 dark:text-sky-100 dark:ring-sky-700 transition-colors duration-200 shadow-sm";
    case "green":
      return "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900 dark:text-emerald-100 dark:ring-emerald-700 transition-colors duration-200 shadow-sm";
    case "orange":
      return "bg-orange-100 text-orange-700 ring-1 ring-orange-200 dark:bg-orange-900 dark:text-orange-100 dark:ring-orange-700 transition-colors duration-200 shadow-sm";
    case "violet":
      return "bg-violet-100 text-violet-700 ring-1 ring-violet-200 dark:bg-violet-900 dark:text-violet-100 dark:ring-violet-700 transition-colors duration-200 shadow-sm";
    case "grey":
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:ring-slate-700 transition-colors duration-200 shadow-sm";

    // ТЁМНЫЕ
    case "dark-grey":
      return "bg-slate-700 text-slate-300 ring-1 ring-slate-600 dark:bg-gray-900 dark:text-gray-300 dark:ring-slate-700 transition-colors duration-200 shadow-sm";
    case "dark-red":
      return "bg-red-700 text-red-50 ring-1 ring-red-800 dark:bg-red-900 dark:text-red-100 dark:ring-red-800 transition-colors duration-200 shadow-sm";
    case "dark-blue":
      return "bg-blue-700 text-blue-50 ring-1 ring-blue-800 dark:bg-blue-900 dark:text-blue-100 dark:ring-blue-800 transition-colors duration-200 shadow-sm";
    case "dark-green":
      return "bg-green-700 text-green-50 ring-1 ring-green-800 dark:bg-green-900 dark:text-green-100 dark:ring-green-800 transition-colors duration-200 shadow-sm";
    case "dark-orange":
      return "bg-orange-700 text-orange-50 ring-1 ring-orange-800 dark:bg-orange-900 dark:text-orange-100 dark:ring-orange-800 transition-colors duration-200 shadow-sm";
    case "dark-violet":
      return "bg-violet-700 text-violet-50 ring-1 ring-violet-800 dark:bg-violet-900 dark:text-violet-100 dark:ring-violet-800 transition-colors duration-200 shadow-sm";

    // ELECTRIC
    case "electric-grey":
      return "bg-zinc-50 text-zinc-900 ring-1 ring-zinc-300 dark:bg-zinc-900 dark:text-zinc-50 dark:ring-zinc-700 transition-colors duration-200 shadow-sm";
    case "electric-red":
      return "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-900 dark:text-rose-100 dark:ring-rose-700 transition-colors duration-200 shadow-sm";
    case "electric-blue":
      return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-900 dark:text-indigo-100 dark:ring-indigo-700 transition-colors duration-200 shadow-sm";
    case "electric-green":
      return "bg-lime-50 text-lime-700 ring-1 ring-lime-200 dark:bg-lime-900 dark:text-lime-100 dark:ring-lime-700 transition-colors duration-200 shadow-sm";
    case "electric-orange":
      return "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900 dark:text-amber-100 dark:ring-amber-700 transition-colors duration-200 shadow-sm";
    case "electric-violet":
      return "bg-fuchsia-50 text-fuchsia-700 ring-1 ring-fuchsia-200 dark:bg-fuchsia-900 dark:text-fuchsia-100 dark:ring-fuchsia-700 transition-colors duration-200 shadow-sm";

    // ФОЛБЭК
    default:
      return "bg-slate-100 text-slate-700 ring-1 ring-slate-200 dark:bg-gray-800 dark:text-slate-300 dark:ring-slate-700 transition-colors duration-200 shadow-sm";
  }
}

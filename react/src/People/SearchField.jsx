import React from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";

/**
 * Поле поиска в стиле поиска в верхнем меню досок: серая «таблетка» с лупой
 * слева. Там это кнопка, открывающая оверлей; здесь — настоящее поле ввода.
 */
export default function SearchField({ value, onChange, placeholder, className }) {
  return <div className={"relative " + (className || "w-56")}>
    <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500 dark:text-slate-400" aria-hidden="true" />
    <input
      type="search"
      autoComplete="off"
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={function (event) { onChange(event.target.value); }}
      className="w-full rounded-full bg-gray-100 py-1.5 pl-8 pr-3 text-sm text-gray-900 placeholder:text-gray-500 outline-none transition-colors duration-150 hover:bg-gray-200 focus-visible:ring-2 focus-visible:ring-indigo-400 dark:bg-gray-800 dark:text-slate-200 dark:placeholder:text-slate-400 dark:hover:bg-gray-700"
    />
  </div>;
}

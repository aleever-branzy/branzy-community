import React from "react";
import { PlusIcon } from "@heroicons/react/24/outline";

/**
 * Generic sidebar panel shell.
 *
 * Props:
 *   title      — section label shown in the header
 *   onAdd      — click handler for the + button; button is hidden when addForm is provided
 *   addForm    — ReactNode rendered as-is (caller controls positioning/width via absolute div)
 *   onClose    — mobile close handler; renders ✕ button top-right on small screens
 *   children   — scrollable list content
 */
export default function SidebarPanel({ title, onAdd, addForm, onClose, children }) {
  return (
    <>
      {/* Mobile: ✕ top-right, hidden on desktop */}
      {onClose && (
        <div className="flex justify-end px-3 pt-3 sm:hidden">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 active:scale-[0.97] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-300"
          >
            ✕
          </button>
        </div>
      )}

      <div className="flex items-center justify-between px-3 pt-30 sm:pt-4">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-slate-500">
          {title}
        </span>
        {onAdd && !addForm && (
          <button
            type="button"
            onClick={onAdd}
            title={"Добавить"}
            className="flex cursor-pointer items-center justify-center rounded p-0.5 text-gray-400 transition-colors duration-150 hover:bg-gray-200 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-slate-300"
          >
            <PlusIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pt-5 pb-2">
        {children}
      </div>

      {addForm}
    </>
  );
}

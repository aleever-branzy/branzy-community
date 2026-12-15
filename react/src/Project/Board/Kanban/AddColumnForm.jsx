import React, { useState, useRef } from "react";
import { useTranslation } from "react-i18next";

export default function AddColumnForm(props) {
  const [showForm, setShowForm] = useState(false);
  const textareaRef = useRef(null);
  const { t } = useTranslation();

  function showAddColumnForm() {
    setShowForm(true);
    setTimeout(() => {
      if (textareaRef.current) textareaRef.current.focus();
    }, 150);
  }

  function closeAddColumnForm(e) {
    e.preventDefault();
    setShowForm(false);
  }

  function addNewColumn(e) {
    e.preventDefault();
    props.addColumn(e); // родитель прочитает event.target[0].value
    closeAddColumnForm(e);
  }

  return (
    <div className="min-w-[18rem] w-72 shrink-0">
      {showForm ? (
        <div
          className="
          rounded-xl border border-gray-200 bg-white shadow-sm p-4
          dark:border-gray-700 dark:bg-gray-900
          transition-colors duration-200
        "
        >
          <form onSubmit={addNewColumn} className="space-y-3">
            <textarea
              ref={textareaRef}
              placeholder={t("project.board.column.namePlaceholder", "Column name")}
              className="
              w-full resize-none rounded-md border border-gray-300
              p-2 text-sm text-gray-900 placeholder-gray-400
              focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 outline-none
              dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:placeholder-slate-500
              transition-colors duration-200
            "
              rows={2}
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={closeAddColumnForm}
                className="
                px-3 py-1.5 rounded-md text-sm text-gray-700 border border-gray-300 hover:bg-gray-100
                dark:text-slate-300 dark:border-gray-600 dark:hover:bg-slate-800
                transition-colors duration-200
              "
                type="button"
              >
                {t("project.board.column.cancel", "Cancel")}
              </button>
              <button
                type="submit"
                className="
                px-3 py-1.5 rounded-md text-sm text-gray-700 border border-gray-300 hover:bg-gray-100
                dark:text-slate-300 dark:border-gray-600 dark:hover:bg-slate-800
                transition-colors duration-200
              "
              >
                {t("project.board.column.add", "Add")}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="h-full">
          <button
            type="button"
            onClick={showAddColumnForm}
            className="
            w-full rounded-lg border-2 border-dashed border-gray-300
            py-3 px-3 text-sm font-medium text-gray-700
            hover:bg-gray-50
            dark:border-gray-600 dark:text-slate-300 dark:hover:bg-slate-800
            bg-white dark:bg-gray-900
            transition-colors duration-200
          "
          >
            + {t("project.board.column.addColumnButton", "Add column")}
          </button>
        </div>
      )}
    </div>
  );
}

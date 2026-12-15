import React, { useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { TrashIcon } from "@heroicons/react/24/outline";
import rest from "../../../http/axios";
import BasicContext from "../../../Context/BasicContext";
import { Popover } from "../../../Components/AnchoredPopover";
import { extractErrorText, isPaywallError } from "../../../utils/errorText";
import { COLUMN_COLORS } from "../Kanban/columnColors";
import { isClosedColumnType } from "./filterParams.js";

// Название колонки (статуса) на доске и в таблице. Клик превращает его в поле ввода
// и открывает под ним меню с цветом и удалением. Название сохраняется по Enter или
// клику мимо, Esc отменяет; цвет применяется сразу.
export default function ColumnNameEditor({ projectId, columnId, name, color, type, hasTasks, onRenamed, onColorChanged, onDeleted, className, inputClassName, children }) {
  const { t } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const anchorRef = useRef(null);
  // Закрытие приходит и от Enter, и от клика мимо — имя должно уйти на сервер один раз.
  const openRef = useRef(false);
  const draftRef = useRef("");
  // Служебные колонки («Готово», «Отменено») можно только переименовать.
  const isService = isClosedColumnType(type);

  function showError(error) {
    if (isPaywallError(error)) return;
    showSnackbar(extractErrorText(error, t("columnSettingsSaveError", "Failed to save status settings")), "error");
  }

  function openEditor() {
    openRef.current = true;
    draftRef.current = name;
    setDraft(name);
    setConfirmDelete(false);
    setOpen(true);
  }

  function close(save) {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    const next = draftRef.current.trim();
    if (!save || !next || next === name) return;
    onRenamed(columnId, next);
    rest.post("/update_column_name", { projectId, columnId, name: next }).catch(error => {
      onRenamed(columnId, name);
      showError(error);
    });
  }

  function pickColor(next) {
    if (next === color) return;
    onColorChanged(columnId, next);
    rest.post("/update_column_settings", { projectId, columnId, color: next }).catch(error => {
      onColorChanged(columnId, color);
      showError(error);
    });
  }

  function askDelete() {
    if (hasTasks) showSnackbar(t("project.column.editor.notEmpty", "Move or delete its tasks first"), "warning");
    else setConfirmDelete(true);
  }

  async function remove() {
    setDeleting(true);
    try {
      await rest.post("/remove_column", { columnId });
      openRef.current = false;
      setOpen(false);
      onDeleted(columnId);
    } catch (error) {
      showError(error);
      setConfirmDelete(false);
    }
    setDeleting(false);
  }

  const deleteLabel = t("project.column.editor.delete", "Delete");

  if (!open) {
    return <button type="button" onClick={openEditor} title={t("project.column.editor.edit", "Edit status")} className={className}>{children}</button>;
  }

  return <>
    <input
      ref={anchorRef}
      autoFocus
      type="text"
      maxLength={200}
      value={draft}
      aria-label={t("project.column.editor.name", "Status name")}
      onFocus={event => event.target.select()}
      onChange={event => { draftRef.current = event.target.value; setDraft(event.target.value); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") close(true);
        if (event.key === "Escape") { event.stopPropagation(); close(false); }
      }}
      className={"min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 text-base text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 sm:text-sm dark:border-gray-600 dark:bg-gray-950 dark:text-gray-200 " + (inputClassName || "py-1")}
    />
    {!isService && <Popover anchorRef={anchorRef} onClose={() => close(true)} width={224} keepOnResize>
      <div className="grid grid-cols-6 gap-1 p-1">
        {COLUMN_COLORS.map((option, index) => <button key={option} type="button" aria-label={t("columnColorOption", { defaultValue: "Color {{number}}", number: index + 1 })} aria-pressed={color === option} onClick={() => pickColor(option)} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500" style={{ borderColor: color === option ? option : "transparent" }}>
          <span className="h-5 w-5 rounded-full" style={{ backgroundColor: option }} />
        </button>)}
      </div>
      <div className="mt-1 border-t border-gray-100 pt-1 dark:border-gray-800">
        {confirmDelete ? <div className="flex gap-1 p-1">
          <button type="button" disabled={deleting} onClick={remove} className="flex-1 cursor-pointer rounded-md bg-red-600 px-2 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">{t("project.column.editor.confirmDelete", "Yes, delete")}</button>
          <button type="button" disabled={deleting} onClick={() => setConfirmDelete(false)} className="flex-1 cursor-pointer rounded-md border border-gray-300 px-2 py-1.5 text-sm hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800">{t("project.column.editor.cancel", "Cancel")}</button>
        </div> : <div className="flex justify-end">
          <button type="button" onClick={askDelete} title={deleteLabel} aria-label={deleteLabel} className="cursor-pointer rounded-md p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40">
            <TrashIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>}
      </div>
    </Popover>}
  </>;
}

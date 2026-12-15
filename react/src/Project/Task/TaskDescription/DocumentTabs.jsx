import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Button from "../../../Components/Button";
import ModalView from "../../../Components/ModalView";

const MAX_TITLE_LENGTH = 120;

const PILL_BASE =
  "inline-flex max-w-[16rem] items-center rounded-full text-sm font-medium transition-colors duration-200";
const PILL_ACTIVE =
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300";
const PILL_IDLE =
  "border border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800";

// Вкладки-«таблетки» документов задачи. Первая — главное «Описание»,
// остальные создаются, переименовываются (двойной клик) и удаляются (крестик).
export default function DocumentTabs({
  documents,
  activeId,
  canEdit,
  busy,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}) {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const inputRef = useRef(null);

  useEffect(
    function () {
      if (editingId != null && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    },
    [editingId],
  );

  function finishEditing(save) {
    const doc = documents.find(function (d) {
      return d.id === editingId;
    });
    const title = draft.trim();
    setEditingId(null);
    if (save && doc && title && title !== doc.title) onRename(doc.id, title);
  }

  return (
    <>
      <div role="tablist" className="flex flex-wrap items-center gap-1.5 px-3 sm:px-4">
        {documents.map(function (doc) {
          const isActive = doc.id === activeId;
          const editable = canEdit && !doc.isMain;
          const label = doc.isMain
            ? t("project.task.documents.mainTitle", "Description")
            : doc.title || t("project.task.documents.untitled", "Untitled");

          if (editingId === doc.id) {
            return (
              <span key={doc.id} className={`${PILL_BASE} ${PILL_ACTIVE} px-3 py-1.5`}>
                <input
                  ref={inputRef}
                  value={draft}
                  maxLength={MAX_TITLE_LENGTH}
                  size={Math.max(6, Math.min(draft.length + 1, 28))}
                  className="bg-transparent text-sm font-medium outline-none"
                  onChange={function (event) {
                    setDraft(event.target.value);
                  }}
                  onBlur={function () {
                    finishEditing(true);
                  }}
                  onKeyDown={function (event) {
                    if (event.key === "Enter") finishEditing(true);
                    else if (event.key === "Escape") finishEditing(false);
                  }}
                />
              </span>
            );
          }

          return (
            <span
              key={doc.id}
              className={`${PILL_BASE} ${isActive ? PILL_ACTIVE : PILL_IDLE}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`min-w-0 cursor-pointer truncate rounded-full py-1.5 ${
                  isActive && editable ? "pl-3 pr-1" : "px-3"
                }`}
                onClick={function () {
                  onSelect(doc.id);
                }}
                onDoubleClick={
                  editable
                    ? function () {
                        setDraft(doc.title || "");
                        setEditingId(doc.id);
                      }
                    : undefined
                }
              >
                {label}
              </button>
              {isActive && editable ? (
                <button
                  type="button"
                  className="mr-1.5 cursor-pointer rounded-full p-0.5 hover:bg-indigo-200/70 dark:hover:bg-indigo-800/60"
                  title={t("project.task.documents.delete", "Delete document")}
                  aria-label={t("project.task.documents.delete", "Delete document")}
                  onClick={function () {
                    setDeleteTarget(doc);
                  }}
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </span>
          );
        })}

        {canEdit ? (
          <Button
            variant="ghost"
            size="icon"
            rounded="full"
            disabled={busy}
            title={t("project.task.documents.add", "Add document")}
            aria-label={t("project.task.documents.add", "Add document")}
            onClick={function () {
              onCreate(t("project.task.documents.newDefault", "New document"));
            }}
          >
            <PlusIcon className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      {deleteTarget ? (
        <ModalView
          title={t("project.task.documents.deleteTitle", "Delete document?")}
          variant="auto"
          showFooterClose={false}
          onClose={function () {
            setDeleteTarget(null);
          }}
          footer={
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                withBackground
                onClick={function () {
                  setDeleteTarget(null);
                }}
              >
                {t("project.task.documents.deleteNo", "No")}
              </Button>
              <Button
                variant="danger"
                onClick={function () {
                  onDelete(deleteTarget.id);
                  setDeleteTarget(null);
                }}
              >
                {t("project.task.documents.deleteYes", "Yes")}
              </Button>
            </div>
          }
        >
          <p className="px-4 py-4 text-sm text-gray-700 dark:text-slate-300">
            {t(
              "project.task.documents.deleteBody",
              "The document “{{title}}” will be deleted permanently.",
              { title: deleteTarget.title || "" },
            )}
          </p>
        </ModalView>
      ) : null}
    </>
  );
}

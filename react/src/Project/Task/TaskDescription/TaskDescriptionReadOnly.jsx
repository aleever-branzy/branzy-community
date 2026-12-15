import React from "react";
import { useTranslation } from "react-i18next";
import renderTaskDescriptionHtml from "./renderHtml.jsx";
import DocumentTabs from "./DocumentTabs";
import useTaskDocument from "./useTaskDocument";

export default function TaskDescriptionReadOnly(props) {
  const { taskId, descriptionMeta, descriptionContent, documents, showSnackbar } = props;
  const { t } = useTranslation();

  const mainId = descriptionMeta ? descriptionMeta.id : 0;
  const tabs =
    Array.isArray(documents) && documents.length > 0
      ? documents
      : [{ id: mainId, title: null, isMain: true, position: 0 }];
  const doc = useTaskDocument(taskId, tabs);
  const isMainActive = doc.activeDoc == null;

  const html = isMainActive
    ? descriptionContent && descriptionContent.content
      ? descriptionContent.content
      : ""
    : doc.content;
  const isStructured = isMainActive && descriptionMeta?.isStructured === true;

  return (
    <div className="space-y-3 transition-colors duration-200">
      {tabs.length > 1 ? (
        <DocumentTabs
          documents={tabs}
          activeId={isMainActive ? mainId : doc.activeId}
          canEdit={false}
          onSelect={function (documentId) {
            doc.select(documentId, mainId);
          }}
        />
      ) : (
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold text-gray-900 dark:text-slate-300 transition-colors duration-200">
            {t("project.task.documents.mainTitle", "Description")}
          </h2>
        </div>
      )}

      {/* Content */}
      <div className="relative">
        <div
          className={["permit-text-selection", isStructured ? "pt-6" : ""]
            .filter(Boolean)
            .join(" ")}
        >
          <div className="break-words text-base text-gray-900 dark:text-gray-300 transition-colors duration-200 ease-out">
            {renderTaskDescriptionHtml(html, {
              t: t,
              showSnackbar: showSnackbar,
              checkboxInteractive: false,
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

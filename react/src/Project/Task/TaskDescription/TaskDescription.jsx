import React, { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import rest from "../../../http/axios";
import BasicContext from "../../../Context/BasicContext";
import useSocket from "../../../socket/useSocket";
import { useProject } from "../../ProjectContext";
import DocumentTabs from "./DocumentTabs";
import useTaskDocument from "./useTaskDocument";
import TipTapEditor from "./TipTapEditor";
import BlockEditor from "../../../Components/BlockEditor/BlockEditor";

const QUICK_SAVE_DEBOUNCE = 1200;

// Переключатель редактора описания. Новый нативно-ориентированный BlockEditor
// работает поверх JSON-модели (DescriptionDbTable.content_json). TipTap оставлен
// для отката: поставить "tiptap" здесь ИЛИ localStorage.branzyDescriptionEditor.
const DEFAULT_DESCRIPTION_EDITOR = "block"; // "block" | "tiptap"

function resolveDescriptionEditor() {
  try {
    const override =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage.getItem("branzyDescriptionEditor")
        : null;
    if (override === "tiptap" || override === "block") return override;
  } catch (_e) {
    // ignore
  }
  return DEFAULT_DESCRIPTION_EDITOR;
}

export default function TaskDescription(props) {
  const {
    updateTaskDescriptionMeta,
    updateTaskDocuments,
    descriptionMeta,
    descriptionContent,
    documents,
    taskId,
    taskName,
    deleteFileFromTask,
    uploadFileToTask,
  } = props;

  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { projectId } = useProject();
  const { showSnackbar } = useContext(BasicContext);
  const { socket, emitSafe } = useSocket();
  const editorApiRef = useRef(null);
  const [documentsBusy, setDocumentsBusy] = useState(false);

  const mainId = descriptionMeta ? descriptionMeta.id : 0;
  const tabs =
    Array.isArray(documents) && documents.length > 0
      ? documents
      : [{ id: mainId, title: null, isMain: true, position: 0 }];

  const doc = useTaskDocument(taskId, tabs);
  const isMainActive = doc.activeDoc == null;
  const tabActiveId = isMainActive ? mainId : doc.activeId;

  function saveEditDescription(content, contentJson) {
    if (!socket) {
      showSnackbar(
        t("project.task.description.snackbar.noInternet", "No internet connection."),
        "warning",
      );
      return;
    }

    const descPayload = { content: String(content || "").trim() };
    if (contentJson !== undefined && contentJson !== null) {
      descPayload.contentJson = String(contentJson);
    }

    const payload = {
      projectId: projectId,
      taskId: taskId,
      descriptionObj: descPayload,
    };
    if (!isMainActive) payload.documentId = doc.activeId;

    emitSafe("update_task_description", payload, function (data) {
      // Это ответ на наш же emit, а не чужое изменение: контент у редактора
      // уже актуальнее серверного эха. Забираем только мету (id/флаги),
      // иначе собственный ответ перезаливал бы документ и сбрасывал каретку.
      if (isMainActive && data && data.descriptionObj) {
        updateTaskDescriptionMeta(data.descriptionObj);
      }
    });
  }

  function selectDocument(documentId) {
    if (documentId === tabActiveId) return;
    // Отложенное автосохранение уходит в тот документ, из которого переключаемся.
    if (editorApiRef.current && typeof editorApiRef.current.save === "function") {
      editorApiRef.current.save();
    }
    doc.select(documentId, mainId);
  }

  function documentRequest(path, body, onOk) {
    setDocumentsBusy(true);
    rest
      .post(path, { projectId: projectId, taskId: taskId, ...body })
      .then(function (resp) {
        const data = resp && resp.data ? resp.data : null;
        if (data && data.status === "ok") {
          if (Array.isArray(data.documents)) updateTaskDocuments(data.documents);
          if (onOk) onOk(data);
        }
      })
      .catch(function () {
        showSnackbar(
          t("project.task.documents.failed", "Could not change documents"),
          "error",
        );
      })
      .finally(function () {
        setDocumentsBusy(false);
      });
  }

  function createDocument(title) {
    documentRequest("/create_task_document", { title: title }, function (data) {
      if (data.document) doc.setSelectedId(data.document.id);
    });
  }

  function renameDocument(documentId, title) {
    documentRequest("/rename_task_document", { documentId: documentId, title: title });
  }

  function deleteDocument(documentId) {
    documentRequest("/delete_task_document", { documentId: documentId });
  }

  useEffect(
    function () {
      if (!location || !location.state) return;
      if (location.state.openDescriptionEditor !== true) return;

      if (editorApiRef.current && typeof editorApiRef.current.focus === "function") {
        editorApiRef.current.focus();
      }

      const nextState = { ...location.state };
      delete nextState.openDescriptionEditor;

      navigate(".", {
        replace: true,
        state: Object.keys(nextState).length > 0 ? nextState : null,
      });
    },
    [location, navigate],
  );

  const editorContent = isMainActive
    ? descriptionContent && descriptionContent.content
      ? descriptionContent.content
      : ""
    : doc.content;
  const editorContentJson = isMainActive
    ? descriptionContent && descriptionContent.contentJson
      ? descriptionContent.contentJson
      : null
    : doc.contentJson;
  const editorKey = isMainActive ? "main" : "doc-" + String(doc.activeId);

  return (
    <div className="space-y-3 transition-colors duration-200 ease-out">
      <DocumentTabs
        documents={tabs}
        activeId={tabActiveId}
        canEdit
        busy={documentsBusy}
        onSelect={selectDocument}
        onCreate={createDocument}
        onRename={renameDocument}
        onDelete={deleteDocument}
      />

      <div className="desc-style-main relative">
        {!doc.ready ? (
          <div className="px-4 py-6 text-sm text-gray-400 dark:text-slate-500">
            {doc.failed
              ? t("project.task.documents.loadFailed", "Could not load the document")
              : null}
          </div>
        ) : resolveDescriptionEditor() === "block" ? (
          <BlockEditor
            key={editorKey}
            ref={editorApiRef}
            projectId={projectId}
            taskId={taskId}
            taskName={taskName}
            content={editorContent}
            contentJson={editorContentJson}
            autosaveDebounceMs={QUICK_SAVE_DEBOUNCE}
            deleteFileFromTask={deleteFileFromTask}
            uploadFileToTask={uploadFileToTask}
            saveEditDescriptionEvent={saveEditDescription}
            editable
          />
        ) : (
          <TipTapEditor
            key={editorKey}
            ref={editorApiRef}
            taskId={taskId}
            content={editorContent}
            autosaveDebounceMs={QUICK_SAVE_DEBOUNCE}
            deleteFileFromTask={deleteFileFromTask}
            uploadFileToTask={uploadFileToTask}
            saveEditDescriptionEvent={saveEditDescription}
            editable
          />
        )}
      </div>
    </div>
  );
}

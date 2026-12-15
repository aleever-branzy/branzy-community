import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MdCheck, MdClose, MdErrorOutline } from "react-icons/md";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";
import { FileAttachmentCard } from "../File";

const DRAWIO_ORIGIN = "https://embed.diagrams.net";
const SAVE_DEBOUNCE_MS = 700;

function parseMessage(data) {
  if (!data) return null;
  if (typeof data === "object") return data;
  try {
    return JSON.parse(data);
  } catch (_error) {
    return null;
  }
}

function DiagramEditorModal({ open, fileId, title, editable, onClose }) {
  const { t } = useTranslation();
  const iframeRef = useRef(null);
  const saveTimerRef = useRef(null);
  const pendingXmlRef = useRef(null);
  const saveChainRef = useRef(Promise.resolve());
  const [xml, setXml] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("idle");

  const persistXml = useCallback(async function (nextXml) {
    if (!fileId || !editable) return;
    setStatus("saving");
    await rest.put("/file_content/" + String(fileId), nextXml, {
      headers: { "Content-Type": "application/xml; charset=utf-8" },
    });
    setStatus("saved");
  }, [editable, fileId]);

  const flushPendingSave = useCallback(async function () {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;

    const pending = pendingXmlRef.current;
    pendingXmlRef.current = null;
    await saveChainRef.current;
    if (pending != null) {
      saveChainRef.current = saveChainRef.current.then(function () {
        return persistXml(pending);
      });
      await saveChainRef.current;
    }
  }, [persistXml]);

  const queueSave = useCallback(function (nextXml) {
    if (!editable || typeof nextXml !== "string") return;
    pendingXmlRef.current = nextXml;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(function () {
      saveTimerRef.current = null;
      const pending = pendingXmlRef.current;
      pendingXmlRef.current = null;
      if (pending == null) return;
      saveChainRef.current = saveChainRef.current
        .then(function () { return persistXml(pending); })
        .catch(function () { setStatus("error"); });
    }, SAVE_DEBOUNCE_MS);
  }, [editable, persistXml]);

  const handleClose = useCallback(async function () {
    try {
      await flushPendingSave();
      onClose();
    } catch (_error) {
      setStatus("error");
    }
  }, [flushPendingSave, onClose]);

  useEffect(function () {
    if (!open || !fileId) return undefined;

    let cancelled = false;
    setLoading(true);
    setXml(null);
    setStatus("idle");
    saveChainRef.current = Promise.resolve();
    pendingXmlRef.current = null;

    rest.get("/file_content/" + String(fileId), { responseType: "text" })
      .then(function (response) {
        if (!cancelled) setXml(response.data || "");
      })
      .catch(function () {
        if (!cancelled) setStatus("error");
      })
      .finally(function () {
        if (!cancelled) setLoading(false);
      });

    return function () {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      pendingXmlRef.current = null;
    };
  }, [fileId, open]);

  useEffect(function () {
    if (!open) return undefined;

    function handleMessage(event) {
      if (event.origin !== DRAWIO_ORIGIN) return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;

      const message = parseMessage(event.data);
      if (!message) return;
      if (message.event === "init" && xml != null) {
        iframeRef.current.contentWindow.postMessage(JSON.stringify({
          action: "load",
          xml: xml,
          autosave: editable ? 1 : 0,
          noSaveBtn: 1,
          noExitBtn: 1,
          fit: 1,
        }), DRAWIO_ORIGIN);
      } else if (
        (message.event === "autosave" || message.event === "save") &&
        typeof message.xml === "string"
      ) {
        queueSave(message.xml);
      } else if (message.error) {
        setStatus("error");
      }
    }

    window.addEventListener("message", handleMessage);
    return function () { window.removeEventListener("message", handleMessage); };
  }, [editable, open, queueSave, xml]);

  useEffect(function () {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        void handleClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return function () {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [handleClose, open]);

  if (!open || typeof document === "undefined") return null;

  const editorUrl = DRAWIO_ORIGIN +
    "/?embed=1&proto=json&libraries=1&spin=1&noSaveBtn=1&noExitBtn=1&suppressNewWindows=1" +
    (editable ? "" : "&chrome=0");

  return createPortal(
    <div className="fixed inset-0 z-[11000] flex h-dvh w-screen flex-col bg-white dark:bg-gray-950" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-3 dark:border-gray-800 dark:bg-gray-900">
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-gray-800"
          onClick={function () { void handleClose(); }}
          aria-label={t("components.blockEditor.diagramAttachmentBlock.accessibility.close", "Close diagram")}
          title={t("components.blockEditor.diagramAttachmentBlock.accessibility.close", "Close diagram")}
        >
          <MdClose className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800 dark:text-slate-200">{title || "diagram.drawio"}</div>
        <div className="flex h-6 w-6 items-center justify-center" aria-live="polite">
          {loading || status === "saving" ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" /> : null}
          {status === "saved" ? <MdCheck className="h-5 w-5 text-emerald-500" /> : null}
          {status === "error" ? <MdErrorOutline className="h-5 w-5 text-red-500" /> : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 bg-white dark:bg-gray-950">
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-gray-500 dark:text-slate-400">
            {t("components.blockEditor.diagramAttachmentBlock.states.loading", "Loading diagram…")}
          </div>
        ) : status === "error" && xml == null ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-red-500">
            <MdErrorOutline className="h-8 w-8" />
            <span>{t("components.blockEditor.diagramAttachmentBlock.states.loadError", "Could not load diagram")}</span>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            title={title || "diagram.drawio"}
            src={editorUrl}
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write"
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

export default function DiagramAttachmentBlock({ block, editable, onRemove, onFocus, onRename }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const fileId = block.fileId ? Number(block.fileId) : 0;
  const name = block.name || "diagram.drawio";

  return (
    <>
      <FileAttachmentCard
        id={fileId}
        name={name}
        size={block.size}
        showDownload={true}
        showDelete={editable}
        showRename={editable}
        onDelete={function () { onRemove(block); }}
        onRename={onRename}
        onOpen={function () {
          onFocus();
          if (fileId) setOpen(true);
        }}
        openLabel={t("components.blockEditor.diagramAttachmentBlock.actions.open", "Open diagram")}
        metaText={t("components.blockEditor.diagramAttachmentBlock.hints.edit", "Click to open the editor")}
      />
      <DiagramEditorModal
        open={open}
        fileId={fileId}
        title={name}
        editable={editable}
        onClose={function () { setOpen(false); }}
      />
    </>
  );
}

import React, { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";
import "react-photo-view/dist/react-photo-view.css";
import { PhotoView } from "react-photo-view";
import DragHandle from "./DragHandle.jsx";
import NavigationButton from "./NavigationButton.jsx";
import { HOST } from "../AppConfig";
import {
  MdDownload,
  MdClose,
  MdOndemandVideo,
  MdMoreVert,
  MdDeleteOutline,
  MdOpenInNew,
  MdEdit,
  MdCheck,
} from "react-icons/md";

export function formatBytes(size) {
  const n = typeof size === "string" ? Number(size) : size;
  if (!n || Number.isNaN(n)) return "";
  const i = Math.floor(Math.log(n) / Math.log(1024));
  const units = ["B", "KB", "MB", "GB", "TB"];
  return (n / Math.pow(1024, i)).toFixed(1) + " " + units[i];
}

export function getAttachmentType(mime, fileName) {
  var m = typeof mime === "string" ? mime.toLowerCase() : "";
  if (
    m === "image/png" ||
    m === "image/jpeg" ||
    m === "image/jpg" ||
    m === "image/gif" ||
    m === "image/webp"
  )
    return "image";
  if (m.indexOf("audio/") === 0) return "audio";
  if (m.indexOf("video/") === 0) return "video";

  var n = typeof fileName === "string" ? fileName.toLowerCase() : "";
  if (/\.(png|jpe?g|gif|webp)$/i.test(n)) {
    return "image";
  }
  // Голосовые сообщения (веб-рекордер пишет webm/ogg, native — m4a) — важно
  // проверить раньше video, у них общие расширения (webm/ogg).
  if (/\.(m4a|mp3|wav|aac|flac|opus|amr|weba)$/i.test(n)) {
    return "audio";
  }
  if (/\.(mp4|webm|ogg|ogv|mov|m4v|avi|mkv|3gp|mpeg|mpg)$/i.test(n)) {
    return "video";
  }
  return "file";
}

// files_meta[].kind — единая таксономия вложений (см. бэковый
// services/attachment_kinds.py): photo/video/audio/voice/file. Здесь она
// сводится к четырём способам отрисовки; голосовое рисуется тем же
// плеером, что и аудиофайл. Метка с сервера точнее локального угадывания
// по mime — в частности, webm/ogg сами по себе не говорят, звук это или
// видео, — поэтому kind, если он есть, всегда главнее.
const ATTACHMENT_KIND_TO_TYPE = {
  photo: "image",
  video: "video",
  audio: "audio",
  voice: "audio",
  file: "file",
};

export function getAttachmentTypeFromMeta(meta) {
  const kind = meta && typeof meta.kind === "string" ? meta.kind : "";
  if (ATTACHMENT_KIND_TO_TYPE[kind]) return ATTACHMENT_KIND_TO_TYPE[kind];
  const mime = meta && typeof meta.mime === "string" ? meta.mime : "";
  const name =
    meta && typeof (meta.name || meta.fileName) === "string"
      ? String(meta.name || meta.fileName)
      : "";
  return getAttachmentType(mime, name);
}

async function defaultDownloadAttachment(fileId, fileName) {
  const id = fileId ? Number(fileId) : 0;
  if (!id) return false;

  const resp = await rest.get(`/download_file/${id}`, { responseType: "blob" });

  const link = document.createElement("a");
  link.href = URL.createObjectURL(resp.data);
  link.setAttribute("download", fileName || "file");
  document.body.appendChild(link);
  link.click();
  URL.revokeObjectURL(link.href);
  document.body.removeChild(link);

  return true;
}

async function defaultRenameAttachment(fileId, fileName) {
  const id = fileId ? Number(fileId) : 0;
  if (!id) throw new Error("missing_file_id");

  const response = await rest.post("/rename_file", {
    fileId: id,
    name: fileName,
  });
  return response && response.data && response.data.fileName
    ? response.data.fileName
    : fileName;
}

const FILE_ICON_BY_EXTENSION = {
  ".csv": "csv.png",
  ".doc": "doc.png",
  ".docx": "doc.png",
  ".drawio": "drawio.png",
  ".eml": "eml.png",
  ".gif": "jpeg.png",
  ".jpg": "jpeg.png",
  ".jpeg": "jpeg.png",
  ".json": "json.png",
  ".log": "txt.png",
  ".md": "txt.png",
  ".mp4": "mp4.png",
  ".pdf": "pdf.png",
  ".ppt": "pptx.png",
  ".pptx": "pptx.png",
  ".rar": "rar.png",
  ".sh": "zsh.png",
  ".txt": "txt.png",
  ".xls": "xlsx.png",
  ".xlsx": "xlsx.png",
  ".zip": "zip.png",
  ".zsh": "zsh.png",
};

export function getFileIconUrl(fileName) {
  const cleanName = String(fileName || "").toLowerCase().split(/[?#]/)[0];
  const dot = cleanName.lastIndexOf(".");
  const extension = dot >= 0 ? cleanName.slice(dot) : "";
  const iconName = FILE_ICON_BY_EXTENSION[extension] || "doc.png";
  const host = String(HOST || "").replace(/\/$/, "");
  return host + "/static_files/thumb/" + iconName;
}

function bytesText(sizeBytes, byteLabel) {
  if (sizeBytes === null || sizeBytes === undefined) return "";
  const n = typeof sizeBytes === "string" ? Number(sizeBytes) : sizeBytes;
  if (!n || Number.isNaN(n)) return "";
  return String(n) + " " + byteLabel;
}

const activeCardClass = "scale-[1.06] shadow-lg ring-2 ring-indigo-400/50";
const baseCardClass = [
  "group rounded-xl border border-gray-200 bg-slate-50 shadow-sm",
  "transition-colors transition-transform transition-shadow duration-200 ease-out will-change-transform",
  "hover:bg-slate-100 hover:scale-[1.01] focus-within:scale-[1.005]",
  "dark:border-gray-700 dark:bg-gray-900 dark:hover:bg-gray-800",
].join(" ");

function imageDisplayDimensions(meta) {
  const width = Number(meta && meta.imageWidth);
  const height = Number(meta && meta.imageHeight);
  if (!(width > 0 && height > 0)) return null;
  return { width, height };
}

function chatImageStyle(dimensions) {
  const base = {
    display: "block",
    width: "100%",
    height: "auto",
    maxWidth: "100%",
    objectFit: "contain",
  };
  return dimensions ? base : { ...base, maxHeight: "360px" };
}

function chatImageCardStyle(dimensions) {
  if (!dimensions) return { width: "min(100%, 420px)", maxWidth: "100%" };

  const { width, height } = dimensions;
  const ratio = width / height;
  let displayWidth;

  if (height > width) {
    // Portrait ограничиваем по высоте, а ширину карточки выводим из пропорции.
    displayWidth = Math.min(height, 360) * ratio;
  } else if (width > height) {
    // Landscape ограничиваем по ширине.
    displayWidth = Math.min(width, 420);
  } else {
    displayWidth = Math.min(width, 300);
  }

  return { width: Math.round(displayWidth) + "px", maxWidth: "100%" };
}

function DownloadIconButton(props) {
  const { onClick, disabled = false } = props;
  const { t } = useTranslation();
  const downloadLabel = t("components.file.actions.download", "Download");

  return (
    <NavigationButton
      onClick={onClick}
      disabled={disabled}
      ariaLabel={downloadLabel}
      title={downloadLabel}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 p-0 text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-300 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700"
    >
      <MdDownload className="h-4.5 w-4.5" />
    </NavigationButton>
  );
}

export function AttachmentCornerControls(props) {
  const {
    showDragHandle,
    showDelete,
    onDelete,
    showDownload = false,
    onDownload,
    downloadDisabled = false,
    showOpen = false,
    onOpen,
    openLabel,
    showRename = false,
    onRenameStart,
  } = props;
  const { t } = useTranslation();
  const resolvedOpenLabel = openLabel || t("components.file.actions.open", "Open");
  const dragLabel = t("components.file.actions.drag", "Drag");
  const moreActionsLabel = t("components.file.actions.more", "More actions");
  const renameLabel = t("components.file.actions.rename", "Rename");
  const deleteLabel = t("components.file.actions.delete", "Delete");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;

    function handleOutsideClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [menuOpen]);

  if (!showDragHandle && !showDelete && !showDownload && !showOpen && !showRename) return null;

  return (
    <div className="pointer-events-none absolute left-2 right-2 top-2 z-10 flex items-start justify-between">
      <div className="pointer-events-auto">
        {showDragHandle ? (
          <DragHandle
            data-drag-handle
            className="absolute left-2 top-2"
            title={dragLabel}
            ariaLabel={dragLabel}
          >
            ⋮⋮
          </DragHandle>
        ) : null}
      </div>

      <div
        className="pointer-events-auto flex items-start gap-1"
        onClick={function (event) { event.stopPropagation(); }}
      >
        {showOpen ? (
          <NavigationButton
            onClick={onOpen}
            ariaLabel={resolvedOpenLabel}
            title={resolvedOpenLabel}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 p-0 text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-300 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700"
          >
            <MdOpenInNew className="h-4 w-4" />
          </NavigationButton>
        ) : null}
        {showDownload ? (
          <DownloadIconButton
            onClick={onDownload}
            disabled={downloadDisabled}
          />
        ) : null}
        {showDelete ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-300 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700"
              aria-label={moreActionsLabel}
              title={moreActionsLabel}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <MdMoreVert className="h-5 w-5" />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 top-9 z-30 min-w-32 rounded-lg border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-700 dark:bg-gray-900">
                {showRename ? (
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    onClick={() => {
                      setMenuOpen(false);
                      if (typeof onRenameStart === "function") onRenameStart();
                    }}
                  >
                    <MdEdit className="h-4 w-4" />
                    {renameLabel}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                  onClick={() => {
                    setMenuOpen(false);
                    if (typeof onDelete === "function") onDelete();
                  }}
                >
                  <MdDeleteOutline className="h-4 w-4" />
                  {deleteLabel}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function FileAttachmentCard(props) {
  const {
    id,
    name,
    size,
    thumbSrc,
    metaText,
    showDownload = true,
    onDownload,
    onDownloadSuccess,
    onDownloadError,
    isContextActive = false,

    // new
    showDragHandle = false,
    showDelete = false,
    onDelete,
    onOpen,
    openLabel,
    showRename = showDelete,
    onRename,
  } = props;
  const { t } = useTranslation();
  const resolvedOpenLabel = openLabel || t("components.file.actions.open", "Open");
  const byteLabel = t("components.file.units.bytes", "bytes");
  const saveNameLabel = t("components.file.actions.saveName", "Save file name");
  const saveLabel = t("components.file.actions.save", "Save");

  const fileName = name || "file";
  const [displayName, setDisplayName] = useState(fileName);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(fileName);
  const [isSavingName, setIsSavingName] = useState(false);
  const hasEditor = typeof onOpen === "function";

  useEffect(function () {
    setDisplayName(fileName);
    if (!isRenaming) setRenameValue(fileName);
  }, [fileName, isRenaming]);

  async function handleDownload(event) {
    if (event && typeof event.stopPropagation === "function") event.stopPropagation();
    if (!showDownload) return;

    try {
      if (typeof onDownload === "function") {
        await Promise.resolve(onDownload(id, displayName));
      } else {
        await defaultDownloadAttachment(id, displayName);
      }
      if (typeof onDownloadSuccess === "function") onDownloadSuccess();
    } catch (e) {
      if (typeof onDownloadError === "function") onDownloadError();
    }
  }

  async function saveRename() {
    const nextName = String(renameValue || "").trim();
    if (!nextName || isSavingName) return;
    if (nextName === displayName) {
      setIsRenaming(false);
      return;
    }

    setIsSavingName(true);
    try {
      const result = typeof onRename === "function"
        ? await Promise.resolve(onRename(nextName))
        : await defaultRenameAttachment(id, nextName);
      const savedName = typeof result === "string"
        ? result
        : result && result.fileName
          ? result.fileName
          : nextName;
      setDisplayName(savedName);
      setRenameValue(savedName);
      setIsRenaming(false);
    } catch (_error) {
      // The parent/default request owns the error notification.
    } finally {
      setIsSavingName(false);
    }
  }

  function handlePrimaryAction(event) {
    if (hasEditor) {
      onOpen(event);
    } else if (showDownload) {
      void handleDownload(event);
    }
  }

  function handlePrimaryKeyDown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    handlePrimaryAction(event);
  }

  const iconUrl = getFileIconUrl(displayName);

  return (
    <div
      onClick={handlePrimaryAction}
      onKeyDown={handlePrimaryKeyDown}
      role={hasEditor || showDownload ? "button" : undefined}
      tabIndex={hasEditor || showDownload ? 0 : undefined}
      className={[
        baseCardClass,
        "relative flex w-full max-w-[500px] items-start gap-3 p-3 pr-20",
        hasEditor || showDownload ? "cursor-pointer" : "",
        isContextActive ? activeCardClass : "",
      ]
        .join(" ")
        .trim()}
    >
      <AttachmentCornerControls
        showDragHandle={showDragHandle}
        showDelete={showDelete}
        onDelete={onDelete}
        showDownload={showDownload && !hasEditor}
        onDownload={handleDownload}
        showOpen={hasEditor}
        onOpen={onOpen}
        openLabel={resolvedOpenLabel}
        showRename={showRename}
        onRenameStart={function () {
          setRenameValue(displayName);
          setIsRenaming(true);
        }}
      />

      <div className="shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-slate-100 shadow-sm transition-colors duration-200 dark:border-gray-700 dark:bg-gray-800">
        {thumbSrc || iconUrl ? (
          <img
            src={thumbSrc || iconUrl}
            alt={displayName}
            className="h-16 w-16 object-cover"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1 text-left">
        {isRenaming ? (
          <div
            className="flex min-w-0 items-center gap-2"
            onClick={function (event) { event.stopPropagation(); }}
          >
            <input
              autoFocus
              value={renameValue}
              disabled={isSavingName}
              onChange={function (event) { setRenameValue(event.target.value); }}
              onKeyDown={function (event) {
                if (event.key === "Enter") void saveRename();
                if (event.key === "Escape") setIsRenaming(false);
              }}
              className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-200"
            />
            <button
              type="button"
              aria-label={saveNameLabel}
              title={saveLabel}
              disabled={isSavingName || !String(renameValue || "").trim()}
              onClick={function () { void saveRename(); }}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {isSavingName ? <span className="text-xs">...</span> : <MdCheck className="h-4 w-4" />}
            </button>
          </div>
        ) : (
          <div className="break-all line-clamp-2 text-sm font-semibold text-gray-900 dark:text-slate-300">
            {displayName}
          </div>
        )}
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {metaText || bytesText(size, byteLabel) || formatBytes(size)}
        </div>
      </div>

      <div className="ml-2 flex shrink-0 items-start gap-2">
        {showDownload && !showDelete && !hasEditor ? <DownloadIconButton onClick={handleDownload} /> : null}
      </div>
    </div>
  );
}

export function ImageAttachmentCard(props) {
  const {
    id,
    src,
    previewSrc,
    name,
    size,
    metaText,

    // download
    showDownload = false,
    onDownload,
    onDownloadSuccess,
    onDownloadError,

    // new
    isContextActive = false,
    fullSizePreview = false,
    showDragHandle = false,
    showDelete = false,
    onDelete,
    mediaMeta = null,
    chatAttachment = false,
    // In a chat a photo may be the message itself, rather than an attachment
    // card. Keep the image interactions, but omit card chrome and its file
    // caption in that presentation.
    bare = false,
    // Ячейка коллажа: картинка заполняет всю ячейку (cover) вместо своих пропорций.
    fill = false,
  } = props;
  const { t } = useTranslation();
  const byteLabel = t("components.file.units.bytes", "bytes");

  const fileName = name || "image";
  const [imageUrl, setImageUrl] = useState(null);
  const [thumbUrl, setThumbUrl] = useState(null);

  const fullSrc = src || imageUrl;
  const displaySrc =
    previewSrc || (fullSizePreview ? fullSrc : thumbUrl || fullSrc);
  const lightboxSrc = fullSrc || displaySrc;
  const dimensions = imageDisplayDimensions(mediaMeta);

  const hasFileId = !!(id ? Number(id) : 0);
  const canDownload =
    !!showDownload &&
    (!!hasFileId || !!fullSrc || typeof onDownload === "function");

  async function handleDownload(e) {
    if (e && typeof e.stopPropagation === "function") e.stopPropagation();
    if (!showDownload) return;

    try {
      if (typeof onDownload === "function") {
        await Promise.resolve(onDownload(id, fileName));
      } else if (hasFileId) {
        await defaultDownloadAttachment(id, fileName);
      } else if (fullSrc) {
        const link = document.createElement("a");
        link.href = fullSrc;
        link.setAttribute("download", fileName || "image");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
      if (typeof onDownloadSuccess === "function") onDownloadSuccess();
    } catch (e2) {
      if (typeof onDownloadError === "function") onDownloadError();
    }
  }

  useEffect(() => {
    let alive = true;
    let objUrl = null;

    async function load() {
      const fileId = id ? Number(id) : 0;
      if (!fileId) return;

      try {
        const resp = await rest.get(`/view_image/${fileId}`, {
          responseType: "blob",
        });
        if (!alive) return;
        objUrl = URL.createObjectURL(resp.data);
        setImageUrl(objUrl);
      } catch (e) {
        // ignore
      }
    }

    setImageUrl(null);
    if (!src) load();

    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [id, src]);

  useEffect(() => {
    let alive = true;
    let objUrl = null;

    async function loadThumb() {
      const fileId = id ? Number(id) : 0;
      if (!fileId) return;

      try {
        const resp = await rest.get(`/view_thumb/${fileId}`, {
          responseType: "blob",
        });
        if (!alive) return;
        objUrl = URL.createObjectURL(resp.data);
        setThumbUrl(objUrl);
      } catch (e) {
        // ignore
      }
    }

    setThumbUrl(null);
    if (!previewSrc && !src) loadThumb();

    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [id, previewSrc, src]);

  const content = displaySrc ? (
    <PhotoView src={lightboxSrc}>
      <img
        src={displaySrc}
        alt={fileName}
        width={!fill && dimensions ? dimensions.width : undefined}
        height={!fill && dimensions ? dimensions.height : undefined}
        style={
          fill
            ? { display: "block", width: "100%", height: "100%", objectFit: "cover" }
            : fullSizePreview
            ? { maxHeight: "400px" }
            : chatAttachment
              ? chatImageStyle(dimensions)
              : undefined
        }
        className={[
          fullSizePreview || chatAttachment ? "h-auto" : "h-40",
          chatAttachment ? "cursor-zoom-in" : "w-full cursor-zoom-in object-contain",
        ]
          .join(" ")
          .trim()}
      />
    </PhotoView>
  ) : (
    <div className="h-40 w-full bg-slate-100 dark:bg-slate-800" />
  );

  return (
    <div
      className={[
        bare ? "relative overflow-hidden rounded-xl" : [baseCardClass, "relative overflow-hidden"].join(" "),
        chatAttachment && !fill ? "w-fit max-w-full" : "",
        fill ? "h-full w-full" : "",
        isContextActive ? activeCardClass : "",
      ]
        .join(" ")
        .trim()}
      style={chatAttachment && !fill ? chatImageCardStyle(dimensions) : undefined}
    >
      <AttachmentCornerControls
        showDragHandle={showDragHandle}
        showDelete={showDelete}
        onDelete={onDelete}
        showDownload={canDownload}
        onDownload={handleDownload}
        downloadDisabled={!canDownload}
      />

      {content}

      {!bare ? (
        <div className="px-3 py-2">
          <div className="truncate text-sm font-medium text-gray-900 dark:text-slate-300">
            {fileName}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {metaText || bytesText(size, byteLabel) || formatBytes(size)}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function VideoAttachmentCard(props) {
  const {
    id,
    name,
    size,
    poster,
    localVideoSrc,
    metaText,
    chatAttachment = false,

    // download
    showDownload = false,
    onDownload,
    onDownloadSuccess,
    onDownloadError,

    // ui
    isContextActive = false,

    // new
    showDragHandle = false,
    showDelete = false,
    onDelete,
  } = props;
  const { t } = useTranslation();
  const byteLabel = t("components.file.units.bytes", "bytes");
  const closeLabel = t("components.file.actions.closeVideo", "Close video");
  const loadingLabel = t("components.file.states.videoLoading", "Loading...");
  const loadErrorLabel = t("components.file.states.videoLoadError", "Could not load video");

  const fileName = name || "video";

  const [videoUrl, setVideoUrl] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [failedPoster, setFailedPoster] = useState(null);
  const [previewedVideo, setPreviewedVideo] = useState(null);
  const displayPoster = poster && failedPoster !== poster ? poster : null;
  const videoSrc = localVideoSrc || videoUrl;
  const shouldLoadVideo = !localVideoSrc && (!chatAttachment || !displayPoster || isModalOpen);

  useEffect(() => {
    let alive = true;
    let objUrl = null;

    async function load() {
      const fileId = id ? Number(id) : 0;
      if (!fileId) return;

      setIsLoadingVideo(true);
      try {
        const resp = await rest.get(`/download_file/${fileId}`, {
          responseType: "blob",
        });
        if (!alive) return;
        objUrl = URL.createObjectURL(resp.data);
        setVideoUrl(objUrl);
      } catch (e) {
        // ignore
      } finally {
        if (alive) setIsLoadingVideo(false);
      }
    }

    setVideoUrl(null);
    setIsLoadingVideo(false);
    if (shouldLoadVideo) load();

    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [id, shouldLoadVideo]);

  const handleOpen = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  async function handleDownload() {
    if (!showDownload) return;

    try {
      if (typeof onDownload === "function") {
        await Promise.resolve(onDownload(id, fileName));
      } else {
        await defaultDownloadAttachment(id, fileName);
      }
      if (typeof onDownloadSuccess === "function") onDownloadSuccess();
    } catch (e) {
      if (typeof onDownloadError === "function") onDownloadError();
    }
  }

  return (
    <>
      <div
        className={[
          baseCardClass,
          "relative overflow-hidden",
          isContextActive ? activeCardClass : "",
        ]
          .join(" ")
          .trim()}
      >
        <AttachmentCornerControls
          showDragHandle={showDragHandle}
          showDelete={showDelete}
          onDelete={onDelete}
          showDownload={showDownload}
          onDownload={handleDownload}
        />

        {/* Preview */}
        <button
          type="button"
          className="cursor-pointer relative block w-full overflow-hidden h-40"
          aria-label={`${t("components.file.actions.playVideo", "Play video")}: ${fileName}`}
          onClick={handleOpen}
        >
          {displayPoster ? (
            <img
              src={displayPoster}
              alt=""
              className="h-40 w-full object-cover"
              draggable={false}
              loading={chatAttachment ? "lazy" : undefined}
              onError={() => setFailedPoster(displayPoster)}
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
              <MdOndemandVideo className="h-10 w-10" />
            </span>
          )}
          {chatAttachment && !displayPoster && videoSrc && (
            <video
              key={videoSrc}
              src={videoSrc}
              preload="auto"
              muted
              playsInline
              aria-hidden="true"
              className={`absolute inset-0 h-full w-full object-cover ${previewedVideo === videoSrc ? "" : "opacity-0"}`}
              onLoadedData={() => setPreviewedVideo(videoSrc)}
              onError={() => setPreviewedVideo(null)}
            />
          )}

          <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rounded-full bg-black/55 px-3 py-2 text-white">
              ▶
            </span>
          </span>
        </button>

        {chatAttachment ? (
          metaText && <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{metaText}</div>
        ) : (
          <div className="px-3 py-2">
            <div className="truncate text-sm font-medium text-gray-900 dark:text-slate-300">
              {fileName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {metaText || bytesText(size, byteLabel) || formatBytes(size)}
            </div>

            <div className="mt-2 flex items-center justify-end">
              {showDownload && !showDelete ? (
                <DownloadIconButton onClick={handleDownload} />
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Modal (portal to escape TaskShell stacking context) */}
      {isModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleClose();
            }}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="relative w-full max-w-5xl overflow-hidden rounded-2xl bg-black shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="cursor-pointer absolute right-2 top-2 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/75"
                onClick={handleClose}
                aria-label={closeLabel}
                title={closeLabel}
              >
                <MdClose className="h-5 w-5" />
              </button>

              <div className="aspect-video w-full bg-black">
                {videoSrc ? (
                  <video
                    src={videoSrc}
                    controls
                    autoPlay
                    playsInline
                    className="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-200">
                    {isLoadingVideo ? loadingLabel : loadErrorLabel}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

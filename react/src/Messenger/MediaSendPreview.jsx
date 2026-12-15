import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MdArrowBack, MdAttachFile, MdClose, MdCrop, MdFlip, MdInsertDriveFile,
  MdOndemandVideo, MdRotateRight, MdSend,
} from "react-icons/md";
import { formatBytes, getAttachmentType } from "../Components/File";
import { CROP_RATIOS, FULL_CROP, centeredCrop, editImage, moveCrop, resizeCrop } from "./mediaImageEditing";

const TOOL = "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium hover:bg-white/10 disabled:cursor-default disabled:opacity-40";
const CORNERS = [
  ["tl", "nwse-resize"], ["tr", "nesw-resize"], ["bl", "nesw-resize"], ["br", "nwse-resize"],
];
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function previewType(file) {
  if (file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name)) return "image";
  return getAttachmentType(file.type, file.name);
}

function useObjectUrl(file) {
  const [source, setSource] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSource({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return source?.file === file ? source.url : null;
}

function FileThumbnail({ file }) {
  const source = useObjectUrl(file);
  const [failedSource, setFailedSource] = useState(null);
  return source && source !== failedSource ? (
    <img src={source} alt="" className="h-full w-full object-cover" draggable={false}
      onError={() => setFailedSource(source)} />
  ) : <MdInsertDriveFile className="size-5" aria-hidden="true" />;
}

function VideoPreview({ source, name }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  return failed ? (
    <p role="status" className="px-4 text-center text-sm text-slate-300">{t("mediaPreview.videoFailed")}</p>
  ) : (
    <video src={source} controls playsInline preload="auto" aria-label={name}
      className="h-full w-full object-contain" onError={() => setFailed(true)} />
  );
}

function CropFrame({ rect, ratio, width, height, onChange, disabled }) {
  const { t } = useTranslation();
  const drag = useRef(null);

  function update(start, corner, dx, dy) {
    onChange(corner ? resizeCrop(start, corner, dx, dy, width, height, ratio) : moveCrop(start, dx, dy, width, height));
  }

  function beginDrag(event, corner) {
    if (disabled || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { corner, rect, x: event.clientX, y: event.clientY };
  }

  function dragFrame(event) {
    if (disabled || !event.isPrimary || !drag.current) return;
    const start = drag.current;
    update(start.rect, start.corner, event.clientX - start.x, event.clientY - start.y);
  }

  function handleArrows(event, corner) {
    if (disabled || !Object.hasOwn(ARROWS, event.key)) return;
    event.preventDefault();
    const [x, y] = ARROWS[event.key];
    const step = event.shiftKey ? 10 : 2;
    update(rect, corner, x * step, y * step);
  }

  const pointerEvents = {
    onPointerMove: dragFrame,
    onLostPointerCapture: () => { drag.current = null; },
  };

  return (
    <>
      <button type="button" disabled={disabled} aria-label={t("mediaPreview.moveCrop")}
        className="absolute cursor-move touch-none border-2 border-white outline-offset-[-4px]"
        style={{
          left: `${rect.left * 100}%`, top: `${rect.top * 100}%`,
          width: `${(rect.right - rect.left) * 100}%`, height: `${(rect.bottom - rect.top) * 100}%`,
          boxShadow: "0 0 0 200vmax rgb(0 0 0 / 55%)",
        }}
        onPointerDown={(event) => beginDrag(event, null)} onKeyDown={(event) => handleArrows(event, null)} {...pointerEvents}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 bottom-1/3 border-y border-white/40" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-1/3 left-1/3 border-x border-white/40" />
      </button>
      {CORNERS.map(([corner, cursor]) => (
        <button key={corner} type="button" disabled={disabled} aria-label={t(`mediaPreview.cropCorners.${corner}`)}
          className="absolute z-10 grid size-9 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-full outline-offset-[-7px]"
          style={{ cursor, left: `${(corner.endsWith("l") ? rect.left : rect.right) * 100}%`,
            top: `${(corner.startsWith("t") ? rect.top : rect.bottom) * 100}%` }}
          onPointerDown={(event) => beginDrag(event, corner)} onKeyDown={(event) => handleArrows(event, corner)} {...pointerEvents}>
          <span aria-hidden="true" className="size-3 rounded-full bg-white shadow-sm" />
        </button>
      ))}
    </>
  );
}

function ImagePreview({ source, name, imageRef, onReady, cropRect, cropRatio, onCropChange, busy }) {
  const { t } = useTranslation();
  const stageRef = useRef(null);
  const [area, setArea] = useState(null);
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const observer = new ResizeObserver(([entry]) => setArea(entry.contentRect));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const scale = size && area ? Math.min(area.width / size.width, area.height / size.height) : 0;
  const width = size ? size.width * scale : 0;
  const height = size ? size.height * scale : 0;

  return (
    <div ref={stageRef} className="absolute inset-4 flex items-center justify-center">
      {failed ? (
        <p role="status" className="text-center text-sm text-slate-300">{t("mediaPreview.imageFailed")}</p>
      ) : (
        <div className="relative shrink-0" style={{ width, height }}>
          <img ref={imageRef} src={source} alt={name} draggable={false} className="h-full w-full"
            onLoad={(event) => {
              const image = event.currentTarget;
              setSize({ width: image.naturalWidth, height: image.naturalHeight });
              onReady();
            }}
            onError={() => setFailed(true)} />
          {cropRect && width > 0 && height > 0 && (
            <CropFrame rect={cropRect} ratio={cropRatio} width={width} height={height} onChange={onCropChange} disabled={busy} />
          )}
        </div>
      )}
    </div>
  );
}

export default function MediaSendPreview({ files, captionHtml, sending, onCaptionChange, onAdd, onRemove, onReplace, onClose, onSend }) {
  const { t } = useTranslation();
  const titleId = useId();
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const captionRef = useRef(null);
  const firstCaption = useRef(captionHtml);
  const imageRef = useRef(null);
  const [activeId, setActiveId] = useState(files[0].id);
  const [readyImage, setReadyImage] = useState(null);
  const [cropRect, setCropRect] = useState(null);
  const [cropRatio, setCropRatio] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [originalQuality, setOriginalQuality] = useState(false);
  const { id, file } = files.find((item) => item.id === activeId) ?? files[0];
  const source = useObjectUrl(file);
  const type = previewType(file);
  const canEdit = !!source && readyImage === source;
  const locked = busy || sending;
  const cropping = cropRect !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    captionRef.current.innerHTML = firstCaption.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function back() {
    if (locked) return;
    if (cropping) {
      setCropRect(null);
      setError(false);
    } else onClose();
  }

  function selectCropRatio(ratio) {
    setCropRatio(ratio);
    setCropRect(centeredCrop(imageRef.current.naturalWidth, imageRef.current.naturalHeight, ratio));
  }

  async function applyEdit(action) {
    if (!canEdit || locked) return;
    setBusy(true);
    setError(false);
    try {
      const result = await editImage(file, imageRef.current, action, cropRect ?? FULL_CROP);
      onReplace(id, result);
      setReadyImage(null);
      setCropRect(null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function addFiles(fileList) {
    if (!locked && !cropping && fileList?.length) onAdd(Array.from(fileList));
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-[#111216] text-white backdrop:bg-[#111216]"
      onCancel={(event) => { event.preventDefault(); back(); }}
      onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
      onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files); }}>
      <div className="mx-auto flex h-full min-h-[24rem] w-full max-w-6xl flex-col gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-4 sm:px-6">
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button type="button" className={`${TOOL} justify-self-start`} disabled={locked}
            aria-label={t(cropping ? "mediaPreview.back" : "mediaPreview.close")} onClick={back}>
            {cropping ? <MdArrowBack className="size-5" /> : <MdClose className="size-5" />}
          </button>
          <h1 id={titleId} className="text-base font-semibold">{t(cropping ? "mediaPreview.crop" : "mediaPreview.attachments")}</h1>
          {cropping ? (
            <button type="button" onClick={() => void applyEdit("crop")} disabled={locked || !canEdit}
              className={`${TOOL} justify-self-end text-blue-300`}>{t("mediaPreview.done")}</button>
          ) : (
            <button type="button" onClick={() => inputRef.current.click()} disabled={locked}
              className={`${TOOL} justify-self-end`} aria-label={t("mediaPreview.addFiles")} title={t("mediaPreview.addFiles")}>
              <MdAttachFile className="size-5" />
            </button>
          )}
          <input ref={inputRef} type="file" multiple hidden onChange={(event) => {
            addFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }} />
        </header>

        <div className="relative flex min-h-28 flex-1 items-center justify-center overflow-hidden rounded-2xl bg-black/45 ring-1 ring-white/10">
          {type === "image" && source && (
            <ImagePreview key={source} source={source} name={file.name} imageRef={imageRef} onReady={() => setReadyImage(source)}
              cropRect={cropRect} cropRatio={cropRatio} onCropChange={setCropRect} busy={busy} />
          )}
          {type === "video" && source && <VideoPreview key={source} source={source} name={file.name} />}
          {type !== "image" && type !== "video" && (
            <div className="flex min-w-0 max-w-full flex-col items-center gap-2 p-4 text-sm">
              <MdInsertDriveFile aria-hidden="true" className="size-10 text-slate-300" />
              <span className="max-w-full truncate">{file.name}</span>
              <span className="text-slate-400">{formatBytes(file.size)}</span>
            </div>
          )}
        </div>

        {error && <p role="alert" className="shrink-0 text-center text-sm text-rose-300">{t("mediaPreview.editFailed")}</p>}

        {cropping ? (
          <div className="flex shrink-0 justify-center">
            <div className="flex max-w-full gap-1 overflow-x-auto px-1 py-1" role="group" aria-label={t("mediaPreview.cropRatios")}>
              {[[t("mediaPreview.freeCrop"), null], ...CROP_RATIOS].map(([label, ratio]) => (
                <button key={label} type="button" aria-pressed={cropRatio === ratio} disabled={locked}
                  className={`${TOOL} shrink-0 aria-pressed:bg-white/15 aria-pressed:text-blue-200`}
                  onClick={() => selectCropRatio(ratio)}>{label}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex shrink-0 flex-col gap-2">
            {files.length > 1 && (
              <div className="flex justify-center">
                <div className="flex max-w-full gap-2 overflow-x-auto p-1" role="group" aria-label={t("mediaPreview.attachments")}>
                  {files.map((item) => {
                    const itemType = previewType(item.file);
                    return (
                      <button key={item.id} type="button" disabled={locked} aria-pressed={item.id === id}
                        aria-label={item.file.name} title={item.file.name}
                        className="grid size-12 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-lg bg-white/10 text-slate-300 ring-1 ring-white/10 aria-pressed:ring-2 aria-pressed:ring-blue-400"
                        onClick={() => { setActiveId(item.id); setError(false); }}>
                        {itemType === "image" ? <FileThumbnail file={item.file} /> : itemType === "video" ? (
                          <MdOndemandVideo aria-hidden="true" className="size-5" />
                        ) : <MdInsertDriveFile aria-hidden="true" className="size-5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-1">
              {type === "image" && (
                <>
                  <button type="button" className={TOOL} disabled={!canEdit || locked} onClick={() => selectCropRatio(null)}>
                    <MdCrop className="size-4" />{t("mediaPreview.crop")}
                  </button>
                  <button type="button" className={TOOL} disabled={!canEdit || locked} onClick={() => void applyEdit("rotate")}>
                    <MdRotateRight className="size-4" />{t("mediaPreview.rotate")}
                  </button>
                  <button type="button" className={TOOL} disabled={!canEdit || locked} onClick={() => void applyEdit("flip")}>
                    <MdFlip className="size-4" />{t("mediaPreview.flip")}
                  </button>
                </>
              )}
              <button type="button" className={`${TOOL} text-slate-300`} disabled={locked} onClick={() => { setError(false); onRemove(id); }}>
                <MdClose className="size-4" />{t("mediaPreview.remove")}
              </button>
            </div>
          </div>
        )}

        <footer hidden={cropping} className="mx-auto w-full max-w-3xl shrink-0 space-y-2">
          {files.some((item) => previewType(item.file) === "image") && (
            <label className="inline-flex cursor-pointer items-center gap-2 px-2 text-sm text-slate-300">
              <input type="checkbox" checked={originalQuality} disabled={locked} className="size-4 accent-blue-500"
                onChange={(event) => setOriginalQuality(event.target.checked)} />
              {t("mediaPreview.originalQuality")}
            </label>
          )}
          <div className="flex items-end gap-2 rounded-2xl bg-white/10 p-1.5 ring-1 ring-white/10">
            <div ref={captionRef} role="textbox" aria-multiline="true" aria-label={t("mediaPreview.caption")}
              contentEditable={locked ? false : "plaintext-only"} suppressContentEditableWarning
              data-placeholder={t("mediaPreview.caption")}
              className="max-h-28 min-h-10 min-w-0 flex-1 overflow-y-auto wrap-anywhere whitespace-pre-wrap rounded-xl px-3 py-2.5 text-base leading-5 focus:outline-none empty:before:pointer-events-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]"
              onInput={(event) => onCaptionChange(event.currentTarget.innerHTML)}
              onPaste={(event) => {
                if (!event.clipboardData.files.length) return;
                event.preventDefault();
                addFiles(event.clipboardData.files);
              }} />
            <button type="button" className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl bg-blue-600 hover:bg-blue-500 disabled:cursor-default disabled:opacity-50"
              onClick={() => onSend(originalQuality)} disabled={locked} aria-label={t("mediaPreview.send")} title={t("mediaPreview.send")}>
              <MdSend className="size-5" />
            </button>
          </div>
        </footer>
        {locked && <p role="status" className="shrink-0 text-center text-sm text-slate-300">{t("mediaPreview.preparing")}</p>}
      </div>
    </dialog>
  );
}

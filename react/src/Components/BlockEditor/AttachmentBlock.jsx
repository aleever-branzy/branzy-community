import React, { useEffect, useRef, useState } from "react";
import { MdPause, MdPlayArrow } from "react-icons/md";
import {
  AttachmentCornerControls,
  FileAttachmentCard,
  ImageAttachmentCard,
} from "../File";
import { PhotoProvider } from "react-photo-view";
import rest from "../../http/axios";

function formatTime(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  return Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0");
}

function AudioAttachment({ block, editable, onRemove }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState((block.durationMs || 0) / 1000);
  const [audioUrl, setAudioUrl] = useState("");

  useEffect(function () {
    let alive = true;
    let objectUrl = null;

    async function loadAudio() {
      if (!block.fileId && !block.downloadUrl && !block.url) return;
      const path = block.fileId
        ? "/download_file/" + block.fileId
        : String(block.downloadUrl || block.url || "").replace(/^\/api(?=\/)/, "");
      try {
        const response = await rest.get(path, { responseType: "blob" });
        if (!alive) return;
        objectUrl = URL.createObjectURL(response.data);
        setAudioUrl(objectUrl);
      } catch (_error) {
        if (alive) setAudioUrl("");
      }
    }

    setAudioUrl("");
    loadAudio();
    return function () {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [block.fileId, block.downloadUrl, block.url]);

  useEffect(function () {
    const audio = audioRef.current;
    if (!audio) return undefined;
    function onLoaded() { setDuration(audio.duration || duration); }
    function onTime() { setCurrentTime(audio.currentTime || 0); }
    function onEnded() { setPlaying(false); setCurrentTime(0); }
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return function () {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, [duration]);

  async function toggle(event) {
    event.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      await audio.play().catch(function () {});
      setPlaying(!audio.paused);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  return (
    <div className="relative my-2 flex w-[240px] max-w-full items-center gap-3 rounded-xl border border-gray-200 bg-slate-50 px-3 py-3 dark:border-gray-700 dark:bg-gray-900">
      <AttachmentCornerControls
        showDelete={editable}
        onDelete={function () { onRemove(block); }}
      />
      <audio ref={audioRef} src={audioUrl} preload="metadata" />
      <button
        type="button"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white disabled:cursor-not-allowed disabled:opacity-50"
        onClick={toggle}
        disabled={!audioUrl}
        aria-label={playing ? "Пауза" : "Воспроизвести"}
      >
        {playing ? <MdPause className="h-5 w-5" /> : <MdPlayArrow className="h-5 w-5" />}
      </button>
      <div className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-xs tabular-nums text-gray-500 dark:text-slate-400">{formatTime(currentTime || duration)}</span>
        <div className="h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
          <div className="h-full rounded-full bg-indigo-600" style={{ width: (progress * 100) + "%" }} />
        </div>
      </div>
    </div>
  );
}

export default function AttachmentBlock({ block, editable, onRemove, onFocus, onRename }) {
  if (block.kind === "image") {
    return (
      <div onClick={onFocus}>
        <PhotoProvider>
          <ImageAttachmentCard
            id={block.fileId}
            // Картинка без файла в хранилище (например, ролики из обучающих
            // задач) показывается по публичной ссылке, без авторизованной загрузки.
            src={block.fileId ? undefined : block.previewUrl || block.url || undefined}
            name={block.name || "Изображение"}
            size={block.size}
            fullSizePreview={true}
            showDelete={editable}
            onDelete={function () { onRemove(block); }}
          />
        </PhotoProvider>
      </div>
    );
  }

  if (block.kind === "audio") {
    return <div onClick={onFocus}><AudioAttachment block={block} editable={editable} onRemove={onRemove} /></div>;
  }

  return (
    <div onClick={onFocus}>
      <FileAttachmentCard
        id={block.fileId}
        name={block.name || "Файл"}
        size={block.size}
        showDownload={true}
        showDelete={editable}
        showRename={editable}
        onDelete={function () { onRemove(block); }}
        onRename={onRename}
      />
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdPause, MdPlayArrow } from "react-icons/md";
import rest from "../../http/axios";

function formatTime(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  return Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0");
}

/**
 * Плеер голосового сообщения в ленте чата — веб-аналог native
 * SoundBar/AudioMessagePlayer.tsx. Та же техника загрузки, что у
 * AudioAttachment в Components/BlockEditor/AttachmentBlock.jsx (blob
 * через /download_file/{id}), но read-only — без удаления/фокуса блока.
 */
export default function AudioMessagePlayer({ id, uploading, metaText, trailingMeta = null }) {
  const { t } = useTranslation();
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioUrl, setAudioUrl] = useState("");
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let alive = true;
    let objectUrl = null;

    async function loadAudio() {
      const fileId = id ? Number(id) : 0;
      if (!fileId) return;
      try {
        const response = await rest.get(`/download_file/${fileId}`, { responseType: "blob" });
        if (!alive) return;
        objectUrl = URL.createObjectURL(response.data);
        setAudioUrl(objectUrl);
      } catch (e) {
        if (alive) setLoadError(true);
      }
    }

    setAudioUrl("");
    setLoadError(false);
    loadAudio();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    function onLoaded() {
      setDuration(audio.duration || 0);
    }
    function onTime() {
      setCurrentTime(audio.currentTime || 0);
    }
    function onEnded() {
      // <audio> сам оставляет currentTime на конце дорожки после "ended" —
      // без явного сброса следующий play() стартует с конца и тут же снова
      // "заканчивается", так что кнопка выглядит нерабочей вместо того,
      // чтобы начать сначала.
      audio.currentTime = 0;
      setPlaying(false);
      setCurrentTime(0);
    }
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, [audioUrl]);

  async function toggle(event) {
    if (event && typeof event.stopPropagation === "function") event.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      // Защита на случай, если событие "ended" ещё не долетело до этого
      // клика (redundant с onEnded выше, но не полагаемся на порядок).
      if (audio.ended || (audio.duration > 0 && audio.currentTime >= audio.duration)) {
        audio.currentTime = 0;
      }
      await audio.play().catch(() => {});
      setPlaying(!audio.paused);
    } else {
      audio.pause();
      setPlaying(false);
    }
  }

  // audioUrl появляется сразу по завершении blob-запроса, но <audio> в этот
  // момент ещё не разобрал сам файл — "loadedmetadata" (duration) прилетает
  // чуть позже. Раньше canPlay включался уже на audioUrl, и кнопка успевала
  // выглядеть активной до того, как play() реально мог сработать. Ждём
  // duration > 0 — тот же сигнал готовности, что уже использовался для
  // прогресс-бара.
  const canPlay = !!audioUrl && !loadError && duration > 0;
  const stillLoadingTrack = !uploading && !metaText && !canPlay;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="flex min-h-[60px] w-[240px] max-w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-900">
      <audio ref={audioRef} src={audioUrl} preload="metadata" />
      <button
        type="button"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white disabled:cursor-not-allowed disabled:opacity-50"
        onClick={toggle}
        disabled={!canPlay}
        aria-label={playing ? "Пауза" : "Воспроизвести голосовое сообщение"}
      >
        {stillLoadingTrack ? (
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
        ) : playing ? (
          <MdPause className="h-5 w-5" />
        ) : (
          <MdPlayArrow className="h-5 w-5" />
        )}
      </button>
      <div className="min-w-0 flex-1 space-y-0.5">
        <span className="block text-xs tabular-nums text-gray-500 dark:text-slate-400">
          {uploading || metaText
            ? metaText
            : stillLoadingTrack
              ? t("messenger.soundBar.states.loading", "Loading…")
              : formatTime(currentTime || duration)}
        </span>
        <div className="flex items-center gap-2">
          <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div className="h-full rounded-full bg-indigo-600" style={{ width: `${progress * 100}%` }} />
          </div>
          {trailingMeta ? <span className="pointer-events-none shrink-0 leading-none">{trailingMeta}</span> : null}
        </div>
      </div>
    </div>
  );
}

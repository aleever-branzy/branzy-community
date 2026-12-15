import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  RoomAudioRenderer,
  VideoTrack,
  useParticipants,
  useTracks,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import {
  MicrophoneIcon,
  VideoCameraIcon,
  ComputerDesktopIcon,
  PhoneXMarkIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/solid";
import { useCall } from "./CallContext";

// Экран звонка всегда тёмный, независимо от темы приложения — так принято во
// всех мессенджерах и так меньше слепит на видео.
const CONTROL_BASE =
  "flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-150 disabled:opacity-40";

function participantLabel(p) {
  if (p.name) return p.name;
  try {
    const meta = p.metadata ? JSON.parse(p.metadata) : null;
    if (meta && meta.userName) return String(meta.userName);
  } catch (e) {
    // Метаданные пишет наш бэкенд, но доверять их форме не будем.
  }
  return p.identity;
}

/** Внешний гость: имя он выбрал себе сам, поэтому в интерфейсе он помечен. */
function participantIsGuest(p) {
  try {
    const meta = p.metadata ? JSON.parse(p.metadata) : null;
    return Boolean(meta && meta.isGuest);
  } catch (e) {
    return false;
  }
}

function participantPic(p) {
  try {
    const meta = p.metadata ? JSON.parse(p.metadata) : null;
    return meta && typeof meta.userPic === "string" && meta.userPic ? meta.userPic : null;
  } catch (e) {
    return null;
  }
}

function formatElapsed(totalSec) {
  const s = Math.max(0, totalSec);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = function (v) {
    return String(v).padStart(2, "0");
  };
  return hh > 0 ? hh + ":" + pad(mm) + ":" + pad(ss) : pad(mm) + ":" + pad(ss);
}

/** Размер элемента для раскладки видеосетки: реагирует на ресайз и на смену
 * ориентации, в отличие от window.innerWidth/Height. */
function useElementSize() {
  const ref = React.useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(function () {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(function (entries) {
      const entry = entries[0];
      if (!entry) return;
      const box = entry.contentRect;
      setSize({ width: box.width, height: box.height });
    });
    observer.observe(el);
    return function () {
      observer.disconnect();
    };
  }, []);

  return [ref, size];
}

function useElapsed(connectedAt) {
  const [now, setNow] = useState(function () {
    return Date.now();
  });

  useEffect(
    function () {
      if (!connectedAt) return undefined;
      const timer = setInterval(function () {
        setNow(Date.now());
      }, 1000);
      return function () {
        clearInterval(timer);
      };
    },
    [connectedAt],
  );

  if (!connectedAt) return null;
  return formatElapsed(Math.floor((now - connectedAt) / 1000));
}

function GuestBadge({ className }) {
  const { t } = useTranslation();
  return (
    <span
      className={
        "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950 " +
        (className || "bg-amber-300")
      }
    >
      {t("videoCalls.room.guest", "guest")}
    </span>
  );
}

function Tile({ trackRef, label, isScreen }) {
  const { t } = useTranslation();
  const isGuest = participantIsGuest(trackRef.participant);
  return (
    // h-full обязателен: без заданной высоты <video> занимает свой
    // натуральный размер, грид растягивается под него и закрывает панель
    // управления.
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-[#161C29] ring-1 ring-white/5">
      <VideoTrack
        trackRef={trackRef}
        className="h-full w-full object-cover"
        // Своё видео с камеры зеркалим, демонстрацию экрана — нет.
        style={
          trackRef.participant.isLocal && !isScreen
            ? { transform: "scaleX(-1)" }
            : undefined
        }
      />
      <span className="absolute bottom-2 left-2 flex max-w-[80%] items-center gap-1.5 rounded-md bg-black/60 px-2 py-0.5 text-xs text-slate-100">
        <span className="truncate">{isScreen ? label + " · " + t("videoCalls.room.screen", "screen") : label}</span>
        {isGuest ? <GuestBadge /> : null}
      </span>
    </div>
  );
}

function AvatarBubble({ participant }) {
  const pic = participantPic(participant);
  const label = participantLabel(participant);
  return (
    <div className="flex w-20 flex-col items-center gap-1">
      <div
        className={[
          "flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#1F2839] ring-2",
          participant.isSpeaking ? "ring-emerald-400" : "ring-white/10",
        ].join(" ")}
      >
        {pic ? (
          <img src={pic} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="text-lg font-semibold text-slate-100">
            {label.slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>
      <span className="w-full truncate text-center text-[11px] text-slate-400">{label}</span>
      {participantIsGuest(participant) ? <GuestBadge /> : null}
    </div>
  );
}

export default function CallRoomView({ canMinimize = true }) {
  const {
    phase,
    connectedAt,
    micEnabled,
    cameraEnabled,
    screenShareEnabled,
    leave,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    setMinimized,
  } = useCall();

  const { t } = useTranslation();
  const participants = useParticipants();
  const elapsed = useElapsed(connectedAt);
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: true,
  });

  const screenTracks = useMemo(
    function () {
      return tracks.filter(function (t) {
        return t.source === Track.Source.ScreenShare;
      });
    },
    [tracks],
  );

  const cameraTracks = useMemo(
    function () {
      return tracks.filter(function (t) {
        return t.source === Track.Source.Camera;
      });
    },
    [tracks],
  );

  const audioOnly = useMemo(
    function () {
      const withVideo = new Set(
        cameraTracks.map(function (t) {
          return t.participant.identity;
        }),
      );
      return participants.filter(function (p) {
        return !withVideo.has(p.identity);
      });
    },
    [participants, cameraTracks],
  );

  const [gridRef, gridSize] = useElementSize();
  const sharing = screenTracks.length > 0;
  // Раскладка зависит от формы области под камеры: в портрете (двое участников
  // на узком экране) кладём тайлы друг над другом, в ландшафте — рядом.
  const isPortrait = gridSize.height > gridSize.width;
  const gridColumns =
    cameraTracks.length <= 1
      ? 1
      : cameraTracks.length === 2
        ? isPortrait
          ? 1
          : 2
        : cameraTracks.length <= 4
          ? 2
          : 3;

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-[#0B0F17]">
    <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-[#0B0F17]">
      {/* Воспроизведение звука удалённых участников. Без него в вебе тишина. */}
      <RoomAudioRenderer />

      <div className="flex items-center gap-3 px-4 py-3">
        {canMinimize ? (
          <button
            type="button"
            onClick={function () {
              setMinimized(true);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-200 hover:bg-white/10"
            aria-label={t("videoCalls.room.minimize", "Minimize call")}
            title={t("videoCalls.room.minimize", "Minimize call")}
          >
            <ChevronDownIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          // Свернуть звонок можно только внутри приложения: на странице гостя
          // под свёрнутым звонком нет интерфейса, в который можно уйти.
          <div className="h-9 w-9" />
        )}
        <div className="flex-1 text-center">
          <div className="truncate text-sm font-semibold text-slate-100">
            {t("videoCalls.room.title", "Video call")}
          </div>
          <div className="text-xs text-slate-400">
            {phase === "reconnecting"
              ? t("videoCalls.room.reconnecting", "Reconnecting…")
              : [elapsed, t("videoCalls.room.participantsShort", { count: participants.length, defaultValue: "{{count}} in call" })].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div className="h-9 w-9" />
      </div>

      {/* overflow-hidden — страховка: что бы ни выросло внутри, оно не
          вылезет на панель управления снизу. */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-4 pb-2">
        {sharing ? (
          <div className="min-h-0 flex-1">
            <Tile
              trackRef={screenTracks[0]}
              label={participantLabel(screenTracks[0].participant)}
              isScreen
            />
          </div>
        ) : null}

        {cameraTracks.length > 0 ? (
          <div
            ref={gridRef}
            className={sharing ? "h-32 shrink-0" : "min-h-0 flex-1"}
            style={
              sharing
                ? { display: "flex", gap: "0.5rem", overflowX: "auto" }
                : {
                    display: "grid",
                    gap: "0.5rem",
                    gridTemplateColumns: "repeat(" + gridColumns + ", minmax(0, 1fr))",
                    // Строки делят доступную высоту поровну, а не растут под
                    // натуральный размер видео.
                    gridAutoRows: "minmax(0, 1fr)",
                  }
            }
          >
            {cameraTracks.map(function (trackRef) {
              const key =
                trackRef.participant.identity +
                "-" +
                (trackRef.publication ? trackRef.publication.trackSid : "camera");
              return (
                <div key={key} className={sharing ? "aspect-video h-full shrink-0" : "min-h-0"}>
                  <Tile trackRef={trackRef} label={participantLabel(trackRef.participant)} />
                </div>
              );
            })}
          </div>
        ) : sharing ? null : (
          <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-slate-500">
            {t("videoCalls.room.camerasOff", "Cameras are off")}
          </div>
        )}

        {audioOnly.length > 0 ? (
          <div className="flex shrink-0 flex-wrap justify-center gap-4 py-2">
            {audioOnly.map(function (p) {
              return <AvatarBubble key={p.identity} participant={p} />;
            })}
          </div>
        ) : null}
      </div>

      <div className="relative z-10 flex shrink-0 items-center justify-center gap-3 pb-6 pt-2">
        <button
          type="button"
          onClick={toggleMic}
          title={micEnabled ? t("videoCalls.room.micOff", "Turn microphone off") : t("videoCalls.room.micOn", "Turn microphone on")}
          aria-label={micEnabled ? t("videoCalls.room.micOff", "Turn microphone off") : t("videoCalls.room.micOn", "Turn microphone on")}
          className={[
            CONTROL_BASE,
            micEnabled
              ? "bg-[#1F2839] text-slate-100 hover:bg-[#273248]"
              : "bg-slate-100 text-[#0B0F17] hover:bg-white",
          ].join(" ")}
        >
          <MicrophoneIcon className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          title={cameraEnabled ? t("videoCalls.room.cameraOff", "Turn camera off") : t("videoCalls.room.cameraOn", "Turn camera on")}
          aria-label={cameraEnabled ? t("videoCalls.room.cameraOff", "Turn camera off") : t("videoCalls.room.cameraOn", "Turn camera on")}
          className={[
            CONTROL_BASE,
            cameraEnabled
              ? "bg-[#1F2839] text-slate-100 hover:bg-[#273248]"
              : "bg-slate-100 text-[#0B0F17] hover:bg-white",
          ].join(" ")}
        >
          <VideoCameraIcon className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          title={screenShareEnabled ? t("videoCalls.room.shareStop", "Stop sharing") : t("videoCalls.room.shareStart", "Share screen")}
          aria-label={screenShareEnabled ? t("videoCalls.room.shareStop", "Stop sharing") : t("videoCalls.room.shareStart", "Share screen")}
          aria-pressed={screenShareEnabled}
          className={[
            CONTROL_BASE,
            screenShareEnabled
              ? "bg-indigo-500 text-white hover:bg-indigo-400"
              : "bg-[#1F2839] text-slate-100 hover:bg-[#273248]",
          ].join(" ")}
        >
          <ComputerDesktopIcon className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={leave}
          title={t("videoCalls.room.leave", "Leave call")}
          aria-label={t("videoCalls.room.leave", "Leave call")}
          className={[CONTROL_BASE, "bg-rose-500 text-white hover:bg-rose-400"].join(" ")}
        >
          <PhoneXMarkIcon className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
    </div>
  );
}
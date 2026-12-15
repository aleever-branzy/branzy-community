import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  MicrophoneIcon,
  VideoCameraIcon,
  PhoneXMarkIcon,
  PhoneIcon,
} from "@heroicons/react/24/solid";
import { useCall } from "./CallContext";

function formatElapsed(totalSec) {
  const s = Math.max(0, totalSec);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
}

/**
 * Свёрнутый звонок. Живёт над всем интерфейсом, поэтому по приложению можно
 * ходить, не прерывая разговор — Room при этом не пересоздаётся.
 */
export default function CallPill() {
  const {
    phase,
    minimized,
    connectedAt,
    micEnabled,
    cameraEnabled,
    toggleMic,
    toggleCamera,
    leave,
    setMinimized,
  } = useCall();
  const { t } = useTranslation();
  const [now, setNow] = useState(function () {
    return Date.now();
  });

  const visible = minimized && (phase === "connected" || phase === "reconnecting");

  useEffect(
    function () {
      if (!visible || !connectedAt) return undefined;
      const timer = setInterval(function () {
        setNow(Date.now());
      }, 1000);
      return function () {
        clearInterval(timer);
      };
    },
    [visible, connectedAt],
  );

  if (!visible) return null;

  const elapsed = connectedAt ? formatElapsed(Math.floor((now - connectedAt) / 1000)) : "00:00";

  return (
    <div role="region" aria-label={t("videoCalls.room.title", "Video call")} className="fixed left-1/2 top-3 z-[130] -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-full bg-emerald-700 py-1.5 pl-3 pr-1.5 shadow-lg">
        <button
          type="button"
          onClick={function () {
            setMinimized(false);
          }}
          className="flex items-center gap-2 text-sm font-semibold text-emerald-50"
          title={t("videoCalls.room.returnToCall", "Back to call")}
        >
          <PhoneIcon className="h-4 w-4" aria-hidden="true" />
          {phase === "reconnecting" ? t("videoCalls.room.reconnectingShort", "Reconnecting…") : t("videoCalls.room.pill", { time: elapsed, defaultValue: "Call · {{time}}" })}
        </button>

        <button
          type="button"
          onClick={toggleMic}
          title={micEnabled ? t("videoCalls.room.micOff", "Turn microphone off") : t("videoCalls.room.micOn", "Turn microphone on")}
          aria-label={micEnabled ? t("videoCalls.room.micOff", "Turn microphone off") : t("videoCalls.room.micOn", "Turn microphone on")}
          className={[
            "flex h-7 w-7 items-center justify-center rounded-full",
            micEnabled ? "bg-white/20 text-emerald-50" : "bg-white text-emerald-800",
          ].join(" ")}
        >
          <MicrophoneIcon className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          title={cameraEnabled ? t("videoCalls.room.cameraOff", "Turn camera off") : t("videoCalls.room.cameraOn", "Turn camera on")}
          aria-label={cameraEnabled ? t("videoCalls.room.cameraOff", "Turn camera off") : t("videoCalls.room.cameraOn", "Turn camera on")}
          className={[
            "flex h-7 w-7 items-center justify-center rounded-full",
            cameraEnabled ? "bg-white/20 text-emerald-50" : "bg-white text-emerald-800",
          ].join(" ")}
        >
          <VideoCameraIcon className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={leave}
          title={t("videoCalls.room.leave", "Leave call")}
          aria-label={t("videoCalls.room.leave", "Leave call")}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white hover:bg-rose-400"
        >
          <PhoneXMarkIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

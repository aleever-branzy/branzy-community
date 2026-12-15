import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { RoomContext } from "@livekit/components-react";
import Button from "../Components/Button";
import { CallProvider, useCall } from "./CallContext";
import CallRoomView from "./CallRoomView";
import DeviceSelect from "./DeviceSelect";
import useLocalDevices from "./useLocalDevices";
import { fetchPublicCall } from "./callService";

const GUEST_NAME_KEY = "branzy_guest_name";
const GUEST_NAME_MAX = 60;

// Страница гостя живёт вне тем приложения и всегда тёмная — как экран звонка.
const DARK_LABEL = "text-xs text-slate-400";
const DARK_SELECT =
  "rounded-lg border border-white/15 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100";

function readStoredName() {
  try {
    return (window.localStorage.getItem(GUEST_NAME_KEY) || "").slice(0, GUEST_NAME_MAX);
  } catch (e) {
    return "";
  }
}

function storeName(value) {
  try {
    window.localStorage.setItem(GUEST_NAME_KEY, value);
  } catch (e) {
    // Не смогли запомнить — не повод не пускать в звонок.
  }
}

function Shell({ children }) {
  return (
    <div className="flex h-full min-h-screen w-full items-center justify-center overflow-y-auto bg-[#0B0F17] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-[#141A26] p-6 text-slate-100 shadow-xl ring-1 ring-white/10">
        {children}
      </div>
    </div>
  );
}

/** Ссылка на звонок, открытая без аккаунта Branzy. */
export default function PublicCallPage() {
  return (
    <CallProvider>
      <GuestCallScreen />
    </CallProvider>
  );
}

function GuestCallScreen() {
  const { roomKey } = useParams();
  const { t } = useTranslation();
  const { phase, room, error, openCall, join } = useCall();
  // loading | ready | missing | error
  const [status, setStatus] = useState("loading");
  const [name, setName] = useState(readStoredName);
  const [nameError, setNameError] = useState(false);

  const inCall = Boolean(room) && (phase === "connected" || phase === "reconnecting");
  const connecting = phase === "connecting";
  const devices = useLocalDevices(status === "ready");

  useEffect(
    function () {
      let cancelled = false;
      fetchPublicCall(roomKey)
        .then(function () {
          if (!cancelled) setStatus("ready");
        })
        .catch(function (e) {
          if (!cancelled) setStatus(e.response && e.response.status === 404 ? "missing" : "error");
        });
      return function () {
        cancelled = true;
      };
    },
    [roomKey],
  );

  // Сессию заводим заранее и заново после выхода из звонка.
  useEffect(
    function () {
      if (status === "ready" && phase === "idle") openCall({ roomKey: roomKey, guest: true });
    },
    [status, phase, roomKey, openCall],
  );

  function handleJoin(withVideo) {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(true);
      return;
    }
    storeName(trimmed);
    join({
      video: withVideo,
      guestName: trimmed,
      audioDeviceId: devices.audioDeviceId,
      videoDeviceId: withVideo ? devices.videoDeviceId : undefined,
    });
  }

  if (inCall) {
    return (
      <div className="fixed inset-0 z-[110]">
        <RoomContext.Provider value={room}>
          {/* Сворачивать гостю некуда — под страницей нет приложения. */}
          <CallRoomView canMinimize={false} />
        </RoomContext.Provider>
      </div>
    );
  }

  if (status === "loading") {
    return <Shell>{t("videoCalls.guest.loading", "Loading the call…")}</Shell>;
  }
  if (status !== "ready") {
    return (
      <Shell>
        <h1 className="text-lg font-semibold">
          {status === "missing"
            ? t("videoCalls.errors.notFound", "This call link is no longer valid.")
            : t("videoCalls.errors.join", "Could not connect to the call. Try again.")}
        </h1>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-lg font-semibold">{t("videoCalls.guest.title", "Branzy video call")}</h1>
      <div className="mt-5 flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className={DARK_LABEL}>{t("videoCalls.guest.name", "Your name")}</span>
          <input
            type="text"
            value={name}
            maxLength={GUEST_NAME_MAX}
            aria-invalid={nameError}
            onChange={function (e) {
              setName(e.target.value);
              setNameError(false);
            }}
            className={
              "rounded-lg border bg-transparent px-3 py-2 text-sm text-slate-100 " +
              (nameError ? "border-rose-500" : "border-white/15")
            }
          />
        </label>
        <DeviceSelect
          label={t("videoCalls.prejoin.microphone", "Microphone")}
          value={devices.audioDeviceId}
          devices={devices.audioDevices}
          onChange={devices.setAudioDeviceId}
          emptyLabel={t("videoCalls.prejoin.microphone", "Microphone")}
          labelClassName={DARK_LABEL}
          selectClassName={DARK_SELECT}
        />
        <DeviceSelect
          label={t("videoCalls.prejoin.camera", "Camera")}
          value={devices.videoDeviceId}
          devices={devices.videoDevices}
          onChange={devices.setVideoDeviceId}
          emptyLabel={t("videoCalls.prejoin.camera", "Camera")}
          labelClassName={DARK_LABEL}
          selectClassName={DARK_SELECT}
        />

        {devices.devicesError ? (
          <div className="text-sm text-rose-400">
            {t("videoCalls.errors.devices", "No access to camera and microphone. Allow it in the browser settings.")}
          </div>
        ) : null}
        {error ? <div className="text-sm text-rose-400">{error}</div> : null}

        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            rounded="lg"
            disabled={connecting}
            onClick={function () {
              handleJoin(true);
            }}
          >
            {connecting
              ? t("videoCalls.prejoin.connecting", "Connecting…")
              : t("videoCalls.prejoin.withCamera", "Join with camera")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            rounded="lg"
            className="border-white/20 text-slate-100 hover:bg-white/5 dark:border-white/20"
            disabled={connecting}
            onClick={function () {
              handleJoin(false);
            }}
          >
            {t("videoCalls.prejoin.audioOnly", "Audio only")}
          </Button>
        </div>
      </div>
    </Shell>
  );
}

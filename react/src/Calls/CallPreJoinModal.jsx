import React from "react";
import { useTranslation } from "react-i18next";
import ModalView from "../Components/ModalView";
import Button from "../Components/Button";
import { useCall } from "./CallContext";
import useLocalDevices from "./useLocalDevices";
import DeviceSelect from "./DeviceSelect";

/** Экран перед входом: выбор устройств и вход с камерой или только со звуком. */
export default function CallPreJoinModal() {
  const { phase } = useCall();
  const visible = phase === "prejoin" || phase === "connecting" || phase === "error";
  // Устройства запрашиваются только при открытом окне: иначе браузер спросит
  // доступ к камере сразу при загрузке приложения.
  return visible ? <PreJoinDialog /> : null;
}

function PreJoinDialog() {
  const { phase, error, join, leave } = useCall();
  const { t } = useTranslation();
  const devices = useLocalDevices(true);
  const connecting = phase === "connecting";

  return (
    <ModalView
      title={t("videoCalls.room.title", "Video call")}
      onClose={leave}
      maxWidthClass="sm:max-w-md"
    >
      <div className="flex flex-col gap-4 p-1">
        <DeviceSelect
          label={t("videoCalls.prejoin.microphone", "Microphone")}
          value={devices.audioDeviceId}
          devices={devices.audioDevices}
          onChange={devices.setAudioDeviceId}
          emptyLabel={t("videoCalls.prejoin.microphone", "Microphone")}
        />
        <DeviceSelect
          label={t("videoCalls.prejoin.camera", "Camera")}
          value={devices.videoDeviceId}
          devices={devices.videoDevices}
          onChange={devices.setVideoDeviceId}
          emptyLabel={t("videoCalls.prejoin.camera", "Camera")}
        />

        {devices.devicesError ? (
          <div className="text-sm text-rose-500">
            {t("videoCalls.errors.devices", "No access to camera and microphone. Allow it in the browser settings.")}
          </div>
        ) : null}
        {error ? <div className="text-sm text-rose-500">{error}</div> : null}

        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            rounded="lg"
            disabled={connecting}
            onClick={function () {
              join({
                video: true,
                audioDeviceId: devices.audioDeviceId,
                videoDeviceId: devices.videoDeviceId,
              });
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
            disabled={connecting}
            onClick={function () {
              join({ video: false, audioDeviceId: devices.audioDeviceId });
            }}
          >
            {t("videoCalls.prejoin.audioOnly", "Audio only")}
          </Button>
        </div>
      </div>
    </ModalView>
  );
}

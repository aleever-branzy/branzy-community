import { useEffect, useState } from "react";
import { Room } from "livekit-client";

/**
 * Список микрофонов и камер для pre-join.
 *
 * Выбор устройства на десктопе обязателен: у людей обычно и встроенный
 * микрофон, и гарнитура, и угадывать за них нельзя. Хук общий для внутреннего
 * pre-join и для страницы внешнего гостя — расходиться этим экранам незачем.
 *
 * enabled=false — устройства не запрашиваются вовсе: браузер показывает запрос
 * доступа к камере сразу при вызове, и делать это до открытия экрана нельзя.
 */
export default function useLocalDevices(enabled) {
  const [audioDevices, setAudioDevices] = useState([]);
  const [videoDevices, setVideoDevices] = useState([]);
  const [audioDeviceId, setAudioDeviceId] = useState("");
  const [videoDeviceId, setVideoDeviceId] = useState("");
  const [devicesError, setDevicesError] = useState(null);

  useEffect(
    function () {
      if (!enabled) return undefined;
      let cancelled = false;
      // requestPermissions=true: без выданного доступа браузер отдаёт устройства
      // без названий, и выбрать нужное невозможно.
      Promise.all([
        Room.getLocalDevices("audioinput", true),
        Room.getLocalDevices("videoinput", true),
      ])
        .then(function (result) {
          if (cancelled) return;
          setAudioDevices(result[0] || []);
          setVideoDevices(result[1] || []);
          if (result[0] && result[0][0]) setAudioDeviceId(result[0][0].deviceId);
          if (result[1] && result[1][0]) setVideoDeviceId(result[1][0].deviceId);
        })
        .catch(function () {
          if (!cancelled) {
            setDevicesError(
              "Нет доступа к камере и микрофону. Разрешите его в настройках браузера.",
            );
          }
        });
      return function () {
        cancelled = true;
      };
    },
    [enabled],
  );

  return {
    audioDevices: audioDevices,
    videoDevices: videoDevices,
    audioDeviceId: audioDeviceId,
    videoDeviceId: videoDeviceId,
    setAudioDeviceId: setAudioDeviceId,
    setVideoDeviceId: setVideoDeviceId,
    devicesError: devicesError,
  };
}

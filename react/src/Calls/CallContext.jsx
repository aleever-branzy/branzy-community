import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { fetchCallToken, fetchGuestCallToken } from "./callService";
import { callJoinErrorText } from "./callErrors";
import { setUpdateBlocked } from "../PWA/appUpdate";

const CallContext = createContext(null);

// phase: idle | prejoin | connecting | connected | reconnecting | error

function createRoom({ Room, VideoPresets }) {
  return new Room({
    // Невидимые тайлы отписываются от видео, ненужные слои сервер не шлёт.
    adaptiveStream: true,
    dynacast: true,
    videoCaptureDefaults: { resolution: VideoPresets.h540.resolution },
    audioCaptureDefaults: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    publishDefaults: {
      // Слабый участник получит 180p, остальные — полное качество.
      simulcast: true,
      videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      red: true,
      dtx: true,
    },
  });
}

export function CallProvider({ children }) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState("idle");

  // Во время звонка не предлагаем обновиться и не перезагружаем страницу.
  useEffect(() => {
    setUpdateBlocked(phase !== "idle");
    return () => setUpdateBlocked(false);
  }, [phase]);
  const [session, setSession] = useState(null);
  const [room, setRoom] = useState(null);
  const [minimized, setMinimized] = useState(false);
  const [error, setError] = useState(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [screenShareEnabled, setScreenShareEnabled] = useState(false);
  const [connectedAt, setConnectedAt] = useState(null);

  const roomRef = useRef(null);
  const sessionRef = useRef(null);
  const leavingRef = useRef(false);
  // Идёт join: до его конца комнату рвать нельзя — отмена посреди connect()
  // даёт необработанную ошибку в livekit-client.
  const joiningRef = useRef(false);

  useEffect(
    function () {
      sessionRef.current = session;
    },
    [session],
  );

  const syncLocalMediaFlags = useCallback(function () {
    const current = roomRef.current;
    if (!current) return;
    setMicEnabled(current.localParticipant.isMicrophoneEnabled);
    setCameraEnabled(current.localParticipant.isCameraEnabled);
    setScreenShareEnabled(current.localParticipant.isScreenShareEnabled);
  }, []);

  const teardown = useCallback(async function () {
    const current = roomRef.current;
    roomRef.current = null;
    setRoom(null);
    setConnectedAt(null);
    setScreenShareEnabled(false);
    if (current) {
      current.removeAllListeners();
      try {
        await current.disconnect();
      } catch (e) {
        // Отключение «в никуда» не должно ломать выход из звонка.
      }
    }
  }, []);

  const reset = useCallback(function () {
    setPhase("idle");
    setSession(null);
    setMinimized(false);
    setError(null);
  }, []);

  /** next: { roomKey, guest? } — открывает экран перед входом. */
  const openCall = useCallback(function (next) {
    // Уже в звонке — разворачиваем текущий.
    if (roomRef.current) {
      setMinimized(false);
      return;
    }
    setSession(next);
    setError(null);
    setMinimized(false);
    setPhase("prejoin");
  }, []);

  const join = useCallback(
    async function (options) {
      const opts = options || {};
      const target = sessionRef.current;
      if (!target || roomRef.current || joiningRef.current) return;

      setPhase("connecting");
      setError(null);
      leavingRef.current = false;
      joiningRef.current = true;

      try {
        const data = target.guest
          ? await fetchGuestCallToken(target.roomKey, opts.guestName || "")
          : await fetchCallToken(target.roomKey);
        // Отбой во время получения токена — комнату не создаём вовсе.
        if (leavingRef.current) return;

        const livekit = await import("livekit-client");
        if (leavingRef.current) return;
        const { RoomEvent } = livekit;
        const nextRoom = createRoom(livekit);
        roomRef.current = nextRoom;
        nextRoom
          .on(RoomEvent.Reconnecting, function () {
            setPhase("reconnecting");
          })
          .on(RoomEvent.Reconnected, function () {
            setPhase("connected");
          })
          .on(RoomEvent.LocalTrackPublished, syncLocalMediaFlags)
          .on(RoomEvent.LocalTrackUnpublished, syncLocalMediaFlags)
          .on(RoomEvent.TrackMuted, syncLocalMediaFlags)
          .on(RoomEvent.TrackUnmuted, syncLocalMediaFlags)
          .on(RoomEvent.Disconnected, function () {
            // Внешний обрыв; свой выход обрабатывает leave().
            if (leavingRef.current) return;
            teardown();
            reset();
          });

        await nextRoom.connect(data.url, data.token);
        if (leavingRef.current) {
          await teardown();
          return;
        }
        setRoom(nextRoom);

        // Нет доступа к микрофону или камере — остаёмся в звонке слушателем.
        try {
          if (opts.audioDeviceId) {
            await nextRoom.switchActiveDevice("audioinput", opts.audioDeviceId);
          }
          await nextRoom.localParticipant.setMicrophoneEnabled(true);
        } catch (e) {
          console.warn("Microphone is unavailable", e);
        }
        if (opts.video) {
          try {
            if (opts.videoDeviceId) {
              await nextRoom.switchActiveDevice("videoinput", opts.videoDeviceId);
            }
            await nextRoom.localParticipant.setCameraEnabled(true);
          } catch (e) {
            console.warn("Camera is unavailable", e);
          }
        }
        if (leavingRef.current) {
          await teardown();
          return;
        }
        syncLocalMediaFlags();
        setConnectedAt(Date.now());
        setPhase("connected");
      } catch (err) {
        await teardown();
        // Сами вышли посреди подключения — это отбой, а не ошибка.
        if (leavingRef.current) return;
        setPhase("error");
        setError(callJoinErrorText(err, t));
      } finally {
        joiningRef.current = false;
      }
    },
    [reset, syncLocalMediaFlags, t, teardown],
  );

  const leave = useCallback(
    async function () {
      leavingRef.current = true;
      // Подключение ещё идёт — комнату закроет сам join.
      if (!joiningRef.current) await teardown();
      reset();
    },
    [reset, teardown],
  );

  const toggleDevice = useCallback(
    async function (isOn, turn) {
      const current = roomRef.current;
      if (!current) return;
      try {
        await turn(current.localParticipant, !current.localParticipant[isOn]);
      } catch (e) {
        // Отказ в доступе или закрытый диалог выбора экрана — не ошибка.
      }
      syncLocalMediaFlags();
    },
    [syncLocalMediaFlags],
  );

  const toggleMic = useCallback(
    function () {
      return toggleDevice("isMicrophoneEnabled", function (p, on) {
        return p.setMicrophoneEnabled(on);
      });
    },
    [toggleDevice],
  );
  const toggleCamera = useCallback(
    function () {
      return toggleDevice("isCameraEnabled", function (p, on) {
        return p.setCameraEnabled(on);
      });
    },
    [toggleDevice],
  );
  const toggleScreenShare = useCallback(
    function () {
      return toggleDevice("isScreenShareEnabled", function (p, on) {
        return p.setScreenShareEnabled(on, { audio: true });
      });
    },
    [toggleDevice],
  );

  // Вкладку закрывают или разлогинились — соединение не должно утечь.
  useEffect(
    function () {
      return function () {
        leavingRef.current = true;
        teardown();
      };
    },
    [teardown],
  );

  const value = useMemo(
    function () {
      return {
        phase,
        session,
        room,
        minimized,
        error,
        micEnabled,
        cameraEnabled,
        screenShareEnabled,
        connectedAt,
        openCall,
        join,
        leave,
        setMinimized,
        toggleMic,
        toggleCamera,
        toggleScreenShare,
      };
    },
    [
      phase,
      session,
      room,
      minimized,
      error,
      micEnabled,
      cameraEnabled,
      screenShareEnabled,
      connectedAt,
      openCall,
      join,
      leave,
      toggleMic,
      toggleCamera,
      toggleScreenShare,
    ],
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within CallProvider");
  return ctx;
}

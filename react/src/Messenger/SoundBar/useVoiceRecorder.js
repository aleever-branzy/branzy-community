import { useCallback, useRef, useState } from "react";

// 'starting' — клик уже обработан (UI должен среагировать сразу), но
// getUserMedia ещё не резолвился: permission-prompt браузера может занять
// заметное время (или вообще не показаться, если уже разрешено/запрещено
// раньше) — тот же приём, что и в native_app_branzy/components/SoundBar/useVoiceRecorder.ts.
export const ATTACHMENT_KIND_VOICE = "voice";

const IDLE = "idle";
const STARTING = "starting";
const RECORDING = "recording";

// Chrome/Firefox пишут MediaRecorder только в webm/ogg, Safari — в mp4.
// Расширение важно: /api/add_file пускает файл только по белому списку
// расширений (FILES_PERMISSION_DICT на бэкенде).
function pickMimeType() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return { mimeType: "", extension: "webm" };
  }
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", extension: "webm" },
    { mimeType: "audio/webm", extension: "webm" },
    { mimeType: "audio/mp4", extension: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) return candidate;
  }
  return { mimeType: "", extension: "webm" };
}

/**
 * Запись голосового сообщения через getUserMedia/MediaRecorder — веб-аналог
 * native_app_branzy/components/SoundBar/useVoiceRecorder.ts. Возвращает файл
 * как обычный File, чтобы дальше пройти тем же путём, что и остальные
 * вложения чата (см. isBrowserFile/uploadAttachedFiles в ChatView.jsx).
 */
export function useVoiceRecorder() {
  const [state, setState] = useState(IDLE);
  const [durationMs, setDurationMs] = useState(0);
  const [level, setLevel] = useState(0);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const extensionRef = useRef("webm");
  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const levelRafRef = useRef(null);
  const startingRef = useRef(false);
  const cancelRequestedRef = useRef(false);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setLevel(0);
    setDurationMs(0);
  }, []);

  const trackLevel = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);

    function tick() {
      if (!analyserRef.current) return;
      analyserRef.current.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
      levelRafRef.current = requestAnimationFrame(tick);
    }

    tick();
  }, []);

  const start = useCallback(async () => {
    if (state !== IDLE || startingRef.current) return;
    startingRef.current = true;
    cancelRequestedRef.current = false;
    setState(STARTING);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (cancelRequestedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        setState(IDLE);
        return;
      }
      streamRef.current = stream;

      const { mimeType, extension } = pickMimeType();
      extensionRef.current = extension;
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();

      startTimeRef.current = Date.now();
      timerRef.current = setInterval(() => {
        setDurationMs(Date.now() - startTimeRef.current);
      }, 200);

      // Метрика уровня сигнала для дорожки записи — необязательная красивость,
      // при любой ошибке просто остаёмся без анимации по громкости.
      try {
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        if (AudioContextCtor) {
          const audioContext = new AudioContextCtor();
          const source = audioContext.createMediaStreamSource(stream);
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          audioContextRef.current = audioContext;
          analyserRef.current = analyser;
          trackLevel();
        }
      } catch (e) {
        // ignore
      }

      setState(RECORDING);
    } catch (e) {
      cleanup();
      setState(IDLE);
    } finally {
      startingRef.current = false;
    }
  }, [state, cleanup, trackLevel]);

  const stop = useCallback(() => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (state !== RECORDING || !recorder) {
        resolve(null);
        return;
      }
      const finalDurationMs = Date.now() - startTimeRef.current;
      const mimeType = recorder.mimeType || "audio/webm";
      const extension = extensionRef.current;
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanup();
        setState(IDLE);
        if (!blob || blob.size === 0) {
          resolve(null);
          return;
        }
        const file = new File([blob], `voice-${Date.now()}.${extension}`, { type: mimeType });
        // Запись микрофона и приложенный к сообщению mp3 неразличимы по
        // mime/расширению, а это разные сущности: в мессенджерах голосовое
        // уходит voice-пузырём, трек — аудиофайлом. Намерение знает только
        // отправитель, поэтому помечаем файл здесь и тащим метку
        // до files_meta[].kind (см. uploadAttachedFiles в ChatView.jsx).
        file.attachmentKind = ATTACHMENT_KIND_VOICE;
        resolve({ file, durationMs: finalDurationMs });
      };
      recorder.stop();
    });
  }, [state, cleanup]);

  const cancel = useCallback(() => {
    if (state === IDLE) return;
    if (state === STARTING) {
      // getUserMedia ещё летит — start() подхватит флаг и остановит треки
      // сразу после резолва, до создания MediaRecorder.
      cancelRequestedRef.current = true;
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch (e) {
        // ignore
      }
    }
    cleanup();
    setState(IDLE);
  }, [state, cleanup]);

  return { state, durationMs, level, start, stop, cancel };
}

export default useVoiceRecorder;

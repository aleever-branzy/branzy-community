import rest from "../http/axios";

// Голосовой ввод в чате агента: микрофон -> Soniox по WebSocket -> текст в черновик.
// Тот же коннектор, что у голосового агента: разовый ключ выдаёт наш сервер (/voice/token),
// основной ключ в браузер не попадает. Мост и локальная модель не нужны.
const CHUNK_MS = 250;
const STOP_WAIT_MS = 4000;

// Склеивает ответы Soniox: финальные слова копятся, нефинальные заменяют прежний черновик.
// Служебные метки конца фразы («<end>», «<fin>») в текст не попадают.
function applyTokens(state, tokens) {
  let finalText = state.finalText;
  let draft = "";
  (tokens || []).forEach(function (token) {
    const piece = token.text || "";
    if (/^<[a-z]+>$/.test(piece)) return;
    if (token.is_final) finalText += piece;
    else draft += piece;
  });
  return { finalText, draft };
}

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find(function (type) { return MediaRecorder.isTypeSupported(type); }) || "";
}

function failure(code, cause) {
  const err = new Error(code);
  err.code = code;
  if (cause && cause.name) err.name = cause.name;
  return err;
}

// Запускает запись. onText(text) вызывается с текущим черновиком всей фразы.
// Возвращает { stop(): Promise<string> (итоговый текст), cancel() }.
export async function startVoiceCapture({ onText, onError }) {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw failure("unsupported");

  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  let socket = null;
  let recorder = null;
  let closed = false;
  let finish = null;
  let text = { finalText: "", draft: "" };

  function release() {
    closed = true;
    if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch (e) { /* уже остановлен */ } }
    stream.getTracks().forEach(function (track) { track.stop(); });
    if (socket) { try { socket.close(); } catch (e) { /* уже закрыт */ } }
  }

  let grant;
  try {
    grant = (await rest.post("/voice/token")).data;
  } catch (e) {
    release();
    throw failure(e?.response?.status === 503 ? "voice_unavailable" : "token_failed", e);
  }

  await new Promise(function (resolve, reject) {
    socket = new WebSocket(grant.url, ["soniox-api-key", grant.apiKey]);
    socket.onopen = function () {
      socket.send(JSON.stringify({ ...grant.config, audio_format: "auto" }));
      const mimeType = pickMimeType();
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = function (event) {
        if (event.data.size && socket.readyState === WebSocket.OPEN) socket.send(event.data);
      };
      // Пустое текстовое сообщение — конец потока; Soniox дошлёт оставшиеся слова.
      recorder.onstop = function () { if (socket.readyState === WebSocket.OPEN) socket.send(""); };
      recorder.start(CHUNK_MS);
      resolve();
    };
    socket.onmessage = function (event) {
      let message;
      try { message = JSON.parse(event.data); } catch (e) { return; }
      if (message.error_code) { if (!closed && onError) onError(failure("recognition_failed")); return; }
      text = applyTokens(text, message.tokens);
      if (!closed) onText(text.finalText + text.draft);
      if (message.finished && finish) finish();
    };
    socket.onerror = function () {
      if (!recorder) reject(failure("recognition_failed"));
      else if (!closed && onError) onError(failure("recognition_failed"));
    };
    socket.onclose = function () {
      if (finish) finish();
      else if (!closed && recorder && onError) onError(failure("recognition_failed"));
    };
  }).catch(function (e) { release(); throw e; });

  return {
    // Заканчивает запись, дожидается последних слов и отдаёт итоговый текст.
    stop() {
      return new Promise(function (resolve) {
        let done = false;
        finish = function () {
          if (done) return;
          done = true;
          finish = null;
          const result = text.finalText + text.draft;
          release();
          resolve(result);
        };
        setTimeout(function () { if (finish) finish(); }, STOP_WAIT_MS);
        if (recorder && recorder.state !== "inactive") recorder.stop();
        else finish();
      });
    },
    cancel() {
      finish = null;
      release();
    },
  };
}

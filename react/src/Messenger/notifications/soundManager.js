// Single, per-device sound preference (toggled in Profile -> Notifications).
// Stored in localStorage because sound playback is a client/device concern
// (autoplay policy, device context) rather than a server-side channel like
// mail/web-push.
const STORAGE_KEY = "branzy:sound_enabled";

// Don't stack identical sounds when several events land in the same instant.
const THROTTLE_MS = 300;

const FILES = {
  receive: "recieve.mp3", // incoming message in the open chat while the tab is hidden
  send: "send.mp3", // message sent from the OPEN chat
};

function baseUrl() {
  try {
    return import.meta.env.BASE_URL || "/";
  } catch (e) {
    return "/";
  }
}

export function isSoundEnabled() {
  try {
    // default ON: only an explicit "0" disables it
    return window.localStorage.getItem(STORAGE_KEY) !== "0";
  } catch (e) {
    return true;
  }
}

export function setSoundEnabled(enabled) {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch (e) {
    // ignore storage errors
  }
}

const audioCache = {};
const lastPlayed = {};

function getAudio(name) {
  if (audioCache[name]) return audioCache[name];
  const file = FILES[name];
  if (!file) return null;
  try {
    const audio = new Audio(baseUrl() + "sounds/" + file);
    audio.preload = "auto";
    audio.volume = 0.5;
    audioCache[name] = audio;
    return audio;
  } catch (e) {
    return null;
  }
}

export function playSound(name) {
  if (!FILES[name]) return;

  if (!isSoundEnabled()) return;

  const now = Date.now();
  if (now - (lastPlayed[name] || 0) < THROTTLE_MS) return;
  lastPlayed[name] = now;

  const audio = getAudio(name);
  if (!audio) return;
  try {
    audio.currentTime = 0;
    const p = audio.play();
    // Autoplay can be blocked until the user has interacted with the page —
    // swallow the rejection instead of throwing.
    if (p && typeof p.catch === "function") {
      p.catch(function () {});
    }
  } catch (e) {
    // ignore playback errors
  }
}

// --- Active chat tracking ---------------------------------------------------
let activeChatId = 0;

export function setActiveChatId(id) {
  activeChatId = Number(id || 0) || 0;
}

export function getActiveChatId() {
  return activeChatId;
}

// Чат «прочитывается» только если он открыт И вкладка на экране. Скрытая
// вкладка тоже держит открытый чат, но человек сообщение не видит — для неё
// счётчик непрочитанных, звук и тост должны работать как для закрытого чата.
export function isDocumentVisible() {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

export function isChatEngaged(chatId) {
  const id = Number(chatId || 0) || 0;
  return id > 0 && id === activeChatId && isDocumentVisible();
}

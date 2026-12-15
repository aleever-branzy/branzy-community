// Обновление web-версии: регистрируем service worker, периодически проверяем
// новую сборку и применяем её только по действию пользователя.

const BASE = import.meta.env.BASE_URL || "/web_app/";
const CHECK_INTERVAL_MS = 20 * 60 * 1000;
const RELOAD_GUARD_KEY = "app-update-reload-at";
const RELOAD_GUARD_MS = 60 * 1000;

let registration = null;
let state = { ready: false, blocked: false };
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeAppUpdate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAppUpdateState() {
  return state;
}

export function setUpdateBlocked(blocked) {
  if (state.blocked !== blocked) setState({ blocked });
}

export function applyAppUpdate() {
  const waiting = registration?.waiting;
  // Воркер уже активирован из другой вкладки — достаточно перезагрузиться.
  if (!waiting) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener(
    "controllerchange",
    () => window.location.reload(),
    { once: true },
  );
  waiting.postMessage({ type: "SKIP_WAITING" });
}

// Кусок старой сборки не загрузился (после деплоя его уже нет) — перезагружаемся.
// Отметка времени не даёт зациклиться, если файла нет и в новой.
function reloadOnPreloadError() {
  window.addEventListener("vite:preloadError", () => {
    if (state.blocked || !navigator.onLine) return;
    const last = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    if (Date.now() - last < RELOAD_GUARD_MS) return;
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    window.location.reload();
  });
}

function watchRegistration(reg) {
  // active отсутствует только при самой первой установке — это не обновление.
  if (reg.waiting && reg.active) setState({ ready: true });

  const track = (worker) => {
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && reg.active) setState({ ready: true });
    });
  };
  // Скачивание могло начаться ещё до того, как register() вернулся.
  track(reg.installing);
  reg.addEventListener("updatefound", () => track(reg.installing));
}

function checkForUpdate() {
  if (!registration || !navigator.onLine) return;
  registration.update().catch((error) => {
    console.log("SW update check failed:", error);
  });
}

export function startAppUpdates() {
  reloadOnPreloadError();
  // Посмотреть на плашку без деплоя: в dev открыть страницу с ?update-banner.
  if (import.meta.env.DEV && window.location.search.includes("update-banner")) {
    setState({ ready: true });
  }
  if (!("serviceWorker" in navigator)) return;

  // Смену воркера без нашей кнопки (из другой вкладки) только показываем.
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) setState({ ready: true });
    hadController = true;
  });

  const dev = import.meta.env.DEV;
  navigator.serviceWorker
    .register(`${BASE}${dev ? "dev-sw.js?dev-sw" : "service-worker.js"}`, {
      scope: BASE,
      type: dev ? "module" : "classic",
    })
    .then((reg) => {
      registration = reg;
      watchRegistration(reg);
      checkForUpdate();
      window.setInterval(checkForUpdate, CHECK_INTERVAL_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
      });
      window.addEventListener("online", checkForUpdate);
    })
    .catch((error) => {
      console.log("SW register error:", error);
    });
}

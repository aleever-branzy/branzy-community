import { desktop } from "./desktop/desktopBridge";

// В десктопном приложении адрес API задаёт оболочка.
// Веб-сборка отдаётся с того же домена, что и API, поэтому в проде берём origin страницы:
// так один и тот же билд работает и на branzy.app, и в самостоятельном развёртывании.
// VITE_API_URL переопределяет адрес на этапе сборки.
export const HOST =
  (desktop && desktop.apiHost) ||
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? window.location.origin : "http://localhost:8000");

// Десктопное приложение Branzy (мост встроен): сборки из desktop_branzy/ лежат на сервере в static_files.
const INSTALL_FILES = "https://branzy.app/static_files/install_files";
export const APP_DOWNLOADS = [
  { id: "mac", label: "macOS · Apple Silicon", url: `${INSTALL_FILES}/Branzy-1.0.2-arm64.dmg` },
  { id: "windows", label: "Windows · x64 · beta", url: `${INSTALL_FILES}/Branzy-Setup-1.0.2-x64.exe` },
];

// Показываем только сборку для системы посетителя; если её не распознали — обе.
export function appDownloadsFor(platform) {
  const id = /^mac/i.test(platform) ? "mac" : /^win/i.test(platform) ? "windows" : null;
  return id ? APP_DOWNLOADS.filter((file) => file.id === id) : APP_DOWNLOADS;
}

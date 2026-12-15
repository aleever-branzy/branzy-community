// src/http/axios.js
import axios from "axios";
import createAuthRefreshInterceptor from "axios-auth-refresh";
import { HOST } from "../AppConfig";
import { getCookie } from "./getCookie";
import { desktop, isDesktop } from "../desktop/desktopBridge";

const rest = axios.create({
  // В браузере сессия живёт в cookie; в приложении — Bearer, его подставляет оболочка.
  withCredentials: !isDesktop,
  baseURL: `${HOST}/api`,
});

// ===== Request Interceptor: добавляем CSRF-токен =====
rest.interceptors.request.use(
  (config) => {
    const method = (config.method || "get").toLowerCase();

    // Для небезопасных методов шлём X-CSRF-TOKEN
    // Flask-JWT-Extended ожидает его, если включен JWT_COOKIE_CSRF_PROTECT
    if (
      method !== "get" &&
      method !== "head" &&
      method !== "options" &&
      method !== "trace"
    ) {
      const csrfToken = getCookie("csrf_access_token");
      if (csrfToken) {
        if (!config.headers) {
          config.headers = {};
        }
        config.headers["X-CSRF-TOKEN"] = csrfToken;
      }
    }

    // ВАЖНО: больше НЕ ставим Authorization: Bearer ...
    return config;
  },
  (error) => Promise.reject(error)
);

// ===== Логика обновления access-токена через refresh cookie =====
const refreshAuthLogic = (failedRequest) =>
  isDesktop
    ? desktop.auth.refresh().then((accessToken) => {
        if (!accessToken) return Promise.reject(new Error("no_desktop_session"));
      })
    : axios
    .get(`${HOST}/api/refresh_token`, {
      withCredentials: true, // берёт refresh-token и csrf_refresh_token из cookies
    })
    .then(() => {
      // После refresh сервер выставит новый access-token в cookie.
      // Нам НЕ нужно ничего писать в localStorage или в заголовки.
      return Promise.resolve();
    })
    .catch((error) => {
      console.log("Ошибка при обновлении токена", error);
      return Promise.reject(error);
    });

// Подключаем axios-auth-refresh
createAuthRefreshInterceptor(rest, refreshAuthLogic);

export default rest;

// A deleted account cannot be recovered by refreshing its JWT.
rest.interceptors.response.use(response => response, error => {
  if (error.response?.data?.error === "account_deleted") {
    window.dispatchEvent(new Event("branzy:account-deleted"));
  }
  return Promise.reject(error);
});

// Backend paywall gate (services/paywall.py) — surfaced globally so every
// call site gets the upgrade modal for free instead of a generic error.
rest.interceptors.response.use(response => response, error => {
  if (error.response?.data?.error === "paywall_required") {
    window.dispatchEvent(
      new CustomEvent("branzy:paywall-required", { detail: error.response.data })
    );
  }
  return Promise.reject(error);
});

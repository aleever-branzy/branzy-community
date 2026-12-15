// Единый разбор тела ответа/ошибки API в человекочитаемую строку.
//
// Нужен потому, что тело ошибки не всегда строка: nginx при недоступном
// бэкенде (error_page 502 503 504 на location /api/) отдаёт JSON-объект
// {code, message}, а rate limiter — {error, message}. Если положить такой
// объект напрямую в JSX, React падает с ошибкой #31
// («Objects are not valid as a React child») и корневой ErrorBoundary
// гасит всё приложение вместо показа снекбара.

function pickMessageField(source) {
  if (!source || typeof source !== "object") return "";
  if (typeof source.message === "string" && source.message.trim()) {
    return source.message.trim();
  }
  if (typeof source.error === "string" && source.error.trim()) {
    return source.error.trim();
  }
  if (typeof source.detail === "string" && source.detail.trim()) {
    return source.detail.trim();
  }
  return "";
}

// Тело ответа (строка, JSON-строка или уже разобранный объект) → строка.
export function extractResponseText(data, fallback) {
  var fallbackText = typeof fallback === "string" ? fallback : "";

  if (typeof data === "string") {
    var trimmed = data.trim();
    if (!trimmed) return fallbackText;

    // HTML-страница ошибки от прокси — показывать разметку пользователю нельзя.
    if (trimmed[0] === "<") return fallbackText;

    if (trimmed[0] === "{" || trimmed[0] === "[") {
      try {
        return pickMessageField(JSON.parse(trimmed)) || fallbackText;
      } catch (parseError) {
        return trimmed;
      }
    }

    return trimmed;
  }

  return pickMessageField(data) || fallbackText;
}

// True when the backend rejected the request with the paywall gate
// (services/paywall.py, HTTP 402). The global axios interceptor already
// shows an upgrade modal for this — callers should skip their own
// error snackbar/toast to avoid showing both at once.
export function isPaywallError(error) {
  return Boolean(
    error &&
      error.response &&
      error.response.data &&
      error.response.data.error === "paywall_required",
  );
}

// Ошибка axios → строка.
export function extractErrorText(error, fallback) {
  var fallbackText = typeof fallback === "string" ? fallback : "";
  if (!error) return fallbackText;

  if (
    error.response &&
    typeof error.response.data !== "undefined" &&
    error.response.data !== null
  ) {
    return extractResponseText(error.response.data, fallbackText);
  }

  if (error.request && typeof error.request.response === "string") {
    return extractResponseText(error.request.response, fallbackText);
  }

  return fallbackText;
}

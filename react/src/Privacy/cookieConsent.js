// Общий источник правды о согласии на cookies. Ключ и событие делит лендинг
// (astro_branzy: CookieNotice.astro, GoogleAnalytics.astro) и загрузчик
// Метрики в index.html — их менять только вместе.
export const CONSENT_KEY = "branzy.cookie_consent.v2";

// null — ответа ещё не было, "necessary" | "analytics" — выбор пользователя.
export function readConsent() {
  try {
    return window.localStorage.getItem(CONSENT_KEY);
  } catch (error) {
    return null;
  }
}

export function saveConsent(value) {
  const previousConsent = readConsent();

  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch (error) {
    // Решение действует на этой странице, даже если хранилище заблокировано.
  }

  window.dispatchEvent(
    new CustomEvent("branzy:cookie-consent", {
      detail: { analytics: value === "analytics" },
    }),
  );

  // Сторонний скрипт нельзя надёжно выгрузить. Перезагрузка сразу после
  // отзыва гарантирует, что следующий документ не сделает ни одного запроса
  // в Метрику: сохранённое решение уже "necessary".
  if (previousConsent === "analytics" && value === "necessary") {
    window.location.reload();
  }
}

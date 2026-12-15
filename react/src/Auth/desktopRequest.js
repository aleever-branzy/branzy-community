// Заявка на вход из приложения переживает вход на сайте в sessionStorage.
const KEY = "branzy_desktop_auth_request";

export function saveDesktopRequest(requestId) {
  try { sessionStorage.setItem(KEY, requestId); } catch (e) {}
}

export function clearDesktopRequest() {
  try { sessionStorage.removeItem(KEY); } catch (e) {}
}

export function postLoginPath() {
  let requestId = "";
  try { requestId = sessionStorage.getItem(KEY) || ""; } catch (e) {}
  return requestId
    ? `/web_app/desktop-auth?request_id=${encodeURIComponent(requestId)}`
    : "/web_app";
}

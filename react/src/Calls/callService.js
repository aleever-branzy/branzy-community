import rest from "../http/axios";
import { webOrigin } from "../desktop/desktopBridge";

export async function fetchCalls() {
  const rsp = await rest.get("/calls/");
  return (rsp.data && rsp.data.calls) || [];
}

export async function createCall() {
  const rsp = await rest.post("/calls/");
  return rsp.data.call;
}

export async function deleteCall(roomKey) {
  await rest.delete("/calls/" + encodeURIComponent(roomKey));
}

/** Токен короткоживущий — берётся на каждый вход. */
export async function fetchCallToken(roomKey) {
  const rsp = await rest.post("/calls/" + encodeURIComponent(roomKey) + "/token");
  return rsp.data;
}

export async function fetchPublicCall(roomKey) {
  const rsp = await rest.get("/calls/" + encodeURIComponent(roomKey) + "/public");
  return rsp.data.call;
}

export async function fetchGuestCallToken(roomKey, name) {
  const rsp = await rest.post("/calls/" + encodeURIComponent(roomKey) + "/guest_token", {
    name: name,
  });
  return rsp.data;
}

/**
 * Ссылка для коллег. На проде /call/<key> отдаёт nginx (превью в мессенджерах и
 * переход в /web_app/call/<key>); у dev-сервера такого редиректа нет.
 */
export function buildCallUrl(roomKey) {
  const path = import.meta.env.DEV ? "/web_app/call/" : "/call/";
  return webOrigin() + path + roomKey;
}

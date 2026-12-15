/** Ошибка входа в звонок → строка на языке интерфейса. */
export function callJoinErrorText(error, t) {
  const code = error && error.response && error.response.data && error.response.data.code;
  if (code === "call_not_found") {
    return t("videoCalls.errors.notFound", "This call link is no longer valid.");
  }
  if (code === "calls_not_configured") {
    return t("videoCalls.errors.notConfigured", "Video calls are not configured on the server.");
  }
  return t("videoCalls.errors.join", "Could not connect to the call. Try again.");
}

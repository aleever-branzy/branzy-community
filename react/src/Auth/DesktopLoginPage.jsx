import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { desktop } from "../desktop/desktopBridge";
import AuthLayout from "./AuthLayout";
import { authTitle, authDescription, authPrimary, authBack } from "./authStyles";
import useAuthorizeUser from "./useAuthorizeUser";

// Вход в приложении: аккаунт открывается в системном браузере (там работает
// Google), приложение получает токен по OAuth.
export default function DesktopLoginPage() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const authorizeUser = useAuthorizeUser(setError);

  async function signIn() {
    setBusy(true);
    setError("");
    try {
      await desktop.auth.login();
      authorizeUser({ message: " " }, "desktop");
    } catch (e) {
      const code = e && e.message ? String(e.message) : "";
      // Отмена и повторный запуск входа — не ошибка.
      if (code.indexOf("cancel") < 0) {
        setError(t("auth.desktop.failed", "Could not sign in. Please try again."));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className={authTitle}>{t("auth.desktop.title", "Sign in to Branzy")}</h1>
      <p className={`${authDescription} mb-8`}>
        {t("auth.desktop.subtitle", "We will open your browser to sign in. Then you will return here.")}
      </p>
      <button type="button" disabled={busy} onClick={signIn} className={authPrimary}>
        {busy
          ? t("auth.desktop.waiting", "Waiting for sign-in in the browser…")
          : t("auth.desktop.button", "Sign in with browser")}
      </button>
      {busy ? (
        <button type="button" onClick={() => desktop.auth.cancelLogin()} className={`${authBack} mt-4`}>
          {t("auth.desktopApprove.deny", "Cancel")}
        </button>
      ) : null}
      {error.trim() ? <p className="mt-4 text-sm text-rose-600">{error}</p> : null}
    </AuthLayout>
  );
}

import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";
import AuthLayout from "./AuthLayout";
import { authTitle, authDescription, authPrimary } from "./authStyles";
import { clearDesktopRequest } from "./desktopRequest";

// Страница сайта, куда браузер приходит из десктопного приложения: вошедший
// пользователь подтверждает вход, и браузер возвращается в приложение с кодом.
export default function DesktopAuthPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const requestId = params.get("request_id") || "";
  const [email, setEmail] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");

  useEffect(() => {
    clearDesktopRequest();
    if (!requestId) {
      setFailed(true);
      return;
    }
    rest
      .get(`/oauth/desktop/request/${encodeURIComponent(requestId)}`)
      .then((response) => setEmail(response.data.email))
      .catch(() => setFailed(true));
  }, [requestId]);

  function decide(decision) {
    setBusy(true);
    rest
      .post("/oauth/desktop/approve", { request_id: requestId, decision })
      .then((response) => {
        setDone(decision);
        window.location.href = response.data.redirect_url;
      })
      .catch(() => {
        setBusy(false);
        setFailed(true);
      });
  }

  let body = null;
  if (failed) {
    body = (
      <p className="text-base text-rose-600">
        {t("auth.desktopApprove.invalid", "This sign-in link is invalid or expired. Start sign-in from the app again.")}
      </p>
    );
  } else if (done) {
    body = <p className={authDescription}>{t("auth.desktopApprove.done", "Done. You can return to the app.")}</p>;
  } else if (email) {
    body = (
      <>
        <p className={`${authDescription} mb-8 break-all`}>
          {t("auth.desktopApprove.as", "Allow the app to access your account")}: <b className="text-[#24232d]">{email}</b>
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => decide("deny")}
            className="min-h-12 flex-1 cursor-pointer rounded-lg border border-[#24232d] bg-white px-4 py-3 text-[15px] font-semibold text-[#24232d] hover:bg-[#f4f3f1] disabled:pointer-events-none disabled:opacity-60"
          >
            {t("auth.desktopApprove.deny", "Cancel")}
          </button>
          <button type="button" disabled={busy} onClick={() => decide("allow")} className={`${authPrimary} flex-1`}>
            {t("auth.desktopApprove.allow", "Allow")}
          </button>
        </div>
      </>
    );
  }

  return (
    <AuthLayout>
      <h1 className={authTitle}>{t("auth.desktopApprove.title", "Sign in to the Branzy app")}</h1>
      {body}
    </AuthLayout>
  );
}

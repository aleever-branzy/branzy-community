import React, { useCallback, useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

const DELETE_ACCOUNT_ERROR_DEFAULTS = {
  loadFailed: "Unable to load your data summary. Please retry.",
  rateLimited: "Too many attempts. Please try again later.",
  codeFailed: "Unable to send the code. Check your email verification and try again.",
  previewChanged: "Your data has changed. Review the updated list and confirm again.",
  invalidConfirmation: "Incorrect password or code, or the code has expired.",
  deleteFailed: "Unable to confirm deletion. Check your connection and try again.",
};

const DELETE_ACCOUNT_ACTION_DEFAULTS = {
  retry: "Retry",
  sendCode: "Send code",
  resend: "Resend code",
  sending: "Sending…",
  submit: "Delete account",
  deleting: "Deleting…",
};
import { ArrowLeftIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import AppContext from "../Context/AppContext";
import rest from "../http/axios";

export default function DeleteAccountPage() {
  const { t } = useTranslation();
  const { logoutUserEvent } = useContext(AppContext);
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await rest.get("/account/deletion-preview");
      setPreview(data);
    } catch (_) {
      setError("loadFailed");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function sendCode() {
    setSending(true);
    setError("");
    try {
      await rest.post("/account/deletion-code");
      setSent(true);
    } catch (err) {
      setError(err.response?.status === 429 ? "rateLimited" : "codeFailed");
    } finally {
      setSending(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || loading || !preview || confirmation !== "DELETE") return;
    setBusy(true);
    setError("");
    try {
      await rest.post("/account/delete", {
        password, code, confirmation, revision: preview.revision,
      }, { skipAuthRefresh: true });
      setCompleted(true);
      logoutUserEvent();
      navigate("/web_app/welcome", { replace: true });
    } catch (err) {
      const reason = err.response?.data?.error;
      if (reason === "account_deleted") {
        logoutUserEvent();
        navigate("/web_app/welcome", { replace: true });
        return;
      }
      setError(err.response?.status === 429 ? "rateLimited" :
        reason === "preview_changed" ? "previewChanged" :
        reason === "invalid_confirmation" ? "invalidConfirmation" : "deleteFailed");
      if (reason === "preview_changed") {
        setConfirmation("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white";
  const buttonClass = "rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:hover:bg-slate-800";
  return (
    <div className="mobile-nav-clearance min-h-full bg-slate-50 px-6 py-8 text-slate-900 dark:bg-gray-900 dark:text-slate-100 sm:px-9">
      <div className="mx-auto max-w-3xl">
        <Link to="/web_app/profile" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
          <ArrowLeftIcon className="h-4 w-4" />{t("globalSettings.deleteAccountPage.navigation.back", "Back to profile")}
        </Link>
        <h1 className="mt-6 text-2xl font-semibold">{t("globalSettings.deleteAccountPage.header.title", "Delete account")}</h1>
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800/60 sm:p-8">
          <div className="flex items-start gap-3 rounded-xl bg-red-50 p-4 text-red-900 dark:bg-red-950/30 dark:text-red-200">
            <ExclamationTriangleIcon className="h-6 w-6 shrink-0" />
            <p className="text-sm leading-6">{t("globalSettings.deleteAccountPage.header.warning", "Account deletion is permanent. You will lose access on all devices. Registering again will not restore your data.")}</p>
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">{t(`globalSettings.deleteAccountPage.errors.${error}`, { defaultValue: DELETE_ACCOUNT_ERROR_DEFAULTS[error] || "Something went wrong" })}</p>}
          {loading ? <p role="status" className="mt-6">{t("globalSettings.deleteAccountPage.states.loading", "Checking related data…")}</p> : !preview ? (
            <button type="button" onClick={load} className={buttonClass + " mt-4"}>{t("globalSettings.deleteAccountPage.actions.retry", "Retry")}</button>
          ) : (
            <>
              <h2 className="mt-6 font-semibold">{t("globalSettings.deleteAccountPage.data.removed", "What will be deleted")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{t("globalSettings.deleteAccountPage.data.personalData", "Your profile details, avatar, sign-in credentials, push subscriptions and personal integrations.")}</p>
              <p className="mt-2 text-sm leading-6">{t("globalSettings.deleteAccountPage.data.summary", { defaultValue: "Projects without other members: {{projects}}. Tasks: {{tasks}}. Their messages and attachments will also be deleted.", projects: preview.projects.length, tasks: preview.tasks })}</p>
              {preview.projects.length > 0 && <ul className="mt-3 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm">{preview.projects.map(p => <li key={p.id}>{p.name}</li>)}</ul>}
              <h2 className="mt-6 font-semibold">{t("globalSettings.deleteAccountPage.data.retained", "What will remain")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{t("globalSettings.deleteAccountPage.data.sharedData", "Projects with other members and their tasks and files remain unchanged. Independent chats, messages and meetings remain. History will show a deleted user. Shared project ownership is not transferred automatically.")}</p>
              {preview.sharedProjects.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{preview.sharedProjects.map(p => <li key={p.id}>{p.name}</li>)}</ul>}
              <form onSubmit={submit} className="mt-8 space-y-5 border-t border-slate-200 pt-6 dark:border-slate-700">
                <fieldset disabled={busy || completed} className="space-y-5 disabled:opacity-60">
                  {preview.confirmationMethod === "password" ? (
                    <label className="block text-sm font-medium">{t("globalSettings.deleteAccountPage.confirmation.password", "Current password")}
                      <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={inputClass} />
                    </label>
                  ) : preview.canSendCode ? (
                    <div>
                      <p className="mb-3 text-sm">{t("globalSettings.deleteAccountPage.confirmation.emailHint", "Confirm deletion with a code sent to your verified account email.")}</p>
                      <button type="button" disabled={sending} onClick={sendCode} className={buttonClass}>{t(`globalSettings.deleteAccountPage.actions.${sending ? "sending" : sent ? "resend" : "sendCode"}`, { defaultValue: DELETE_ACCOUNT_ACTION_DEFAULTS[sending ? "sending" : sent ? "resend" : "sendCode"] })}</button>
                      {sent && <p role="status" className="mt-2 text-sm">{t("globalSettings.deleteAccountPage.confirmation.codeSent", "Code sent. It expires in 10 minutes.")}</p>}
                      <label className="mt-4 block text-sm font-medium">{t("globalSettings.deleteAccountPage.confirmation.code", "Email code")}
                        <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} className={inputClass} />
                      </label>
                    </div>
                  ) : <p className="text-sm text-amber-700 dark:text-amber-300">{t("globalSettings.deleteAccountPage.confirmation.verifyEmail", "Verify your email in your profile or set a password, then return to this page.")}</p>}
                  <label className="block text-sm font-medium">{t("globalSettings.deleteAccountPage.confirmation.confirmation", "Type DELETE to confirm deletion")}
                    <input autoComplete="off" spellCheck={false} required pattern="DELETE" value={confirmation} onChange={e => setConfirmation(e.target.value)} className={inputClass} />
                  </label>
                  <button type="submit" disabled={confirmation !== "DELETE" || (preview.confirmationMethod === "password" ? !password : !preview.canSendCode || code.length !== 6)} className="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
                    {t(`globalSettings.deleteAccountPage.actions.${busy ? "deleting" : "submit"}`, { defaultValue: DELETE_ACCOUNT_ACTION_DEFAULTS[busy ? "deleting" : "submit"] })}
                  </button>
                </fieldset>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

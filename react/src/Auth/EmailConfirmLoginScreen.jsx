import axios from "axios";
import { authTitle, authDescription, authBack, authField, authPrimary } from "./authStyles";
import React, { useEffect, useState } from "react";
import { HOST } from "../AppConfig";
import { useTranslation } from "react-i18next";
import { extractErrorText } from "../utils/errorText";
import EmailCodeInput from "./EmailCodeInput";

export default function EmailConfirmLoginScreen({ showSnackbar, authorizeUserEvent, onBack }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState("email");
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [codeError, setCodeError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (!resendIn) return undefined;
    const timer = window.setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  async function sendCode() {
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      showSnackbar(t("auth.emailConfirmLoginScreen.notifications.invalidEmail", "Enter a valid email"), "error");
      return;
    }
    if (isResending || resendIn > 0) return;
    setIsResending(true);
    try {
      const response = await axios.post(`${HOST}/api/login/email-code`, { email: email.trim().toLowerCase(), challengeId }, { withCredentials: true });
      const data = response.data || {};
      setChallengeId(data.challengeId || challengeId);
      setResendIn(Number(data.retryAfter || 60));
      setCode("");
      setCodeError("");
      setStep("code");
    } catch (error) {
      const responseData = error?.response?.data;
      if (error?.response?.status === 404) {
        showSnackbar(t("auth.emailConfirmLoginScreen.notifications.accountNotFound", "No account found with this email"), "error");
      } else {
        showSnackbar(responseData?.message || extractErrorText(error, t("auth.emailConfirmLoginScreen.notifications.restoreError", "Unable to send the email. Please try again later")), "error");
      }
      if (responseData?.retryAfter) setResendIn(Number(responseData.retryAfter));
    } finally {
      setIsResending(false);
    }
  }

  async function verifyCode(nextCode = code) {
    if (String(nextCode).length !== 6 || isSubmitting) return;
    setIsSubmitting(true);
    setCodeError("");
    try {
      const response = await axios.post(`${HOST}/api/login/verify-email-code`, { email: email.trim().toLowerCase(), challengeId, code: nextCode }, { withCredentials: true });
      authorizeUserEvent?.(response.data);
    } catch (error) {
      setCodeError(error?.response?.data?.message || extractErrorText(error, t("auth.emailConfirmLoginScreen.notifications.invalidCode", "The code is incorrect")));
      setCode("");
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (step === "email") void sendCode();
    else void verifyCode();
  }

  function goBack() {
    if (isSubmitting || isResending) return;
    if (step === "code") {
      setStep("email");
      setCode("");
      return;
    }
    onBack?.();
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <button
          type="button"
          className={authBack}
          onClick={goBack}
          disabled={isSubmitting || isResending}
        >
          {t("auth.emailConfirmLoginScreen.actions.back", "Back")}
        </button>

        <h1 className={authTitle}>
          {t("auth.emailConfirmLoginScreen.header.title", "Sign in via email confirmation")}
        </h1>
        <p className={authDescription}>
          {step === "code"
            ? t("auth.emailConfirmLoginScreen.header.codeDescription", "Enter the 6-digit code we sent to {{email}}.", { email })
            : t("auth.emailConfirmLoginScreen.header.description", "We'll send a code so you can sign in without a password.")}
        </p>
      </div>

      {step === "email" ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="restore-email" className="block text-sm font-medium mb-1 text-slate-700">
              {t("auth.emailConfirmLoginScreen.fields.email", "Email")}
            </label>
            <input
              id="restore-email"
              type="email"
              autoFocus
              className={authField}
              maxLength={80}
              placeholder={t("auth.emailConfirmLoginScreen.fields.emailPlaceholder", "Enter your email")}
              onChange={(event) => setEmail(event.target.value)}
              value={email}
              disabled={isResending}
              required
            />
          </div>

          <button
            type="submit"
            className={authPrimary}
            disabled={isResending}
          >
            <span>{t("auth.emailConfirmLoginScreen.actions.submit", "Send code")}</span>
            {isResending ? (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-100 border-t-transparent" aria-hidden="true" />
            ) : null}
          </button>
        </form>
      ) : (
        <EmailCodeInput value={code} onChange={setCode} onSubmit={verifyCode} onResend={sendCode} resendIn={resendIn} isResending={isResending} disabled={isSubmitting} error={codeError} />
      )}
    </div>
  );
}

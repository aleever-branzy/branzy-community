import axios from "axios";
import { authTitle, authDescription, authBack, authField, authPrimary } from "./authStyles";
import React, { useEffect, useState } from "react";
import { HOST } from "../AppConfig";
import { useTranslation } from "react-i18next";
import { trackMetaRegistration, trackGaEvent } from "../UsefullFunctions";
import { extractErrorText } from "../utils/errorText";
import { getAppLanguage } from "../i18n/i18n";
import EmailCodeInput from "./EmailCodeInput";

export default function SignUpScreen({ showSnackbar, authorizeUserEvent, onBack }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [pass1, setPass1] = useState("");
  const [pass2, setPass2] = useState("");
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  // Шаги: email → emailCode → password → name.
  const [step, setStep] = useState("email");
  const [verificationToken, setVerificationToken] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [codeError, setCodeError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [signupResponseData, setSignupResponseData] = useState(null);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  useEffect(() => {
    if (!resendIn) return undefined;
    const timer = window.setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  function validateEmail() {
    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      showSnackbar(t("auth.signUpScreen.errors.invalidEmail", "Enter a valid email"), "error"); return false;
    }
    return true;
  }

  function validatePassword() {
    if (!pass1 || pass1.length < 6) {
      showSnackbar(t("auth.signUpScreen.errors.passwordTooShort", "Password must be at least 6 characters long"), "error"); return false;
    }
    if (pass1 !== pass2) {
      showSnackbar(t("auth.signUpScreen.errors.passwordsMismatch", "The entered passwords do not match"), "error"); return false;
    }
    return true;
  }

  function validateName() {
    if (!firstName.trim() || !secondName.trim()) {
      showSnackbar(t("auth.signUpScreen.errors.namePartsRequired", "Enter your first and last name"), "error"); return false;
    }
    if (firstName.trim().length > 50 || secondName.trim().length > 50) {
      showSnackbar(t("auth.signUpScreen.errors.nameTooLong", "First and last name must be no longer than 50 characters each"), "error"); return false;
    }
    return true;
  }

  async function sendVerificationCode() {
    if (isResending || resendIn > 0) return;
    setIsResending(true); setCodeError("");
    try {
      const response = await axios.post(`${HOST}/api/signup/email-code`, { email: email.trim().toLowerCase(), challengeId, language: getAppLanguage() }, { withCredentials: true });
      const data = response.data || {};
      setChallengeId(data.challengeId || challengeId);
      setResendIn(Number(data.retryAfter || 60));
      setCode("");
      setStep("emailCode");
      showSnackbar(t("auth.signUpScreen.notifications.codeSent", "We sent a 6-digit code to your email"));
    } catch (error) {
      const responseData = error?.response?.data;
      showSnackbar(responseData?.message || extractErrorText(error, t("auth.signUpScreen.errors.codeSendFailed", "Unable to send the confirmation code")), "error");
      if (responseData?.retryAfter) setResendIn(Number(responseData.retryAfter));
    } finally { setIsResending(false); }
  }

  async function verifyEmailCode(nextCode = code) {
    if (String(nextCode).length !== 6 || isSubmitting) return;
    setIsSubmitting(true); setCodeError("");
    try {
      const response = await axios.post(`${HOST}/api/signup/verify-email`, { email: email.trim().toLowerCase(), challengeId, code: nextCode }, { withCredentials: true });
      setVerificationToken(response.data?.verificationToken || challengeId);
      setStep("password");
    } catch (error) {
      setCodeError(error?.response?.data?.message || extractErrorText(error, t("auth.signUpScreen.errors.invalidCode", "The code is incorrect")));
      setCode("");
    } finally { setIsSubmitting(false); }
  }

  async function submitSignup() {
    if (isSubmitting || !validateName()) return;
    setIsSubmitting(true);
    try {
      const response = await axios.post(`${HOST}/api/sign_up`, { email: email.trim().toLowerCase(), password: pass1, firstName: firstName.trim(), secondName: secondName.trim(), verificationToken, language: getAppLanguage(), acceptUserPolicy: true }, { withCredentials: true });
      // Аккаунт уже создан и сессия установлена (cookie), но заходим в
      // приложение только после шага аватара + экрана благодарности.
      setSignupResponseData(response.data);
      setStep("avatar");
    } catch (error) {
      showSnackbar(extractErrorText(error, t("auth.signUpScreen.errors.requestFailed", "Registration error")), "error");
    } finally { setIsSubmitting(false); }
  }

  async function handleAvatarSelected(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || isUploadingAvatar) return;
    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("userPic", file, file.name);
      const response = await axios.post(`${HOST}/api/update_user_pic`, formData, { withCredentials: true });
      setAvatarUrl(response.data?.imgPath || "");
      setStep("success");
    } catch (error) {
      showSnackbar(extractErrorText(error, t("auth.signUpScreen.errors.avatarUploadFailed", "Unable to upload the photo")), "error");
    } finally { setIsUploadingAvatar(false); }
  }

  function skipAvatar() {
    if (isUploadingAvatar) return;
    setStep("success");
  }

  function finishSignup() {
    // Конверсия Meta — по кнопке финального экрана «Спасибо за регистрацию».
    trackMetaRegistration("email");
    trackGaEvent("sign_up", { method: "email" });
    authorizeUserEvent?.(signupResponseData);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (step === "email") { if (validateEmail()) sendVerificationCode(); }
    else if (step === "emailCode") verifyEmailCode();
    else if (step === "password") { if (validatePassword()) setStep("name"); }
    else if (step === "name") submitSignup();
  }

  function goBack() {
    if (isSubmitting || isResending || isUploadingAvatar) return;
    if (step === "avatar" || step === "success") return;
    if (step === "name") { setStep("password"); return; }
    if (step === "password") { setStep("emailCode"); return; }
    if (step === "emailCode") { setStep("email"); setCode(""); return; }
    onBack?.();
  }

  const headerDescription =
    step === "emailCode" ? t("auth.signUpScreen.header.codeDescription", "Enter the 6-digit code we sent to {{email}}.", { email })
    : step === "password" ? t("auth.signUpScreen.header.passwordDescription", "Create a password for your account.")
    : step === "name" ? t("auth.signUpScreen.header.nameDescription", "Tell us your first and last name so other users know who they are communicating with.")
    : t("auth.signUpScreen.header.description", "Create a Branzy account with email to start working with tasks and boards right away.");

  const isResultStep = step === "avatar" || step === "success";

  return <div className="w-full space-y-6">
    {!isResultStep ? <div>
      <button type="button" className={authBack} onClick={goBack} disabled={isSubmitting || isResending}>{step === "email" ? t("auth.signUpScreen.actions.backToLogin", "Back to sign in") : t("auth.signUpScreen.actions.back", "Back")}</button>
      <h1 className={authTitle}>{t("auth.signUpScreen.header.title", "Quick sign up")}</h1>
      <p className={authDescription}>{headerDescription}</p>
    </div> : null}
    {step === "avatar" ? (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-2xl font-semibold text-gray-600">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            (firstName.trim().charAt(0) || "?").toUpperCase()
          )}
          {isUploadingAvatar ? (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70">
              <span className="text-xs text-slate-500">{t("auth.signUpScreen.states.submitting", "Please wait...")}</span>
            </div>
          ) : null}
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{t("auth.signUpScreen.header.avatarTitle", "Add a profile photo")}</h1>
        <p className="text-sm text-slate-500">{t("auth.signUpScreen.header.avatarDescription", "Help your teammates recognize you. You can always change it later.")}</p>
        <label className={authPrimary}>
          {t("auth.signUpScreen.actions.choosePhoto", "Choose photo")}
          <input type="file" accept="image/*" className="hidden" onChange={handleAvatarSelected} disabled={isUploadingAvatar} />
        </label>
        <button type="button" className="cursor-pointer text-sm text-slate-500 hover:text-slate-800 disabled:opacity-60" onClick={skipAvatar} disabled={isUploadingAvatar}>{t("auth.signUpScreen.actions.skip", "Skip")}</button>
      </div>
    ) : step === "success" ? (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{t("auth.signUpScreen.success.title", "Thanks for signing up to Branzy!")}</h1>
        <p className="text-sm text-slate-500">{t("auth.signUpScreen.success.description", "Explore tasks and meetings to get comfortable faster and unlock all the app's features.")}</p>
        <button type="button" onClick={finishSignup} className={authPrimary}>{t("auth.signUpScreen.actions.next", "Next")}</button>
      </div>
    ) : (
      <form onSubmit={handleSubmit} className="space-y-4">
        {step === "email" ? <>
          <label className="block text-sm font-medium text-slate-700">{t("auth.signUpScreen.fields.email", "Email")}<input id="signup-email" type="email" autoComplete="email" maxLength={80} placeholder={t("auth.signUpScreen.fields.emailPlaceholder", "you@example.com")} className={`mt-1 ${authField}`} value={email} onChange={(e) => setEmail(e.target.value)} disabled={isResending} required /></label>
        </> : step === "emailCode" ? <EmailCodeInput value={code} onChange={setCode} onSubmit={verifyEmailCode} onResend={sendVerificationCode} resendIn={resendIn} isResending={isResending} disabled={isSubmitting} error={codeError} /> : step === "password" ? <>
          <label className="block text-sm font-medium text-slate-700">{t("auth.signUpScreen.fields.password", "Password")}<input type="password" autoComplete="new-password" maxLength={80} placeholder={t("auth.signUpScreen.fields.passwordPlaceholder", "Create a password")} className={`mt-1 ${authField}`} value={pass1} onChange={(e) => setPass1(e.target.value)} disabled={isSubmitting} required /></label>
          <label className="block text-sm font-medium text-slate-700">{t("auth.signUpScreen.fields.passwordRepeat", "Repeat password")}<input type="password" autoComplete="new-password" maxLength={80} placeholder={t("auth.signUpScreen.fields.passwordRepeatPlaceholder", "Repeat password")} className={`mt-1 ${authField}`} value={pass2} onChange={(e) => setPass2(e.target.value)} disabled={isSubmitting} required /></label>
        </> : <>
          <label className="block text-sm font-medium text-slate-700">{t("auth.signUpScreen.fields.firstName", "First name")}<input id="signup-first-name" type="text" autoComplete="given-name" maxLength={50} className={`mt-1 ${authField}`} value={firstName} onChange={(e) => setFirstName(e.target.value)} disabled={isSubmitting} required /></label>
          <label className="block text-sm font-medium text-slate-700">{t("auth.signUpScreen.fields.secondName", "Last name")}<input id="signup-second-name" type="text" autoComplete="family-name" maxLength={50} className={`mt-1 ${authField}`} value={secondName} onChange={(e) => setSecondName(e.target.value)} disabled={isSubmitting} required /></label>
        </>}
        {step !== "emailCode" ? <button type="submit" disabled={isSubmitting || isResending} className={`mt-2 ${authPrimary}`}>{isSubmitting || isResending ? t("auth.signUpScreen.states.submitting", "Please wait...") : step === "name" ? t("auth.signUpScreen.actions.submit", "Sign up") : t("auth.signUpScreen.actions.continue", "Continue")}</button> : null}
      </form>
    )}
  </div>;
}

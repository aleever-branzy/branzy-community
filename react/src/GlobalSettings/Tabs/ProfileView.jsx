import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import UserImage from "../UserImage";
import { Link } from "react-router-dom";
import rest from "../../http/axios";
import Button from "../../Components/Button";
import AutoResizeTextarea from "../../Components/AutoResizeTextarea";
import { getAppLanguage, setAppLanguage } from "../../i18n/i18n";
import { LANGUAGES } from "../../i18n/languages";
import EmailCodeInput from "../../Auth/EmailCodeInput";

import {
  MdLockOpen as LockOpenIcon,
  MdEmail as EmailIcon,
  MdEdit as EditIcon,
  MdCheck as CheckIcon,
  MdBusiness as BusinessIcon,
} from "react-icons/md";

import {
  PRIMARY_COLORS,
  getPrimaryColorSwatch,
  getStoredPrimaryColor,
  setPrimaryColor,
} from "../../utils/primaryColor";

const THEME_STORAGE_KEY = "theme-mode";

function getInitialMode(currentUser) {
  if (currentUser && ["light", "dark", "system"].includes(currentUser.theme)) {
    return currentUser.theme;
  }

  if (typeof window === "undefined") {
    return "dark";
  }

  var stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return stored === "light" || stored === "dark" || stored === "system"
    ? stored
    : "dark";
}

function applyTheme(mode) {
  if (typeof window === "undefined") {
    return;
  }

  var root = document.documentElement;
  var prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

  if (mode === "dark") {
    root.classList.add("dark");
  } else if (mode === "light") {
    root.classList.remove("dark");
  } else if (prefersDark.matches) {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  window.localStorage.setItem(THEME_STORAGE_KEY, mode);
}

function ProfileAppearanceSettings(props) {
  const { t } = useTranslation();
  var [mode, setMode] = useState(function () {
    return getInitialMode(props.currentUser);
  });
  var [isChangingLanguage, setIsChangingLanguage] = useState(false);
  var [primaryColor, setPrimaryColorState] = useState(getStoredPrimaryColor);
  var language = getAppLanguage();

  useEffect(
    function () {
      applyTheme(mode);
    },
    [mode],
  );

  useEffect(
    function () {
      if (typeof window === "undefined") return;

      var mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      function handleChange() {
        if (mode === "system") {
          applyTheme("system");
        }
      }

      mediaQuery.addEventListener("change", handleChange);
      return function () {
        mediaQuery.removeEventListener("change", handleChange);
      };
    },
    [mode],
  );

  function handleChangePrimaryColor(name) {
    setPrimaryColorState(setPrimaryColor(name));
  }

  function handleChangeMode(nextMode) {
    setMode(nextMode);
    applyTheme(nextMode);
    props.updateUserProfileEvent({ theme: nextMode });
    rest.post("/update_theme", { theme: nextMode }).catch(function () {});
  }

  async function handleChangeLanguage(nextLanguage) {
    if (nextLanguage === language || isChangingLanguage) return;

    setIsChangingLanguage(true);
    try {
      await setAppLanguage(nextLanguage);
      props.updateUserProfileEvent({ language: nextLanguage });
      rest.post("/update_language", { language: nextLanguage }).catch(function () {});
    } finally {
      setIsChangingLanguage(false);
    }
  }

  function buttonBase(isActive) {
    return (
      "flex flex-col items-center justify-center gap-2 rounded-xl border px-4 py-3 " +
      "cursor-pointer transition shadow-sm " +
      (isActive
        ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/40"
        : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900")
    );
  }

  function languageButtonBase(isActive) {
    return (
      "cursor-pointer inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-medium border transition " +
      (isActive
        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200"
        : "border-gray-300 text-gray-700 bg-white dark:border-gray-700 dark:text-gray-200 dark:bg-gray-900")
    );
  }

  return (
    <>
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.profileView.appearance.title", "Appearance")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.profileView.appearance.subtitle", "Choose a theme: light, dark, or automatic (as in the OS).")}
          </p>
        </div>

        <div className="md:col-span-2">
          <div className="grid max-w-xl grid-cols-3 gap-3">
            <button
              type="button"
              onClick={function () { handleChangeMode("system"); }}
              className={buttonBase(mode === "system")}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-xl dark:bg-gray-800">
                <span role="img" aria-label={t("globalSettings.profileView.appearance.system.aria", "System theme")}>🖥️</span>
              </div>
              <span className="text-xs font-medium text-gray-800 dark:text-gray-100">
                {t("globalSettings.profileView.appearance.system.label", "As in OS")}
              </span>
              <span className="text-[11px] text-center leading-tight text-gray-500 dark:text-gray-400">
                {t("globalSettings.profileView.appearance.system.description", "Theme changes with system settings")}
              </span>
            </button>

            <button
              type="button"
              onClick={function () { handleChangeMode("light"); }}
              className={buttonBase(mode === "light")}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-yellow-50 text-xl dark:bg-gray-800">
                <span role="img" aria-label={t("globalSettings.profileView.appearance.light.aria", "Light theme")}>☀️</span>
              </div>
              <span className="text-xs font-medium text-gray-800 dark:text-gray-100">
                {t("globalSettings.profileView.appearance.light.label", "Light")}
              </span>
              <span className="text-[11px] text-center leading-tight text-gray-500 dark:text-gray-400">
                {t("globalSettings.profileView.appearance.light.description", "White background, dark text")}
              </span>
            </button>

            <button
              type="button"
              onClick={function () { handleChangeMode("dark"); }}
              className={buttonBase(mode === "dark")}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 text-xl text-white dark:bg-gray-800">
                <span role="img" aria-label={t("globalSettings.profileView.appearance.dark.aria", "Dark theme")}>🌙</span>
              </div>
              <span className="text-xs font-medium text-gray-800 dark:text-gray-100">
                {t("globalSettings.profileView.appearance.dark.label", "Dark")}
              </span>
              <span className="text-[11px] text-center leading-tight text-gray-500 dark:text-gray-400">
                {t("globalSettings.profileView.appearance.dark.description", "Dark background, light text")}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.profileView.primaryColor.title", "Primary color")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.profileView.primaryColor.subtitle", "Color of buttons and interface accents.")}
          </p>
        </div>

        <div className="md:col-span-2 flex flex-wrap items-start gap-3">
          {Object.keys(PRIMARY_COLORS).map(function (name) {
            var active = primaryColor === name;
            var label = t("globalSettings.profileView.primaryColor." + name, name);
            return (
              <button
                key={name}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={active}
                onClick={function () { handleChangePrimaryColor(name); }}
                className={
                  "flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 transition " +
                  (active ? "border-gray-900 dark:border-white" : "border-transparent hover:scale-110")
                }
              >
                <span
                  className="h-7 w-7 rounded-full border border-black/10"
                  style={{ backgroundColor: getPrimaryColorSwatch(name) }}
                />
              </button>
            );
          })}

          <div className="mt-2 flex w-full max-w-sm flex-col gap-2 rounded-2xl bg-indigo-50 p-4 dark:bg-gray-900">
            <div className="max-w-[80%] self-start rounded-2xl border border-transparent bg-white p-2 px-3 text-sm text-gray-900 shadow-sm dark:border-gray-700/70 dark:bg-gray-800 dark:text-slate-200 dark:shadow-none">
              {t("globalSettings.profileView.primaryColor.previewIncoming", "Hi! How is the task going?")}
            </div>
            <div className="max-w-[80%] self-end rounded-2xl border border-transparent bg-indigo-600 p-2 px-3 text-sm text-white shadow-sm dark:border-indigo-600 dark:bg-indigo-500 dark:shadow-none">
              {t("globalSettings.profileView.primaryColor.previewOutgoing", "Almost done, will send soon.")}
            </div>
          </div>
        </div>
      </div>

      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.profileView.language.title", "Interface language")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.profileView.language.subtitle", "Choose the language to use in Branzy.")}
          </p>
        </div>

        <div className="md:col-span-2 flex items-start">
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map(function (item) {
              return (
                <button
                  key={item.code}
                  type="button"
                  className={languageButtonBase(language === item.code)}
                  onClick={function () { void handleChangeLanguage(item.code); }}
                  disabled={isChangingLanguage}
                >
                  {item.flag} {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

// Первая вкладка настроек — персональная информация, пароль, статус личных
// интеграций и выход из аккаунта. Раньше жила инлайном внутри
// Profile/ProfileView.jsx (теперь Profile/SettingsView.jsx).
export default function ProfileView(props) {
  const { t } = useTranslation();
  const [isSendingVerification, setIsSendingVerification] = useState(false);
  const [verificationEmailSent, setVerificationEmailSent] = useState(false);
  const [isProfileEditing, setIsProfileEditing] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isEmailEditing, setIsEmailEditing] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [emailValue, setEmailValue] = useState("");
  const [emailVerification, setEmailVerification] = useState(null);
  const [emailCode, setEmailCode] = useState("");
  const [emailCodeError, setEmailCodeError] = useState("");
  const [emailResendIn, setEmailResendIn] = useState(0);
  const [aboutMeValue, setAboutMeValue] = useState("");
  const firstNameInputRef = useRef(null);
  const {
    currentUser,
    firstName,
    setFirstName,
    secondName,
    setSecondName,
    updateUserProfileEvent,
    onSubmitProfile,
    onRequestLogout,
    showSnackbar,
    saveNewPassword,
    pass1,
    pass2,
    setPass1,
    setPass2,
  } = props;

  function isEmailVerified(value) {
    return value === true || value === 1 || value === "1" || value === "true";
  }

  const emailVerified =
    isEmailVerified(currentUser.emailVerified) ||
    isEmailVerified(currentUser.email_verified);

  useEffect(function () {
    if (!emailResendIn) return undefined;
    const timer = window.setInterval(function () {
      setEmailResendIn(function (value) { return Math.max(0, value - 1); });
    }, 1000);
    return function () { window.clearInterval(timer); };
  }, [emailResendIn]);

  useEffect(function () {
    let active = true;

    function syncEmailVerification() {
      rest
        .get("/user_info")
        .then(function (response) {
          if (!active || !response || !response.data) return;
          updateUserProfileEvent({
            emailVerified:
              isEmailVerified(response.data.emailVerified) ||
              isEmailVerified(response.data.email_verified),
          });
        })
        .catch(function () {});
    }

    window.addEventListener("focus", syncEmailVerification);
    return function () {
      active = false;
      window.removeEventListener("focus", syncEmailVerification);
    };
  }, []);

  useEffect(
    function () {
      if (!isProfileEditing) return;
      if (firstNameInputRef.current) firstNameInputRef.current.focus();
    },
    [isProfileEditing],
  );

  function startProfileEditing() {
    setAboutMeValue(String(currentUser.aboutMe || currentUser.about_me || ""));
    setIsProfileEditing(true);
  }

  async function saveProfile() {
    if (
      isSavingProfile ||
      !String(firstName || "").trim() ||
      !String(secondName || "").trim() ||
      String(aboutMeValue || "").trim().length > 2000
    ) {
      return;
    }

    setIsSavingProfile(true);
    try {
      await onSubmitProfile(
        { preventDefault: function () {} },
        {
          aboutMe: String(aboutMeValue || "").trim(),
        },
      );
      setIsProfileEditing(false);
    } catch {
      // onSubmitProfile already shows the error snackbar.
    } finally {
      setIsSavingProfile(false);
    }
  }

  function startEmailEditing() {
    setEmailValue(String(currentUser.email || ""));
    setIsEmailEditing(true);
  }

  async function saveEmail() {
    const email = String(emailValue || "").trim().toLowerCase();
    if (!email || isSavingEmail) return;

    if (email === String(currentUser.email || "").trim().toLowerCase()) {
      setIsEmailEditing(false);
      return;
    }

    setIsSavingEmail(true);
    try {
      const response = await rest.post("/request_email_verification", { email: email });
      const data = response && response.data ? response.data : {};
      setEmailVerification({ email: email, challengeId: data.challengeId || "" });
      setEmailCode("");
      setEmailCodeError("");
      setEmailResendIn(Number(data.retryAfter || 60));
      setIsEmailEditing(false);
    } catch (error) {
      const data = error && error.response ? error.response.data : null;
      const message =
        (data && (data.message || (typeof data === "string" ? data : null))) ||
        t(
          "settings.profile.emailChange.error",
          "Unable to save the email",
        );
      showSnackbar(message);
    } finally {
      setIsSavingEmail(false);
    }
  }

  async function resendEmailVerification() {
    if (isSendingVerification || emailResendIn > 0 || emailVerified) return;

    setIsSendingVerification(true);
    try {
      const response = await rest.post("/request_email_verification", {
        email: emailVerification ? emailVerification.email : currentUser.email,
      });
      const data = response && response.data ? response.data : {};
      setEmailVerification({
        email: emailVerification ? emailVerification.email : currentUser.email,
        challengeId: data.challengeId || "",
      });
      setEmailCode("");
      setEmailCodeError("");
      setEmailResendIn(Number(data.retryAfter || 60));
      showSnackbar(
        (response && response.data && response.data.message) ||
          t(
            "settings.profile.emailVerification.sent",
            "A verification email has been sent",
          ),
      );
    } catch (error) {
      const message =
        error && error.response && error.response.data
          ? error.response.data.message || error.response.data
          : t(
              "settings.profile.emailVerification.error",
              "Unable to send the verification email",
            );
      showSnackbar(message);
    } finally {
      setIsSendingVerification(false);
    }
  }

  async function verifyProfileEmailCode(nextCode) {
    if (!emailVerification || String(nextCode || "").length !== 6 || isSendingVerification) return;
    setIsSendingVerification(true);
    setEmailCodeError("");
    try {
      const response = await rest.post("/verify_email", {
        email: emailVerification.email,
        challengeId: emailVerification.challengeId,
        code: nextCode,
      });
      const data = response && response.data ? response.data : {};
      updateUserProfileEvent({ email: data.email || emailVerification.email, emailVerified: true });
      setEmailVerification(null);
      setEmailCode("");
      setVerificationEmailSent(false);
    } catch (error) {
      const data = error && error.response ? error.response.data : null;
      setEmailCodeError((data && data.message) || t("settings.profile.emailVerification.invalidCode", "The code is incorrect"));
      setEmailCode("");
    } finally { setIsSendingVerification(false); }
  }

  return (
    <div className="divide-y divide-gray-200 dark:divide-white/10">
      {/* Профиль: карточка пользователя в стиле native-приложения */}
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div
          className="md:col-span-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/40"
        >
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="shrink-0">
              <UserImage
                showSnackbar={function (msg) {
                  showSnackbar(msg);
                }}
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {"ID: " + String(currentUser.id || "")}
              </p>
              {isProfileEditing ? (
                <div className="mt-3 grid grid-cols-1 items-center gap-x-4 gap-y-3 sm:grid-cols-[120px_1fr]">
                  <label htmlFor="profile-first-name" className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    {t("globalSettings.profileView.profile.firstNameLabel", "First name")}
                  </label>
                  <input
                    id="profile-first-name"
                    ref={firstNameInputRef}
                    type="text"
                    autoComplete="given-name"
                    maxLength={50}
                    value={firstName || ""}
                    onChange={function (e) {
                      setFirstName(e.target.value);
                    }}
                    className="min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
                    placeholder={t("globalSettings.profileView.profile.firstNamePlaceholder", "First name")}
                  />

                  <label htmlFor="profile-second-name" className="text-sm font-medium text-gray-500 dark:text-gray-400">
                    {t("globalSettings.profileView.profile.secondNameLabel", "Last name")}
                  </label>
                  <input
                    id="profile-second-name"
                    type="text"
                    autoComplete="family-name"
                    maxLength={50}
                    value={secondName || ""}
                    onChange={function (e) {
                      setSecondName(e.target.value);
                    }}
                    className="min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
                    placeholder={t("globalSettings.profileView.profile.secondNamePlaceholder", "Last name")}
                  />

                  <span className="self-start pt-2 text-sm font-medium text-gray-500 dark:text-gray-400">
                    {t("globalSettings.profileView.profile.aboutMeLabel", "About me")}
                  </span>
                  <AutoResizeTextarea
                    minRows={4}
                    maxLength={2000}
                    value={aboutMeValue}
                    disabled={isSavingProfile}
                    onChange={setAboutMeValue}
                    placeholder={t("globalSettings.profileView.profile.aboutMePlaceholder", "Tell us a little about yourself")}
                    className="min-h-10 w-full max-w-none min-w-0 resize-none overflow-hidden rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm leading-5 text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
                  />

                  <div className="hidden sm:block" />
                  <button
                    type="button"
                    aria-label={t("globalSettings.profileView.profile.saveProfile", "Save profile")}
                    onClick={saveProfile}
                    disabled={
                      isSavingProfile ||
                      !String(firstName || "").trim() ||
                      !String(secondName || "").trim()
                    }
                    className="inline-flex min-h-10 w-fit shrink-0 items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                  >
                    {isSavingProfile ? (
                      <span className="text-xs">...</span>
                    ) : (
                      t("globalSettings.profileView.profile.saveProfile", "Save profile")
                    )}
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-2 flex items-start gap-2">
                    <h1 className="min-w-0 max-w-full break-words text-2xl font-semibold text-gray-900 dark:text-slate-300">
                      {currentUser.fullName ||
                        [currentUser.firstName || currentUser.name, currentUser.secondName]
                          .filter(Boolean)
                          .join(" ") ||
                        currentUser.name ||
                        "—"}
                    </h1>
                    <button
                      type="button"
                      aria-label={t("globalSettings.profileView.profile.editProfile", "Edit profile")}
                      onClick={startProfileEditing}
                      className="mt-1 shrink-0 cursor-pointer text-gray-500 transition-colors hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400"
                    >
                      <EditIcon className="h-5 w-5" />
                    </button>
                  </div>
                  {String(currentUser.companyName || "").trim() ? (
                    <div className="mt-1 flex items-center gap-1.5">
                      <BusinessIcon className="h-4 w-4 shrink-0 text-gray-400 dark:text-gray-500" />
                      <p className="min-w-0 truncate text-sm text-gray-500 dark:text-gray-400">
                        {String(currentUser.companyName || "").trim()}
                      </p>
                    </div>
                  ) : null}
                  <div className="mt-3 flex w-fit max-w-full items-start gap-2">
                    <p
                      className={
                        "min-w-0 max-w-[400px] whitespace-pre-wrap break-words text-sm leading-5 " +
                        (String(currentUser.aboutMe || currentUser.about_me || "").trim()
                          ? "text-gray-600 dark:text-gray-300"
                          : "italic text-gray-400 dark:text-gray-500")
                      }
                    >
                      {String(currentUser.aboutMe || currentUser.about_me || "").trim() ||
                        t("globalSettings.profileView.profile.aboutMePlaceholder", "Tell us a little about yourself")}
                    </p>
                  </div>
                </>
              )}
              {emailVerification ? (
                <div className="mt-3 space-y-3 rounded-lg border border-gray-200 p-3 dark:border-white/10">
                  <p className="text-xs text-gray-500">{t("settings.profile.emailVerification.codeDescription", "Enter the 6-digit code sent to {{email}}.", { email: emailVerification.email })}</p>
                  <EmailCodeInput value={emailCode} onChange={setEmailCode} onSubmit={verifyProfileEmailCode} onResend={resendEmailVerification} resendIn={emailResendIn} isResending={isSendingVerification} disabled={isSendingVerification} error={emailCodeError} />
                  <button type="button" className="text-xs text-gray-500 hover:text-indigo-600" onClick={function () { setEmailVerification(null); }}>{t("settings.profile.emailVerification.cancel", "Cancel")}</button>
                </div>
              ) : isEmailEditing ? (
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="email"
                    autoFocus
                    autoComplete="email"
                    value={emailValue}
                    disabled={isSavingEmail}
                    onChange={function (e) {
                      setEmailValue(e.target.value);
                    }}
                    onKeyDown={function (e) {
                      if (e.key === "Enter") saveEmail();
                    }}
                    className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    aria-label={t("globalSettings.profileView.profile.emailChange.save", "Save email")}
                    onClick={saveEmail}
                    disabled={isSavingEmail || !String(emailValue || "").trim()}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                  >
                    {isSavingEmail ? (
                      <span className="text-xs">...</span>
                    ) : (
                      <CheckIcon className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-300">
                    <EmailIcon />
                    <span className="truncate">{currentUser.email}</span>
                  </span>
                  {emailVerified ? (
                    <span
                      aria-label={t("globalSettings.profileView.profile.emailVerification.verified", "Verified")}
                      title={t("globalSettings.profileView.profile.emailVerification.verified", "Verified")}
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white dark:bg-emerald-400 dark:text-slate-900"
                    >
                      <CheckIcon className="h-3 w-3" />
                    </span>
                  ) : verificationEmailSent ? (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {t("globalSettings.profileView.profile.emailVerification.sentLabel", "Email sent")}
                    </span>
                  ) : (
                    <Button
                      type="button"
                      onClick={resendEmailVerification}
                      disabled={isSendingVerification}
                      variant="secondary"
                      size="xs"
                      rounded="full"
                      className="border-indigo-300 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400/50 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
                    >
                      {isSendingVerification
                        ? t("globalSettings.profileView.profile.emailVerification.loading", "Loading...")
                        : t("globalSettings.profileView.profile.emailVerification.action", "Verify")}
                    </Button>
                  )}
                  <button
                    type="button"
                    aria-label={t("globalSettings.profileView.profile.emailChange.edit", "Edit email")}
                    onClick={startEmailEditing}
                    className="shrink-0 cursor-pointer text-gray-500 transition-colors hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400"
                  >
                    <EditIcon className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ProfileAppearanceSettings
        currentUser={currentUser}
        updateUserProfileEvent={updateUserProfileEvent}
      />

      <div className="divide-y divide-gray-200 dark:divide-white/10">
        <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
              {t("globalSettings.profileView.password.title", "Change password")}
            </h2>
            <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
              {t("globalSettings.profileView.password.description", "For your account security, set a strong password.")}
            </p>
          </div>

          <div className="md:col-span-2">
            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:max-w-xl sm:grid-cols-6">
              <div className="sm:col-span-6">
                <label className="block">
                  <span className="mb-1 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-slate-300">
                    <LockOpenIcon /> {t("globalSettings.profileView.password.newPasswordLabel", "New password")}
                  </span>
                  <input
                    type="password"
                    value={pass1}
                    onChange={function (e) {
                      setPass1(e.target.value);
                    }}
                    className="
                    mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900
                    outline-1 -outline-offset-1 outline-gray-300
                    focus:outline-2 focus:-outline-offset-2 focus:outline-indigo-600
                    dark:border-gray-600 dark:bg-white/5 dark:text-slate-300 dark:outline-white/10 dark:focus:outline-indigo-500
                    transition-colors duration-300
                  "
                  />
                </label>
              </div>

              <div className="sm:col-span-6">
                <label className="block">
                  <span className="mb-1 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-slate-300">
                    <LockOpenIcon />{" "}
                    {t("globalSettings.profileView.password.repeatPasswordLabel", "Repeat password")}
                  </span>
                  <input
                    type="password"
                    value={pass2}
                    onChange={function (e) {
                      setPass2(e.target.value);
                    }}
                    className="
                    mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900
                    outline-1 -outline-offset-1 outline-gray-300
                    focus:outline-2 focus:-outline-offset-2 focus:outline-indigo-600
                    dark:border-gray-600 dark:bg-white/5 dark:text-slate-300 dark:outline-white/10 dark:focus:outline-indigo-500
                    transition-colors duration-300
                  "
                  />
                </label>
              </div>
            </div>

            <div className="mt-8 flex">
              <button
                onClick={saveNewPassword}
                type="submit"
                className="
                inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white
                shadow-xs hover:bg-indigo-500 active:scale-[0.99]
                disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600
                dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:shadow-none dark:focus-visible:outline-indigo-500
              "
              >
                {t("globalSettings.profileView.password.submitButton", "Change password")}
              </button>
            </div>
          </div>
        </div>
      </div>


      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">{t("globalSettings.profileView.account.title", "Account")}</h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">{t("globalSettings.profileView.account.description", "Manage or delete your account.")}</p>
        </div>
        <div className="md:col-span-2 flex items-start">
          <Link to="/web_app/profile/delete-account" className="inline-flex items-center rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800">
            {t("globalSettings.profileView.account.configure", "Configure")}
          </Link>
        </div>
      </div>

      {/* Logout */}
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.profileView.logout.title", "Log out of your account")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {/* Можно заменить строку на свой текст в i18n */}
            {t("globalSettings.profileView.logout.action", "Log out")}
          </p>
        </div>

        <div className="md:col-span-2 flex items-start">
          <button
            type="button"
            className="
              inline-flex items-center rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700
              hover:bg-red-50 active:scale-[0.99] cursor-pointer
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500
              dark:bg-gray-900 dark:border-red-500/60 dark:text-red-400 dark:hover:bg-slate-800
            "
            onClick={onRequestLogout}
          >
            {t("globalSettings.profileView.logout.action", "Log out")}
          </button>
        </div>
      </div>
    </div>
  );
}

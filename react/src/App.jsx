import axios from "axios";
import React, { useEffect, useLayoutEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppContext from "./Context/AppContext";
import ErrorBoundary from "./dev/ErrorBoundary.jsx";
import AppShell from "./AppShell.jsx";

import Logout from "./Auth/Logout";
const SignUpPage = React.lazy(() => import("./Auth/SignUpPage"));
import AppRouter from "./AppRouter";
import PWAInstallBanner from "./PWA/PWAInstallBanner";
import UpdateBanner from "./PWA/UpdateBanner";
import PaywallRequiredModal from "./Components/PaywallRequiredModal.jsx";
import TrialEndedModal from "./Components/TrialEndedModal.jsx";
import rest from "./http/axios"; // ДОБАВИЛ: тот же клиент, что и в LoginView
import { HOST } from "./AppConfig";
import { desktop, isDesktop } from "./desktop/desktopBridge";
import DesktopUpdateBanner from "./desktop/DesktopUpdateBanner";
import DesktopAuthPage from "./Auth/DesktopAuthPage";
import DesktopLoginPage from "./Auth/DesktopLoginPage";
import { saveDesktopRequest } from "./Auth/desktopRequest";
import HomeWelcomePage from "./Home/HomeWelcomePage.jsx";
import PublicTaskView from "./Project/Task/PublicTaskView.jsx";
const PublicCallPage = React.lazy(() => import("./Calls/PublicCallPage.jsx"));
import { readConsent, saveConsent } from "./Privacy/cookieConsent";
import { clearChatListStore } from "./Messenger/store/chatListStore";
import { clearMessagesStore } from "./Messenger/store/messagesStore";
import { getAppLanguage, setAppLanguage, SUPPORTED_LANGUAGES } from "./i18n/i18n";

function applyThemeMode(mode) {
  if (typeof window === "undefined") return;

  const root = document.documentElement;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const next = normalizeThemeMode(mode) || "dark";
  if (next === "dark") {
    root.classList.add("dark");
  } else if (next === "light") {
    root.classList.remove("dark");
  } else {
    if (prefersDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }

  window.localStorage.setItem("theme-mode", next);
}

function normalizeThemeMode(mode) {
  var raw = String(mode || "")
    .trim()
    .toLowerCase();
  if (raw === "dark" || raw === "light" || raw === "system") return raw;
  return null;
}

function getStoredThemeMode() {
  if (typeof window === "undefined" || !window.localStorage) return null;

  try {
    return normalizeThemeMode(window.localStorage.getItem("theme-mode"));
  } catch (e) {
    return null;
  }
}

function getPreferredThemeMode(currentUser) {
  var profileTheme = normalizeThemeMode(
    currentUser && typeof currentUser.theme === "string"
      ? currentUser.theme
      : null,
  );
  if (profileTheme) return profileTheme;

  var storedTheme = getStoredThemeMode();
  if (storedTheme) return storedTheme;

  return "dark";
}

function getSystemRealTheme() {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function clearProOfferSeenStorage() {
  if (typeof window === "undefined" || !window.localStorage) return;

  try {
    var keysToRemove = [];
    for (var i = 0; i < window.localStorage.length; i += 1) {
      var key = window.localStorage.key(i);
      if (
        typeof key === "string" &&
        key.indexOf("branzy.pro.offer.seen.") === 0
      ) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(function (key) {
      window.localStorage.removeItem(key);
    });
  } catch (e) {}
}

function buildProfileFromUserInfo(resp) {
  const firstName = resp.firstName || resp.name || "";
  const secondName = resp.secondName || "";
  const fullName =
    resp.fullName || [firstName, secondName].filter(Boolean).join(" ");

  return {
    id: resp.id,
    name: firstName,
    firstName: firstName,
    secondName: secondName,
    fullName: fullName,
    aboutMe: resp.aboutMe || resp.about_me || "",
    companyId: resp.companyId ?? resp.company_id ?? null,
    companyName: resp.companyName || resp.company_name || "",
    userPic: resp.userPic,
    email: resp.email,
    emailVerified:
      resp.emailVerified === true || resp.email_verified === true,
    registrationDate: resp.registrationDate,
    license: resp.license,
    subscription: resp.subscription,
    license_limits:
      resp.license_limits && typeof resp.license_limits === "object"
        ? resp.license_limits
        : undefined,
    theme: resp.theme,
    language: resp.language,
  };
}

function isAuthLikeStatus(error) {
  const status = error && error.response ? error.response.status : null;
  return status === 401 || status === 403 || status === 422;
}

function isExplicitRefreshRejection(error) {
  const response = error && error.response ? error.response : null;
  if (!response) return false;

  const status = response.status;
  const data = response.data;
  const errorCode =
    data && typeof data.error === "string" ? data.error.trim() : "";
  const message = (
    data && typeof data.message === "string"
      ? data.message
      : typeof data === "string"
        ? data
        : ""
  )
    .trim()
    .toLowerCase();

  if (
    errorCode === "missing_token" ||
    errorCode === "invalid_token" ||
    errorCode === "token_expired"
  ) {
    return true;
  }

  if (status === 401 && message.indexOf("token") >= 0) {
    return true;
  }

  if (status === 400 && message.indexOf("токен") >= 0) {
    return true;
  }

  return false;
}

async function requestUserInfoDirect() {
  const response = await axios.get(`${HOST}/api/user_info`, {
    withCredentials: true,
  });
  return response.data;
}

async function requestRefreshDirect() {
  if (isDesktop) {
    // Оболочка сама обновляет токен; без сессии refresh возвращает пустое значение.
    const accessToken = await desktop.auth.refresh();
    if (!accessToken) {
      const error = new Error("no_desktop_session");
      error.response = { status: 401, data: { error: "invalid_token" } };
      throw error;
    }
    return { data: { access_token: accessToken } };
  }
  return axios.get(`${HOST}/api/refresh_token`, {
    withCredentials: true,
  });
}

async function loadUserInfoWithSessionRecovery() {
  try {
    return {
      kind: "ok",
      data: await requestUserInfoDirect(),
    };
  } catch (userInfoError) {
    if (!isAuthLikeStatus(userInfoError)) {
      return {
        kind: "keep_session",
        reason: "user_info_unreachable",
        error: userInfoError,
      };
    }

    try {
      await requestRefreshDirect();
    } catch (refreshError) {
      if (isExplicitRefreshRejection(refreshError)) {
        return {
          kind: "logout",
          reason: "refresh_rejected",
          error: refreshError,
        };
      }

      return {
        kind: "keep_session",
        reason: "refresh_unreachable",
        error: refreshError,
      };
    }

    try {
      return {
        kind: "ok",
        data: await requestUserInfoDirect(),
      };
    } catch (retriedUserInfoError) {
      if (isExplicitRefreshRejection(retriedUserInfoError)) {
        return {
          kind: "logout",
          reason: "user_info_rejected_after_refresh",
          error: retriedUserInfoError,
        };
      }

      return {
        kind: "keep_session",
        reason: "user_info_failed_after_refresh",
        error: retriedUserInfoError,
      };
    }
  }
}

function PublicScroll({ children }) {
  return <div className="app-shell-scroll">{children}</div>;
}

// Браузер пришёл из приложения без входа: запоминаем заявку и ведём на вход.
function DesktopAuthLoginRedirect() {
  const requestId = new URLSearchParams(window.location.search).get("request_id");
  if (requestId) saveDesktopRequest(requestId);
  return <Navigate to="/web_app/welcome" replace />;
}

function App() {
  const { t } = useTranslation();

  // === как было: доверяем localStorage при инициализации ===
  const [authorized, setAuthorized] = useState(function () {
    return !!localStorage.getItem("authorized");
  });

  // при быстрой загрузки приложения подтягиваем профиль из localStorage
  const [currentUser, setCurrentUser] = useState(function () {
    const localUserCookie = localStorage.getItem("current_user");
    if (!localUserCookie) return {};
    try {
      const localUser = JSON.parse(localUserCookie);
      return {
        id: localUser.id,
        name: localUser.name,
        firstName: localUser.firstName || localUser.name,
        secondName: localUser.secondName,
        fullName: localUser.fullName,
        aboutMe: localUser.aboutMe || localUser.about_me || "",
        companyId: localUser.companyId ?? localUser.company_id ?? null,
        companyName: localUser.companyName || localUser.company_name || "",
        userPic: localUser.userPic,
        email: localUser.email,
        emailVerified:
          localUser.emailVerified === true || localUser.email_verified === true,
        registrationDate: localUser.registrationDate,
        license: localUser.license,
        subscription: localUser.subscription,
        license_limits:
          localUser.license_limits &&
          typeof localUser.license_limits === "object"
            ? localUser.license_limits
            : undefined,
        theme: localUser.theme,
        language: localUser.language,
      };
    } catch (e) {
      console.log("Cant parse current_user from localStorage", e);
      return {};
    }
  });

  const [realTheme, setRealTheme] = useState(function () {
    const theme = getPreferredThemeMode(currentUser);
    if (theme === "dark" || theme === "light") return theme;
    return getSystemRealTheme();
  });

  const [paywallNotice, setPaywallNotice] = useState(null);
  const [trialEndedOpen, setTrialEndedOpen] = useState(false);

  const preferredThemeMode = getPreferredThemeMode(currentUser);

  function loginUser(profile) {
    setAuthorized(true);
    setCurrentUser(profile);
    localStorage.setItem("authorized", "true");
    localStorage.setItem("current_user", JSON.stringify(profile));
    if (profile.theme) {
      applyThemeMode(profile.theme);
    }
    if (
      SUPPORTED_LANGUAGES.indexOf(profile.language) !== -1 &&
      profile.language !== getAppLanguage()
    ) {
      // После логина сервер — источник истины по языку (выбран в профиле
      // на другом устройстве или при регистрации).
      setAppLanguage(profile.language);
    }
  }

  useEffect(
    function () {
      if (
        preferredThemeMode === "dark" ||
        preferredThemeMode === "light"
      ) {
        setRealTheme(preferredThemeMode);
        return;
      }

      setRealTheme(getSystemRealTheme());

      if (typeof window === "undefined" || !window.matchMedia) return;
      const mql = window.matchMedia("(prefers-color-scheme: dark)");

      function onChange() {
        setRealTheme(mql.matches ? "dark" : "light");
      }

      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", onChange);
        return function () {
          mql.removeEventListener("change", onChange);
        };
      }

      if (typeof mql.addListener === "function") {
        mql.addListener(onChange);
        return function () {
          mql.removeListener(onChange);
        };
      }
    },
    [preferredThemeMode],
  );

  useEffect(
    function () {
      if (typeof window === "undefined" || !window.localStorage) return;

      try {
        window.localStorage.setItem("theme-mode", preferredThemeMode);
      } catch (e) {}
    },
    [preferredThemeMode],
  );

  useLayoutEffect(
    function () {
      const root = document.documentElement;
      if (!root) return;

      if (realTheme === "dark") {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }

      root.style.setProperty(
        "--app-shell-bg",
        realTheme === "light" ? "#f8fafc" : "#0f172a",
      );
    },
    [realTheme],
  );

  function logoutUser() {
    if (isDesktop) desktop.auth.logout().catch(function () {});
    clearChatListStore();
    clearMessagesStore();
    localStorage.clear();
    setAuthorized(false);
    setCurrentUser({});
  }

  useEffect(() => {
    function handleDeleted() { logoutUser(); }
    function handleStorage(event) {
      if (event.key === null || (event.key === "authorized" && !event.newValue)) logoutUser();
    }
    window.addEventListener("branzy:account-deleted", handleDeleted);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("branzy:account-deleted", handleDeleted);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    function handlePaywallRequired(event) {
      setPaywallNotice((event && event.detail) || {});
    }
    window.addEventListener("branzy:paywall-required", handlePaywallRequired);
    return () => {
      window.removeEventListener("branzy:paywall-required", handlePaywallRequired);
    };
  }, []);

  // Обновление профиля пользователя после загрузки локальной сессии.
  function updateUserProfileHandler({
    name,
    firstName,
    secondName,
    userPic,
    license,
    subscription,
    license_limits,
    email,
    emailVerified,
    aboutMe,
    companyId,
    companyName,
  } = {}) {
    const profileUpdate = arguments[0] || {};
    setCurrentUser(function (previousUser) {
      const nextFirstName =
        firstName !== undefined
          ? firstName
          : previousUser.firstName || previousUser.name || "";
      const nextSecondName =
        secondName !== undefined ? secondName : previousUser.secondName || "";
      const hasNameParts =
        firstName !== undefined || secondName !== undefined;
      const derivedFullName = [nextFirstName, nextSecondName]
        .map(function (value) { return String(value || "").trim(); })
        .filter(Boolean)
        .join(" ");

      const updatedUser = {
        // берем всё, что есть в самом свежем состоянии пользователя
        ...previousUser,

        // перезаписываем только те поля, которые реально переданы
        ...(name !== undefined ? { name: name } : {}),
        ...(firstName !== undefined ? { firstName: firstName, name: firstName } : {}),
        ...(secondName !== undefined ? { secondName: secondName } : {}),
        ...(profileUpdate.fullName !== undefined
          ? { fullName: profileUpdate.fullName }
          : hasNameParts
            ? { fullName: derivedFullName }
          : {}),
        ...(userPic !== undefined ? { userPic: userPic } : {}),
        ...(license !== undefined ? { license: license } : {}),
        ...(subscription !== undefined ? { subscription: subscription } : {}),
        ...(license_limits !== undefined
          ? { license_limits: license_limits }
          : {}),
        ...(email !== undefined ? { email: email } : {}),
        ...(emailVerified !== undefined ? { emailVerified: emailVerified } : {}),
        ...(aboutMe !== undefined ? { aboutMe: aboutMe } : {}),
        ...(companyId !== undefined ? { companyId: companyId } : {}),
        ...(companyName !== undefined ? { companyName: companyName } : {}),
        ...(profileUpdate.theme !== undefined
          ? { theme: profileUpdate.theme }
          : {}),
        ...(profileUpdate.language !== undefined
          ? { language: profileUpdate.language }
          : {}),
      };

      localStorage.setItem("current_user", JSON.stringify(updatedUser));
      return updatedUser;
    });
  }

  // Авторизация = согласие с Условиями и Политикой конфиденциальности, где
  // сказано про Метрику и Google Analytics: аналитика включена по умолчанию.
  // Явный выбор ("necessary", переключатель в Настройки → Правовая информация
  // или баннер лендинга) не перезаписываем.
  useEffect(() => {
    if (authorized && readConsent() === null) saveConsent("analytics");
  }, [authorized]);

  // Фоновая проверка пользователя через user_info.
  useEffect(() => {
    if (!authorized) return;

    let active = true;

    loadUserInfoWithSessionRecovery()
      .then(function (result) {
        if (!active) return;

        if (result.kind === "logout") {
          console.log("Logout after explicit refresh rejection", result.error);
          logoutUser();
          return;
        }

        if (result.kind !== "ok") {
          console.log(
            "Keeping local session until auth can be confirmed again",
            result.reason,
            result.error,
          );
          return;
        }

        const resp = result.data;
        if (!(resp && resp.id)) {
          console.log("user_info returned no user, keeping local session");
          return;
        }

        const profileObj = buildProfileFromUserInfo(resp);

        loginUser(profileObj);

        // Триал закончился и подписки нет: один раз за загрузку напоминаем о тарифе.
        const sub = resp.subscription;
        if (sub && sub.access_open === false && sub.in_trial === false) {
          setTrialEndedOpen(true);
        }
      })
      .catch(function (error) {
        if (!active) return;
        console.log(
          "Unexpected session bootstrap error, keeping local session",
          error,
        );
      });

    return function () {
      active = false;
    };
  }, []); // один раз при загрузке

  return (
    <AppShell>
      <AppContext.Provider
        value={{
          currentUser: currentUser,
          authorized: authorized,
          realTheme: realTheme,
          updateUserProfileEvent: updateUserProfileHandler,
          loginUserEvent: loginUser,
          logoutUserEvent: logoutUser,
        }}
      >
        <ErrorBoundary>
          <BrowserRouter>
            <Routes>
              <Route
                path="/"
                element={
                  <PublicScroll>
                    <Navigate to="/web_app/welcome" replace />
                  </PublicScroll>
                }
              />
              <Route
                path="/logout"
                element={
                  <PublicScroll>
                    <Logout />
                  </PublicScroll>
                }
              />
              <Route
                path="/web_app/welcome"
                element={
                  authorized ? (
                    <Navigate to="/web_app/tasks" replace />
                  ) : (
                    <PublicScroll>
                      {isDesktop ? <DesktopLoginPage /> : <HomeWelcomePage />}
                    </PublicScroll>
                  )
                }
              />
              {/* Подтверждение входа в приложение (открывается из него в браузере). */}
              {isDesktop ? null : (
                <Route
                  path="/web_app/desktop-auth"
                  element={
                    authorized ? (
                      <PublicScroll>
                        <DesktopAuthPage />
                      </PublicScroll>
                    ) : (
                      <DesktopAuthLoginRedirect />
                    )
                  }
                />
              )}
              <Route
                path="/web_app/signup"
                element={
                  authorized ? (
                    <Navigate to="/web_app/tasks" replace />
                  ) : (
                    <React.Suspense fallback={null}>
                      <PublicScroll>
                        <SignUpPage />
                      </PublicScroll>
                    </React.Suspense>
                  )
                }
              />
              <Route
                path="/web_app/public_task/:publicName"
                element={<PublicTaskView />}
              />
              {/* Ссылка на звонок одна для всех: без аккаунта — гостевая
                  страница, авторизованного забирает AppRouter. */}
              {authorized ? null : (
                <Route
                  path="/web_app/call/:roomKey"
                  element={
                    <React.Suspense fallback={null}>
                      <PublicCallPage />
                    </React.Suspense>
                  }
                />
              )}
              <Route
                path="/web_app/*"
                element={
                  authorized ? (
                    <AppRouter authorized={authorized} />
                  ) : (
                    <Navigate to="/web_app/welcome" replace />
                  )
                }
              />

              {/* 404 */}
              <Route
                path="*"
                element={
                  <React.Fragment>
                    <h1 className="text-xl font-semibold text-slate-800 transition-colors duration-300 dark:text-slate-300">
                      {t("app.app.notFound.message", "Branzy page not found")}
                    </h1>
                    <h1 className="mt-2 text-3xl font-bold text-gray-900 transition-colors duration-300 dark:text-gray-300">
                      {t("app.app.notFound.code", "404")}
                    </h1>
                  </React.Fragment>
                }
              />
            </Routes>

            {/* Баннер установки PWA */}
            {isDesktop ? null : <PWAInstallBanner />}
            {isDesktop ? <DesktopUpdateBanner /> : <UpdateBanner />}

            {trialEndedOpen ? (
              <TrialEndedModal
                onClose={function () {
                  setTrialEndedOpen(false);
                }}
              />
            ) : null}

            {paywallNotice ? (
              <PaywallRequiredModal
                detail={paywallNotice}
                onClose={function () {
                  setPaywallNotice(null);
                }}
              />
            ) : null}
          </BrowserRouter>
        </ErrorBoundary>
      </AppContext.Provider>
    </AppShell>
  );
}

export default App;

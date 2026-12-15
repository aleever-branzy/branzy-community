// src/pages/LoginPage.jsx
import axios from "axios";
import React, { useState, useContext, useEffect } from "react";
import { HOST } from "../AppConfig";
import { useNavigate } from "react-router-dom";
import AppContext from "../Context/AppContext";
import { trackMetaRegistration, trackGaEvent } from "../UsefullFunctions";

import AuthMethodsScreen from "./AuthMethodsScreen";
import EmailConfirmLoginScreen from "./EmailConfirmLoginScreen";
import useAuthorizeUser from "./useAuthorizeUser";
import GoogleNameScreen from "./GoogleNameScreen";
import AuthLayout from "./AuthLayout";
import TermsAgreement from "./TermsAgreement";
import useTermsConsent from "./useTermsConsent";
import { getAppLanguage } from "../i18n/i18n";

// UI
import Snackbar from "../Components/SnackBar";
import { useTranslation } from "react-i18next";

export default function LoginView(props) {
  const { authorized } = useContext(AppContext);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const embedded = props && props.embedded === true;

  const [step, setStep] = useState("methods"); // methods | emailConfirm | googleName

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [termsAccepted, acceptTerms] = useTermsConsent();

  // Токен Google живёт до конца регистрации: бэкенд просит имя и фамилию
  // отдельным шагом и проверяет тот же id_token повторно.
  const [googleToken, setGoogleToken] = useState(null);
  const [googleEmail, setGoogleEmail] = useState("");

  const [snackbar, setSnackbar] = useState({
    status: false,
    message: "",
    severity: "success",
  });

  // редирект, если уже авторизован
  useEffect(() => {
    if (authorized === true) {
      navigate("/web_app");
    }
  }, [authorized, navigate]);

  function showSnackbar(message, severity = "success") {
    setSnackbar({ status: true, message: message, severity: severity });
  }

  function hideSnackBar() {
    setSnackbar({ status: false, message: "", severity: snackbar.severity });
  }

  const authorizeUser = useAuthorizeUser(showSnackbar);

  function onChangeEmail(event) {
    setEmail(event.target.value);
  }

  function onChangePassword(event) {
    setPassword(event.target.value);
  }

  function loginFormSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);

    axios
      .post(
        `${HOST}/api/login`,
        { email: email, password: password, acceptUserPolicy: termsAccepted },
        {
          headers: { "Content-Type": "application/json" },
          withCredentials: true,
        },
      )
      .then(async (response) => {
        let respData = response.data;
        authorizeUser(respData, "email_password");
      })
      .catch((error) => {
        const status =
          (error &&
            error.response &&
            (error.response.status || error.response.statusCode)) ||
          null;

        if (status === 400) {
          showSnackbar(
            t("auth.loginView.notifications.invalidCredentials", "Invalid email or password"),
            "error",
          );
        } else {
          showSnackbar(
            t(
              "auth.loginView.notifications.serverUnavailable",
              "Server is unavailable. Please try again later.",
            ),
            "error",
          );
        }

        console.error("Login error: ", error);
      })
      .finally(function () {
        setIsSubmitting(false);
      });
  }

  function postGoogleLogin(credential, firstName, secondName) {
    if (isSubmitting) return;
    setIsSubmitting(true);

    axios
      .post(
        `${HOST}/api/login_with_google`,
        {
          googleToken: credential,
          firstName: firstName,
          secondName: secondName,
          acceptUserPolicy: termsAccepted,
          language: getAppLanguage(),
        },
        { withCredentials: true },
      )
      .then((response) => {
        const respData = response.data;

        // Новый пользователь: бэкенд не создаёт аккаунт из склеенного имени
        // провайдера и ждёт имя с фамилией отдельными полями.
        if (respData && respData.registrationRequired === true) {
          setGoogleToken(credential);
          setGoogleEmail(respData.email || "");
          setStep("googleName");
          return;
        }

        // Имя передаётся только вторым заходом — после registrationRequired,
        // то есть это именно создание аккаунта, а не вход существующего.
        if (firstName) {
          trackMetaRegistration("google");
          trackGaEvent("sign_up", { method: "google" });
        }

        authorizeUser(respData, firstName ? "google_signup" : "google");
      })
      .catch((error) => {
        const status = error && error.response ? error.response.status : null;
        if (status === 400 || status === 401) {
          showSnackbar(
            t("auth.loginView.notifications.invalidCredentials", "Invalid email or password"),
            "error",
          );
        } else {
          showSnackbar(
            t(
              "auth.loginView.notifications.serverUnavailable",
              "Server is unavailable. Please try again later.",
            ),
            "error",
          );
        }
        console.error("Google login error: ", error);
      })
      .finally(function () {
        setIsSubmitting(false);
      });
  }

  function handleGoogleLogin(resp) {
    postGoogleLogin(resp.credential);
  }

  function handleGoogleNameSubmit(firstName, secondName) {
    if (!googleToken) {
      setStep("methods");
      return;
    }
    postGoogleLogin(googleToken, firstName, secondName);
  }

  function renderScreen(screenStep, isActiveMethods) {
    if (!termsAccepted) return <TermsAgreement onAccept={acceptTerms} />;

    if (screenStep === "methods") {
      return (
        <AuthMethodsScreen
          active={isActiveMethods}
          email={email}
          password={password}
          onChangeEmail={onChangeEmail}
          onChangePassword={onChangePassword}
          onSubmit={loginFormSubmit}
          isSubmitting={isSubmitting}
          onGoogleCredential={handleGoogleLogin}
          onSelectEmailConfirm={() => {
            setStep("emailConfirm");
          }}
        />
      );
    }

    if (screenStep === "emailConfirm") {
      return (
        <EmailConfirmLoginScreen
          showSnackbar={showSnackbar}
          authorizeUserEvent={(response) => authorizeUser(response, "email_code")}
          onBack={() => setStep("methods")}
        />
      );
    }

    if (screenStep === "googleName") {
      return (
        <GoogleNameScreen
          email={googleEmail}
          showSnackbar={showSnackbar}
          onSubmit={handleGoogleNameSubmit}
          onBack={() => {
            setGoogleToken(null);
            setGoogleEmail("");
            setStep("methods");
          }}
          isSubmitting={isSubmitting}
        />
      );
    }

    return null;
  }

  return (
    <>
      <AuthLayout embedded={embedded}>{renderScreen(step, step === "methods")}</AuthLayout>
      <Snackbar
        open={snackbar.status}
        onClose={hideSnackBar}
        severity={snackbar.severity}
        message={snackbar.message}
        autoHideDuration={4000}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
      />
    </>
  );
}

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Snackbar from "../Components/SnackBar";
import AuthLayout from "./AuthLayout";
import SignUpScreen from "./SignUpScreen";
import TermsAgreement from "./TermsAgreement";
import useTermsConsent from "./useTermsConsent";
import useAuthorizeUser from "./useAuthorizeUser";

export default function SignUpPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [termsAccepted, acceptTerms] = useTermsConsent();
  const [snackbar, setSnackbar] = useState({
    status: false,
    message: "",
    severity: "success",
  });

  function showSnackbar(message, severity = "success") {
    setSnackbar({ status: true, message, severity });
  }

  const authorizeUser = useAuthorizeUser(showSnackbar);
  const title = t("auth.signUpScreen.header.title", "Quick sign up");

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} — Branzy`;
    return () => { document.title = previousTitle; };
  }, [title]);

  return (
    <>
      <AuthLayout logoHref="/web_app/welcome">
        {termsAccepted ? (
          <SignUpScreen
            showSnackbar={showSnackbar}
            authorizeUserEvent={(response) => authorizeUser(response, "signup")}
            onBack={() => navigate("/web_app/welcome")}
          />
        ) : (
          <TermsAgreement onAccept={acceptTerms} />
        )}
      </AuthLayout>

      <Snackbar
        open={snackbar.status}
        onClose={() => setSnackbar((current) => ({ ...current, status: false }))}
        severity={snackbar.severity}
        message={snackbar.message}
        autoHideDuration={4000}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      />
    </>
  );
}

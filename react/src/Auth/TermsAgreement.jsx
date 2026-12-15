import React from "react";
import { authTitle, authDescription, authLink, authPrimary } from "./authStyles";
import { useTranslation } from "react-i18next";

export default function TermsAgreement({ onAccept }) {
  const { t, i18n } = useTranslation();
  const language = String(i18n.language || "en").split("-")[0];
  const termsHref = language === "ru" ? "/legal/terms/" : "/en/legal/terms/";
  const privacyHref = language === "ru" ? "/legal/privacy/" : "/en/legal/privacy/";
  const linkClass = authLink + " underline";

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className={authTitle}>
          {t("auth.termsAgreement.title", "Welcome to Branzy")}
        </h1>
        <p className={authDescription}>
          {t("auth.termsAgreement.description", "Before you continue, please review and accept our legal terms.")}
        </p>
      </div>

      <p className="text-sm text-slate-600">
        {t("auth.termsAgreement.prefix", "By continuing, I agree to the ")}
        <a href={termsHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {t("auth.termsAgreement.terms", "Terms of Service")}
        </a>
        {t("auth.termsAgreement.connector", " and ")}
        <a href={privacyHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {t("auth.termsAgreement.privacy", "Privacy Policy")}
        </a>
        .
      </p>

      <button
        type="button"
        onClick={onAccept}
        className={authPrimary}
      >
        {t("auth.termsAgreement.accept", "Agree and continue")}
      </button>
    </div>
  );
}

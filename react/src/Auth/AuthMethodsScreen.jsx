import React from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import GoogleLoginButton from "./GoogleLoginButton";
import { authDescription, authField, authLink, authPrimary, authTitle } from "./authStyles";

export default function AuthMethodsScreen({
  active, email, password, onChangeEmail, onChangePassword, onSubmit,
  isSubmitting, onGoogleCredential, onSelectEmailConfirm,
}) {
  const { t } = useTranslation();
  const emailLabel = t("auth.authMethodsScreen.fields.email", "Email");
  const passwordLabel = t("auth.authMethodsScreen.fields.password", "Password");

  return (
    <div>
      <h1 className={authTitle}>
        {t("auth.authMethodsScreen.header.title", "Turn conversations into progress")}
      </h1>
      <p className={authDescription}>
        {t("auth.authMethodsScreen.header.description", "Projects, tasks and meetings — all in one place.")}
      </p>

      <div className="mt-8">
        <GoogleLoginButton active={active} onCredential={onGoogleCredential} />
      </div>
      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-[#e6e3dc]" />
        <span className="text-xs text-[#706d78]">
          {t("auth.authMethodsScreen.actions.or", "or")}
        </span>
        <span className="h-px flex-1 bg-[#e6e3dc]" />
      </div>

      <form className="space-y-3" onSubmit={onSubmit}>
        <input
          id="email"
          type="email"
          autoComplete="username"
          aria-label={emailLabel}
          placeholder={emailLabel}
          className={authField}
          maxLength={80}
          onChange={onChangeEmail}
          value={email}
          required
          disabled={isSubmitting}
        />
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-label={passwordLabel}
          placeholder={passwordLabel}
          className={authField}
          maxLength={80}
          onChange={onChangePassword}
          value={password}
          required
          disabled={isSubmitting}
        />
        <button type="submit" disabled={isSubmitting} className={authPrimary}>
          {isSubmitting
            ? t("auth.authMethodsScreen.states.loading", "Loading...")
            : t("auth.authMethodsScreen.actions.submit", "Sign in")}
        </button>
      </form>

      <button type="button" disabled={isSubmitting} onClick={onSelectEmailConfirm}
        className={`mx-auto mt-4 block cursor-pointer text-sm disabled:opacity-60 ${authLink}`}>
        {t("auth.authMethodsScreen.actions.emailConfirm", "Forgot password?")}
      </button>
      <p className="mt-7 border-t border-[#e6e3dc] pt-5 text-center text-sm text-[#706d78]">
        {t("auth.authMethodsScreen.account.noAccount", "Don't have an account yet?")}{" "}
        <Link to="/web_app/signup" className={authLink}>
          {t("auth.authMethodsScreen.actions.signUp", "Sign up")}
        </Link>
      </p>
    </div>
  );
}

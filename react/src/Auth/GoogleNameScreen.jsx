import React, { useEffect, useRef, useState } from "react";
import { authTitle, authDescription, authBack, authField, authPrimary } from "./authStyles";
import { useTranslation } from "react-i18next";

/**
 * Догоняющий шаг регистрации через Google: бэкенд не создаёт пользователя из
 * склеенного имени провайдера и отвечает registrationRequired, пока имя и
 * фамилия не переданы явно.
 */
export default function GoogleNameScreen(props) {
  const { email, showSnackbar, onSubmit, onBack, isSubmitting } = props;
  const { t } = useTranslation();

  const firstNameInputRef = useRef(null);
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      firstNameInputRef.current?.focus();
    }, 380);
    return () => window.clearTimeout(id);
  }, []);

  function submitForm(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedFirstName = firstName.trim();
    const trimmedSecondName = secondName.trim();

    if (!trimmedFirstName || !trimmedSecondName) {
      showSnackbar(
        t(
          "auth.googleNameScreen.errors.namePartsRequired",
          "Enter your first and last name",
        ),
        "error",
      );
      return;
    }
    if (trimmedFirstName.length > 50 || trimmedSecondName.length > 50) {
      showSnackbar(
        t(
          "auth.googleNameScreen.errors.nameTooLong",
          "First and last name must be no longer than 50 characters each",
        ),
        "error",
      );
      return;
    }

    onSubmit(trimmedFirstName, trimmedSecondName);
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <button
          type="button"
          className={authBack}
          onClick={onBack}
          disabled={isSubmitting}
        >
          {t("auth.googleNameScreen.actions.back", "Back")}
        </button>

        <h1 className={authTitle}>
          {t("auth.googleNameScreen.header.title", "What is your name?")}
        </h1>
        <p className={authDescription}>
          {email
            ? t(
                "auth.googleNameScreen.header.descriptionWithEmail",
                "We don't have an account for {{email}} yet. Enter your first and last name to finish signing up.",
                { email: email },
              )
            : t(
                "auth.googleNameScreen.header.description",
                "Tell us your first and last name so other users know who they are communicating with.",
              )}
        </p>
      </div>

      <form onSubmit={submitForm} className="space-y-4">
        <div>
          <label
            htmlFor="google-first-name"
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            {t("auth.googleNameScreen.fields.firstName", "First name")}
          </label>
          <input
            id="google-first-name"
            type="text"
            ref={firstNameInputRef}
            autoComplete="given-name"
            maxLength={50}
            placeholder={t(
              "auth.googleNameScreen.fields.firstNamePlaceholder",
              "Enter your first name",
            )}
            className={authField}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <div>
          <label
            htmlFor="google-second-name"
            className="block text-sm font-medium text-slate-700 mb-1"
          >
            {t("auth.googleNameScreen.fields.secondName", "Last name")}
          </label>
          <input
            id="google-second-name"
            type="text"
            autoComplete="family-name"
            maxLength={50}
            placeholder={t(
              "auth.googleNameScreen.fields.secondNamePlaceholder",
              "Enter your last name",
            )}
            className={authField}
            value={secondName}
            onChange={(e) => setSecondName(e.target.value)}
            disabled={isSubmitting}
            required
          />
        </div>

        <button
          type="submit"
          className={`mt-2 ${authPrimary}`}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span
                className="inline-block h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin"
                aria-hidden="true"
              ></span>
              {t("auth.googleNameScreen.states.submitting", "Signing up...")}
            </>
          ) : (
            t("auth.googleNameScreen.actions.submit", "Sign up")
          )}
        </button>
      </form>
    </div>
  );
}

import { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppContext from "../Context/AppContext";
import rest from "../http/axios";
import { postLoginPath } from "./desktopRequest";
import { trackGaEvent } from "../UsefullFunctions";

export default function useAuthorizeUser(showSnackbar) {
  const { loginUserEvent } = useContext(AppContext);
  const navigate = useNavigate();
  const { t } = useTranslation();

  // Авторизация после логина / регистрации
  function authorizeUser(respData, authMethod) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");

    if (!localStorage.getItem("messagesFilter")) {
      localStorage.setItem("messagesFilter", "all");
    }

    const msg =
      respData && respData.message
        ? respData.message
        : t("auth.loginView.notifications.authorized", "Signed in successfully");
    showSnackbar(msg);
    // Вход в GA: метод — email_password / email_code / google (позже apple).
    // Новая регистрация ("signup", "google_signup") шлёт sign_up отдельно.
    if (authMethod !== "signup" && authMethod !== "google_signup") {
      trackGaEvent("login", { method: authMethod ? String(authMethod) : "unknown" });
    }

    rest
      .get("/user_info")
      .then((response) => {
        const resp = response.data;
        const firstName = resp.firstName || resp.name || "";
        const secondName = resp.secondName || "";

        const profileObj = {
          id: resp.id,
          name: firstName,
          firstName: firstName,
          secondName: secondName,
          fullName:
            resp.fullName || [firstName, secondName].filter(Boolean).join(" "),
          aboutMe: resp.aboutMe || resp.about_me || "",
          companyId: resp.companyId ?? resp.company_id ?? null,
          companyName: resp.companyName || resp.company_name || "",
          userPic: resp.userPic,
          email: resp.email,
          emailVerified:
            resp.emailVerified === true || resp.email_verified === true,
          registration_date: resp.registrationDate,
          license: resp.license,
          subscription: resp.subscription,
          license_limits:
            resp.license_limits && typeof resp.license_limits === "object"
              ? resp.license_limits
              : undefined,
          theme: resp.theme,
        };

        if (resp) {
          loginUserEvent(profileObj);
          navigate(postLoginPath());
        }
      })
      .catch(function (error) {
        console.log("Error loading user_info after login", error);
        showSnackbar(
          t(
            "auth.loginView.notifications.profileLoadFailed",
            "Failed to load profile after sign in",
          ),
          "error",
        );
      });
  }

  return authorizeUser;
}

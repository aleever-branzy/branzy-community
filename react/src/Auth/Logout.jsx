import React, { useContext, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import rest from "../http/axios";
import { HOST } from "../AppConfig";
import AppContext from "../Context/AppContext";
import { useTranslation } from "react-i18next";

export default function Logout(props) {
  const { logoutUserEvent } = useContext(AppContext);
  const navigate = useNavigate();
  const { t } = useTranslation();

  function logout() {
    logoutUserEvent();
    rest.post(`${HOST}/api/logout`).then((response) => {
      console.log(response);
    });
    navigate("/web_app/welcome");
  }

  useEffect(() => {
    logout();
  }, []);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-slate-50 text-gray-900 transition-colors duration-300 dark:bg-gray-900 dark:text-slate-300">
      <div className="rounded-lg border border-gray-200 bg-slate-100 px-6 py-4 text-sm shadow-sm transition-colors duration-300 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300">
        {t("auth.logoutScreen.states.inProgress", "...Logging out of Branzy")}
      </div>
    </div>
  );
}

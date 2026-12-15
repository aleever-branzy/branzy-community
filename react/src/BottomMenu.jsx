import React, { useContext, useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import AppContext from "./Context/AppContext";
import BasicContext from "./Context/BasicContext";
import { useTranslation } from "react-i18next";

// ICONS
import HomeIcon from "@material-ui/icons/Home";
import MessageIcon from "@material-ui/icons/Message";

export default function BottomMenu(props) {
  const appContext = useContext(AppContext);
  const basicContext = useContext(BasicContext);
  const location = useLocation();
  const { t } = useTranslation();

  const [activeIcon, setActiveIcon] = useState("projects");

  useEffect(() => {
    if (location.pathname == "/web_app") {
      setActiveIcon("projects");
    } else if (
      location.pathname == "/web_app/messages" ||
      location.pathname.startsWith("/web_app/messages/")
    ) {
      setActiveIcon("messages");
    } else if (location.pathname == "/web_app/changes") {
      setActiveIcon("changes");
    } else if (location.pathname.startsWith("/web_app/profile")) {
      setActiveIcon("profile");
    }
  });

  return (
    <div
      className={`
        bottom-menu
        fixed bottom-0 left-0 right-0
        flex items-center justify-around
        bg-slate-50 dark:bg-gray-900
        border-t border-gray-200 dark:border-gray-700
        py-2
        transition-colors duration-300
      `}
    >
      <Link
        to={`/web_app`}
        className={`
          bottom-menu-nav
          flex flex-col items-center justify-center gap-0.5
          text-xs
          text-slate-600 dark:text-slate-300
          transition-colors duration-200
        `}
      >
        {activeIcon == "projects" ? (
          <>
            <HomeIcon className="mobile-icon active text-sky-600 dark:text-sky-400 transition-colors duration-200" />
            <span className="bottom-menu-text text-sky-600 dark:text-sky-400 transition-colors duration-200">
              {t("navigation.bottomMenu.navigation.projects", "Projects")}
            </span>
          </>
        ) : (
          <>
            <HomeIcon className="text-slate-500 dark:text-slate-400 transition-colors duration-200" />
            <span className="bottom-menu-text text-slate-600 dark:text-slate-300 transition-colors duration-200">
              {t("navigation.bottomMenu.navigation.projects", "Projects")}
            </span>
          </>
        )}
      </Link>

      <Link
        to={`/web_app/messages`}
        className={`
          bottom-menu-nav
          flex flex-col items-center justify-center gap-0.5
          text-xs
          text-slate-600 dark:text-slate-300
          transition-colors duration-200
        `}
      >
        {activeIcon == "messages" ? (
          <>
            <MessageIcon className="mobile-icon active text-sky-600 dark:text-sky-400 transition-colors duration-200" />
            <span className="bottom-menu-text text-sky-600 dark:text-sky-400 transition-colors duration-200">
              {t("navigation.bottomMenu.navigation.messages", "Messages")}
            </span>
          </>
        ) : (
          <>
            <MessageIcon className="text-slate-500 dark:text-slate-400 transition-colors duration-200" />
            <span className="bottom-menu-text text-slate-600 dark:text-slate-300 transition-colors duration-200">
              {t("navigation.bottomMenu.navigation.messages", "Messages")}
            </span>
          </>
        )}
      </Link>

      <Link
        to={`/web_app/profile`}
        className={`
          bottom-menu-nav
          flex flex-col items-center justify-center gap-0.5
          text-xs
          text-slate-600 dark:text-slate-300
          transition-colors duration-200
        `}
      >
        <div
          className={`
            avatar small
            h-7 w-7 rounded-full bg-slate-200 dark:bg-gray-700 bg-center bg-cover
            border border-gray-200 dark:border-gray-700
                transition-colors duration-200
          `}
          style={{
            backgroundImage: `url(${appContext.currentUser.userPic})`,
          }}
        ></div>
        {activeIcon == "profile" ? (
          <span className="bottom-menu-text text-sky-600 dark:text-sky-400 transition-colors duration-200">
            {t("navigation.bottomMenu.navigation.profile", "Profile")}
          </span>
        ) : (
          <span className="bottom-menu-text text-slate-600 dark:text-slate-300 transition-colors duration-200">
            {t("navigation.bottomMenu.navigation.profile", "Profile")}
          </span>
        )}
      </Link>
    </div>
  );
}

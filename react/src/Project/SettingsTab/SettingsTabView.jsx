import React, {
  useState,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";

// CONTEXT

import BasicContext from "../../Context/BasicContext";
import { useProject } from "../ProjectContext";
//
import GeneralSettings from "./General/GeneralSettings";
import TeamSettings from "./Team/TeamSettings";
import NotificationsSettings from "./Notifications/NotificationsSettings";
import AccessSettings from "./Access/AccessSettings";
import CustomFieldsSettings from "./CustomFields/CustomFieldsSettings";
import OwlSettings from "./Owls/OwlSettings";

const useQuery = function () {
  return new URLSearchParams(useLocation().search);
};

// ---------- Контекст настроек ----------
const SettingsContext = createContext(null);

export const useSettings = function () {
  return useContext(SettingsContext);
};

export default function SettingsTabView() {
  const { t } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);
  const {
    permissions,
    projectId,
  } = useProject();
  const navigate = useNavigate();
  const query = useQuery();

  const TABS = {
    general: t("project.settings.tabs.general", "General"),
    team: t("project.settings.tabs.team", "Team"),
    notifications: t("project.settings.tabs.notifications", "Notifications"),
    customFields: t("project.settings.tabs.customFields", "Custom Fields"),
    owls: t("project.settings.tabs.owls", "Owls"),
    // access: t("project.settings.tabs.access"),
  };

  // вкладки
  const [activeTab, setActiveTab] = useState(
    query.get("tab") && TABS[query.get("tab")] ? query.get("tab") : "general",
  );

  // общий стейт проекта
  const [projectName, setProjectName] = useState("");
  const [projectPic, setProjectPic] = useState("");
  const [projectRole, setProjectRole] = useState("");
  const [registrationDate, setRegistrationDate] = useState("");

  // Уведомления
  const [informAboutExpiredTasks, setInformAboutExpiredTasks] = useState(false);
  const [informAboutUpcomingTasks, setInformAboutUpcomingTasks] =
    useState(false);
  const [informAboutTodaysTasks, setInformAboutTodaysTasks] = useState(false);
  const [isProjectOwner, setIsProjectOwner] = useState(false);

  // Доступность
  const [publicUserKey, setPublicUserKey] = useState({
    status: false,
    key: "",
  });
  const [publicReadonlyKey, setPublicReadonlyKey] = useState({
    status: false,
    key: "",
  });
  // эффекты
  useEffect(
    function () {
      loadProjectProfile();
    },
    [projectId],
  );

  // синхронизируем ?tab=
  useEffect(
    function () {
      var s = new URLSearchParams(window.location.search);
      if (s.get("tab") !== activeTab) {
        s.set("tab", activeTab);
        navigate({ search: s.toString() }, { replace: true });
      }
    },
    [activeTab, navigate],
  );

  // API & методы
  const loadProjectProfile = function () {
    rest.get("/load_project_profile/" + projectId).then(function (response) {
      var rsp = response.data || {};
      setProjectName(rsp.projectName);
      setProjectPic(rsp.projectPic);
      setRegistrationDate(rsp.registrationDate);
      setProjectRole(rsp.projectRole);

      setInformAboutExpiredTasks(!!rsp.informAboutExpiredTasks);
      setInformAboutUpcomingTasks(!!rsp.informAboutUpcomingTasks);
      setInformAboutTodaysTasks(!!rsp.informAboutTodaysTasks);
      setIsProjectOwner(Boolean(rsp.isProjectOwner));
      setPublicUserKey(rsp.publicAccessUserKey);
      setPublicReadonlyKey(rsp.publicAccessReadonlyKey);
    });
  };

  const adoptProjectName = function (newProjectName) {
    setProjectName(newProjectName);
    rest
      .post("/update_project_info", {
        projectId: projectId,
        newProjectName: newProjectName,
      })
      .then(function (resp) {
        console.log(resp.data);
        showSnackbar(resp.data);
      });
  };

  const adoptProjectPic = function (pic, message) {
    setProjectPic(pic);
    showSnackbar(message);
  };

  const updateProjectOptions = function (attr, val) {
    if (attr === "informAboutExpiredTasks") setInformAboutExpiredTasks(val);
    if (attr === "informAboutUpcomingTasks") setInformAboutUpcomingTasks(val);
    if (attr === "informAboutTodaysTasks") setInformAboutTodaysTasks(val);
    rest.post("/update_project_settings", {
      attr: attr,
      val: val,
      projectId: projectId,
    });
  };

  const switchPublicLink = function (accessType, status) {
    if (status) {
      rest
        .post("/modify_public_link", {
          projectId: projectId,
          accessType: accessType,
          action: "create",
        })
        .then(function (response) {
          var key = response.data.projectKey;
          var keyData = { status: status, key: key };
          if (accessType === "user") setPublicUserKey(keyData);
          else setPublicReadonlyKey(keyData);
        });
    } else {
      var keyData = { status: false, key: "" };
      rest
        .post("/modify_public_link", {
          projectId: projectId,
          accessType: accessType,
          action: "delete",
        })
        .then(function () {
          if (accessType === "user") setPublicUserKey(keyData);
          else setPublicReadonlyKey(keyData);
        });
    }
  };

  const contextValue = useMemo(
    function () {
      return {
        projectId: projectId,
        projectName: projectName,
        projectPic: projectPic,
        projectRole: projectRole,
        registrationDate: registrationDate,

        informAboutExpiredTasks: informAboutExpiredTasks,
        informAboutUpcomingTasks: informAboutUpcomingTasks,
        informAboutTodaysTasks: informAboutTodaysTasks,

        isProjectOwner: isProjectOwner,

        publicUserKey: publicUserKey,
        publicReadonlyKey: publicReadonlyKey,

        loadProjectProfile: loadProjectProfile,
        adoptProjectName: adoptProjectName,
        adoptProjectPic: adoptProjectPic,
        updateProjectOptions: updateProjectOptions,
        switchPublicLink: switchPublicLink,
        showSnackbar: showSnackbar,
      };
    },
    [
      projectId,
      projectName,
      projectPic,
      projectRole,
      registrationDate,
      informAboutExpiredTasks,
      informAboutUpcomingTasks,
      informAboutTodaysTasks,
      isProjectOwner,
      publicUserKey,
      publicReadonlyKey,
    ],
  );

  const NavItem = function (props) {
    var id = props.id;
    var label = props.label;
    var isActive = activeTab === id;
    return (
      <button
        className={
          "cursor-pointer flex-shrink-0 md:w-full rounded-xl px-3 py-2 text-left text-sm transition-colors duration-200 whitespace-nowrap " +
          (isActive
            ? "bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600"
            : "text-gray-700 hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800")
        }
        onClick={function () {
          setActiveTab(id);
        }}
        aria-current={isActive ? "page" : undefined}
      >
        {label}
      </button>
    );
  };

  return (
    <>
      {permissions.projectSettingsEntrance && (
        <div className="flex h-full min-h-0 flex-col bg-[radial-gradient(circle_at_top,_rgba(254,240,208,0.42),transparent_28%),linear-gradient(180deg,#f8fafc_0%,#f5f7fb_100%)] text-slate-900 transition-colors duration-200 ease-out dark:bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.06),transparent_42%),linear-gradient(180deg,#131d33_0%,#0e1626_48%,#0b1120_100%)] dark:text-slate-100">
          <SettingsContext.Provider value={contextValue}>
            <div className="mobile-nav-clearance flex-1 min-h-0 overflow-y-auto px-6 py-4 sm:px-9 sm:py-5 lg:px-14">
              <div className="mx-auto w-full max-w-[1180px]">
                <div className="relative flex items-center gap-3 px-1 pt-8 pb-6 sm:pt-10">
                  <h1 className="min-w-0 flex-1 text-[clamp(1.2rem,1.45vw,1.55rem)] font-semibold tracking-tight text-slate-900 dark:text-white">
                    {t("project.settings.pageTitle", "Project settings")}
                  </h1>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_1fr]">
                  {/* Левая колонка — список пунктов */}
                  <aside className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/60">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                      {t("project.settings.title", "Settings")}
                    </div>
                    <nav
                      className="flex flex-nowrap gap-2 overflow-x-auto md:block md:space-y-1 md:overflow-visible"
                      aria-label={t("project.settings.nav.ariaLabel", "Settings items")}
                    >
                      <NavItem id="general" label={TABS.general} />
                      <NavItem id="team" label={TABS.team} />
                      <NavItem id="notifications" label={TABS.notifications} />
                      <NavItem id="customFields" label={TABS.customFields} />
                      <NavItem id="owls" label={TABS.owls} />
                      {/* <NavItem id="access" label={TABS.access} /> */}
                    </nav>
                  </aside>

                  {/* Правая колонка — выбранный раздел */}
                  <main className="min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm backdrop-blur transition-colors duration-300 dark:border-slate-700/60 dark:bg-slate-800/60">
                    {activeTab === "general" && <GeneralSettings />}
                    {activeTab === "team" && <TeamSettings />}
                    {activeTab === "notifications" && <NotificationsSettings />}
                    {activeTab === "customFields" && <CustomFieldsSettings />}
                    {activeTab === "owls" && <OwlSettings />}
                    {activeTab === "access" && <AccessSettings />}
                  </main>
                </div>
              </div>
            </div>
          </SettingsContext.Provider>
        </div>
      )}
    </>
  );
}

// Экспорт контекста для детей
export { SettingsContext };

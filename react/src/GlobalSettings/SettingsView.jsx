import React, { useContext, useEffect, useState } from "react";
import { Bars3Icon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import rest from "../http/axios";
import AppContext from "../Context/AppContext";
import Snackbar from "../Components/SnackBar";
import FeedbackTab from "./Tabs/FeedbackTab";
import { useTranslation } from "react-i18next";
import NotificationsTab from "./Tabs/NotificationsTab";
import ProfileView from "./Tabs/ProfileView";
import LegalTab from "./Tabs/LegalTab";
import { extractErrorText, extractResponseText } from "../utils/errorText";

const PROFILE_TABS = new Set([
  "profile",
  "notifications",
  "feedback",
  "legal",
]);

function normalizeProfileTab(tabValue) {
  return PROFILE_TABS.has(tabValue) ? tabValue : "profile";
}

function buildProfilePath(tabValue) {
  var normalizedTab = normalizeProfileTab(tabValue);
  if (normalizedTab === "profile") {
    return "/web_app/profile";
  }
  return "/web_app/profile/" + normalizedTab;
}

export default function SettingsView() {
  const { currentUser, updateUserProfileEvent } = useContext(AppContext);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();

  const activeTabFromState =
    location &&
    location.state &&
    typeof location.state.activeTab === "string"
      ? location.state.activeTab
      : null;
  const activeTab = normalizeProfileTab(params.tab || activeTabFromState);
  const [firstName, setFirstName] = useState(
    currentUser.firstName || currentUser.name || "",
  );
  const [secondName, setSecondName] = useState(currentUser.secondName || "");
  const [pass1, setPass1] = useState("");
  const [pass2, setPass2] = useState("");
  const [snackbar, setSnackbar] = useState({ status: false, message: "" });
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const showSnackbar = function (message) {
    setSnackbar({ status: true, message: message });
  };

  const hideSnackBar = function () {
    setSnackbar({ status: false, message: "" });
  };

  useEffect(
    function () {
      setFirstName(currentUser.firstName || currentUser.name || "");
      setSecondName(currentUser.secondName || "");
    },
    [
      currentUser.firstName,
      currentUser.name,
      currentUser.secondName,
    ],
  );

  const saveProfileData = function (event, profileUpdates) {
    event.preventDefault();
    const trimmedFirstName = (firstName || "").toString().trim();
    const trimmedSecondName = (secondName || "").toString().trim();
    const hasAboutMe = profileUpdates && Object.prototype.hasOwnProperty.call(profileUpdates, "aboutMe");
    const aboutMe = hasAboutMe ? String(profileUpdates.aboutMe || "").trim() : null;

    if (!trimmedFirstName || !trimmedSecondName) {
      showSnackbar(
        t("globalSettings.settingsView.errors.namePartsRequired", "Enter your first and last name"),
      );
      return Promise.reject(new Error("Name and surname are required"));
    }

    if (hasAboutMe && aboutMe.length > 2000) {
      showSnackbar(t("globalSettings.settingsView.errors.aboutMeTooLong", "The description must be 2000 characters or less"));
      return Promise.reject(new Error("About me is too long"));
    }

    const payload = {
        firstName: trimmedFirstName,
        secondName: trimmedSecondName,
    };
    if (hasAboutMe) payload.aboutMe = aboutMe;

    return rest
      .post("/update_user_profile", payload)
      .then(function (resp) {
        var responseData = resp && resp.data ? resp.data : {};
        showSnackbar(responseData.message || t("globalSettings.settingsView.actions.saveProfile", "Save profile"));

        var savedFirstName = trimmedFirstName;
        var savedSecondName = trimmedSecondName;
        var fullName = [savedFirstName, savedSecondName].join(" ");
        if (resp && resp.data) {
          if (typeof resp.data.firstName === "string")
            savedFirstName = resp.data.firstName;
          if (typeof resp.data.secondName === "string")
            savedSecondName = resp.data.secondName;
          if (typeof resp.data.fullName === "string") {
            fullName = resp.data.fullName;
          } else {
            fullName = [savedFirstName, savedSecondName]
              .map(function (value) { return value.trim(); })
              .filter(Boolean)
              .join(" ");
          }
        }

        updateUserProfileEvent({
          fullName: fullName,
          name: savedFirstName,
          firstName: savedFirstName,
          secondName: savedSecondName,
          ...(typeof responseData.aboutMe === "string"
            ? { aboutMe: responseData.aboutMe }
            : {}),
        });
      })
      .catch(function (error) {
        showSnackbar(
          extractErrorText(error, t("globalSettings.settingsView.errors.profileSaveFailed", "Failed to save profile")),
        );
        throw error;
      });
  };

  const saveNewPassword = function (event) {
    event.preventDefault();
    if (pass1 === pass2) {
      rest
        .post("/update_password", { password: pass1 })
        .then(function (resp) {
          showSnackbar(
            extractResponseText(
              resp && resp.data,
              t("globalSettings.settingsView.notifications.passwordChanged", "Password changed"),
            ),
          );
          setPass1("");
          setPass2("");
        })
        .catch(function (error) {
          showSnackbar(
            extractErrorText(error, t("globalSettings.settingsView.errors.passwordChangeFailed", "Error changing password")),
          );
        });
    } else {
      showSnackbar(t("globalSettings.settingsView.errors.passwordsNotMatch", "Passwords do not match"));
    }
  };

  const handleLogout = function () {
    navigate("/logout");
  };

  const openLogoutModal = function () {
    setIsLogoutModalOpen(true);
  };

  const closeLogoutModal = function () {
    setIsLogoutModalOpen(false);
  };

  useEffect(
    function () {
      var canonicalPath = buildProfilePath(activeTab);
      if (location.pathname !== canonicalPath) {
        navigate(canonicalPath, { replace: true });
      }
    },
    [activeTab, location.pathname, navigate],
  );

  const openTab = function (nextTab) {
    navigate(buildProfilePath(nextTab));
    setMobileNavOpen(false);
  };

  return (
    <div className="fixed inset-0 sm:static sm:inset-auto h-full w-full overflow-hidden">
      <div className="h-full w-full pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] flex min-h-0 flex-col">
        <Snackbar
          open={snackbar.status}
          onClose={hideSnackBar}
          severity={snackbar.severity}
          message={snackbar.message}
          autoHideDuration={4000}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        />

        {/* Единая прокручиваемая область — стиль как ProjectListView */}
        <div className="mobile-nav-clearance flex-1 min-h-0 overflow-y-auto primary-bg-surface bg-[radial-gradient(circle_at_top,_rgba(254,240,208,0.42),transparent_28%)] px-6 py-4 text-slate-900 transition-colors duration-200 ease-out sm:px-9 sm:py-5 lg:px-14 dark:bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.06),transparent_42%),linear-gradient(180deg,#131d33_0%,#0e1626_48%,#0b1120_100%)] dark:text-slate-100">
          <div className="mx-auto w-full max-w-[1180px]">

            {/* Заголовок + бутерброд на мобильном */}
            <div className="relative flex items-center gap-3 px-1 pt-8 pb-6 sm:pt-10">
              <h1 className="min-w-0 flex-1 text-[clamp(1.2rem,1.45vw,1.55rem)] font-semibold tracking-tight text-slate-900 dark:text-white">
                {t("globalSettings.settingsView.navigation.title", "Settings")}
              </h1>

              {/* Бутерброд — только на < md */}
              <div className="relative md:hidden">
                <button
                  type="button"
                  onClick={function () { setMobileNavOpen(function (v) { return !v; }); }}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-sm font-medium text-slate-700 shadow-sm backdrop-blur transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
                  aria-haspopup="menu"
                  aria-expanded={mobileNavOpen ? "true" : "false"}
                >
                  <Bars3Icon className="h-4 w-4" aria-hidden="true" />
                  <ChevronDownIcon
                    className={"h-3.5 w-3.5 transition-transform " + (mobileNavOpen ? "rotate-180" : "")}
                    aria-hidden="true"
                  />
                </button>

                {mobileNavOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={function () { setMobileNavOpen(false); }}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-2 z-50 w-64 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-xl dark:border-gray-800 dark:bg-gray-950"
                    >
                      <div className="p-2 flex flex-col gap-1">
                        {[
                          { id: "profile", label: t("globalSettings.settingsView.navigation.tabs.profile", "Profile") },
                          { id: "notifications", label: t("globalSettings.settingsView.navigation.tabs.notifications", "Notifications") },
                          { id: "feedback", label: t("globalSettings.settingsView.navigation.tabs.feedback", "Feedback") },
                          { id: "legal", label: t("globalSettings.settingsView.navigation.tabs.legal", "Legal") },
                        ].map(function (item) {
                          var isActive = activeTab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitem"
                              onClick={function () { openTab(item.id); }}
                              className={
                                "flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-xl cursor-pointer transition-colors w-full text-left " +
                                (isActive
                                  ? "bg-indigo-50 text-indigo-700 dark:bg-gray-900 dark:text-gray-200"
                                  : "text-gray-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-gray-900")
                              }
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>

            {/* Сетка: aside слева (только md+) + main */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_1fr]">
              <aside className="hidden md:block rounded-2xl border border-slate-200/80 bg-white/80 p-4 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/60">
                <div className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  {t("globalSettings.settingsView.navigation.title", "Settings")}
                </div>
                <nav className="space-y-1" aria-label={t("globalSettings.settingsView.navigation.ariaNav", "Settings items")}>
                  <NavItem id="profile" label={t("globalSettings.settingsView.navigation.tabs.profile", "Profile")} isActive={activeTab === "profile"} onClick={openTab} />
                  <NavItem id="notifications" label={t("globalSettings.settingsView.navigation.tabs.notifications", "Notifications")} isActive={activeTab === "notifications"} onClick={openTab} />
                  <NavItem id="feedback" label={t("globalSettings.settingsView.navigation.tabs.feedback", "Feedback")} isActive={activeTab === "feedback"} onClick={openTab} />
                  <NavItem id="legal" label={t("globalSettings.settingsView.navigation.tabs.legal", "Legal")} isActive={activeTab === "legal"} onClick={openTab} />
                </nav>
              </aside>

              <main className="min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm backdrop-blur transition-colors duration-300 dark:border-slate-700/60 dark:bg-slate-800/60">
                {activeTab === "profile" && (
                  <ProfileView
                    currentUser={currentUser}
                    firstName={firstName}
                    setFirstName={setFirstName}
                    secondName={secondName}
                    setSecondName={setSecondName}
                    updateUserProfileEvent={updateUserProfileEvent}
                    onSubmitProfile={saveProfileData}
                    onRequestLogout={openLogoutModal}
                    showSnackbar={showSnackbar}
                    saveNewPassword={saveNewPassword}
                    pass1={pass1}
                    pass2={pass2}
                    setPass1={setPass1}
                    setPass2={setPass2}
                  />
                )}
                {activeTab === "notifications" && <NotificationsTab />}
                {activeTab === "feedback" && <FeedbackTab />}
                {activeTab === "legal" && <LegalTab />}
              </main>
            </div>

            <ConfirmLogoutModal
              open={isLogoutModalOpen}
              onConfirm={function () {
                closeLogoutModal();
                handleLogout();
              }}
              onCancel={closeLogoutModal}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function NavItem(props) {
  var baseClasses =
    "w-full rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors duration-200 cursor-pointer";
  var activeClasses =
    "bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600";
  var inactiveClasses =
    "text-gray-700 hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <button
      type="button"
      onClick={function () {
        props.onClick(props.id);
      }}
      className={
        baseClasses + " " + (props.isActive ? activeClasses : inactiveClasses)
      }
    >
      {props.label}
    </button>
  );
}

function ConfirmLogoutModal(props) {
  const { t } = useTranslation();
  const { open, onConfirm, onCancel } = props;

  if (!open) {
    return null;
  }

  return (
    <div
      className="
        fixed inset-0 z-50 flex items-center justify-center bg-black/40
        transition-colors duration-200
      "
      aria-modal="true"
      role="dialog"
    >
      <div
        className="
          w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-4 shadow-lg
          dark:border-gray-700 dark:bg-gray-900
        "
      >
        <h2 className="mb-2 text-lg font-semibold text-gray-900 dark:text-gray-300">
          {t("globalSettings.settingsView.logoutModal.title", "Log out of your account?")}
        </h2>
        <p className="mb-4 text-sm text-gray-700 dark:text-slate-200">
          {t("globalSettings.settingsView.logoutModal.description", "Are you sure you want to log out? You will need to enter your credentials to sign in again.")}
        </p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="
              inline-flex items-center rounded-2xl border border-gray-300 bg-white px-3 py-1.5 text-sm
              font-medium text-gray-700 hover:bg-gray-50 active:scale-[0.99] cursor-pointer
              dark:bg-gray-900 dark:border-gray-600 dark:text-slate-300 dark:hover:bg-slate-800
            "
          >
            {t("globalSettings.settingsView.logoutModal.cancel", "Cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="
              inline-flex items-center rounded-2xl bg-red-600 px-3 py-1.5 text-sm font-medium text-white
              hover:bg-red-700 active:scale-[0.99] cursor-pointer
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            {t("globalSettings.settingsView.logoutModal.confirm", "Yes, log out")}
          </button>
        </div>
      </div>
    </div>
  );
}

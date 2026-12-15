import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import GeneralInfo from "./GeneralInfo";
import TeamInfo from "./TeamInfo";
import LabelsInfo from "./LabelsInfo";

// значения нам нужны только для проверки существования таба
const TABS = {
  general: true,
  team: true,
  labels: true,
};

const useQuery = () => new URLSearchParams(useLocation().search);

export default function AnalyticsTabView() {
  const navigate = useNavigate();
  const query = useQuery();
  const { t } = useTranslation();

  // вкладки
  const [activeTab, setActiveTab] = useState(
    query.get("tab") && TABS[query.get("tab")] ? query.get("tab") : "general",
  );

  // синхронизируем ?tab=
  useEffect(
    function () {
      const s = new URLSearchParams(window.location.search);
      if (s.get("tab") !== activeTab) {
        s.set("tab", activeTab);
        navigate({ search: s.toString() }, { replace: true });
      }
    },
    [activeTab, navigate],
  );

  const NavItem = function ({ id, label }) {
    const isActive = activeTab === id;
    return (
      <button
        className={
          "cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium transition-colors duration-150 ease-out " +
          (isActive
            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
            : "border border-gray-300 text-gray-500 hover:border-gray-400 hover:text-gray-700 dark:border-gray-600 dark:text-slate-400 dark:hover:border-gray-500 dark:hover:text-slate-300")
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
    <div
      className="
        flex h-full min-h-0 flex-col
        bg-gray-50 text-gray-900
        dark:bg-gray-950 dark:text-slate-300
        transition-colors duration-200 ease-out
      "
    >
      {/* Верхняя навигация — пилюли */}
      <div className="flex items-center gap-1 border-b border-gray-200 px-4 py-2 dark:border-gray-800">
        <nav className="flex items-center gap-1" aria-label={t("analytics.analyticsTabView.navigation.ariaLabel", "Project analytics sections")}>
          <NavItem id="general" label={t("analytics.analyticsTabView.tabs.general", "General info")} />
          <NavItem id="team" label={t("analytics.analyticsTabView.tabs.team", "Team")} />
          <NavItem id="labels" label={t("analytics.analyticsTabView.tabs.labels", "Labeling")} />
        </nav>
      </div>

      {/* Контент */}
      <main className="flex-1 min-h-0 overflow-y-auto p-4">
        {activeTab === "general" && <GeneralInfo />}
        {activeTab === "team" && <TeamInfo />}
        {activeTab === "labels" && <LabelsInfo />}
      </main>
    </div>
  );
}

import React from "react";
import ActiveProjectShell from "./ActiveProjectShell.jsx";
import SettingsTabView from "./SettingsTab/SettingsTabView.jsx";

export default function ProjectSettingsPage() {
  return (
    <ActiveProjectShell activeTab="settings" showBack>
      {function () {
        return <SettingsTabView />;
      }}
    </ActiveProjectShell>
  );
}

import React from "react";
import { useTranslation } from "react-i18next";

export default function NoAccessView() {
  const { t } = useTranslation();

  return (
    <div className="p-4">
      <h2 className="text-2xl font-bold mb-4">{t("project.noAccess.title", "Access denied")}</h2>
      <p>{t("project.noAccess.description", "You do not have permission to access this project.")}</p>
    </div>
  );
}

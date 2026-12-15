import React, { useMemo } from "react";
import { BiCopy } from "react-icons/bi";
import { useTranslation } from "react-i18next";
import Checkbox from "../../../Components/Checkbox";
import { useSettings } from "../SettingsTabView";
import { webOrigin } from "../../../desktop/desktopBridge";

export default function AccessSettings() {
  const { t } = useTranslation();
  const {
    projectRole,
    publicUserKey,
    publicReadonlyKey,
    switchPublicLink,
    showSnackbar,
  } = useSettings();

  const userLink = useMemo(
    () =>
      publicUserKey.key
        ? `${webOrigin()}/web_app/public_access/user/${publicUserKey.key}`
        : "",
    [publicUserKey.key],
  );

  const readonlyLink = useMemo(
    () =>
      publicReadonlyKey.key
        ? `${webOrigin()}/web_app/public_access/readonly/${publicReadonlyKey.key}`
        : "",
    [publicReadonlyKey.key],
  );

  return (
    <section className="rounded-2xl border border-gray-200 bg-slate-50 p-4 shadow-sm transition-colors duration-200 dark:border-gray-700 dark:bg-gray-900">
      <h1 className="mb-4 text-2xl font-bold text-gray-900 dark:text-gray-300 transition-colors duration-200">
        {t("project.shell.accessSettings.title", "Project access")}
      </h1>

      {/* Доступ Администратор */}
      <Checkbox
        id="access-settings-admin"
        checked={publicUserKey.status}
        onChange={(e) => switchPublicLink("user", e.target.checked)}
        className="mb-6"
        inputClassName="h-5 w-5"
        label={t("project.shell.accessSettings.adminAccess.label", "Enable access via link with the “Administrator” role")}
        description={t("project.shell.accessSettings.adminAccess.description", "By following this link, the user will get full access to the project.")}
      >
        {publicUserKey.status && (
          <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-center">
            <input
              value={userLink}
              readOnly
              className="w-full rounded-lg border border-gray-300 bg-slate-100 px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors duration-200 dark:border-gray-600 dark:bg-gray-800 dark:text-slate-300"
            />
            <button
              className="mt-2 inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 shadow-sm transition-colors duration-200 hover:bg-indigo-700 md:mt-0 cursor-pointer whitespace-nowrap"
              onClick={() => {
                navigator.clipboard.writeText(userLink);
                showSnackbar(t("project.shell.accessSettings.copied", "Copied to clipboard"));
              }}
            >
              <BiCopy className="mr-2 text-lg" />
              {t("project.shell.accessSettings.copyLink", "Copy link")}
            </button>
          </div>
        )}
      </Checkbox>

      {/* Доступ Только чтение */}
      <Checkbox
        id="access-settings-readonly"
        checked={publicReadonlyKey.status}
        onChange={(e) => switchPublicLink("readonly", e.target.checked)}
        inputClassName="h-5 w-5"
        label={t("project.shell.accessSettings.readonlyAccess.label", "Enable access via link with the “Read-only” role")}
        description={t(
          "project.shell.accessSettings.readonlyAccess.description", "The user will be able to view the project and write comments, but not change tasks.",
        )}
      >
        {publicReadonlyKey.status && (
          <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-center">
            <input
              value={readonlyLink}
              readOnly
              className="w-full rounded-lg border border-gray-300 bg-slate-100 px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors duration-200 dark:border-gray-600 dark:bg-gray-800 dark:text-slate-300"
            />
            <button
              className="mt-2 inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 shadow-sm transition-colors duration-200 hover:bg-indigo-700 md:mt-0 cursor-pointer whitespace-nowrap"
              onClick={() => {
                navigator.clipboard.writeText(readonlyLink);
                showSnackbar(t("project.shell.accessSettings.copied", "Copied to clipboard"));
              }}
            >
              <BiCopy className="mr-2 text-lg" />
              {t("project.shell.accessSettings.copyLink", "Copy link")}
            </button>
          </div>
        )}
      </Checkbox>
    </section>
  );
}

import React, { useState } from "react";
import { usePWAInstall } from "./usePWAInstall";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

function PWAInstallBanner() {
  const { t } = useTranslation();
  const { canInstall, install } = usePWAInstall();
  const [closed, setClosed] = useState(false);

  if (true || !canInstall || closed) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-4 z-[60] flex justify-center px-2 lg:hidden">
      <div className="relative w-full max-w-md px-4 py-3 rounded-2xl bg-slate-100 text-gray-900 shadow-md shadow-slate-200/60 border border-gray-200 flex items-center gap-3 transition-colors duration-300 dark:bg-gray-900 dark:text-slate-300 dark:border-gray-700 dark:shadow-slate-950/40">
        <button
          type="button"
          onClick={function () {
            setClosed(true);
          }}
          className="cursor-pointer absolute -top-2 -right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-200/90 border border-gray-300 text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-100 hover:text-gray-900 dark:bg-gray-800/90 dark:border-gray-700 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-slate-50"
        >
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">
            {t("pwa.pwaInstallBanner.accessibility.close", "Close")}
          </span>
        </button>

        <div className="flex flex-col">
          <span className="text-sm font-medium text-gray-900 dark:text-gray-300">
            {t(
              "pwa.pwaInstallBanner.header.title",
              "Install Branzy as an app?",
            )}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-300">
            {t(
              "pwa.pwaInstallBanner.header.description",
              "Quick access from your home screen in a separate window without the address bar.",
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={install}
          className="cursor-pointer ml-auto px-3 py-1.5 rounded-xl bg-blue-500 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-blue-600 dark:bg-blue-500 dark:hover:bg-blue-400"
        >
          {t("pwa.pwaInstallBanner.actions.install", "Install")}
        </button>
      </div>
    </div>
  );
}

export default PWAInstallBanner;

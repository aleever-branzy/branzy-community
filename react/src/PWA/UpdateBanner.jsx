import React, { useState, useSyncExternalStore } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import Button from "../Components/Button.jsx";
import {
  applyAppUpdate,
  getAppUpdateState,
  subscribeAppUpdate,
} from "./appUpdate";

function UpdateBanner() {
  const { t } = useTranslation();
  const { ready, blocked } = useSyncExternalStore(
    subscribeAppUpdate,
    getAppUpdateState,
  );
  const [closed, setClosed] = useState(false);
  const [applying, setApplying] = useState(false);

  if (!ready || blocked || closed) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[1000] flex justify-center px-2"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-gray-200 bg-slate-100 px-4 py-3 text-gray-900 shadow-md dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300">
        <span className="min-w-0 flex-1 text-sm font-medium">
          {t("pwa.update.title", "A new version is available")}
        </span>
        <Button
          size="sm"
          rounded="xl"
          disabled={applying}
          onClick={() => {
            setApplying(true);
            applyAppUpdate();
          }}
        >
          {t("pwa.update.action", "Update")}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          rounded="full"
          aria-label={t("pwa.update.close", "Later")}
          title={t("pwa.update.close", "Later")}
          onClick={() => setClosed(true)}
        >
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export default UpdateBanner;

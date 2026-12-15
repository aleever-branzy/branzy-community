import React, { useEffect, useState, useSyncExternalStore } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import Button from "../Components/Button.jsx";
import { getAppUpdateState, subscribeAppUpdate } from "../PWA/appUpdate";
import { desktop } from "./desktopBridge";

/**
 * «Есть новая версия» в приложении (самообновление, desktop_branzy/updater.js).
 * «Обновить» скачивает версию и перезапускает приложение. Во время звонка
 * кнопка неактивна, а main-процесс не даёт установить обновление.
 */
export default function DesktopUpdateBanner() {
  const { t } = useTranslation();
  const updater = desktop?.updater || null;
  // blocked выставляет CallContext, пока идёт звонок.
  const { blocked } = useSyncExternalStore(subscribeAppUpdate, getAppUpdateState);
  const [state, setState] = useState(null);
  const [dismissed, setDismissed] = useState(null); // версия, скрытая до перезапуска
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!updater) return undefined;
    let alive = true;
    const off = updater.onState((next) => alive && setState(next));
    updater.getState().then((next) => alive && setState(next)).catch(() => {});
    return () => {
      alive = false;
      off();
    };
  }, [updater]);

  useEffect(() => {
    updater?.setBusy(blocked).catch(() => {});
  }, [updater, blocked]);

  if (!updater || !state?.version) return null;
  if (!["available", "downloading", "downloaded", "error"].includes(state.status)) return null;
  if (dismissed === state.version && state.status !== "downloading") return null;

  const downloading = state.status === "downloading";
  const downloaded = state.status === "downloaded";

  const install = async () => {
    setFailed(false);
    try {
      const result = await updater.install();
      if (result?.ok === false && result.reason !== "busy") setFailed(true);
    } catch {
      setFailed(true);
    }
  };

  let text = t("desktopUpdate.available", { version: state.version, defaultValue: "Version {{version}} is available" });
  if (downloading) text = t("desktopUpdate.downloading", { percent: state.percent || 0, defaultValue: "Downloading the update… {{percent}}%" });
  else if (state.status === "error" || failed) text = t("desktopUpdate.error", "Could not download the update");
  else if (downloaded) text = t("desktopUpdate.ready", { version: state.version, defaultValue: "Version {{version}} is ready to install" });

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-3 z-[1000] flex justify-center px-2"
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-gray-200 bg-slate-100 px-4 py-3 text-gray-900 shadow-md dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300">
        <span className="min-w-0 flex-1 text-sm font-medium">
          {text}
          {blocked && !downloading ? (
            <span className="mt-0.5 block text-xs font-normal text-gray-500 dark:text-slate-400">
              {t("desktopUpdate.afterCall", "You can update after the call ends")}
            </span>
          ) : null}
        </span>
        <Button size="sm" rounded="xl" disabled={blocked || downloading} onClick={install}>
          {downloaded ? t("desktopUpdate.restart", "Restart") : t("pwa.update.action", "Update")}
        </Button>
        {downloading ? null : (
          <Button
            variant="ghost"
            size="icon"
            rounded="full"
            aria-label={t("pwa.update.close", "Later")}
            title={t("pwa.update.close", "Later")}
            onClick={() => setDismissed(state.version)}
          >
            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

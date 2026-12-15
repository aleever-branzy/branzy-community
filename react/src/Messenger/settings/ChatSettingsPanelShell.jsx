import React from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeftIcon } from "@heroicons/react/24/outline";

export default function ChatSettingsPanelShell({ onBack, title, actions, children, contentClassName = "px-6 py-4" }) {
  const { t } = useTranslation();

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-white/40 dark:bg-gray-900/20">
      <div className="shrink-0 border-b border-gray-200 px-3 dark:border-gray-800">
        <div className="flex items-center gap-2 py-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full p-1.5 text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            title={t("common.back", { defaultValue: "Назад" })}
            aria-label={t("common.back", { defaultValue: "Назад" })}
          >
            <ChevronLeftIcon className="h-5 w-5" aria-hidden="true" />
          </button>
          <h2 className="min-w-0 flex-1 truncate text-center text-lg font-semibold text-gray-900 dark:text-slate-200">
            {title || t("messages.chatSettings.title", {
              defaultValue: "Настройки чата",
            })}
          </h2>
          <div
            className="flex w-[4.75rem] shrink-0 items-center justify-end"
            aria-hidden={actions ? undefined : "true"}
          >
            {actions || null}
          </div>
        </div>
      </div>

      <div className={"min-h-0 flex-1 overflow-y-auto " + contentClassName}>
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </div>
    </div>
  );
}

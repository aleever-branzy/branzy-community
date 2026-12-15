import React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ModalView from "./ModalView";

// Показывается один раз за загрузку приложения, когда пробный период закончился
// и подписки нет. Закрывается: без подписки пользователь остаётся в проектах,
// платные действия по-прежнему блокирует бэкенд (services/paywall.py).
export default function TrialEndedModal({ onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  function choosePlan() {
    onClose();
    navigate("/web_app/subscription/purchase");
  }

  return (
    <ModalView
      title=""
      onClose={onClose}
      variant="dialog"
      smWidth="40rem"
      closeLabel={t("components.trialEndedModal.actions.later", "Not now")}
      footer={
        <button
          type="button"
          onClick={choosePlan}
          className="cursor-pointer inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:text-gray-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("components.trialEndedModal.actions.choosePlan", "Choose a plan")}
        </button>
      }
    >
      <div className="flex flex-col overflow-hidden rounded-2xl sm:flex-row">
        <div className="flex items-center justify-center bg-red-900 p-8 sm:w-2/5">
          <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.2" aria-hidden="true">
            <path d="M12 3 4 7v10l8 4 8-4V7z" />
            <path d="M4 7l8 4 8-4M12 11v10" />
          </svg>
        </div>
        <div className="flex-1 p-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            {t("components.trialEndedModal.title", "Your free trial has ended")}
          </h2>
          <p className="mt-3 text-sm text-gray-700 dark:text-slate-300">
            {t(
              "components.trialEndedModal.body",
              "Choose a plan to keep working with projects: create, move and delete tasks, chat and reports. Your projects stay available to view, and chats stay free.",
            )}
          </p>
        </div>
      </div>
    </ModalView>
  );
}

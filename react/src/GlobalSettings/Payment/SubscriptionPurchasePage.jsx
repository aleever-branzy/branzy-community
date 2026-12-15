import React from "react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import LicensePurchase from "./LicensePurchase";

/**
 * Standalone purchase surface. It intentionally lives outside the settings
 * shell so a user can compare plans without the application navigation around
 * it. Subscription management lives in People: /web_app/people?section=subscription.
 */
function SubscriptionPurchasePage() {
  var { t } = useTranslation();
  var navigate = useNavigate();

  function goBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate("/web_app/tasks", { replace: true });
  }

  return (
    <div className="relative flex min-h-[100dvh] overflow-y-auto bg-slate-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <button
        type="button"
        onClick={goBack}
        aria-label={t("globalSettings.subscriptionPurchasePage.navigation.back", "Back")}
        title={t("globalSettings.subscriptionPurchasePage.navigation.back", "Back")}
        className="absolute left-4 top-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white/90 text-gray-600 shadow-lg shadow-slate-200/50 backdrop-blur transition hover:border-gray-300 hover:bg-white hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-400/60 dark:border-gray-700 dark:bg-gray-900/90 dark:text-gray-300 dark:shadow-black/20 dark:hover:border-gray-600 dark:hover:bg-gray-800 dark:hover:text-white sm:left-6 sm:top-5 lg:left-8"
      >
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="mx-auto min-h-[100dvh] w-full flex-1 px-4 py-4 sm:px-6 sm:py-5 lg:px-10">
        <LicensePurchase compact />
      </div>
    </div>
  );
}

export default SubscriptionPurchasePage;

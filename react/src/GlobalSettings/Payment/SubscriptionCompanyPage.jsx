import React, { useEffect, useState } from "react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import Button from "../../Components/Button";
import rest from "../../http/axios";
import useLicenseCheckout from "./useLicenseCheckout";

function formatMoney(value, currency) {
  var amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch (error) {
    return String(amount) + " " + (currency || "");
  }
}

/**
 * Step between plan selection and payment for team plans: the buyer names the
 * company that will own the subscription and becomes its administrator.
 */
function SubscriptionCompanyPage() {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var [searchParams] = useSearchParams();
  var planCode = searchParams.get("plan") || "";
  var checkout = useLicenseCheckout();
  var [plan, setPlan] = useState(null);
  var [loading, setLoading] = useState(true);
  var [companyName, setCompanyName] = useState("");
  var trimmedName = companyName.trim();

  useEffect(function () {
    var cancelled = false;
    rest.get("/licenses/catalog")
      .then(function (response) {
        var items = response && response.data && Array.isArray(response.data.items) ? response.data.items : [];
        if (!cancelled) setPlan(items.find(function (item) { return item.code === planCode; }) || null);
      })
      .catch(function () { if (!cancelled) setPlan(null); })
      .finally(function () { if (!cancelled) setLoading(false); });
    return function () { cancelled = true; };
  }, [planCode]);

  function goBack() {
    navigate("/web_app/subscription/purchase", { replace: true });
  }

  function submit(event) {
    event.preventDefault();
    if (!plan || !trimmedName || checkout.purchasing) return;
    checkout.buy({ catalogCode: plan.code }, trimmedName);
  }

  var periodLabel = plan && plan.billingPeriod === "year"
    ? t("globalSettings.subscriptionCompanyPage.summary.periodYear", "в год")
    : t("globalSettings.subscriptionCompanyPage.summary.periodMonth", "в месяц");

  return (
    <div className="relative flex min-h-[100dvh] overflow-y-auto bg-slate-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
      <button
        type="button"
        onClick={goBack}
        aria-label={t("globalSettings.subscriptionPurchasePage.navigation.back", "Back")}
        title={t("globalSettings.subscriptionPurchasePage.navigation.back", "Back")}
        className="absolute left-4 top-4 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white/90 text-gray-600 shadow-lg backdrop-blur transition hover:border-gray-300 hover:bg-white hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-400/60 dark:border-gray-700 dark:bg-gray-900/90 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-800 dark:hover:text-white sm:left-6 sm:top-5 lg:left-8"
      >
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-16">
        {loading ? (
          <p className="text-center text-sm text-gray-500 dark:text-gray-400">
            {t("globalSettings.subscriptionCompanyPage.states.loading", "Загружаем тариф…")}
          </p>
        ) : !plan || plan.licenseType !== "team" ? (
          <div className="text-center">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t("globalSettings.subscriptionCompanyPage.states.planMissing", "Тариф не найден. Выберите его заново.")}
            </p>
            <Button className="mt-4" onClick={goBack}>
              {t("globalSettings.subscriptionCompanyPage.actions.toPlans", "К тарифам")}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-900">
            <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
              {t("globalSettings.subscriptionCompanyPage.header.title", "Как называется ваша компания?")}
            </h1>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              {t(
                "globalSettings.subscriptionCompanyPage.header.hint",
                "Подписка будет оформлена на компанию, чтобы вы могли управлять ею вместе с командой.",
              )}
            </p>

            <input
              type="text"
              autoFocus
              maxLength={255}
              value={companyName}
              onChange={function (event) { setCompanyName(event.target.value); }}
              placeholder={t("globalSettings.subscriptionCompanyPage.fields.companyNamePlaceholder", "Название компании")}
              disabled={checkout.purchasing}
              className="mt-5 min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
            />

            <dl className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-gray-800/60">
              <dt className="text-gray-600 dark:text-gray-300">
                {t("globalSettings.subscriptionCompanyPage.summary.plan", "Pro для {{count}} пользователей", { count: plan.seatsCount })}
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-white">
                {formatMoney(plan.priceAmount, plan.currency)} {periodLabel}
              </dd>
            </dl>

            <Button
              type="submit"
              className="mt-5 w-full justify-center"
              disabled={!trimmedName || checkout.purchasing}
            >
              {checkout.purchasing
                ? t("components.paywall.pro.actions.buying", "Подключаем лицензию…")
                : t("globalSettings.subscriptionCompanyPage.actions.continue", "Перейти к оплате")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default SubscriptionCompanyPage;

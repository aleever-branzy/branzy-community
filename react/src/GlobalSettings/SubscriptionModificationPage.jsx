import React, { useContext, useEffect, useMemo, useState } from "react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";
import BasicContext from "../Context/BasicContext";

function money(value, currency) {
  var amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(amount);
  } catch (error) {
    return String(amount) + " " + (currency || "");
  }
}

function errorText(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

function PriceCard(props) {
  var gross = Number(props.gross);
  var price = Number(props.price);
  var discountAmount = Number(props.discountAmount);
  var discounted = Number.isFinite(gross) && Number.isFinite(price) && gross > price;
  var hasDiscount = discounted && Number.isFinite(discountAmount) && discountAmount > 0;
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{props.title}</p>
    <div className="mt-4 flex h-5 items-center gap-2">
      {discounted ? <p className="text-sm text-slate-400 line-through">{money(gross, props.currency)}</p> : null}
      {hasDiscount ? <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">{props.discountLabel}</span> : null}
    </div>
    <p className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">{money(price, props.currency)}</p>
    <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{props.description}</p>
  </section>;
}

export default function SubscriptionModificationPage() {
  var { t } = useTranslation();
  var { licenseId } = useParams();
  var navigate = useNavigate();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [license, setLicense] = useState(null);
  var [assignedSeatsCount, setAssignedSeatsCount] = useState(0);
  var [catalog, setCatalog] = useState([]);
  var [selectedCode, setSelectedCode] = useState("");
  var [preview, setPreview] = useState(null);
  var [state, setState] = useState("loading");
  var [previewState, setPreviewState] = useState("idle");
  var [saving, setSaving] = useState(false);
  var [error, setError] = useState("");

  function back() {
    navigate("/web_app/people?section=subscription");
  }

  useEffect(function () {
    var cancelled = false;
    setState("loading");
    Promise.all([
      rest.get("/licenses/" + licenseId),
      rest.get("/licenses/" + licenseId + "/seats"),
      rest.get("/licenses/catalog"),
    ])
      .then(function (responses) {
        if (cancelled) return;
        var licenseData = responses[0] && responses[0].data ? responses[0].data : {};
        var seatsData = responses[1] && responses[1].data ? responses[1].data : {};
        var catalogData = responses[2] && responses[2].data ? responses[2].data : {};
        var currentLicense = licenseData.license;
        if (!currentLicense || !licenseData.isOwner || currentLicense.licenseType !== "team") {
          throw new Error("This subscription cannot be modified");
        }
        setLicense(currentLicense);
        setAssignedSeatsCount((Array.isArray(seatsData.items) ? seatsData.items : []).filter(function (seat) { return seat.status === "assigned"; }).length);
        setCatalog(Array.isArray(catalogData.items) ? catalogData.items : []);
        setSelectedCode(currentLicense.catalogCode || "");
        setState("success");
      })
      .catch(function (requestError) {
        if (cancelled) return;
        setError(errorText(requestError, t("globalSettings.subscriptionModification.errors.load", "Не удалось загрузить подписку")));
        setState("error");
      });
    return function () { cancelled = true; };
  }, [licenseId, t]);

  var options = useMemo(function () {
    if (!license) return [];
    return catalog.filter(function (plan) {
      return plan.licenseType === "team" && plan.billingPeriod === license.billingPeriod;
    });
  }, [catalog, license]);
  var selectedPlan = options.find(function (plan) { return plan.code === selectedCode; }) || null;
  var blocksShrink = Boolean(selectedPlan && Number(selectedPlan.seatsCount) < assignedSeatsCount);

  useEffect(function () {
    if (!license || !selectedCode) return undefined;
    var cancelled = false;
    setPreview(null);
    setPreviewState("loading");
    rest.post("/licenses/" + license.id + "/change-preview", { catalogCode: selectedCode })
      .then(function (response) {
        if (cancelled) return;
        var data = response && response.data ? response.data : {};
        setPreview(data.preview || null);
        setPreviewState(data.preview ? "success" : "error");
      })
      .catch(function (requestError) {
        if (cancelled) return;
        setPreviewState("error");
        setError(errorText(requestError, t("globalSettings.subscriptionModification.errors.preview", "Не удалось рассчитать стоимость")));
      });
    return function () { cancelled = true; };
  }, [license, selectedCode, t]);

  function save() {
    if (!license || !selectedPlan || saving || blocksShrink || selectedCode === license.catalogCode) return;
    setSaving(true);
    setError("");
    rest.patch("/licenses/" + license.id, { catalogCode: selectedCode })
      .then(function () {
        showSnackbar(t("globalSettings.subscriptionModification.notifications.saved", "Подписка изменена"), "success");
        back();
      })
      .catch(function (requestError) {
        setError(errorText(requestError, t("globalSettings.subscriptionModification.errors.save", "Не удалось изменить подписку")));
      })
      .finally(function () { setSaving(false); });
  }

  var billingLabel = license && license.billingPeriod === "year"
    ? t("globalSettings.subscriptionModification.billing.year", "annually")
    : t("globalSettings.subscriptionModification.billing.month", "monthly");

  return <div className="min-h-full bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-8 sm:py-10">
    <main className="mx-auto w-full max-w-5xl">
      <button type="button" onClick={back} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"><ArrowLeftIcon className="h-4 w-4" />{t("globalSettings.subscriptionModification.actions.back", "К подписке")}</button>
      <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t("globalSettings.subscriptionModification.title", "Изменить Team Pro")}</h1><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionModification.subtitle", "Измените число мест и заранее увидите стоимость.")}</p></div>
        {license ? <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{license.seatsCount} {billingLabel}</span> : null}
      </header>
      {state === "loading" ? <p className="mt-10 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionModification.states.loading", "Загружаем подписку…")}</p> : null}
      {state === "error" ? <p className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/20 dark:text-rose-200">{error}</p> : null}
      {state === "success" && license ? <section className="mt-8 space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <label className="block text-sm font-semibold text-slate-900 dark:text-white">{t("globalSettings.subscriptionModification.package.label", "Новый пакет")}
          <select value={selectedCode} onChange={function (event) { setSelectedCode(event.target.value); setError(""); }} className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
            {options.map(function (plan) {
              var period = plan.billingPeriod === "year" ? t("globalSettings.subscriptionModification.billing.year", "annually") : t("globalSettings.subscriptionModification.billing.month", "monthly");
              return <option key={plan.code} value={plan.code}>{plan.seatsCount + " seats · " + period + " · " + money(plan.priceAmount, plan.currency)}</option>;
            })}
          </select>
        </label>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionModification.package.occupied", "Занято мест: {{count}}", { count: assignedSeatsCount })}</p>
        {previewState === "loading" ? <p className="text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionModification.states.calculating", "Рассчитываем стоимость…")}</p> : null}
        {previewState === "success" && preview ? <div className="grid gap-4 md:grid-cols-2">
          <PriceCard title={t("globalSettings.subscriptionModification.prices.current", "Доплата за текущий период")} gross={preview.currentPeriod && preview.currentPeriod.grossAmount} price={preview.currentPeriod && preview.currentPeriod.priceAmount} discountAmount={preview.currentPeriod && preview.currentPeriod.discountAmount} currency={preview.currentPeriod && preview.currentPeriod.currency} discountLabel={t("globalSettings.subscriptionModification.prices.discountAmount", "Скидка {{amount}}", { amount: money(preview.currentPeriod && preview.currentPeriod.discountAmount, preview.currentPeriod && preview.currentPeriod.currency) })} description={t("globalSettings.subscriptionModification.prices.remaining", "Пропорционально оставшимся {{count}} дням", { count: preview.currentPeriod && preview.currentPeriod.remainingDays })} />
          <PriceCard title={t("globalSettings.subscriptionModification.prices.next", "Платёж со следующего периода")} gross={preview.nextPeriod && preview.nextPeriod.grossAmount} price={preview.nextPeriod && preview.nextPeriod.priceAmount} discountAmount={preview.nextPeriod && preview.nextPeriod.discountAmount} currency={preview.nextPeriod && preview.nextPeriod.currency} discountLabel={t("globalSettings.subscriptionModification.prices.discountAmount", "Скидка {{amount}}", { amount: money(preview.nextPeriod && preview.nextPeriod.discountAmount, preview.nextPeriod && preview.nextPeriod.currency) })} description={t("globalSettings.subscriptionModification.prices.full", "Полная стоимость выбранного пакета")} />
        </div> : null}
        {blocksShrink ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200">{t("globalSettings.subscriptionModification.package.shrinkBlocked", "Перед уменьшением освободите занятые пользователями места.")}</p> : null}
        {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/20 dark:text-rose-200">{error}</p> : null}
        <div className="flex justify-end border-t border-slate-200 pt-5 dark:border-slate-700"><button type="button" disabled={saving || previewState !== "success" || !selectedPlan || selectedCode === license.catalogCode || blocksShrink} onClick={save} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? t("globalSettings.subscriptionModification.actions.saving", "Сохраняем…") : t("globalSettings.subscriptionModification.actions.save", "Применить изменения")}</button></div>
      </section> : null}
    </main>
  </div>;
}

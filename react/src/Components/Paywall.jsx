import React, { useEffect, useMemo, useState } from "react";
import {
  BoltIcon,
  ChevronDownIcon,
  CreditCardIcon,
  LockClosedIcon,
  SparklesIcon,
} from "@heroicons/react/24/solid";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

function formatMoney(value, currency) {
  var amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch (error) {
    return "$" + amount;
  }
}

function monthlyAmount(plan, fieldName) {
  if (!plan) return null;
  var months = Number(plan.billingMonths) || 1;
  return Number(plan[fieldName]) / months;
}

function ComparisonTable(props) {
  var { t } = useTranslation();
  var compact = Boolean(props.compact);
  var selectedPlan = props.selectedPlan;
  var hasDiscount = props.grossPriceText && props.grossPriceText !== props.priceText;

  var alwaysFree = t("components.paywall.comparison.alwaysFree", "Всегда бесплатно");
  var trial = t("components.paywall.comparison.trial", "30 дней");
  var included = "✓";
  var rows = [
    ["chats", t("components.paywall.comparison.rows.chats.label", "Чаты, группы и каналы"), alwaysFree, alwaysFree],
    ["projects", t("components.paywall.comparison.rows.projects.label", "Работа с проектами"), trial, included],
    ["tasks", t("components.paywall.comparison.rows.tasks.label", "Создание, перенос и удаление задач"), trial, included],
    ["workChats", t("components.paywall.comparison.rows.workChats.label", "Переписка по задачам"), trial, included],
    ["reports", t("components.paywall.comparison.rows.reports.label", "Отчётность"), trial, included],
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-900">
      <div className={(compact ? "px-4 py-3 sm:px-5 " : "px-5 py-4 sm:px-6 ") + "border-b border-gray-200 dark:border-gray-700"}>
        <h2 className={compact ? "text-base font-semibold text-gray-900 dark:text-gray-100 sm:text-lg" : "text-xl font-semibold text-gray-900 dark:text-gray-100"}>{t("components.paywall.comparison.title", "Сравнение тарифов")}</h2>
        <p className="mt-1 text-xs leading-4 text-gray-500 dark:text-gray-400 sm:text-sm">{t("components.paywall.comparison.subtitle", "Первые 30 дней доступно всё. Затем чаты остаются бесплатными, остальное — по подписке.")}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[700px] w-full table-fixed text-left">
          <colgroup>
            <col className="w-[20%]" />
            <col className="w-[40%]" />
            <col className="w-[40%]" />
          </colgroup>
          <thead className="bg-slate-50 dark:bg-gray-950/60">
            <tr>
              <th scope="col" className={(compact ? "px-3 py-3 text-xs " : "px-4 py-4 text-sm ") + "align-top font-semibold uppercase tracking-wide text-gray-500 sm:px-6"}>{t("components.paywall.comparison.feature", "Возможность")}</th>
              <th scope="col" className={(compact ? "px-3 py-3 text-xs " : "px-4 py-4 text-sm ") + "align-top text-center font-semibold uppercase tracking-wide text-gray-500"}>
                <span className="invisible inline-flex rounded-full px-2 py-1 text-xs font-semibold normal-case tracking-normal" aria-hidden="true">{t("components.paywall.pro.recommended", "Рекомендуем")}</span>
                <h2 className={(compact ? "text-xl " : "text-3xl ") + "normal-case tracking-normal text-gray-900 dark:text-gray-100"}>{t("components.paywall.comparison.free", "Пробный период")}</h2>
                <div className={(compact ? "mt-2 text-3xl " : "mt-3 text-5xl ") + "font-bold tracking-tight text-gray-900 dark:text-white"}>$0</div>
                <p className="mt-1 text-sm font-normal normal-case tracking-normal text-gray-500 dark:text-gray-400">{t("components.paywall.free.forever", "30 дней")}</p>
                <p className="mt-3 text-sm font-medium normal-case tracking-normal text-gray-600 dark:text-gray-300">{t("components.paywall.comparison.freeTeamSize", "Без банковской карты")}</p>
              </th>
              <th scope="col" className={(compact ? "px-3 py-3 text-xs " : "px-4 py-4 text-sm ") + "align-top text-center font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300"}>
                <span className="inline-flex rounded-full bg-indigo-50 px-2 py-1 text-xs font-semibold normal-case tracking-normal text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300">{t("components.paywall.pro.recommended", "Рекомендуем")}</span>
                <h2 className={(compact ? "mt-2 text-xl " : "mt-3 text-3xl ") + "normal-case tracking-normal text-gray-900 dark:text-gray-100"}>{props.proPlanName}</h2>
                <div className={(compact ? "mt-2 text-3xl " : "mt-3 text-5xl ") + "flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 font-bold tracking-tight text-gray-900 dark:text-white"}>
                  {hasDiscount ? <span className="text-base font-medium text-gray-400 line-through dark:text-gray-500 sm:text-lg">{props.grossPriceText}</span> : null}
                  <span>{props.priceText}</span>
                </div>
                <p className="mt-1 text-sm font-normal normal-case tracking-normal text-gray-500 dark:text-gray-400">{t("components.paywall.pro.price.perUserMonth", "per user / month")}</p>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {rows.map(function (row) {
              return <tr key={row[0]}>
                <th scope="row" className={(compact ? "px-3 py-3 text-sm " : "px-4 py-4 text-base ") + "font-medium leading-5 text-gray-800 dark:text-gray-200 sm:px-6"}>{row[1]}</th>
                <td className={(compact ? "px-3 py-3 text-xs " : "px-4 py-4 text-base ") + "text-center leading-5 " + (row[0] === "chats" ? "font-semibold text-indigo-600 dark:text-indigo-300" : "text-gray-500 dark:text-gray-400")}>{row[2]}</td>
                <td className={(compact ? "px-3 py-3 text-xs " : "px-4 py-4 text-base ") + "text-center font-semibold leading-5 text-indigo-600 dark:text-indigo-300"}>{row[3]}</td>
              </tr>;
            })}
          </tbody>
          <tfoot className="border-t border-gray-200 bg-slate-50 dark:border-gray-700 dark:bg-gray-950/60">
            <tr>
              <td className="px-4 py-4 sm:px-6" />
              <td className="px-3 py-4 sm:px-4">
                <button type="button" onClick={props.onFreeSelect} className="w-full rounded-xl bg-gray-900 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700">
                  {t("components.paywall.free.actions.continue", "Не сейчас")}
                </button>
              </td>
              <td className="px-3 py-4 sm:px-4">
                <button type="button" onClick={props.onChoosePro} disabled={!selectedPlan || props.purchasing} className="w-full justify-center cursor-pointer inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:text-gray-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50">
                  {props.chooseProLabel}
                </button>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function TeamSizeModal(props) {
  var { t } = useTranslation();
  if (!props.open) return null;

  function sliderPosition(index) {
    var percent = props.availableSeats.length > 1 ? (index / (props.availableSeats.length - 1)) * 100 : 0;
    var inset = 8 - (16 * percent / 100);
    return "calc(" + percent + "% + " + inset + "px)";
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6" role="presentation">
      <div className="absolute inset-0 bg-gray-950/50 backdrop-blur-[2px]" onClick={props.onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="paywall-team-size-title" className="relative mx-auto my-4 w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 sm:my-10 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="paywall-team-size-title" className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{t("components.paywall.pro.modal.title", "Choose your team size")}</h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("components.paywall.pro.modal.subtitle", "Set the number of users and review the total price before buying.")}</p>
          </div>
          <button type="button" onClick={props.onClose} aria-label={t("components.paywall.pro.modal.close", "Close")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-300 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white" >
            <XMarkIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div role="radiogroup" aria-label={t("components.paywall.billing.ariaLabel", "Период оплаты")} className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-700 dark:bg-gray-950/70">
          {["month", "year"].map(function (period) {
            var selected = props.billingPeriod === period;
            return <button key={period} type="button" role="radio" aria-checked={selected}
              onClick={function () { props.onBillingPeriodChange(period); }}
              className={"rounded-lg px-3 py-2 text-sm font-semibold transition " + (selected ? "bg-gray-900 text-white dark:bg-gray-700" : "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800")}>
              {period === "year" ? t("components.paywall.billing.year", "Годовая оплата") : t("components.paywall.billing.month", "Помесячная оплата")}
            </button>;
          })}
        </div>

        <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-950/70 sm:p-5">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold normal-case tracking-normal text-gray-600 dark:text-gray-300">
            <span>{t("components.paywall.pro.seats.yourTeamSize", "Your team size")}</span>
            <span className="text-indigo-600 dark:text-indigo-300">{props.teamSizeLabel}</span>
          </div>
          <div className="relative mt-4 block">
            <span className="pointer-events-none absolute left-2 right-2 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
            {props.availableSeats.map(function (count, index) {
              return <span key={count} className="pointer-events-none absolute top-1/2 z-10 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gray-400 dark:bg-gray-500" style={{ left: sliderPosition(index) }} aria-hidden="true" />;
            })}
            <input
              type="range"
              min="0"
              max={Math.max(props.availableSeats.length - 1, 0)}
              step="1"
              value={props.selectedSeatsIndex}
              onChange={props.onSeatsChange}
              disabled={props.availableSeats.length < 2}
              aria-label={t("components.paywall.pro.seats.yourTeamSize", "Your team size")}
              aria-valuetext={props.teamSizeLabel}
              className="paywall-seat-slider relative z-20 w-full disabled:cursor-not-allowed"
            />
          </div>
          <span className="relative mt-2 block h-5 text-xs font-medium normal-case tracking-normal text-gray-400 dark:text-gray-500 sm:text-sm">
            {props.availableSeats.map(function (count, index) {
              return <span key={count} className="absolute top-0 -translate-x-1/2" style={{ left: sliderPosition(index) }}>{count}</span>;
            })}
          </span>
          {props.teamDiscountValue !== null && props.teamDiscountValue !== undefined ? <div className="mt-5 flex items-center justify-between gap-2 text-sm font-medium normal-case tracking-normal text-gray-600 dark:text-gray-300">
            <span>{t("components.paywall.pro.seats.discountLabel", "Team discount")}</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-300">{props.teamDiscountValue}%</span>
          </div> : null}
          <div className="mt-3 flex items-center justify-between gap-2 text-sm font-medium normal-case tracking-normal text-gray-600 dark:text-gray-300">
            <span>{t("components.paywall.pro.price.costPerMonth", "Cost per month")}</span>
            <span className="font-semibold text-gray-900 dark:text-gray-100">{props.costPerMonthText}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-sm font-medium normal-case tracking-normal text-gray-600 dark:text-gray-300">
            <span>{t("components.paywall.pro.price.totalCost", "Total cost")}</span>
            <span className="font-semibold text-gray-900 dark:text-gray-100">{props.totalCostText}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={props.onClose} className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-300 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700">
            {t("components.paywall.pro.modal.cancel", "Cancel")}
          </button>
          <button type="button" onClick={props.onProSelect} disabled={!props.selectedPlan || props.purchasing || props.proPurchaseDisabled} className="justify-center cursor-pointer inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:text-gray-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50">
            {props.proButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function FaqSection() {
  var { t } = useTranslation();
  var [openFaq, setOpenFaq] = useState(null);
  var faqs = [
    ["cancel", t("components.paywall.faq.cancel.question", "Подписку можно отменить в любой момент?"), t("components.paywall.faq.cancel.answer", "Да. Вы можете отключить продление когда угодно, а Pro останется активным до конца оплаченного периода.")],
    ["change", t("components.paywall.faq.change.question", "Можно позже изменить тариф, размер команды или продление?"), t("components.paywall.faq.change.answer", "Да. Вы можете изменить тариф и размер команды или отключить продление в любой момент.")],
    ["pro", t("components.paywall.faq.pro.question", "Что даёт Pro?"), t("components.paywall.faq.pro.answer", "Pro открывает задачи, встречи, чаты задач и встреч, запись звонков и расшифровки после 30-дневного пробного периода. Чаты и звонки 1:1 бесплатны всегда.")],
  ];

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-lg font-semibold text-gray-600 dark:bg-gray-800 dark:text-gray-300" aria-hidden="true">?</span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">{t("components.paywall.faq.title", "Остались вопросы?")}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("components.paywall.faq.subtitle", "Всё, что стоит знать перед выбором тарифа.")}</p>
        </div>
      </div>
      <div className="mt-5 divide-y divide-gray-200 border-t border-gray-200 dark:divide-gray-700 dark:border-gray-700">
        {faqs.map(function (faq) {
          var isOpen = openFaq === faq[0];
          return <div key={faq[0]}>
            <button type="button" onClick={function () { setOpenFaq(isOpen ? null : faq[0]); }} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-3 py-4 text-left text-sm font-semibold text-gray-800 transition hover:text-gray-600 dark:text-gray-200 dark:hover:text-white">
              <span>{faq[1]}</span><ChevronDownIcon className={(isOpen ? "rotate-180 " : "") + "h-5 w-5 shrink-0 text-gray-400 transition-transform"} aria-hidden="true" />
            </button>
            {isOpen ? <p className="pb-4 pr-8 text-sm leading-6 text-gray-500 dark:text-gray-400">{faq[2]}</p> : null}
          </div>;
        })}
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2 border-t border-gray-200 pt-6 text-center dark:border-gray-700">
        {[
          [LockClosedIcon, t("components.paywall.faq.reassurance.private.title", "Ваши данные защищены")],
          [CreditCardIcon, t("components.paywall.faq.reassurance.cancel.title", "Отмена в любой момент")],
          [BoltIcon, t("components.paywall.faq.reassurance.fast.title", "Быстрое подключение")],
        ].map(function (reassurance) {
          var Icon = reassurance[0];
          return <div key={reassurance[1]} className="flex flex-col items-center gap-3 text-xs font-medium leading-4 text-gray-600 dark:text-gray-300">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-300"><Icon className="h-5 w-5" aria-hidden="true" /></span>
            <span>{reassurance[1]}</span>
          </div>;
        })}
      </div>
    </section>
  );
}

/** Reusable subscription selection surface. */
function Paywall(props) {
  var { t } = useTranslation();
  var catalog = Array.isArray(props.catalog) ? props.catalog : [];
  var loading = Boolean(props.loading);
  var error = props.error || "";
  var onFreeSelect = typeof props.onFreeSelect === "function" ? props.onFreeSelect : function () {};
  var onProSelect = typeof props.onProSelect === "function" ? props.onProSelect : function () {};
  var compact = Boolean(props.compact);
  var purchasing = Boolean(props.purchasing);
  var proPurchaseDisabled = Boolean(props.proPurchaseDisabled);
  var [billingPeriod, setBillingPeriod] = useState(props.initialBillingPeriod === "month" ? "month" : "year");
  var [seatsCount, setSeatsCount] = useState(Number(props.initialSeatsCount) || 1);
  var [isTeamSizeModalOpen, setTeamSizeModalOpen] = useState(false);

  var availableSeats = useMemo(
    function () {
      return catalog
        .map(function (item) { return item.seatsCount; })
        .filter(function (value, index, items) { return items.indexOf(value) === index; })
        .sort(function (left, right) { return left - right; });
    },
    [catalog],
  );

  useEffect(
    function () {
      if (availableSeats.indexOf(seatsCount) >= 0) return;
      setSeatsCount(availableSeats.indexOf(1) >= 0 ? 1 : (availableSeats[0] || 1));
    },
    [availableSeats, seatsCount],
  );

  var selectedPlan = useMemo(
    function () {
      return catalog.find(function (item) {
        return item.billingPeriod === billingPeriod && item.seatsCount === seatsCount;
      }) || null;
    },
    [catalog, billingPeriod, seatsCount],
  );
  var selectedSeatsIndex = Math.max(0, availableSeats.indexOf(seatsCount));
  var isYearly = billingPeriod === "year";
  var monthlyPrice = monthlyAmount(selectedPlan, "priceAmount");
  var grossMonthlyPrice = monthlyAmount(selectedPlan, "grossAmount");
  var priceCurrency = selectedPlan && selectedPlan.currency;
  var perUserMonthlyPrice = selectedPlan && seatsCount > 0 ? monthlyPrice / seatsCount : null;
  var grossPerUserMonthlyPrice = selectedPlan && seatsCount > 0 ? grossMonthlyPrice / seatsCount : null;
  var priceText = formatMoney(perUserMonthlyPrice, priceCurrency);
  var grossPriceText = formatMoney(grossPerUserMonthlyPrice, priceCurrency);
  var costPerMonthText = formatMoney(monthlyPrice, priceCurrency);
  var totalPriceText = selectedPlan ? formatMoney(selectedPlan.priceAmount, priceCurrency) : "—";
  var totalCostText = selectedPlan
    ? isYearly
      ? t("components.paywall.pro.price.annualTotal", "{{price}} / год", { price: totalPriceText })
      : t("components.paywall.pro.price.monthlyTotal", "{{price}} / мес", { price: totalPriceText })
    : "—";
  var monthlyTeamPlan = catalog.find(function (item) {
    return item.licenseType === "team" && item.billingPeriod === "month" && item.seatsCount === seatsCount;
  });
  var teamDiscountPercent = Number(monthlyTeamPlan && monthlyTeamPlan.discountPercent);
  var teamDiscountValue = Number.isFinite(teamDiscountPercent) && teamDiscountPercent >= 0
    ? (Number.isInteger(teamDiscountPercent) ? teamDiscountPercent : teamDiscountPercent.toFixed(2))
    : null;
  var isTeam = seatsCount >= 2;
  var proPlanName = isTeam
    ? t("components.paywall.pro.titleTeam", "Pro")
    : t("components.paywall.pro.titlePersonal", "Personal Pro");
  var teamSizeLabel = t("components.paywall.pro.seats.count", {
    count: seatsCount,
    defaultValue: "{{count}} users",
  });
  var proButtonLabel = purchasing
    ? t("components.paywall.pro.actions.buying", "Подключаем лицензию…")
    : isYearly
      ? isTeam
        ? t("components.paywall.pro.actions.selectYearlyTeam", { users: teamSizeLabel, price: totalPriceText, defaultValue: "Купить годовую Pro для {{users}} · {{price}}" })
        : t("components.paywall.pro.actions.selectYearly", { price: totalPriceText, defaultValue: "Купить годовую Pro · {{price}}" })
      : isTeam
        ? t("components.paywall.pro.actions.selectMonthlyTeam", { users: teamSizeLabel, price: totalPriceText, defaultValue: "Купить Pro для {{users}} · {{price}}" })
        : t("components.paywall.pro.actions.selectMonthly", { price: totalPriceText, defaultValue: "Купить Pro · {{price}}" });
  var chooseProLabel = t("components.paywall.pro.actions.choose", "Choose");

  function selectPro() {
    if (!selectedPlan || proPurchaseDisabled) return;
    onProSelect({
      catalogCode: selectedPlan.code,
      plan: selectedPlan,
      billingPeriod: billingPeriod,
      seatsCount: seatsCount,
    });
  }

  if (loading) {
    return <div className="rounded-2xl border border-gray-200 bg-white p-8 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300">{t("components.paywall.states.loading", "Загружаем тарифы…")}</div>;
  }

  if (error) {
    return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">{error || t("components.paywall.errors.load", "Не удалось загрузить варианты подписки.")}</div>;
  }

  return (
    <section className={("relative rounded-2xl bg-slate-50 text-gray-900 shadow-sm dark:bg-gray-950 dark:text-gray-100 " + (compact ? "min-h-full px-4 pb-6 pt-8 sm:px-6 sm:pb-8 sm:pt-10 lg:px-8 lg:pb-9 lg:pt-12 " : "px-5 pb-12 pt-14 sm:px-8 sm:pb-14 sm:pt-16 lg:px-11 lg:pt-20 ") + (props.className || "")).trim()}>
      <header className="mx-auto max-w-4xl text-center">
        <div className={(compact ? "mb-3 " : "mb-5 ") + "inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold tracking-wide text-gray-600 shadow-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"}>
          <SparklesIcon className="h-4 w-4 text-indigo-500 dark:text-indigo-300" aria-hidden="true" />
          {t("components.paywall.brand", "ТАРИФЫ BRANZY")}
        </div>
        <h1 className={compact ? "text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl" : "text-3xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-4xl"}>{t("components.paywall.header.title", "Choose the plan that fits your team")}</h1>
        <p className={compact ? "mt-2 text-sm text-gray-500 dark:text-gray-400 sm:text-base" : "mt-4 text-base text-gray-500 dark:text-gray-400 sm:text-lg"}>{t("components.paywall.header.subtitle", "Начните бесплатно или снимите ограничения на проекты и встречи с Pro")}</p>
      </header>

      <div className={compact ? "mx-auto mt-7 flex justify-center" : "mx-auto mt-9 flex justify-center"}>
        <div role="radiogroup" aria-label={t("components.paywall.billing.ariaLabel", "Период оплаты")} className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          {["year", "month"].map(function (period) {
            var isSelected = billingPeriod === period;
            return <button
              key={period}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={function () { setBillingPeriod(period); }}
              className={(compact ? "px-3 py-2 text-xs " : "px-4 py-2 text-sm ") + "rounded-lg font-semibold transition " + (isSelected ? "bg-gray-900 text-white dark:bg-gray-700 dark:text-white" : "text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200")}
            >
              {period === "year" ? t("components.paywall.billing.year", "Годовая оплата") : t("components.paywall.billing.month", "Помесячная оплата")}
              {period === "year" ? <span className="ml-1.5 text-[10px] font-medium opacity-70">{t("components.paywall.billing.recommended", "Выгоднее")}</span> : null}
            </button>;
          })}
        </div>
      </div>

      <div className={compact ? "mx-auto mt-7 w-full max-w-[1000px]" : "mx-auto mt-10 w-full max-w-[1000px]"}>
        <ComparisonTable
          compact={compact}
          selectedPlan={selectedPlan}
          priceText={priceText}
          grossPriceText={grossPriceText}
          costPerMonthText={costPerMonthText}
          totalCostText={totalCostText}
          isYearly={isYearly}
          proPlanName={proPlanName}
          teamSizeLabel={teamSizeLabel}
          teamDiscountValue={teamDiscountValue}
          availableSeats={availableSeats}
          selectedSeatsIndex={selectedSeatsIndex}
          onSeatsChange={function (event) { setSeatsCount(availableSeats[Number(event.target.value)] || availableSeats[0] || 1); }}
          onFreeSelect={onFreeSelect}
          onChoosePro={function () { setTeamSizeModalOpen(true); }}
          chooseProLabel={chooseProLabel}
          purchasing={purchasing}
        />
        <TeamSizeModal
          open={isTeamSizeModalOpen}
          billingPeriod={billingPeriod}
          onBillingPeriodChange={setBillingPeriod}
          selectedPlan={selectedPlan}
          teamSizeLabel={teamSizeLabel}
          teamDiscountValue={teamDiscountValue}
          availableSeats={availableSeats}
          selectedSeatsIndex={selectedSeatsIndex}
          onSeatsChange={function (event) { setSeatsCount(availableSeats[Number(event.target.value)] || availableSeats[0] || 1); }}
          costPerMonthText={costPerMonthText}
          totalCostText={totalCostText}
          onClose={function () { setTeamSizeModalOpen(false); }}
          onProSelect={selectPro}
          proButtonLabel={proButtonLabel}
          purchasing={purchasing}
          proPurchaseDisabled={proPurchaseDisabled}
        />
        <div className="mt-6 sm:mt-8">
          <FaqSection />
        </div>
      </div>
    </section>
  );
}

export default Paywall;

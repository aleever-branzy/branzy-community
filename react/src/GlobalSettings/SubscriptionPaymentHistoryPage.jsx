import React, { useEffect, useState } from "react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";

function money(value, currency) {
  var amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(amount); } catch (error) { return String(amount); }
}

function dateTime(value) {
  var date = new Date(value);
  return !value || Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function SubscriptionPaymentHistoryPage() {
  var { t } = useTranslation();
  var { licenseId } = useParams();
  var navigate = useNavigate();
  var [payments, setPayments] = useState([]);
  var [state, setState] = useState("loading");

  useEffect(function () {
    var cancelled = false;
    rest.get("/licenses/" + licenseId + "/payments")
      .then(function (response) {
        if (cancelled) return;
        var data = response && response.data ? response.data : {};
        setPayments(Array.isArray(data.items) ? data.items : []);
        setState("success");
      })
      .catch(function () { if (!cancelled) setState("error"); });
    return function () { cancelled = true; };
  }, [licenseId]);

  return <div className="min-h-full bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-8 sm:py-10"><main className="mx-auto w-full max-w-3xl">
    <button type="button" onClick={function () { navigate("/web_app/people?section=subscription"); }} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"><ArrowLeftIcon className="h-4 w-4" />{t("globalSettings.subscriptionPayments.actions.back", "К подписке")}</button>
    <h1 className="mt-6 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t("globalSettings.subscriptionPayments.title", "История платежей")}</h1>
    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionPayments.subtitle", "Успешные и неуспешные операции этой подписки.")}</p>
    {state === "loading" ? <p className="mt-10 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.subscriptionPayments.states.loading", "Загружаем платежи…")}</p> : null}
    {state === "error" ? <p className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/20 dark:text-rose-200">{t("globalSettings.subscriptionPayments.states.error", "Не удалось загрузить историю платежей")}</p> : null}
    {state === "success" && payments.length === 0 ? <p className="mt-10 rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">{t("globalSettings.subscriptionPayments.states.empty", "Платежей пока нет")}</p> : null}
    {state === "success" && payments.length ? <div className="mt-8 space-y-3">{payments.map(function (payment) { return <article key={payment.id} className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"><div><p className="text-sm font-medium text-slate-900 dark:text-slate-100">{dateTime(payment.paidAt || payment.failedAt || payment.createdAt)}</p>{payment.status === "failed" && payment.errorMessage ? <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{payment.errorMessage}</p> : null}</div><div className="text-right"><p className="text-lg font-bold text-slate-900 dark:text-white">{money(payment.amount, payment.currency)}</p><span className={"mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-medium " + (payment.status === "succeeded" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200")}>{payment.status === "succeeded" ? t("globalSettings.subscriptionPayments.status.succeeded", "Успешно") : t("globalSettings.subscriptionPayments.status.failed", "Неуспешно")}</span></div></article>; })}</div> : null}
  </main></div>;
}

import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ArrowPathIcon, CheckCircleIcon, PlusIcon, UserMinusIcon } from "@heroicons/react/24/outline";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";
import BasicContext from "../Context/BasicContext";
import UserPicker from "../Components/UserPicker";
import ModalView from "../Components/ModalView";

function formatDate(value) {
  if (!value) return "—";
  var date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function formatMoney(value, currency) {
  if (value == null || value === "") return "—";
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

function statusLabel(status, t) {
  var labels = {
    pending: t("globalSettings.myLicenseTab.status.pending", "Ожидает подключения"),
    active: t("globalSettings.myLicenseTab.status.active", "Активна"),
    past_due: t("globalSettings.myLicenseTab.status.pastDue", "Требуется оплата"),
    cancel_at_period_end: t("globalSettings.myLicenseTab.status.cancelAtPeriodEnd", "Продление отключено"),
    expired: t("globalSettings.myLicenseTab.status.expired", "Срок действия истёк"),
    canceled: t("globalSettings.myLicenseTab.status.canceled", "Отключена"),
  };
  return labels[status] || status;
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

function userName(user) {
  if (!user) return "";
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.fullName || user.email || "—";
}

function initials(value) {
  return String(value || "?").trim().split(/\s+/).slice(0, 2).map(function (part) {
    return part.charAt(0).toUpperCase();
  }).join("") || "?";
}

function LicenseCard(props) {
  var item = props.item;
  var { t } = useTranslation();
  var [seats, setSeats] = useState([]);
  var [seatsState, setSeatsState] = useState("idle");
  var [showPicker, setShowPicker] = useState(false);
  var [busyKey, setBusyKey] = useState("");
  var [addedUserIds, setAddedUserIds] = useState([]);
  var [seatToRemove, setSeatToRemove] = useState(null);
  var isTeamLicense = item.licenseType === "team";
  var canManageSeats = isTeamLicense && item.isOwner && (item.status === "active" || item.status === "cancel_at_period_end");

  var loadSeats = useCallback(function () {
    if (!item.isOwner || item.licenseType !== "team") return Promise.resolve();
    setSeatsState("loading");
    return rest.get("/licenses/" + item.id + "/seats")
      .then(function (response) {
        var data = response && response.data ? response.data : {};
        setSeats(Array.isArray(data.items) ? data.items : []);
        setSeatsState("success");
      })
      .catch(function () {
        setSeats([]);
        setSeatsState("error");
      });
  }, [item.id, item.isOwner, item.licenseType, item.seatsCount]);

  useEffect(function () { loadSeats(); }, [loadSeats]);

  var assignedSeats = useMemo(function () {
    return seats.filter(function (seat) { return seat.status === "assigned" && seat.user; });
  }, [seats]);
  var totalSeats = Number(item.seatsCount || 0);
  var usedSeats = assignedSeats.length;
  var freeSlots = Math.max(0, totalSeats - usedSeats);
  var showSeatSummary = isTeamLicense && item.isOwner;
  var seatsLoaded = seatsState === "success";
  var assignedIds = assignedSeats.map(function (seat) { return Number(seat.user && seat.user.id); });

  function assignUser(user) {
    var userId = Number(user && user.id);
    if (!userId || busyKey || !canManageSeats || freeSlots < 1) return;
    setBusyKey("assign-" + userId);
    rest.post("/licenses/" + item.id + "/seats", { userId: userId })
      .then(function () {
        setAddedUserIds(function (current) {
          return current.indexOf(userId) === -1 ? current.concat(userId) : current;
        });
        props.showSnackbar(t("globalSettings.myLicenseTab.notifications.memberAdded", "Участник добавлен в подписку"), "success");
        return loadSeats();
      })
      .catch(function (error) {
        props.showSnackbar(errorMessage(error, t("globalSettings.myLicenseTab.errors.memberAdd", "Не удалось добавить участника")), "error");
      })
      .finally(function () { setBusyKey(""); });
  }

  function releaseSeat(seat) {
    if (!seat || seat.isOwnerSeat || busyKey) return Promise.resolve();
    setBusyKey("release-" + seat.seatNumber);
    return rest.delete("/licenses/" + item.id + "/seats/" + seat.seatNumber)
      .then(function () {
        props.showSnackbar(t("globalSettings.myLicenseTab.notifications.memberRemoved", "Участник удалён из подписки"), "success");
        return loadSeats();
      })
      .catch(function (error) {
        props.showSnackbar(errorMessage(error, t("globalSettings.myLicenseTab.errors.memberRemove", "Не удалось удалить участника")), "error");
      })
      .finally(function () { setBusyKey(""); });
  }

  function confirmSeatRemoval() {
    if (!seatToRemove || busyKey) return;
    releaseSeat(seatToRemove).finally(function () { setSeatToRemove(null); });
  }

  var planLabel = isTeamLicense
    ? t("globalSettings.myLicenseTab.license.teamPlan", "Тариф Pro")
    : t("globalSettings.myLicenseTab.license.personal", "Персональная лицензия");
  var isAnnual = item.billingPeriod === "year";
  var isActive = item.status === "active";
  var renewalDisabled = item.status === "cancel_at_period_end";
  var isPaidOwner = item.isOwner && (isActive || renewalDisabled);
  var panelClass = "min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/40";
  var actionClass = "cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 disabled:cursor-wait disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-200";

  return (
    <article className="@container space-y-4">
      <div className={showSeatSummary ? "grid gap-4 @min-[32rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" : ""}>
        <div className={panelClass + " p-4 sm:p-5"}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{planLabel}</h2>
            <span className={"rounded-full px-2.5 py-1 text-xs font-medium " + (isActive ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200")}>
              {statusLabel(item.status, t)}
            </span>
          </div>
          {isPaidOwner ? (
            <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-slate-600 dark:text-slate-300">
              <span className="text-4xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white @min-[42rem]:text-5xl">{formatMoney(item.priceAmount, item.currency)}</span>
              <span>{isAnnual ? t("globalSettings.myLicenseTab.license.pricePerYear", "/ год") : t("globalSettings.myLicenseTab.license.pricePerMonth", "/ мес")}</span>
            </p>
          ) : item.isOwner ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              {isAnnual ? t("globalSettings.myLicenseTab.license.billingYear", "ежегодно") : t("globalSettings.myLicenseTab.license.billingMonth", "ежемесячно")}
            </p>
          ) : null}
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {t("globalSettings.myLicenseTab.license.paidThrough", "Оплачено до")} {formatDate(item.periodEndsAt)}
          </p>
        </div>

        {showSeatSummary ? (
          <div className={panelClass + " p-4 sm:p-5"}>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t("globalSettings.myLicenseTab.license.seatSummary", "Места")}</h3>
            <dl className="mt-2 grid grid-cols-2 divide-x divide-slate-200 text-center dark:divide-slate-700">
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-sm text-slate-600 dark:text-slate-300">{t("globalSettings.myLicenseTab.license.availableSlots", "Свободно мест")}</dt>
                <dd className="text-3xl font-bold leading-none text-slate-900 tabular-nums dark:text-white">{seatsLoaded ? freeSlots : "—"}</dd>
              </div>
              <div className="flex flex-col-reverse gap-1 px-2">
                <dt className="text-sm text-slate-600 dark:text-slate-300">{t("globalSettings.myLicenseTab.license.totalSlots", "Всего мест")}</dt>
                <dd className="text-3xl font-bold leading-none text-slate-900 tabular-nums dark:text-white">{totalSeats}</dd>
              </div>
            </dl>
            {seatsLoaded && totalSeats > 0 ? (
              <div className="mt-4">
                {totalSeats <= 20 ? (
                  <div className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: totalSeats }, function (_, index) {
                      return <span key={index} className={"h-2.5 flex-1 rounded-sm " + (index < usedSeats ? "bg-indigo-600 dark:bg-indigo-400" : "bg-indigo-100 dark:bg-indigo-950")} />;
                    })}
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-sm bg-indigo-100 dark:bg-indigo-950" aria-hidden="true">
                    <div className="h-2.5 bg-indigo-600 dark:bg-indigo-400" style={{ width: Math.min(100, usedSeats / totalSeats * 100) + "%" }} />
                  </div>
                )}
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {t("globalSettings.myLicenseTab.license.seatsInUse", { count: usedSeats, defaultValue: "Занято мест: {{count}}" })}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {isPaidOwner ? (
        <div className={panelClass + " flex flex-wrap items-center gap-2 p-3 sm:gap-3 sm:px-5"}>
          {isTeamLicense ? <button type="button" disabled={!seatsLoaded} onClick={function () { props.onModifySubscription(item, usedSeats); }} className={actionClass}>{t("globalSettings.myLicenseTab.actions.modifySubscription", "Изменить подписку")}</button> : null}
          <button type="button" onClick={function () { props.onOpenPaymentHistory(item); }} className={actionClass}>{t("globalSettings.myLicenseTab.actions.paymentHistory", "История платежей")}</button>
          <button
            type="button"
            disabled={props.actionId === String(item.id)}
            onClick={function () { props.onToggleAutoRenew(item); }}
            className={renewalDisabled ? actionClass : "cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 dark:text-rose-300 dark:hover:bg-rose-500/10 @min-[42rem]:ml-auto"}
          >
            {props.actionId === String(item.id) ? t("globalSettings.myLicenseTab.actions.updating", "Обновляем…") : renewalDisabled ? t("globalSettings.myLicenseTab.actions.resumeRenewal", "Включить продление") : t("globalSettings.myLicenseTab.actions.cancelRenewal", "Отключить подписку")}
          </button>
        </div>
      ) : null}

      {showSeatSummary ? <div className={panelClass + " p-4 sm:p-5"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-medium text-slate-900 dark:text-white">{t("globalSettings.myLicenseTab.members.title", "Участники подписки")}</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t("globalSettings.myLicenseTab.members.description", "Вы управляете местами этой лицензии")}</p>
            </div>
            <button type="button" disabled={!canManageSeats || seatsState !== "success" || freeSlots < 1} onClick={function () { setAddedUserIds([]); setShowPicker(true); }} className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              <PlusIcon className="h-4 w-4" />
              {t("globalSettings.myLicenseTab.actions.addMember", "Добавить участника")}
            </button>
          </div>

          {seatsState === "error" ? <button type="button" onClick={loadSeats} className="cursor-pointer mt-3 inline-flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-700 dark:text-indigo-300"><ArrowPathIcon className="h-4 w-4" /> {t("globalSettings.myLicenseTab.errors.seatsLoad", "Не удалось загрузить места. Повторить")}</button> : null}
          {seatsState === "loading" ? <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.myLicenseTab.states.loadingMembers", "Загружаем участников…")}</p> : null}
          {seatsState === "success" ? <div className="mt-3 space-y-2">
            {assignedSeats.map(function (seat) {
              var name = userName(seat.user);
              var removing = busyKey === "release-" + seat.seatNumber;
              return <div key={seat.id || seat.seatNumber} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-700">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">{seat.user && seat.user.userPic ? <img src={seat.user.userPic} alt="" className="h-full w-full object-cover" /> : initials(name)}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{name}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{seat.isOwnerSeat ? t("globalSettings.myLicenseTab.members.owner", "Владелец лицензии") : seat.user.email}</span></span>
                {seat.isOwnerSeat ? <CheckCircleIcon className="h-5 w-5 text-emerald-500" aria-label={t("globalSettings.myLicenseTab.members.owner", "Владелец лицензии")} /> : <button type="button" disabled={Boolean(busyKey)} onClick={function () { setSeatToRemove(seat); }} className="cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-wait disabled:opacity-50 dark:hover:bg-rose-500/10 dark:hover:text-rose-300" title={t("globalSettings.myLicenseTab.actions.removeMember", "Удалить из подписки")} aria-label={t("globalSettings.myLicenseTab.actions.removeMember", "Удалить из подписки")}>
                  {removing ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : <UserMinusIcon className="h-4 w-4" />}
                </button>}
              </div>;
            })}
          </div> : null}

          {showPicker ? <ModalView
            title={t("globalSettings.myLicenseTab.members.pickerTitle", "Find someone to add")}
            closeLabel={t("globalSettings.myLicenseTab.actions.closePicker", "Закрыть")}
            onClose={function () { setShowPicker(false); }}
            smWidth="48rem"
            maxWidthClass="sm:max-w-3xl"
          >
            <div className="h-72"><UserPicker mode="single" excludeIds={assignedIds.filter(function (id) { return addedUserIds.indexOf(id) === -1; })} completedUserIds={addedUserIds} selectedUsers={new Map()} onSelect={assignUser} busyUserId={busyKey.indexOf("assign-") === 0 ? Number(busyKey.replace("assign-", "")) : 0} actionLabel={t("globalSettings.myLicenseTab.actions.add", "Добавить")} /></div>
          </ModalView> : null}
          {seatToRemove ? <ModalView
            title={t("globalSettings.myLicenseTab.memberRemoveModal.title", "Удалить участника?")}
            closeLabel={t("globalSettings.myLicenseTab.memberRemoveModal.cancel", "Отмена")}
            showFooterClose={!Boolean(busyKey)}
            closeOnBackdrop={!Boolean(busyKey)}
            onClose={function () { if (!busyKey) setSeatToRemove(null); }}
            maxWidthClass="max-w-md"
            footer={<button type="button" disabled={Boolean(busyKey)} onClick={confirmSeatRemoval} className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60">{busyKey ? t("globalSettings.myLicenseTab.memberRemoveModal.removing", "Удаляем…") : t("globalSettings.myLicenseTab.memberRemoveModal.confirm", "Удалить из подписки")}</button>}
          >
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{t("globalSettings.myLicenseTab.memberRemoveModal.description", "{{name}} потеряет доступ к подписке.", { name: userName(seatToRemove.user) })}</p>
          </ModalView> : null}
      </div> : null}
    </article>
  );
}

function SubscriptionSection() {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [licenses, setLicenses] = useState([]);
  var [loading, setLoading] = useState(true);
  var [actionId, setActionId] = useState(null);
  var [licenseToCancel, setLicenseToCancel] = useState(null);

  var loadLicenses = useCallback(function () {
    setLoading(true);
    return rest.get("/licenses/mine")
      .then(function (response) {
        var data = response && response.data ? response.data : {};
        var owned = Array.isArray(data.owned) ? data.owned : [];
        var assigned = Array.isArray(data.assigned) ? data.assigned : [];
        var byId = new Map();
        owned.forEach(function (license) { byId.set(license.id, Object.assign({}, license, { isOwner: true })); });
        assigned.forEach(function (license) {
          if (!byId.has(license.id)) byId.set(license.id, Object.assign({}, license, { isOwner: false }));
        });
        setLicenses(Array.from(byId.values()));
      })
      .catch(function () { setLicenses([]); })
      .finally(function () { setLoading(false); });
  }, []);

  useEffect(function () { loadLicenses(); }, [loadLicenses]);

  function toggleAutoRenew(item) {
    var shouldResume = item.status === "cancel_at_period_end";
    var endpoint = shouldResume ? "resume-auto-renew" : "cancel-auto-renew";
    setActionId(String(item.id));
    return rest.post("/licenses/" + item.id + "/" + endpoint)
      .then(function (response) {
        var updated = response && response.data && response.data.license;
        if (!updated) return;
        setLicenses(function (current) {
          return current.map(function (license) { return license.id === updated.id ? Object.assign({}, license, updated) : license; });
        });
        showSnackbar(shouldResume ? t("globalSettings.myLicenseTab.notifications.renewalResumed", "Автопродление включено") : t("globalSettings.myLicenseTab.notifications.renewalCanceled", "Подписка отключена: доступ сохранится до конца периода"), "success");
      })
      .catch(function (error) { showSnackbar(errorMessage(error, t("globalSettings.myLicenseTab.errors.renewal", "Не удалось изменить подписку")), "error"); })
      .finally(function () { setActionId(null); });
  }

  function requestAutoRenewChange(item) {
    if (item.status === "active") {
      setLicenseToCancel(item);
      return;
    }
    toggleAutoRenew(item);
  }

  function confirmSubscriptionCancellation() {
    if (!licenseToCancel || actionId) return;
    toggleAutoRenew(licenseToCancel).finally(function () {
      setLicenseToCancel(null);
    });
  }

  var cancelingSubscription = Boolean(
    licenseToCancel && actionId === String(licenseToCancel.id),
  );
  var ownedLicenses = licenses.filter(function (license) { return license.isOwner; });
  var companyLicense = licenses.find(function (license) { return license.licenseType === "team" && license.companyName; });
  var companyLabel = t("globalSettings.myLicenseTab.company.label", "Компания");

  return <div className="space-y-5 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-lg font-semibold text-slate-900 dark:text-white">{t("globalSettings.myLicenseTab.header.title", "Подписка")}</h1><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.myLicenseTab.header.subtitle", "Лицензии, участники и продление")}</p></div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {companyLicense ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">
              <span className="text-slate-500 dark:text-slate-400">{companyLabel}:</span>
              <span className="font-medium">{companyLicense.companyName}</span>
            </div>
        ) : null}
        {!loading && licenses.length === 0 ? <button type="button" disabled className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-50">{t("globalSettings.myLicenseTab.actions.buyLicense", "Купить лицензию")}</button> : null}
      </div>
    </div>
    {loading ? <p className="text-sm text-slate-500 dark:text-slate-300">{t("globalSettings.myLicenseTab.states.loading", "Загружаем подписки…")}</p> : null}
    {!loading && licenses.length ? licenses.map(function (item) { return <LicenseCard key={item.id + (item.isOwner ? "-owner" : "-assigned")} item={item} actionId={actionId} onToggleAutoRenew={requestAutoRenewChange} onOpenPaymentHistory={function (license) { navigate("/web_app/subscription/" + license.id + "/payments"); }} onModifySubscription={function (license) { navigate("/web_app/subscription/" + license.id + "/modify"); }} showSnackbar={showSnackbar} />; }) : null}
    {!loading && !licenses.length ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700"><p className="text-sm text-slate-600 dark:text-slate-300">{t("globalSettings.myLicenseTab.states.empty", "У вас пока нет активной подписки.")}</p><button type="button" disabled className="cursor-pointer mt-4 text-sm font-medium text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-indigo-300">{t("globalSettings.myLicenseTab.actions.choosePlan", "Выбрать лицензию")}</button></div> : null}
    {licenseToCancel ? <ModalView
      title={t("globalSettings.myLicenseTab.cancelModal.title", "Отключить подписку?")}
      closeLabel={t("globalSettings.myLicenseTab.cancelModal.cancel", "Не отключать")}
      showFooterClose={!cancelingSubscription}
      closeOnBackdrop={!cancelingSubscription}
      onClose={function () { if (!cancelingSubscription) setLicenseToCancel(null); }}
      maxWidthClass="max-w-md"
      footer={<button type="button" disabled={cancelingSubscription} onClick={confirmSubscriptionCancellation} className="cursor-pointer rounded-2xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60">{cancelingSubscription ? t("globalSettings.myLicenseTab.cancelModal.confirming", "Отключаем…") : t("globalSettings.myLicenseTab.cancelModal.confirm", "Отключить подписку")}</button>}
    >
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <p>{t("globalSettings.myLicenseTab.cancelModal.description", "Автопродление будет отключено. Участники сохранят доступ до конца оплаченного периода.")}</p>
        <p className="font-medium text-slate-800 dark:text-slate-100">{t("globalSettings.myLicenseTab.license.paidThrough", "Оплачено до")} {formatDate(licenseToCancel.periodEndsAt)}</p>
      </div>
    </ModalView> : null}
  </div>;
}

export default SubscriptionSection;

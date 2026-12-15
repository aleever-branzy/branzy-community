import React, { useCallback, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import BasicContext from "../Context/BasicContext";
import Button from "../Components/Button";
import CopyIconButton from "../Components/CopyIconButton";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";

function dateTime(value) {
  var date = new Date(value);
  return !value || Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * Вкладка «Интеграции» раздела People (только администраторам): SCIM-токен
 * для системы кадров и правило выдачи места людям, которых она создаёт.
 */
export default function IntegrationsPanel({ company, onChanged }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [tokens, setTokens] = useState([]);
  var [scimBaseUrl, setScimBaseUrl] = useState("");
  var [state, setState] = useState("loading");
  var [busyKey, setBusyKey] = useState("");
  var [revealedToken, setRevealedToken] = useState("");
  var [tokenAction, setTokenAction] = useState(null);
  var [autoSeat, setAutoSeat] = useState(company.scimAutoAssignSeat !== false);

  var load = useCallback(function () {
    return rest.get("/companies/" + company.id + "/tokens")
      .then(function (response) {
        setTokens(response.data.tokens || []);
        setScimBaseUrl(response.data.scimBaseUrl || "");
        setState("success");
      })
      .catch(function () { setState("error"); });
  }, [company.id]);

  useEffect(function () { load(); }, [load]);

  function fail(error, fallback) {
    showSnackbar(errorMessage(error, fallback), "error");
  }

  function createScimToken() {
    if (busyKey) return;
    setBusyKey("token");
    rest.post("/companies/" + company.id + "/tokens", { type: "scim" })
      .then(function (response) {
        setTokens(response.data.tokens || []);
        setScimBaseUrl(response.data.scimBaseUrl || scimBaseUrl);
        setRevealedToken(response.data.token || "");
      })
      .catch(function (error) { fail(error, t("globalSettings.companyPage.errors.tokenCreate", "Не удалось создать токен")); })
      .finally(function () { setBusyKey(""); });
  }

  function revokeToken(type) {
    if (busyKey) return;
    setBusyKey("token");
    rest.delete("/companies/" + company.id + "/tokens/" + type)
      .then(function (response) {
        setTokens(response.data.tokens || []);
        showSnackbar(t("globalSettings.companyPage.notifications.tokenRevoked", "Токен отозван"), "success");
      })
      .catch(function (error) { fail(error, t("globalSettings.companyPage.errors.tokenRevoke", "Не удалось отозвать токен")); })
      .finally(function () { setBusyKey(""); });
  }

  function confirmTokenAction() {
    var action = tokenAction;
    setTokenAction(null);
    if (!action) return;
    if (action === "reissue") createScimToken();
    else revokeToken("scim");
  }

  function toggleAutoSeat(value) {
    if (busyKey) return;
    setBusyKey("autoSeat");
    setAutoSeat(value);
    rest.patch("/companies/" + company.id, { scimAutoAssignSeat: value })
      .then(function () { onChanged(); })
      .catch(function (error) {
        setAutoSeat(!value);
        fail(error, t("people.integrations.errors.autoSeat", "Не удалось сохранить настройку"));
      })
      .finally(function () { setBusyKey(""); });
  }

  var hasScim = tokens.some(function (token) { return token.type === "scim"; });

  if (state === "loading") {
    return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</p>;
  }
  if (state === "error") {
    return <p className="mt-6 text-sm text-rose-600 dark:text-rose-300">{t("people.integrations.error", "Не удалось загрузить интеграции")}</p>;
  }

  return <div className="mt-6 space-y-6">
    <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-slate-700/60 dark:bg-slate-800/60">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("globalSettings.companyPage.tokens.title", "Токены")}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("globalSettings.companyPage.tokens.hint", "Токены нужны, чтобы система кадров компании сама заводила и блокировала аккаунты сотрудников.")}</p>

      {hasScim ? null : <Button className="mt-4" rounded="xl" disabled={Boolean(busyKey)} onClick={createScimToken}>{t("people.integrations.createScim", "Создать SCIM-токен")}</Button>}

      {tokens.length === 0 ? <p className="mt-4 rounded-xl border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">{t("globalSettings.companyPage.tokens.empty", "Токенов пока нет")}</p> : <ul className="mt-4 space-y-2">
        {tokens.map(function (token) {
          return <li key={token.type} className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 px-3 py-2.5 dark:border-white/10">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900 dark:text-slate-200">{t("globalSettings.companyPage.tokens.types." + token.type, "SCIM-токен")} · ••••{token.last4}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{t("globalSettings.companyPage.tokens.issued", "Создан")}: {dateTime(token.issuedAt)} · {t("globalSettings.companyPage.tokens.lastUsed", "Использован")}: {token.lastUsedAt ? dateTime(token.lastUsedAt) : t("globalSettings.companyPage.tokens.neverUsed", "ещё не использовался")}</span>
            </span>
            <Button rounded="xl" variant="secondary" disabled={Boolean(busyKey)} onClick={function () { setTokenAction("reissue"); }}>{t("globalSettings.companyPage.tokens.reissue", "Перевыпустить")}</Button>
            <Button rounded="xl" variant="secondary" disabled={Boolean(busyKey)} onClick={function () { setTokenAction("revoke"); }}>{t("globalSettings.companyPage.tokens.revoke", "Отозвать")}</Button>
          </li>;
        })}
      </ul>}
    </section>

    <section className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-slate-700/60 dark:bg-slate-800/60">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t("people.integrations.seatRule.title", "Места для людей из системы кадров")}</h2>
      <label className="cursor-pointer mt-3 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200">
        <input type="checkbox" className="cursor-pointer mt-1" checked={autoSeat} disabled={Boolean(busyKey)} onChange={function (event) { toggleAutoSeat(event.target.checked); }} />
        <span>
          {t("people.integrations.seatRule.label", "Сразу выдавать место подписки")}
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{autoSeat
            ? t("people.integrations.seatRule.on", "Нужна активная подписка со свободными местами, иначе создание в системе кадров завершится ошибкой.")
            : t("people.integrations.seatRule.off", "Система кадров только заводит людей в компании, места вы выдаёте сами в списке участников.")}</span>
        </span>
      </label>
    </section>

    {revealedToken ? <ModalView
      title={t("globalSettings.companyPage.reveal.title", "SCIM-токен создан")}
      closeLabel={t("globalSettings.companyPage.reveal.close", "Готово")}
      closeOnBackdrop={false}
      onClose={function () { setRevealedToken(""); }}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <p className="font-medium text-amber-700 dark:text-amber-300">{t("globalSettings.companyPage.reveal.warning", "Токен показывается один раз. Скопируйте его сейчас и вставьте в настройки Entra ID или Okta.")}</p>
        <div>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{t("globalSettings.companyPage.reveal.url", "SCIM Base URL")}</span>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"><code className="min-w-0 flex-1 break-all text-xs">{scimBaseUrl}</code><CopyIconButton getText={function () { return scimBaseUrl; }} /></div>
        </div>
        <div>
          <span className="block text-xs text-slate-500 dark:text-slate-400">{t("globalSettings.companyPage.reveal.token", "Secret Token")}</span>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"><code className="min-w-0 flex-1 break-all text-xs">{revealedToken}</code><CopyIconButton getText={function () { return revealedToken; }} /></div>
        </div>
      </div>
    </ModalView> : null}

    {tokenAction ? <ModalView
      title={tokenAction === "reissue" ? t("globalSettings.companyPage.confirm.reissueTitle", "Перевыпустить токен?") : t("globalSettings.companyPage.confirm.revokeTitle", "Отозвать токен?")}
      closeLabel={t("globalSettings.companyPage.confirm.cancel", "Отмена")}
      onClose={function () { setTokenAction(null); }}
      maxWidthClass="max-w-md"
      footer={<Button rounded="xl" onClick={confirmTokenAction}>{tokenAction === "reissue" ? t("globalSettings.companyPage.tokens.reissue", "Перевыпустить") : t("globalSettings.companyPage.tokens.revoke", "Отозвать")}</Button>}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{tokenAction === "reissue" ? t("globalSettings.companyPage.confirm.reissueText", "Прежний токен перестанет работать сразу. Новый нужно будет вставить в систему кадров.") : t("globalSettings.companyPage.confirm.revokeText", "Система кадров больше не сможет создавать и блокировать аккаунты, пока вы не создадите новый токен.")}</p>
    </ModalView> : null}
  </div>;
}

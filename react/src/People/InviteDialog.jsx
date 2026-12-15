import React, { useContext, useEffect, useState } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";

var MAX_ROWS = 50;

var inputClass = "min-h-10 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors duration-200 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300";

function isEmailLike(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function emptyRow() {
  return { firstName: "", secondName: "", email: "", error: "" };
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * «Пригласить в компанию»: либо приглашение существующего пользователя (он
 * должен принять), либо создание новых учётных записей внутри компании.
 * Место подписки здесь не выдаётся — это отдельное действие.
 */
export default function InviteDialog({ companyId, onClose, onChanged }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [tab, setTab] = useState("existing");
  var [email, setEmail] = useState("");
  var [rows, setRows] = useState([emptyRow()]);
  var [busy, setBusy] = useState(false);
  // Превью человека по введённому email: null — не искали, "loading", либо ответ ручки.
  var [lookup, setLookup] = useState(null);

  useEffect(function () {
    var value = email.trim().toLowerCase();
    if (!isEmailLike(value)) {
      setLookup(null);
      return undefined;
    }
    var cancelled = false;
    setLookup("loading");
    var timer = setTimeout(function () {
      rest.get("/companies/" + companyId + "/invitee_lookup", { params: { email: value } })
        .then(function (response) { if (!cancelled) setLookup(response.data); })
        .catch(function () { if (!cancelled) setLookup(null); });
    }, 350);
    return function () { cancelled = true; clearTimeout(timer); };
  }, [email, companyId]);

  var lookupBlocked = !!(lookup && lookup !== "loading" && lookup.found && lookup.alreadyMember);

  function renderLookup() {
    if (!lookup) return null;
    if (lookup === "loading") {
      return <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.invite.lookup.searching", "Searching…")}</p>;
    }
    if (!lookup.found) {
      return <p className="rounded-2xl border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
        {t("people.invite.lookup.notFound", "No Branzy account with this email yet. They will get an invitation by email.")}
      </p>;
    }
    var user = lookup.user || {};
    var name = String(user.fullName || user.firstName || "").trim() || user.email;
    var companyNames = (lookup.companies || []).map(function (item) { return item.name; }).join(", ");
    var note = lookup.alreadyMember
      ? t("people.invite.lookup.alreadyMember", "Already in this company")
      : lookup.alreadyInvited ? t("people.invite.lookup.alreadyInvited", "Invitation already sent") : "";
    return <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-900">
      <Avatar src={user.userPic || ""} alt={name} fallback={getInitials(name, "?")} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{name}</span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</span>
        {companyNames ? <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{companyNames}</span> : null}
      </span>
      {note ? <span className="shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400">{note}</span> : null}
    </div>;
  }

  function accountError(code) {
    var map = {
      invalid_email: t("people.invite.errors.invalidEmail", "Некорректный email"),
      first_name_required: t("people.invite.errors.firstName", "Укажите имя"),
      duplicate_in_request: t("people.invite.errors.duplicate", "Этот email указан дважды"),
      email_taken: t("people.invite.errors.emailTaken", "Аккаунт с этим email уже есть — пригласите его"),
      create_failed: t("people.invite.errors.createFailed", "Не удалось создать аккаунт"),
    };
    return map[code] || map.create_failed;
  }

  function sendInvitation(event) {
    event.preventDefault();
    var value = email.trim();
    if (!value || busy || lookupBlocked) return;
    setBusy(true);
    rest.post("/companies/" + companyId + "/invitations", { email: value })
      .then(function () {
        showSnackbar(t("people.invite.sent", "Приглашение отправлено"), "success");
        onChanged();
        onClose();
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.invite.errors.send", "Не удалось отправить приглашение")), "error");
      })
      .finally(function () { setBusy(false); });
  }

  function updateRow(index, field, value) {
    setRows(function (current) {
      return current.map(function (row, rowIndex) {
        return rowIndex === index ? Object.assign({}, row, { [field]: value, error: "" }) : row;
      });
    });
  }

  function removeRow(index) {
    setRows(function (current) {
      var next = current.filter(function (row, rowIndex) { return rowIndex !== index; });
      return next.length ? next : [emptyRow()];
    });
  }

  var filledRows = rows.filter(function (row) { return row.email.trim() || row.firstName.trim() || row.secondName.trim(); });

  function createAccounts(event) {
    event.preventDefault();
    if (!filledRows.length || busy) return;
    setBusy(true);
    var payload = filledRows.map(function (row) {
      return { email: row.email.trim(), firstName: row.firstName.trim(), secondName: row.secondName.trim() };
    });
    rest.post("/companies/" + companyId + "/accounts", { accounts: payload })
      .then(function (response) {
        var results = response.data.results || [];
        var failed = [];
        results.forEach(function (result, index) {
          if (!result.ok) failed.push(Object.assign({}, filledRows[index], { error: accountError(result.error) }));
        });
        var created = results.length - failed.length;
        if (created > 0) {
          showSnackbar(t("people.invite.created", "Созданы аккаунты: {{count}}", { count: created }), "success");
          onChanged();
        }
        if (failed.length === 0) {
          onClose();
        } else {
          setRows(failed);
        }
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.invite.errors.createFailed", "Не удалось создать аккаунт")), "error");
      })
      .finally(function () { setBusy(false); });
  }

  function tabButton(id, label) {
    var active = tab === id;
    return <button
      type="button"
      onClick={function () { setTab(id); }}
      className={"cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " + (active ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5")}
    >{label}</button>;
  }

  return <ModalView
    title={t("people.invite.title", "Пригласить в компанию")}
    closeLabel={t("people.invite.close", "Закрыть")}
    onClose={onClose}
    maxWidthClass="max-w-xl"
    footer={tab === "existing"
      ? <Button rounded="xl" disabled={!email.trim() || busy || lookupBlocked} onClick={sendInvitation}>{t("people.invite.send", "Отправить приглашение")}</Button>
      : <Button rounded="xl" disabled={!filledRows.length || busy} onClick={createAccounts}>{t("people.invite.create", "Создать аккаунты")}</Button>}
  >
    <div className="flex gap-2">
      {tabButton("existing", t("people.invite.tabs.existing", "Есть аккаунт"))}
      {tabButton("create", t("people.invite.tabs.create", "Создать аккаунт"))}
    </div>

    {tab === "existing" ? <form onSubmit={sendInvitation} className="mt-4 space-y-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.invite.existingHint", "Человек получит приглашение в Branzy и войдёт в компанию, когда примет его.")}</p>
      <input type="email" autoComplete="off" aria-label="Email" placeholder="email@company.com" value={email} onChange={function (event) { setEmail(event.target.value); }} className={inputClass} />
      {renderLookup()}
    </form> : <form onSubmit={createAccounts} className="mt-4 space-y-3">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.invite.createHint", "Аккаунт создаётся сразу и входит в компанию. Пароль не нужен: человек входит по коду из письма. Место подписки выдаётся отдельно.")}</p>
      {rows.map(function (row, index) {
        return <div key={index}>
          <div className="flex items-center gap-2">
            <input type="text" aria-label={t("people.invite.firstName", "Имя")} placeholder={t("people.invite.firstName", "Имя")} maxLength={64} value={row.firstName} onChange={function (event) { updateRow(index, "firstName", event.target.value); }} className={inputClass} />
            <input type="text" aria-label={t("people.invite.secondName", "Фамилия")} placeholder={t("people.invite.secondName", "Фамилия")} maxLength={64} value={row.secondName} onChange={function (event) { updateRow(index, "secondName", event.target.value); }} className={inputClass} />
            <input type="email" autoComplete="off" aria-label="Email" placeholder="email@company.com" value={row.email} onChange={function (event) { updateRow(index, "email", event.target.value); }} className={inputClass} />
            {rows.length > 1 ? <button type="button" aria-label={t("people.invite.removeRow", "Убрать строку")} onClick={function () { removeRow(index); }} className="cursor-pointer shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5"><XMarkIcon className="h-4 w-4" /></button> : null}
          </div>
          {row.error ? <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{row.error}</p> : null}
        </div>;
      })}
      {rows.length < MAX_ROWS ? <Button type="button" rounded="xl" variant="ghost" onClick={function () { setRows(rows.concat([emptyRow()])); }}>
        <PlusIcon className="h-4 w-4" aria-hidden="true" />
        {t("people.invite.addRow", "Добавить ещё")}
      </Button> : null}
    </form>}
  </ModalView>;
}

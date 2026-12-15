import React, { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRightIcon, PencilSquareIcon, PlusIcon } from "@heroicons/react/24/outline";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import rest from "../http/axios";

function displayName(user) {
  return [user.firstName, user.secondName].filter(Boolean).join(" ") || user.email || "—";
}

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/** Название компании: по клику (администратору) превращается в поле ввода. */
export function EditableCompanyName({ company, onRenamed, className }) {
  var { t } = useTranslation();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var [editing, setEditing] = useState(false);
  var [value, setValue] = useState(company.name);
  var [busy, setBusy] = useState(false);
  var inputRef = useRef(null);

  useEffect(function () { if (!editing) setValue(company.name); }, [company.name, editing]);
  useEffect(function () { if (editing && inputRef.current) { inputRef.current.focus(); inputRef.current.select(); } }, [editing]);

  function commit() {
    var next = value.trim();
    if (busy) return;
    if (!next || next === company.name) { setEditing(false); return; }
    setBusy(true);
    rest.patch("/companies/" + company.id, { name: next })
      .then(function () {
        setEditing(false);
        showSnackbar(t("people.overview.renamed", "Название сохранено"), "success");
        onRenamed();
      })
      .catch(function (error) {
        showSnackbar(errorMessage(error, t("people.overview.errors.rename", "Не удалось сохранить название")), "error");
        setEditing(true);
      })
      .finally(function () { setBusy(false); });
  }

  if (!company.isAdmin) {
    return <h1 className={className}>{company.name}</h1>;
  }
  if (editing) {
    return <input
      ref={inputRef}
      type="text"
      maxLength={255}
      aria-label={t("people.overview.nameLabel", "Название компании")}
      value={value}
      disabled={busy}
      onChange={function (event) { setValue(event.target.value); }}
      onBlur={commit}
      onKeyDown={function (event) {
        if (event.key === "Enter") { event.preventDefault(); commit(); }
        if (event.key === "Escape") { setValue(company.name); setEditing(false); }
      }}
      className={className + " w-full rounded-lg border border-indigo-400 bg-white px-2 py-0.5 outline-none ring-2 ring-indigo-200 dark:bg-gray-900"}
    />;
  }
  return <button type="button" onClick={function () { setEditing(true); }} title={t("people.overview.rename", "Изменить название")} className="cursor-pointer group flex max-w-full items-center gap-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-white/5">
    <h1 className={className}>{company.name}</h1>
    <PencilSquareIcon className="h-4 w-4 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
  </button>;
}

var COVERS = [
  "from-slate-400 to-slate-500 dark:from-slate-600 dark:to-slate-700",
  "from-indigo-300 to-violet-400 dark:from-indigo-700 dark:to-violet-800",
  "from-sky-300 to-cyan-400 dark:from-sky-800 dark:to-cyan-900",
  "from-emerald-300 to-teal-400 dark:from-emerald-800 dark:to-teal-900",
  "from-amber-200 to-orange-300 dark:from-amber-800 dark:to-orange-900",
  "from-rose-300 to-pink-400 dark:from-rose-800 dark:to-pink-900",
];

function Panel({ title, action, children, className }) {
  return <section className={"flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm dark:border-slate-700/60 dark:bg-slate-800/60 " + (className || "")}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="min-w-0 text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
      {action}
    </div>
    {children}
  </section>;
}

/** «+» в заголовке блока — такой же, как возле «Messages» в мессенджере. */
function AddButton({ label, onClick }) {
  return <button type="button" onClick={onClick} title={label} aria-label={label} className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-white/8 dark:hover:text-white">
    <PlusIcon className="h-5 w-5" aria-hidden="true" />
  </button>;
}

function ViewAll({ onClick, label }) {
  var { t } = useTranslation();
  return <div className="-mx-5 -mb-5 mt-auto pt-4">
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center justify-center border-t border-slate-200/80 bg-slate-50/80 px-5 py-3 text-center text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 dark:border-slate-700/60 dark:bg-slate-900/30 dark:text-slate-300 dark:hover:bg-slate-700/50">{label || t("people.overview.viewAll", "Посмотреть все")}</button>
  </div>;
}

/** Карточка-ссылка: нажимается целиком. */
function LinkPanel({ title, text, onClick }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm dark:border-slate-700/60 dark:bg-slate-800/60">
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 p-5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-500 dark:hover:bg-white/5">
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-semibold text-slate-900 dark:text-white">{title}</span>
        <span className="mt-2 block text-sm text-slate-500 dark:text-slate-400">{text}</span>
      </span>
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
    </button>
  </section>;
}

/**
 * Главная страница компании: обложка с круглым логотипом, название и блоки.
 * Слева люди и команды, справа интеграции и подписка; каждый блок ведёт
 * в свой подраздел.
 */
export default function CompanyOverview({ company, members, teams, incoming, onOpenSection, onOpenMember, onOpenCatalog, onOpenTeam, onCreateTeam, onOpenForms, onInvite, onOpenSubscription, onRenamed }) {
  var { t } = useTranslation();
  var isAdmin = company.isAdmin;
  var preview = members.slice(0, 8);
  var cover = COVERS[Math.abs(Number(company.id) || 0) % COVERS.length];
  var subscriptionText = company.hasSubscription
    ? (isAdmin && company.seats ? t("people.subscription.seats", "Места: {{used}} из {{total}}", { used: company.seats.used, total: company.seats.total }) : t("people.subscription.active", "Подписка подключена"))
    : t("people.overview.subscription.none", "Подписка не подключена. Люди и команды работают и без неё.");

  return <div>
    <div className={"h-36 rounded-2xl bg-gradient-to-br " + cover} />
    <div className="-mt-14 px-6">
      <span className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-slate-50 bg-slate-200 text-5xl font-semibold text-slate-700 dark:border-slate-900 dark:bg-slate-300 dark:text-slate-800">{getInitials(company.name).slice(0, 1)}</span>
      <div className="mt-3">
        <EditableCompanyName company={company} onRenamed={onRenamed} className="truncate text-3xl font-semibold tracking-tight text-slate-900 dark:text-white" />
      </div>
    </div>

    {incoming ? <div className="mt-6">{incoming}</div> : null}

    <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Panel
          title={t("people.overview.people", "Люди") + (members.length ? " · " + members.length : "")}
          action={isAdmin ? <AddButton label={t("people.picker.addPeople", "Add people")} onClick={onInvite} /> : null}
        >
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {preview.map(function (member) {
              var name = displayName(member);
              return <button key={member.id} type="button" onClick={function () { onOpenMember(member); }} className="flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center transition-colors hover:border-indigo-300 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-gray-900 dark:hover:bg-slate-800">
                <Avatar src={member.userPic} alt={name} fallback={getInitials(name)} size={56} />
                <span className="mt-1 w-full break-words text-sm font-semibold text-gray-900 dark:text-gray-100" title={name}>{name}</span>
                <span className="w-full truncate text-xs text-slate-600 dark:text-slate-300" title={member.email || ""}>{member.email}</span>
              </button>;
            })}
          </div>
          {isAdmin || members.length > preview.length ? <ViewAll
            label={isAdmin ? t("people.overview.manage", "Управление") : null}
            onClick={function () { onOpenSection("members"); }}
          /> : null}
        </Panel>

        <Panel
          title={t("people.overview.teams.title", "Команды") + (teams.length ? " · " + teams.length : "")}
          action={<AddButton label={t("people.teams.create.title", "Создать команду")} onClick={onCreateTeam} />}
        >
          {teams.length ? <ul className="mt-4 space-y-2">
            {teams.slice(0, 6).map(function (team) {
              return <li key={team.id}>
                <button type="button" onClick={function () { onOpenTeam(team.id); }} className="cursor-pointer flex w-full items-center gap-3 rounded-xl border border-slate-200/80 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-700/60 dark:hover:bg-white/5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">{getInitials(team.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{team.name}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{t("people.teams.memberCount", "Участников: {{count}}", { count: team.memberCount })}</span>
                  </span>
                </button>
              </li>;
            })}
          </ul> : <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{t("people.overview.teams.empty", "Соберите людей в команды: продажи, разработка, поддержка.")}</p>}
          {teams.length > 6 ? <ViewAll onClick={onOpenCatalog} /> : null}
        </Panel>
      </div>

      <div className="space-y-4">
        {isAdmin ? <LinkPanel
          title={t("requestForms.formsTitle", "Request forms")}
          text={t("requestForms.hint", "Colleagues fill in a request, it goes through approval and then becomes a task.")}
          onClick={onOpenForms}
        /> : null}

        {isAdmin ? <LinkPanel
          title={t("people.overview.integrations.title", "Интеграции")}
          text={t("people.overview.integrations.text", "SCIM-токен для системы кадров и правила выдачи мест.")}
          onClick={function () { onOpenSection("integrations"); }}
        /> : null}

        <LinkPanel
          title={t("people.overview.subscription.title", "Подписка")}
          text={subscriptionText}
          onClick={onOpenSubscription}
        />
      </div>
    </div>
  </div>;
}

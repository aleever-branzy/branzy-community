import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "@heroicons/react/24/outline";
import { MdInbox, MdListAlt } from "react-icons/md";

import { formatDay } from "../Project/Task/Approval/approvalData";
import BackLink from "../People/BackLink";
import SearchField from "../People/SearchField";
import Button from "../Components/Button";
import RequestCard from "./RequestCard";
import RequestFill from "./RequestFill";
import StatusBadge from "./StatusBadge";
import { requestErrorText, useServerData } from "./requestsData";

const VIEWS = [
  ["mine", "My requests", MdListAlt],
  ["incoming", "Incoming", MdInbox],
];
const LIST = "divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60";
const ROW = "flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5";
const MUTED = "text-sm text-slate-500 dark:text-slate-400";

function Heading({ children }) {
  return <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{children}</h1>;
}

/** Формы, которые принимают заявки. */
function Catalog({ forms, error, onPick }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const found = (forms || []).filter(function (form) {
    return !needle || [form.name, form.description].some(function (text) { return (text || "").toLocaleLowerCase().includes(needle); });
  });
  return (
    <div>
      <Heading>{t("requestForms.views.new", "New request")}</Heading>
      {!forms ? <p className={"mt-6 " + MUTED}>{error ? requestErrorText(t, error) : t("people.states.loading", "Loading…")}</p> : null}
      {forms && !forms.length ? <p className={"mt-6 " + MUTED}>{t("requestForms.noAvailable", "No request is available yet. A company admin turns requests on in Company → Requests.")}</p> : null}
      {forms && forms.length ? (
        <SearchField value={query} onChange={setQuery} placeholder={t("requestForms.search", "Search requests")} className="mt-5 w-full" />
      ) : null}
      {forms && forms.length && !found.length ? <p className={"mt-6 " + MUTED}>{t("requestForms.nothingFound", "Nothing found.")}</p> : null}
      {found.length ? (
        <ul className={LIST + " mt-4"}>
          {found.map(function (form) {
            return (
              <li key={form.id}>
                <button type="button" onClick={function () { onPick(form.id); }} className={ROW}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{form.name}</span>
                    {form.description ? <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{form.description}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** Заявки по дням подачи (черновики — по дню создания); порядок сервера сохраняется. */
function groupByDay(items, language) {
  const groups = new Map();
  items.forEach(function (item) {
    const day = formatDay(item.submittedAt || item.createdAt, language);
    groups.set(day, (groups.get(day) || []).concat(item));
  });
  return Array.from(groups);
}

function RequestList({ view, onOpen, onNew }) {
  const { t, i18n } = useTranslation();
  const { data, error } = useServerData(`/requests?scope=${view === "mine" ? "mine" : "all"}`);
  const items = data?.items;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <Heading>{view === "mine" ? t("requestForms.views.mine", "My requests") : t("requestForms.views.incoming", "Incoming")}</Heading>
        </div>
        {view === "mine" ? (
          <Button rounded="xl" onClick={onNew}>
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            {t("requestForms.views.new", "New request")}
          </Button>
        ) : null}
      </div>
      {!items ? <p className={"mt-6 " + MUTED}>{error ? requestErrorText(t, error) : t("people.states.loading", "Loading…")}</p> : null}
      {items && !items.length ? <p className={"mt-6 " + MUTED}>{t("requestForms.noRequests", "No requests yet.")}</p> : null}
      {groupByDay(items || [], i18n.language).map(function ([day, group]) {
        return (
          <section key={day} className="mt-6">
            <h2 className={"mb-2 font-medium " + MUTED}>{day}</h2>
            <ul className={LIST}>
              {group.map(function (item) {
                const author = view === "mine" ? "" : data.users?.[String(item.authorId)]?.name;
                return (
                  <li key={item.id}>
                    <button type="button" onClick={function () { onOpen(item.id); }} className={ROW}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{item.title || item.formName}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {[item.formName, author].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <StatusBadge status={item.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Раздел «Заявки»: подать по форме, посмотреть свои и те, где я участвую. */
export default function RequestsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const requestId = Number(params.get("request")) || 0;
  const formId = Number(params.get("form")) || 0;
  const viewParam = params.get("view");
  // «new» — выбор формы, в боковой колонке его нет: туда ведёт кнопка в «Моих заявках».
  const view = viewParam === "new" || viewParam === "incoming" ? viewParam : "mine";
  const { data, error, reload } = useServerData("/request_forms/available");
  const form = (data?.forms || []).find(function (item) { return item.id === formId; });

  // Открыли форму по ссылке или из списка — берём свежие вопросы.
  useEffect(function () { if (formId) reload(); }, [formId, reload]);

  function go(next) {
    setParams(next);
  }

  let body;
  if (requestId) {
    body = <RequestCard key={requestId} requestId={requestId} onBack={function () { go({ view: "mine" }); }} />;
  } else if (form) {
    body = (
      <div>
        <BackLink label={t("requestForms.views.new", "New request")} onClick={function () { go({ view: "new" }); }} />
        <div className="mt-3"><Heading>{form.name}</Heading></div>
        {form.description ? <p className={"mt-1 " + MUTED}>{form.description}</p> : null}
        <div className="mt-5">
          <RequestFill key={form.id} formId={form.id} questions={form.questions}
            onDone={function (id) { go({ request: String(id) }); }} />
        </div>
      </div>
    );
  } else if (view === "new") {
    body = (
      <div>
        <BackLink label={t("requestForms.views.mine", "My requests")} onClick={function () { go({}); }} />
        <div className="mt-3">
          <Catalog forms={data?.forms} error={error} onPick={function (id) { go({ form: String(id) }); }} />
        </div>
      </div>
    );
  } else {
    body = <RequestList key={view} view={view} onNew={function () { go({ view: "new" }); }}
      onOpen={function (id) { go({ request: String(id) }); }} />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-1 border-b border-slate-200/80 px-3 py-3 md:w-60 md:overflow-y-auto md:border-b-0 md:border-r md:py-4 dark:border-slate-700/60">
        <h2 className="px-2 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">{t("requestForms.title", "Requests")}</h2>
        <div className="flex gap-1 overflow-x-auto md:flex-col md:overflow-x-visible">
          {VIEWS.map(function ([key, fallback, Icon]) {
            const active = !requestId && (view === key || (key === "mine" && (view === "new" || Boolean(form))));
            return (
              <button key={key} type="button" aria-current={active ? "page" : undefined} onClick={function () { go(key === "mine" ? {} : { view: key }); }}
                className={"flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors md:w-full " +
                  (active ? "bg-slate-100 font-medium text-slate-900 dark:bg-white/10 dark:text-white" : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5")}>
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {t(`requestForms.views.${key}`, fallback)}
              </button>
            );
          })}
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto px-6 py-6 sm:px-9">
        <div className="mx-auto w-full max-w-[720px]">{body}</div>
      </main>
    </div>
  );
}

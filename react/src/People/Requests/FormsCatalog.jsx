import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "@heroicons/react/24/outline";
import rest from "../../http/axios";
import Button from "../../Components/Button";
import BackLink from "../BackLink";
import SearchField from "../SearchField";
import { formErrorText } from "./formsData";

/** Формы заявок компании — видят только администраторы. */
export default function FormsCatalog({ companyId, companyName, onBack, onOpen }) {
  const { t } = useTranslation();
  const [state, setState] = useState({ forms: null, error: "" });

  useEffect(function () {
    let cancelled = false;
    setState({ forms: null, error: "" });
    rest.get("/request_forms")
      .then(function (response) { if (!cancelled) setState({ forms: response.data.forms || [], error: "" }); })
      .catch(function (error) { if (!cancelled) setState({ forms: [], error: formErrorText(t, error) }); });
    return function () { cancelled = true; };
  }, [companyId, t]);

  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const found = (state.forms || []).filter(function (form) {
    return !needle || [form.name, form.description, form.projectName].some(function (text) { return (text || "").toLocaleLowerCase().includes(needle); });
  });

  return (
    <div>
      <BackLink label={companyName} onClick={onBack} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{t("requestForms.formsTitle", "Request forms")}</h1>
        <Button rounded="xl" onClick={function () { onOpen("new"); }}>
          <PlusIcon className="h-4 w-4" aria-hidden="true" />{t("requestForms.create", "New request form")}
        </Button>
      </div>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("requestForms.hint", "Colleagues fill in a request, it goes through approval and then becomes a task.")}</p>

      {state.forms === null ? <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Loading…")}</p> : null}
      {state.error ? <p className="mt-6 text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      {state.forms && !state.forms.length && !state.error
        ? <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("requestForms.empty", "No request forms yet.")}</p> : null}
      {state.forms && state.forms.length ? (
        <SearchField value={query} onChange={setQuery} placeholder={t("requestForms.formsSearch", "Search request forms")} className="mt-5 w-full" />
      ) : null}
      {state.forms && state.forms.length && !found.length
        ? <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("requestForms.nothingFound", "Nothing found.")}</p> : null}
      {found.length ? (
        <ul className="mt-4 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
          {found.map(function (form) {
            return (
              <li key={form.id}>
                <button type="button" onClick={function () { onOpen(form.id); }} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{form.name}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{form.projectName || t("requestForms.noProject", "No project chosen")}</span>
                  </span>
                  <span className={"rounded-full px-2 py-0.5 text-xs " + (form.enabled ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300")}>
                    {form.enabled ? t("requestForms.enabled", "Accepting requests") : t("requestForms.disabled", "Off")}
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

import React from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useApprovalList } from "../Project/Task/Approval/approvalData";
import ApprovalList from "./ApprovalList";

const SCOPES = ["pending", "mine", "done"];

export default function ApprovalsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("scope");
  const scope = SCOPES.includes(requested) ? requested : "pending";
  const { items, users, failed, reload } = useApprovalList(scope);

  const labels = {
    pending: t("approvals.list.pending", "Waiting for me"),
    mine: t("approvals.list.mine", "Started by me"),
    done: t("approvals.list.done", "Finished"),
  };
  const emptyTexts = {
    pending: t("approvals.list.emptyPending", "Nothing is waiting for your decision."),
    mine: t("approvals.list.emptyMine", "Send a task for approval from its menu."),
    done: t("approvals.list.emptyDone", "No finished approvals yet."),
  };

  function select(next) {
    setSearchParams(function (prev) {
      const params = new URLSearchParams(prev);
      params.set("scope", next);
      return params;
    }, { replace: true });
  }

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{t("approvals.list.title", "Approvals")}</h1>
        <div role="tablist" className="mt-6 flex rounded-2xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-slate-800/50">
          {SCOPES.map(function (value) {
            const active = value === scope;
            return (
              <button key={value} type="button" role="tab" aria-selected={active} onClick={function () { select(value); }}
                className={"min-w-0 flex-1 cursor-pointer rounded-xl px-1 py-2 text-[13px] font-semibold leading-tight sm:px-2 sm:text-sm " + (active ? "bg-indigo-600/[0.05] text-indigo-700 dark:bg-indigo-400/[0.08] dark:text-indigo-300" : "text-slate-500 dark:text-slate-400")}>
                {labels[value]}
              </button>
            );
          })}
        </div>
        <div className="mt-4">
          {items === null ? <p className="py-3 text-sm text-slate-500 dark:text-slate-400">{t("approvals.loading", "Loading...")}</p> : null}
          {failed ? (
            <p role="alert" className="py-3 text-sm text-slate-500 dark:text-slate-400">
              {t("approvals.errors.generic", "Something went wrong. Try again.")}{" "}
              <button type="button" onClick={reload} className="cursor-pointer font-semibold text-indigo-600 hover:underline dark:text-indigo-400">{t("myTasks.retry", "Try again")}</button>
            </p>
          ) : null}
          {items && !failed && !items.length ? <p className="py-3 text-sm text-slate-500 dark:text-slate-400">{emptyTexts[scope]}</p> : null}
          {items && items.length ? <ApprovalList items={items} users={users} /> : null}
        </div>
      </div>
    </div>
  );
}

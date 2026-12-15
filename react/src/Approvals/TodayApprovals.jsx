import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { MdFactCheck } from "react-icons/md";

import ApprovalList from "./ApprovalList";

const SHOWN = 3;

/** Блок «Согласования» на главной «Работы»: что ждёт моего решения и сколько дней осталось. */
export default function TodayApprovals({ items, users }) {
  const { t } = useTranslation();
  const title = t("approvals.list.title", "Approvals");

  // На телефоне боковой панели нет: без этой ссылки в раздел не попасть.
  if (!items || !items.length) {
    return (
      <Link to="/web_app/approvals" className="mt-8 flex items-center gap-3 rounded-2xl bg-indigo-600/[0.05] px-4 py-4 font-semibold text-indigo-700 md:hidden dark:bg-indigo-400/[0.08] dark:text-indigo-300">
        <MdFactCheck className="h-5 w-5" aria-hidden="true" />
        <span className="flex-1">{title}</span>
        <ChevronRightIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      </Link>
    );
  }
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">{title} — {items.length}</h2>
        <Link to="/web_app/approvals" className="ml-auto text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
          {t("approvals.list.all", "All approvals")}
        </Link>
      </div>
      <ApprovalList items={items.slice(0, SHOWN)} users={users} />
    </section>
  );
}

import React from "react";
import { CheckIcon, ClockIcon, LockClosedIcon, UserIcon } from "@heroicons/react/20/solid";
import Badge from "../Project/Task/Approval/Badge";

const previewCopy = {
  en: {
    names: ["Anna Miller", "Alex Parker", "Sam Lee"],
    note: "Please review the homepage before launch.",
    comment: "Copy and links checked.",
  },
  ru: {
    names: ["Анна Морозова", "Алексей Петров", "Саша Ли"],
    note: "Проверьте главную страницу перед запуском.",
    comment: "Проверила тексты и ссылки.",
  },
};

const stages = [
  { icon: CheckIcon, tone: "green", colors: "bg-emerald-100 text-emerald-700" },
  { icon: ClockIcon, tone: "indigo", colors: "bg-indigo-100 text-indigo-700" },
  { icon: LockClosedIcon, tone: "grey", colors: "bg-gray-100 text-gray-500" },
];

export default function AuthApprovalPreview({ t, russian }) {
  const { names, note, comment } = previewCopy[russian ? "ru" : "en"];
  const states = [
    t("approvals.stageState.approved", "Passed"),
    t("approvals.panel.dueToday", "Due today"),
    t("approvals.stageState.waiting", "After stage {{number}}", { number: 2 }),
  ];
  const decisions = [
    t("approvals.decision.approved", "Approved"),
    t("approvals.decision.yourTurn", "Your decision is needed"),
    t("approvals.decision.waiting", "Waiting"),
  ];

  return (
    <div className="w-full max-w-[430px] overflow-hidden rounded-2xl border border-white/80 bg-white text-gray-900 shadow-[0_20px_60px_rgba(14,23,39,0.32)]">
      <div className="flex justify-center border-b border-gray-200 px-3 py-2">
        <div className="flex items-center gap-2 rounded-lg bg-gray-100 p-0.5 text-xs font-medium text-gray-500">
          <span className="rounded-md bg-white px-2.5 py-1 text-gray-900 shadow-sm">{t("approvals.tab", "Approval")}</span>
          <span className="px-1">{t("agents.tabTeam", "Team Chat")}</span>
          <span className="px-1">{t("project.task.changes.updatesTab", "History")}</span>
        </div>
      </div>
      <div className="space-y-3 px-6 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            {t("approvals.panel.active", "In approval")}
            <Badge tone="amber">{t("approvals.panel.daysLeft", "{{count}} days left", { count: 2 })}</Badge>
          </div>
          <p className="mt-0.5 text-[11px] text-gray-500">{t("approvals.panel.startedBy", "Started by {{name}}", { name: names[2] })}</p>
          <p className="mt-2 text-xs">{note}</p>
        </div>
        {stages.map(({ icon: Icon, tone, colors }, index) => (
          <div key={tone} className={index === 2 ? "opacity-65" : undefined}>
            <div className="flex items-center gap-2">
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${colors}`}><Icon className="h-4 w-4" /></span>
              <span className="flex-1 text-xs font-semibold">{t("approvals.stage", "Stage {{number}}", { number: index + 1 })}</span>
              <Badge tone={tone}>{states[index]}</Badge>
            </div>
            <div className="ml-3 border-l border-gray-200 pl-4">
              <div className={`mt-1 flex items-center gap-1.5 rounded-xl border px-2 py-1 ${index === 1 ? "border-indigo-300" : "border-transparent"}`}>
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${colors}`}><UserIcon className="h-3.5 w-3.5" /></span>
                <span className="min-w-0 flex-1 truncate text-xs">{index === 1 ? t("approvals.you", "You") + " · " + names[1] : names[index]}</span>
                <span className={`text-right text-[10px] font-medium ${index === 1 ? "text-indigo-700" : "text-gray-500"}`}>{decisions[index]}</span>
              </div>
              {index === 0 && <p className="ml-8 inline-block rounded-lg bg-gray-100 px-2 py-1 text-[11px] text-gray-600">{comment}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-gray-200 px-6 py-3">
        <div className="rounded-xl border border-gray-200 px-3 py-2 text-xs text-gray-500">{t("approvals.panel.decisionPlaceholder", "Comment on your decision…")}</div>
        <div className="grid grid-cols-2 gap-2 text-center text-xs font-semibold">
          <span className="rounded-xl bg-indigo-600 px-2 py-2 text-white">{t("approvals.panel.approve", "Approve")}</span>
          <span className="rounded-xl bg-red-600 px-2 py-2 text-white">{t("approvals.panel.reject", "Don't approve")}</span>
        </div>
      </div>
    </div>
  );
}

import React from "react";
import { useTranslation } from "react-i18next";

export default function ProjectListSkeleton(props) {
  const { count = 3 } = props;
  const { t } = useTranslation();

  const cards = Array.from({ length: count });

  return (
    <div
      aria-label={t("project.shell.skeleton.ariaLabel", "Loading project")}
      className="grid grid-cols-1 gap-4 xl:grid-cols-3"
    >
      {cards.map((_, idx) => (
        <div
          key={idx}
          className="relative overflow-hidden rounded-[20px] border border-slate-300/55 bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.72),_transparent_42%),linear-gradient(180deg,rgba(235,240,248,0.88),rgba(218,225,236,0.84))] shadow-[0_16px_40px_rgba(15,23,42,0.08)] backdrop-blur-md transition-colors duration-200 dark:border-white/8 dark:bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.045),_transparent_46%),linear-gradient(180deg,rgba(28,38,62,0.5),rgba(18,26,44,0.42))] dark:shadow-[0_20px_56px_rgba(2,6,23,0.40)]"
        >
          <div className="flex min-h-[96px] items-center gap-3.5 p-3.5 sm:min-h-[100px] sm:gap-4 sm:p-4">
            <div className="h-[52px] w-[52px] shrink-0 animate-pulse rounded-[14px] border border-slate-200/75 bg-slate-200 shadow-[0_10px_20px_rgba(15,23,42,0.12)] dark:border-white/9 dark:bg-slate-700 dark:shadow-[0_12px_22px_rgba(2,6,23,0.32)] sm:h-14 sm:w-14" />
            <div className="flex min-w-0 flex-1 flex-col justify-center space-y-2.5 pr-10">
              <div className="animate-pulse space-y-2">
                <div className="h-4 w-32 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-700" />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="h-5 w-28 rounded-full bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
            <div className="absolute right-3 top-3 h-8 w-8 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
        </div>
      ))}
    </div>
  );
}

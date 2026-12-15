import React from "react";
import { useTranslation } from "react-i18next";

function SkeletonLine({ className }) {
  return (
    <div
      className={[
        "h-3.5 rounded bg-slate-200 dark:bg-gray-700",
        className,
      ].join(" ")}
    />
  );
}

function SkeletonCircle({ className }) {
  return (
    <div
      className={[
        "h-10 w-10 rounded-full bg-slate-200 dark:bg-gray-700",
        className,
      ].join(" ")}
    />
  );
}

function ChangeItemSkeleton() {
  return (
    <div className="change-wrapper bg-slate-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm dark:shadow-none transition-colors duration-300">
      <div className="message flex items-start p-3 animate-pulse">
        <div className="col min">
          <SkeletonCircle />
        </div>

        <div className="col ml-2 flex-1 space-y-2">
          <SkeletonLine className="w-full" />
          <SkeletonLine className="w-5/6" />
          <SkeletonLine className="w-2/5" />
        </div>
      </div>
    </div>
  );
}

export default function ChangesSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      aria-label={t("project.shell.changesSkeleton.ariaLabel", "Loading recent changes")}
      className="change-container bg-slate-50 dark:bg-gray-900 transition-colors duration-300"
    >
      <ChangeItemSkeleton />
      <div className="mt-2">
        <ChangeItemSkeleton />
      </div>
    </div>
  );
}

import React from "react";
import { useTranslation } from "react-i18next";

function TextLine({ width }) {
  return (
    <div
      className={
        "h-3 rounded bg-slate-200/80 dark:bg-gray-700/70 animate-pulse transition-colors duration-300 " +
        (width ? width : "w-full")
      }
    />
  );
}

function AvatarSkeleton() {
  return (
    <div className="h-8 w-8 rounded-full bg-slate-200/80 dark:bg-gray-700/70 animate-pulse transition-colors duration-300" />
  );
}

function TaskSkeleton({ avatars }) {
  return (
    <div
      className="
        rounded-2xl border border-gray-200 bg-white/80 p-3 shadow-sm
        dark:border-gray-700 dark:bg-gray-900/60
        transition-colors duration-300
      "
    >
      <div className="space-y-2 mb-3">
        <TextLine />
        <TextLine width="w-2/3" />
        {avatars === 1 && <TextLine width="w-1/2" />}
      </div>
      <div className="flex items-center gap-2">
        {Array.from({ length: avatars }).map(function (_, idx) {
          return <AvatarSkeleton key={idx} />;
        })}
      </div>
    </div>
  );
}

export default function KanbanSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="w-full">
      <div
        className="
          column rounded-2xl border border-gray-200 bg-slate-50/80
          dark:border-gray-700 dark:bg-gray-900/70
          transition-colors duration-300
        "
      >
        {/* Заголовок колонки */}
        <div
          className="
            column-header px-4 py-3 border-b border-gray-200/80
            dark:border-gray-700
            transition-colors duration-300
          "
        >
          <div className="h-4 w-52 max-w-full rounded bg-slate-200/80 dark:bg-gray-700/70 animate-pulse transition-colors duration-300" />
        </div>

        {/* Тело колонки */}
        <div
          className="
            column-body p-3 space-y-3
            bg-transparent
          "
        >
          {/* Первая карточка */}
          <TaskSkeleton avatars={2} />

          {/* Вторая карточка */}
          <TaskSkeleton avatars={3} />

          {/* Третья карточка */}
          <TaskSkeleton avatars={1} />
        </div>
      </div>
    </div>
  );
}

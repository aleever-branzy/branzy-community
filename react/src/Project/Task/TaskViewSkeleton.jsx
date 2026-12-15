import React from "react";

function Skeleton({ className }) {
  return (
    <div
      className={
        "animate-pulse rounded bg-slate-200 dark:bg-gray-700 " +
        (className ? className : "")
      }
    />
  );
}

export default function TaskViewSkeleton() {
  return (
    <div className="w-full bg-slate-50 dark:bg-gray-900 text-gray-900 dark:text-slate-300 border-b border-gray-200 dark:border-gray-700 transition-colors duration-300">
      <div className="w-full p-6 space-y-3 ">
        {/* 1. Заголовок */}
        <Skeleton className="h-8 w-5/6" />
        <Skeleton className="h-8 w-1/3" />

        {/* 2. Кружочки-аватары в ряд */}
        <div className="flex items-center space-x-3 mt-10 mb-10">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="w-9 h-9 rounded-full" />
          ))}
        </div>

        {/* 3. Описание в несколько строк */}
        <div className="space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </div>
    </div>
  );
}

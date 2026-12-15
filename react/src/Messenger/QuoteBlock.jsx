import React from "react";
import { parseHtml } from "../UsefullFunctions";

export default function QuoteBlock({ answerId, answerName, answerMsg, isCurrentUser, onScrollToMessage }) {
  if (!answerId) return null;

  return (
    <div
      onClick={function (e) {
        e.stopPropagation();
        if (typeof onScrollToMessage === "function") onScrollToMessage(answerId);
      }}
      className={[
        "rounded-md border-l-4 border border-l-[3px] pl-2 pr-2 py-1 text-sm mb-1",
        "transition-colors duration-150 ease-out",
        typeof onScrollToMessage === "function" ? "cursor-pointer active:scale-[0.99]" : "",
        isCurrentUser
          ? "border-indigo-200/60 border-l-white/70 bg-indigo-400/40 hover:bg-indigo-400/60 active:bg-indigo-400/70"
          : "border-gray-200 border-l-indigo-400 bg-slate-50 hover:bg-indigo-50 active:bg-indigo-100 dark:border-gray-700 dark:border-l-indigo-500 dark:bg-gray-900/70 dark:hover:bg-indigo-950/40 dark:active:bg-indigo-950/60",
      ].join(" ")}
    >
      <div
        className={
          isCurrentUser
            ? "font-medium text-white transition-colors duration-200"
            : "font-medium text-amber-600 dark:text-amber-400 transition-colors duration-200"
        }
      >
        {answerName}
      </div>
      <div
        className={[
          "line-clamp-2 transition-colors duration-200",
          isCurrentUser ? "text-indigo-50/90" : "text-slate-600 dark:text-slate-400",
        ].join(" ")}
      >
        {parseHtml(answerMsg)}
      </div>
    </div>
  );
}

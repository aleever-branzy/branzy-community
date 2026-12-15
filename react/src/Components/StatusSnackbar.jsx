import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export default function StatusSnackbar(props) {
  const { t } = useTranslation();

  var isLoading = props.isLoading;
  var error = props.error;
  var text = props.text;

  var isError = Boolean(error);
  var visible = isError || Boolean(isLoading);

  var [seconds, setSeconds] = useState(0);

  useEffect(
    function () {
      if (!visible) {
        setSeconds(0);
        return;
      }

      setSeconds(0);
      var id = setInterval(function () {
        setSeconds(function (prev) {
          return prev + 1;
        });
      }, 1000);

      return function () {
        clearInterval(id);
      };
    },
    [visible, isError, isLoading],
  );

  if (!visible) {
    return null;
  }

  var displayText = isError ? error : text;

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <div className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-md bg-slate-50 text-gray-900 border border-gray-200 transition-colors duration-200 dark:bg-gray-900 dark:text-slate-300 dark:border-gray-700">
        <span
          className={
            "inline-flex h-2.5 w-2.5 rounded-full " +
            (isError
              ? "bg-rose-400 dark:bg-rose-300"
              : "bg-emerald-400 dark:bg-emerald-300 animate-pulse")
          }
        />
        <span>{displayText}</span>
        <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
          {seconds} {t("components.statusSnackbar.time.seconds", "s")}
        </span>
      </div>
    </div>
  );
}

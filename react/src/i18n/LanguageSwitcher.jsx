import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { setAppLanguage, getAppLanguage } from "./i18n";
import { LANGUAGES, getLanguageMeta } from "./languages";

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const currentLang = i18n.resolvedLanguage ? getAppLanguage() : "en";

  async function changeLanguage(lng) {
    if (lng === currentLang) {
      setOpen(false);
      return;
    }
    await setAppLanguage(lng);
    setOpen(false);
  }

  useEffect(function () {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return function () {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-gray-700 bg-gray-900 px-2 py-1 text-xs sm:text-sm text-slate-200 hover:border-indigo-500 hover:text-white"
        onClick={function () {
          setOpen(!open);
        }}
      >
        <span className="font-semibold uppercase">{getLanguageMeta(currentLang).code}</span>
        <ChevronDownIcon className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1 w-40 max-h-80 overflow-y-auto rounded-md border border-gray-700 bg-gray-900 shadow-lg z-20">
          {LANGUAGES.map(function (language) {
            return (
              <button
                key={language.code}
                type="button"
                className={
                  "cursor-pointer flex w-full items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm " +
                  (currentLang === language.code
                    ? "bg-slate-800 text-white"
                    : "text-slate-200 hover:bg-slate-800")
                }
                onClick={function () {
                  changeLanguage(language.code);
                }}
              >
                <span className="uppercase">{language.code}</span>
                <span className="text-[11px] text-slate-400">{language.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

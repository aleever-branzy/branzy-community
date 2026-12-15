import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { setAppLanguage, getAppLanguage } from "../i18n/i18n";
import { LANGUAGES } from "../i18n/languages";

// Переключатель языка для экрана авторизации: выпадающий список, как
// LanguageSwitcher.astro в astro_branzy (кнопка с флагом и кодом языка,
// по клику — меню с полными названиями). Светлая тема вместо тёмной —
// под общий стиль этого экрана; названия языков не переводим намеренно,
// как и в astro (каждый язык подписан на самом себе).

export default function AuthLanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const currentLanguage = i18n.resolvedLanguage ? getAppLanguage() : "en";
  const currentMeta =
    LANGUAGES.find((language) => language.code === currentLanguage) ||
    LANGUAGES[0];

  useEffect(() => {
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleSelect(code) {
    setOpen(false);
    if (code === currentLanguage) return;
    void setAppLanguage(code);
  }

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        aria-label={t(
          "auth.authLanguageSwitcher.accessibility.label",
          "Interface language",
        )}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#e6e3dc] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-slate-950"
      >
        <span aria-hidden="true">{currentMeta.flag}</span>
        <span className="uppercase">{currentLanguage}</span>
        <ChevronDownIcon className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open ? (
        <div className="absolute right-0 z-20 mt-1 min-w-[150px] max-h-80 overflow-y-auto rounded-xl border border-[#e6e3dc] bg-white p-1 shadow-lg">
          {LANGUAGES.map((language) => {
            const isActive = language.code === currentLanguage;
            return (
              <button
                key={language.code}
                type="button"
                aria-current={isActive}
                onClick={() => handleSelect(language.code)}
                className={
                  "cursor-pointer flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition " +
                  (isActive
                    ? "bg-indigo-50 font-semibold text-indigo-700"
                    : "text-slate-700 hover:bg-indigo-50/60")
                }
              >
                <span aria-hidden="true">{language.flag}</span>
                <span>{language.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

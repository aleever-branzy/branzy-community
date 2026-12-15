import React from "react";
import { useTranslation } from "react-i18next";
import { ArrowRightIcon, LanguageIcon } from "@heroicons/react/24/outline";
import FloatingReminder from "../Components/FloatingReminder";
import { motion } from "framer-motion";
import { TRANSLATION_LANGUAGES, translationLanguageName } from "./translation";

const SELECT_CLASS =
  "min-w-0 flex-1 truncate rounded-lg border border-black/10 bg-white/60 px-2 py-1.5 text-sm font-medium text-gray-700 outline-none transition focus:border-indigo-500 dark:border-white/10 dark:bg-gray-800/60 dark:text-slate-200";

function PenLineIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z" />
    </svg>
  );
}

/**
 * Контейнер перевода в шапке чата — тот же стиль, что у плавающего напоминания
 * о встрече. Слева язык собеседника (определяется при включении перевода и
 * заменяется вручную), справа — язык, на котором читать чат. Круглая кнопка с
 * ручкой справа включает перевод ваших сообщений на язык собеседника.
 * Крестик выключает перевод и убирает контейнер.
 */
export default function ChatTranslationWidget({
  fromLanguage,
  toLanguage,
  writeEnabled = true,
  busy,
  onChangeFrom,
  onChangeTo,
  onChangeWrite,
  onClose,
}) {
  const { t } = useTranslation();
  const choose = t("project.task.messages.translation.chooseTarget", "Translate to…");
  const detecting = busy && !fromLanguage;
  const chooseFrom = detecting
    ? t("project.task.messages.translation.detecting", "Detecting…")
    : t("project.task.messages.translation.chooseSource", "Choose language");
  const sameLanguage = Boolean(fromLanguage) && fromLanguage === toLanguage;
  const writeAvailable = Boolean(fromLanguage) && !sameLanguage;
  const writeActive = writeAvailable && writeEnabled;
  const writeLabel = !writeAvailable
    ? sameLanguage
      ? t("project.task.messages.translation.writeSame", "The chat is already in your language")
      : t("project.task.messages.translation.writeUnknown", "Choose the partner's language first")
    : writeActive
      ? t("project.task.messages.translation.writeOn", {
          defaultValue: "Your messages are translated into {{language}}",
          language: translationLanguageName(fromLanguage),
        })
      : t("project.task.messages.translation.writeOff", "Your messages are sent as written");

  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex w-[calc(100%-1.5rem)] max-w-[460px] -translate-x-1/2 items-start gap-2">
      <div className="min-w-0 flex-1">
      <FloatingReminder
        onClose={onClose}
        closeAriaLabel={t("project.task.messages.translation.close", "Turn off translation")}
      >
        <div className="flex items-center gap-1.5">
          <LanguageIcon className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <select
            className={SELECT_CLASS}
            value={fromLanguage || ""}
            disabled={busy}
            aria-label={t("project.task.messages.translation.from", "Translate from")}
            onChange={function (e) {
              onChangeFrom(e.target.value || null);
            }}
          >
            <option value="" disabled>
              {chooseFrom}
            </option>
            {TRANSLATION_LANGUAGES.map(function (l) {
              return (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              );
            })}
          </select>
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-gray-500 dark:text-slate-400" aria-hidden="true" />
          <select
            className={SELECT_CLASS}
            value={toLanguage || ""}
            disabled={busy}
            aria-label={t("project.task.messages.translation.to", "Translate to")}
            onChange={function (e) {
              onChangeTo(e.target.value || null);
            }}
          >
            <option value="" disabled>
              {choose}
            </option>
            {TRANSLATION_LANGUAGES.map(function (l) {
              return (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              );
            })}
          </select>
        </div>
      </FloatingReminder>
      </div>
      <motion.button
        type="button"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 24, mass: 0.7 }}
        disabled={busy || !writeAvailable}
        aria-pressed={writeActive}
        aria-label={writeLabel}
        title={writeLabel}
        onClick={function () {
          onChangeWrite(!writeEnabled);
        }}
        className={[
          "pointer-events-auto flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full border shadow-lg backdrop-blur transition disabled:cursor-not-allowed disabled:opacity-50",
          writeActive
            ? "border-indigo-500 bg-indigo-600 text-white dark:bg-indigo-500"
            : "border-black/10 bg-white/50 text-gray-600 supports-[backdrop-filter]:bg-white/40 dark:border-white/10 dark:bg-gray-900/60 dark:text-slate-300 dark:supports-[backdrop-filter]:bg-gray-900/50",
        ].join(" ")}
      >
        <PenLineIcon className="h-6 w-6" />
      </motion.button>
    </div>
  );
}

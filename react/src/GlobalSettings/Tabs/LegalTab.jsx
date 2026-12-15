import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { readConsent, saveConsent } from "../../Privacy/cookieConsent";

// Правовые документы живут в astro-проекте (лендинг branzy.app), а не в
// SPA. web_app и лендинг раздаются с одного домена (см. nginx/branzy.app:
// location "/" -> astro/dist, location "/web_app/" -> SPA), поэтому просто
// ссылаемся на относительные пути — без хардкода домена.
//
// terms и cookies пока переведены только на русский (см.
// astro_branzy/src/lib/legal.ts, AVAILABLE), поэтому у них только ru-путь —
// на любом языке интерфейса ведём на русскую версию, пока перевод не готов.
const LEGAL_DOCS = [
  {
    key: "privacy",
    paths: { ru: "/legal/privacy", en: "/en/legal/privacy" },
  },
  {
    key: "terms",
    paths: { ru: "/legal/terms", en: "/en/legal/terms" },
  },
  {
    key: "cookies",
    paths: { ru: "/legal/cookies" },
  },
];

const LEGAL_DOCUMENT_DEFAULTS = {
  privacy: {
    title: "Privacy policy",
    description: "How we collect, use, and protect your personal data.",
  },
  terms: {
    title: "Terms of service",
    description: "The rules for using the Branzy platform.",
  },
  cookies: {
    title: "Cookie policy",
    description: "Which cookies we use and why.",
  },
};

function resolveLegalHref(paths, currentLang) {
  return paths[currentLang] || paths.ru || Object.values(paths)[0];
}

export default function LegalTab() {
  var { t, i18n } = useTranslation();
  var [analyticsOn, setAnalyticsOn] = useState(function () {
    return readConsent() === "analytics";
  });

  // Отзыв согласия перезагружает страницу (см. saveConsent), поэтому
  // локальный стейт нужен только для включения.
  function toggleAnalytics() {
    var next = !analyticsOn;
    setAnalyticsOn(next);
    saveConsent(next ? "analytics" : "necessary");
  }
  var currentLang = String(i18n.language || "ru").split("-")[0];

  var docs = LEGAL_DOCS.map(function (doc) {
    return {
      key: doc.key,
      href: resolveLegalHref(doc.paths, currentLang),
      title: t("globalSettings.legalTab.documents." + doc.key + ".title", {
        defaultValue: LEGAL_DOCUMENT_DEFAULTS[doc.key]?.title || "Legal document",
      }),
      description: t("globalSettings.legalTab.documents." + doc.key + ".description", {
        defaultValue: LEGAL_DOCUMENT_DEFAULTS[doc.key]?.description || "Legal information",
      }),
    };
  });

  return (
    <div className="divide-y divide-gray-200 dark:divide-white/10">
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.legalTab.header.title", "Legal")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.legalTab.header.subtitle", "These documents open in a new tab on branzy.app.")}
          </p>
        </div>

        <div className="md:col-span-2 flex flex-col gap-3">
          {docs.map(function (doc) {
            return (
              <a
                key={doc.key}
                href={doc.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900/40 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-sm font-medium text-gray-900 dark:text-white">
                    {doc.title}
                  </div>
                  <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {doc.description}
                  </div>
                </div>
                <ArrowTopRightOnSquareIcon
                  className="h-4 w-4 flex-shrink-0 text-gray-400 transition-colors group-hover:text-gray-600 dark:text-gray-500 dark:group-hover:text-gray-300"
                  aria-hidden="true"
                />
              </a>
            );
          })}

          <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900/40">
            <div>
              <div className="text-sm font-medium text-gray-900 dark:text-white">
                {t("globalSettings.legalTab.analytics.title", "Analytics cookies")}
              </div>
              <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                {t(
                  "globalSettings.legalTab.analytics.description",
                  "Help us improve Branzy by collecting usage statistics (Yandex.Metrika). You can turn this off at any time.",
                )}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={analyticsOn}
              aria-label={t("globalSettings.legalTab.analytics.title", "Analytics cookies")}
              onClick={toggleAnalytics}
              className={
                "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors " +
                (analyticsOn ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")
              }
            >
              <span
                className={
                  "block h-6 w-6 rounded-full bg-white shadow-sm transition-transform dark:bg-slate-100 " +
                  (analyticsOn ? "translate-x-5" : "translate-x-0")
                }
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { en as migratedEn } from "./locales/en";
import { ru as migratedRu } from "./locales/ru";
import { hi } from "./locales/hi";
import { bn } from "./locales/bn";
import { fr } from "./locales/fr";
import { de } from "./locales/de";
import { es } from "./locales/es";
import { pt } from "./locales/pt";
import { it } from "./locales/it";
import { nl } from "./locales/nl";
import { sv } from "./locales/sv";
import { SUPPORTED_LANGUAGES, isRtlLanguage } from "./languages";

export { SUPPORTED_LANGUAGES };
export const LANGUAGE_STORAGE_KEY = "branzy_language";

function isSupportedLanguage(value) {
  return SUPPORTED_LANGUAGES.indexOf(value) !== -1;
}

// По умолчанию всегда en — как в astro_branzy (DEFAULT_LANGUAGE), без
// автоопределения по navigator.language. Меняется только явным выбором
// пользователя (переключатель языка), который запоминается в localStorage.
function getInitialLanguage() {
  if (typeof window === "undefined") return "en";

  try {
    var storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(storedLanguage)) return storedLanguage;
  } catch (error) {
    // localStorage may be unavailable in private or restricted browser modes.
  }

  return "en";
}

function updateDocumentLanguage(language) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtlLanguage(language) ? "rtl" : "ltr";
  }
}

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: migratedEn },
    ru: { translation: migratedRu },
    hi: { translation: hi },
    bn: { translation: bn },
    fr: { translation: fr },
    de: { translation: de },
    es: { translation: es },
    pt: { translation: pt },
    it: { translation: it },
    nl: { translation: nl },
    sv: { translation: sv },
  },
  lng: getInitialLanguage(),
  fallbackLng: "en",
  supportedLngs: SUPPORTED_LANGUAGES,
  debug: false,
  interpolation: {
    escapeValue: false,
  },
  initImmediate: false,
});
i18n.on("languageChanged", updateDocumentLanguage);
updateDocumentLanguage(getInitialLanguage());

export function getAppLanguage() {
  return isSupportedLanguage(i18n.resolvedLanguage)
    ? i18n.resolvedLanguage
    : "en";
}

export async function restoreLanguagePreference() {
  if (typeof window === "undefined") return;

  try {
    var storedLanguage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(storedLanguage)) {
      await i18n.changeLanguage(storedLanguage);
    }
  } catch (error) {
    // Keep the detected/default language when storage is unavailable.
  }
}

export async function setAppLanguage(language) {
  if (!isSupportedLanguage(language)) return;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch (error) {
      // The language still changes for the current session.
    }
  }

  await i18n.changeLanguage(language);
}

export default i18n;

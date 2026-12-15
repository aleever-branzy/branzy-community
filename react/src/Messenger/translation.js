// Переводчик сообщений чата. Сервер хранит переводы в translations:
//   { "en": { status: "pending|done|same|failed", message: "<html>" } }
// В истории приходит только язык читателя, в сокет-payload — все языки.

// Коды совпадают с LANGUAGE_NAMES бэкенда (services/message_translation.py).
// Названия — на самом языке, чтобы человек находил свой без знания интерфейса.
export const TRANSLATION_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "az", name: "Azərbaycanca" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "ms", name: "Bahasa Melayu" },
  { code: "cs", name: "Čeština" },
  { code: "da", name: "Dansk" },
  { code: "de", name: "Deutsch" },
  { code: "et", name: "Eesti" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "hr", name: "Hrvatski" },
  { code: "it", name: "Italiano" },
  { code: "lv", name: "Latviešu" },
  { code: "lt", name: "Lietuvių" },
  { code: "hu", name: "Magyar" },
  { code: "nl", name: "Nederlands" },
  { code: "no", name: "Norsk" },
  { code: "uz", name: "Oʻzbekcha" },
  { code: "pl", name: "Polski" },
  { code: "pt", name: "Português" },
  { code: "ro", name: "Română" },
  { code: "sk", name: "Slovenčina" },
  { code: "sl", name: "Slovenščina" },
  { code: "fi", name: "Suomi" },
  { code: "sv", name: "Svenska" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "tr", name: "Türkçe" },
  { code: "tk", name: "Türkmençe" },
  { code: "be", name: "Беларуская" },
  { code: "bg", name: "Български" },
  { code: "ky", name: "Кыргызча" },
  { code: "kk", name: "Қазақша" },
  { code: "mn", name: "Монгол" },
  { code: "ru", name: "Русский" },
  { code: "sr", name: "Српски" },
  { code: "tg", name: "Тоҷикӣ" },
  { code: "uk", name: "Українська" },
  { code: "el", name: "Ελληνικά" },
  { code: "ka", name: "ქართული" },
  { code: "hy", name: "Հայերեն" },
  { code: "he", name: "עברית" },
  { code: "ur", name: "اردو" },
  { code: "ar", name: "العربية" },
  { code: "fa", name: "فارسی" },
  { code: "hi", name: "हिन्दी" },
  { code: "bn", name: "বাংলা" },
  { code: "th", name: "ไทย" },
  { code: "ko", name: "한국어" },
  { code: "zh", name: "中文" },
  { code: "ja", name: "日本語" },
];

export function translationLanguageName(code) {
  if (!code) return "";
  const found = TRANSLATION_LANGUAGES.find(function (l) {
    return l.code === code;
  });
  return found ? found.name : code;
}

const SETTLED = ["done", "same", "failed"];

/**
 * Что показать в пузыре для читателя с включённым переводчиком.
 * view: original | pending | translated | failed.
 */
export function resolveMessageText(item, translateTo, showOriginal) {
  const original = item && typeof item.message === "string" ? item.message : "";
  const entry =
    translateTo && item && item.translations ? item.translations[translateTo] : null;
  if (!entry || (item && item.deleted)) return { text: original, view: "original" };
  if (entry.status === "pending") return { text: original, view: "pending" };
  if (entry.status === "failed") return { text: original, view: "failed" };
  if (entry.status === "done" && typeof entry.message === "string" && entry.message) {
    return {
      text: showOriginal ? original : entry.message,
      view: "translated",
    };
  }
  return { text: original, view: "original" };
}

/**
 * Склейка переводов без отката: повторная эмиссия new_message или страница
 * истории, прочитанная раньше воркера, не должна вернуть pending поверх уже
 * готового перевода. Правка сообщения сбрасывает переводы отдельным путём
 * (edit_message), а не через эту склейку.
 */
export function mergeTranslations(prev, next) {
  if (!next) return prev || null;
  if (!prev) return next;
  const merged = { ...prev };
  Object.keys(next).forEach(function (lang) {
    const existing = merged[lang];
    if (existing && SETTLED.indexOf(existing.status) >= 0 && next[lang].status === "pending") {
      return;
    }
    merged[lang] = next[lang];
  });
  return merged;
}

// Язык интерфейса приложения -> код языка переводчика ('ru-RU' -> 'ru'); неизвестный -> 'en'.
export function appTranslationLanguage(appLanguage) {
  const code = String(appLanguage || "").toLowerCase().replace("_", "-").split("-")[0];
  const found = TRANSLATION_LANGUAGES.some(function (l) {
    return l.code === code;
  });
  return found ? code : "en";
}

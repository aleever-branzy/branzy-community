// Единый список языков интерфейса. Названия — на самом языке (не переводим).
// Порядок: English первым, затем по алфавиту: латиница, кириллица, остальные письменности.
// rtl — языки с письмом справа налево.
export const LANGUAGES = [
  { code: "en", label: "English", flag: "🇬🇧", rtl: false },
  { code: "de", label: "Deutsch", flag: "🇩🇪", rtl: false },
  { code: "es", label: "Español", flag: "🇪🇸", rtl: false },
  { code: "fr", label: "Français", flag: "🇫🇷", rtl: false },
  { code: "it", label: "Italiano", flag: "🇮🇹", rtl: false },
  { code: "nl", label: "Nederlands", flag: "🇳🇱", rtl: false },
  { code: "pt", label: "Português", flag: "🇵🇹", rtl: false },
  { code: "sv", label: "Svenska", flag: "🇸🇪", rtl: false },
  { code: "ru", label: "Русский", flag: "🇷🇺", rtl: false },
  { code: "hi", label: "हिन्दी", flag: "🇮🇳", rtl: false },
  { code: "bn", label: "বাংলা", flag: "🇧🇩", rtl: false },
];

export const SUPPORTED_LANGUAGES = LANGUAGES.map((language) => language.code);

export function isRtlLanguage(code) {
  const meta = LANGUAGES.find((language) => language.code === code);
  return Boolean(meta && meta.rtl);
}

export function getLanguageMeta(code) {
  return LANGUAGES.find((language) => language.code === code) || LANGUAGES[0];
}

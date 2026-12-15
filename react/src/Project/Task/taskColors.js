// Цвета простой задачи. Ключи хранятся на сервере (TASK_COLORS в task_mutation_routes.py).
export const TASK_COLORS = [
  { key: "red", swatch: "#EF4444", light: "#FEE2E2", dark: "#4A2227" },
  { key: "orange", swatch: "#F97316", light: "#FFEDD5", dark: "#472A1A" },
  { key: "yellow", swatch: "#EAB308", light: "#FEF3C7", dark: "#40351A" },
  { key: "green", swatch: "#22C55E", light: "#DCFCE7", dark: "#1B3A28" },
  { key: "teal", swatch: "#14B8A6", light: "#CCFBF1", dark: "#17383A" },
  { key: "blue", swatch: "#3B82F6", light: "#DBEAFE", dark: "#1D2F4D" },
  { key: "violet", swatch: "#8B5CF6", light: "#EDE9FE", dark: "#32284F" },
  { key: "pink", swatch: "#EC4899", light: "#FCE7F3", dark: "#47213A" },
];

export function isDarkTheme() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

export function getTaskColor(key) {
  if (!key) return null;
  return TASK_COLORS.find(function (item) { return item.key === key; }) || null;
}

export function getTaskColorBackground(key) {
  var color = getTaskColor(key);
  if (!color) return undefined;
  return isDarkTheme() ? color.dark : color.light;
}

// Насколько карточка строки списка темнее кружка цвета.
var CARD_DARKEN = 0.3;

function darken(hex, amount) {
  var value = parseInt(hex.slice(1, 7), 16);
  return "#" + [(value >> 16) & 255, (value >> 8) & 255, value & 255]
    .map(function (v) { return Math.round(v * (1 - amount)).toString(16).padStart(2, "0"); })
    .join("");
}

// Сплошной цвет карточки задачи в списке (чуть темнее кружка); текст на нём всегда белый.
export function getTaskCardColors(key) {
  var color = getTaskColor(key);
  if (!color) return null;
  return {
    background: darken(color.swatch, CARD_DARKEN),
    text: "#F9FAFB",
    secondary: "rgba(249,250,251,0.68)",
    border: "rgba(249,250,251,0.22)",
  };
}

// Время срока по умолчанию, когда выбрана только дата, и напоминание по умолчанию (минут до срока).
export const DEFAULT_DUE_TIME = "12:00";
export const DEFAULT_NOTIFY_BEFORE = 15;
// Должно совпадать с NOTIFY_BEFORE_OPTIONS на бэкенде.
export const NOTIFY_BEFORE_OPTIONS = [0, 5, 15, 30, 60, 120, 1440];
export const NOTIFY_FALLBACK_LABELS = {
  0: "At due time",
  5: "5 minutes before",
  15: "15 minutes before",
  30: "30 minutes before",
  60: "1 hour before",
  120: "2 hours before",
  1440: "1 day before",
};

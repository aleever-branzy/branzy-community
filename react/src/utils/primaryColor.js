// Основной (primary) цвет интерфейса. Весь UI использует шкалу indigo-*
// из Tailwind; выбор цвета подменяет CSS-переменные --color-indigo-* на
// корне документа. Сохраняется в localStorage; «indigo» — стандарт без подмены.
const STORAGE_KEY = "primary-color";
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

export const DEFAULT_PRIMARY_COLOR = "indigo";

export const PRIMARY_COLORS = {
  indigo: null,
  blue: ["#eff6ff", "#dbeafe", "#bfdbfe", "#93c5fd", "#60a5fa", "#3b82f6", "#2563eb", "#1d4ed8", "#1e40af", "#1e3a8a", "#172554"],
  violet: ["#f5f3ff", "#ede9fe", "#ddd6fe", "#c4b5fd", "#a78bfa", "#8b5cf6", "#7c3aed", "#6d28d9", "#5b21b6", "#4c1d95", "#2e1065"],
  emerald: ["#ecfdf5", "#d1fae5", "#a7f3d0", "#6ee7b7", "#10b981", "#059669", "#047857", "#065f46", "#064e3b", "#053b2e", "#022c22"],
  orange: ["#fff7ed", "#ffedd5", "#fed7aa", "#fdba74", "#f97316", "#ea580c", "#c2410c", "#9a3412", "#7c2d12", "#5f230d", "#431407"],
  rose: ["#fff1f2", "#ffe4e6", "#fecdd3", "#fda4af", "#e11d48", "#be123c", "#9f1239", "#881337", "#7a1233", "#6b1030", "#4c0519"],
  black: ["#f7f7f6", "#eaeaea", "#d9d9d4", "#b8b8b2", "#939793", "#52524d", "#191917", "#0d0d0c", "#080808", "#040404", "#000000"],
};

// Цвет кружка-образца в настройках (индекс 6 = «600», основной оттенок).
export function getPrimaryColorSwatch(name) {
  const scale = PRIMARY_COLORS[name];
  return scale ? scale[6] : "#4f46e5";
}

export function getStoredPrimaryColor() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored && stored in PRIMARY_COLORS ? stored : DEFAULT_PRIMARY_COLOR;
  } catch (e) {
    return DEFAULT_PRIMARY_COLOR;
  }
}

export function applyPrimaryColor(name) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const scale = PRIMARY_COLORS[name];
  SHADES.forEach(function (shade, i) {
    if (scale) root.style.setProperty("--color-indigo-" + shade, scale[i]);
    else root.style.removeProperty("--color-indigo-" + shade);
  });
  root.dataset.primary = name;
  root.style.setProperty("--primary-color", getPrimaryColorSwatch(name));
}

export function setPrimaryColor(name) {
  const next = name in PRIMARY_COLORS ? name : DEFAULT_PRIMARY_COLOR;
  applyPrimaryColor(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch (e) {
    /* без localStorage цвет просто не запомнится */
  }
  return next;
}

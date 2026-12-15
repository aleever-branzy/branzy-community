export function formatRub(value, locale) {
  var num = Number(value);
  var normalized = Number.isFinite(num) ? Math.max(num, 0) : 0;
  var resolvedLocale = locale || "ru-RU";

  try {
    return new Intl.NumberFormat(resolvedLocale, {
      style: "currency",
      currency: "RUB",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(normalized);
  } catch (e) {
    return normalized.toFixed(2) + " ₽";
  }
}

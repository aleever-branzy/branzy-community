// Пресеты повтора. Правило уходит на сервер как есть (services/task_recurrence.py).
// weekdays: 0 = понедельник. Без weekdays недельный повтор идёт в день срока.
export const RECURRENCE_PRESETS = [
  { key: 'daily', rule: { freq: 'daily', interval: 1 } },
  { key: 'weekdays', rule: { freq: 'weekly', interval: 1, weekdays: [0, 1, 2, 3, 4] } },
  { key: 'weekly', rule: { freq: 'weekly', interval: 1 } },
  { key: 'biweekly', rule: { freq: 'weekly', interval: 2 } },
  { key: 'monthly', rule: { freq: 'monthly', interval: 1 } },
  { key: 'yearly', rule: { freq: 'yearly', interval: 1 } },
];

const sameWeekdays = (a = [], b = []) => a.length === b.length && a.every((day, index) => day === b[index]);

// Ключ пресета для правила; null — правило нестандартное (его задали через API/агента).
export function presetKeyForRule(rule) {
  if (!rule) return 'none';
  const match = RECURRENCE_PRESETS.find(({ rule: preset }) => preset.freq === rule.freq
    && (preset.interval || 1) === (rule.interval || 1)
    && sameWeekdays(preset.weekdays || [], rule.weekdays || [])
    && !rule.month_day);
  return match ? match.key : null;
}

export const RECURRENCE_FALLBACK_LABELS = {
  none: 'Does not repeat',
  daily: 'Every day',
  weekdays: 'Every weekday',
  weekly: 'Every week',
  biweekly: 'Every 2 weeks',
  monthly: 'Every month',
  yearly: 'Every year',
  custom: 'Custom repeat',
};

// ---- Дата следующего срока для подсказки в интерфейсе.
// Зеркало api/BaseFlaskApp/services/task_recurrence.py (next_due_date): при правке менять оба места.
const DAY_MS = 86400000;
const utc = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
const fromUtc = (ms) => { const d = new Date(ms); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const clamped = (year, month, day) => new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));
const weekdayOf = (date) => (date.getDay() + 6) % 7; // 0 = понедельник

function stepRule(rule, base, anchorDay) {
  const interval = rule.interval || 1;
  if (rule.freq === 'daily') return fromUtc(utc(base) + interval * DAY_MS);
  if (rule.freq === 'weekly') {
    const weekdays = rule.weekdays && rule.weekdays.length ? rule.weekdays : [weekdayOf(base)];
    const mondayMs = utc(base) - weekdayOf(base) * DAY_MS;
    for (let offset = 1; offset < 7 * interval + 8; offset += 1) {
      const day = fromUtc(utc(base) + offset * DAY_MS);
      const weekIndex = Math.floor((utc(day) - weekdayOf(day) * DAY_MS - mondayMs) / (7 * DAY_MS));
      if (weekIndex % interval === 0 && weekdays.includes(weekdayOf(day))) return day;
    }
    return null;
  }
  if (rule.freq === 'monthly') {
    const index = base.getFullYear() * 12 + base.getMonth() + interval;
    return clamped(Math.floor(index / 12), index % 12, rule.month_day || anchorDay);
  }
  if (rule.freq === 'yearly') return clamped(base.getFullYear() + interval, base.getMonth(), anchorDay);
  return null;
}

// Запомненное сервером anchor_day действует, пока срок — это оно же (возможно, прижатое
// к концу месяца): 31.01 -> 28.02 -> 31.03. Перенесённый руками срок задаёт новое число.
function effectiveAnchorDay(rule, dueDate) {
  const anchor = rule.anchor_day;
  if (anchor && clamped(dueDate.getFullYear(), dueDate.getMonth(), anchor).getDate() === dueDate.getDate()) return anchor;
  return dueDate.getDate();
}

/** Срок следующей копии для правила и срока задачи (Date); null — срока нет или правило непонятно. */
export function nextDueDate(rule, dueDate, today = new Date()) {
  if (!rule || !(dueDate instanceof Date) || Number.isNaN(dueDate.getTime())) return null;
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const anchorDay = effectiveAnchorDay(rule, dueDate);
  let current = stepRule(rule, dueDate, anchorDay);
  for (let guard = 0; current && current < todayStart && guard < 1000; guard += 1) current = stepRule(rule, current, anchorDay);
  return current;
}

/**
 * Сроки будущих повторов после dueDate: не раньше today и не позже until (null — без границы).
 * Это проекция: настоящие копии сервер создаёт по одной при выполнении задачи.
 */
export function projectDueDates(rule, dueDate, until, today = new Date(), limit = 1000) {
  let current = nextDueDate(rule, dueDate, today);
  if (!current) return [];
  const anchorDay = effectiveAnchorDay(rule, dueDate);
  const dates = [];
  while (current && dates.length < limit && (!until || current <= until)) {
    dates.push(current);
    current = stepRule(rule, current, anchorDay);
  }
  return dates;
}

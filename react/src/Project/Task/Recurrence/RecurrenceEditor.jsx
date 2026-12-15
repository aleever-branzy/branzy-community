import React from 'react';
import { useTranslation } from 'react-i18next';
import { MdRepeat } from 'react-icons/md';
import { nextDueDate, projectDueDates } from './recurrencePresets';

// Варианты частоты: ключ -> правило без дней недели
const FREQUENCIES = [
  { key: 'daily', freq: 'daily', interval: 1, label: 'Daily' },
  { key: 'weekly', freq: 'weekly', interval: 1, label: 'Weekly' },
  { key: 'biweekly', freq: 'weekly', interval: 2, label: 'Every 2 weeks' },
  { key: 'monthly', freq: 'monthly', interval: 1, label: 'Monthly' },
  { key: 'yearly', freq: 'yearly', interval: 1, label: 'Yearly' },
];

const weekdayOf = (date) => (date.getDay() + 6) % 7; // 0 = понедельник

export function frequencyKey(rule) {
  if (!rule) return null;
  const match = FREQUENCIES.find((item) => item.freq === rule.freq && item.interval === (rule.interval || 1));
  return match ? match.key : 'custom';
}

/** Даты ближайших повторов — для отметок в календаре. */
export function upcomingDates(rule, dueDate, count = 12) {
  // today = dueDate: просроченные даты не «догоняем», показываем расписание как есть
  return projectDueDates(rule, dueDate, null, dueDate, count);
}

export const DEFAULT_RULE = (dueDate) => ({
  freq: 'weekly', interval: 1, mode: 'on_close',
  weekdays: [dueDate instanceof Date && !Number.isNaN(dueDate.getTime()) ? weekdayOf(dueDate) : 0],
});

/** Краткая подпись правила для кнопки в панели: «Еженедельно», «Каждые 2 недели»… */
export function frequencyLabel(rule, t) {
  const key = frequencyKey(rule);
  const item = FREQUENCIES.find((entry) => entry.key === key);
  return item ? t(`project.task.recurrence.freq.${item.key}`, item.label) : t('project.task.recurrence.option.custom', 'Custom repeat');
}

/** Панель настройки повтора: частота, дни недели, подсказка со следующим сроком. */
export default function RecurrencePanel({ rule, onChange, dueDate, locale }) {
  const { t } = useTranslation();
  const key = frequencyKey(rule);
  const hasDue = dueDate instanceof Date && !Number.isNaN(dueDate.getTime());
  const dueWeekday = hasDue ? weekdayOf(dueDate) : 0;
  // Заглавные односимвольные подписи дней: П В С Ч П С В
  const dayLabels = Array.from({ length: 7 }, (_, index) =>
    new Date(2024, 0, 1 + index).toLocaleDateString(locale, { weekday: 'short' }));
  const dayNames = Array.from({ length: 7 }, (_, index) =>
    new Date(2024, 0, 1 + index).toLocaleDateString(locale, { weekday: 'long' }));

  const setFrequency = (nextKey) => {
    const item = FREQUENCIES.find((entry) => entry.key === nextKey);
    if (!item) return;
    const next = { freq: item.freq, interval: item.interval, mode: 'on_close' };
    if (item.freq === 'weekly') next.weekdays = rule?.weekdays?.length ? rule.weekdays : [dueWeekday];
    onChange(next);
  };

  const toggleDay = (day) => {
    const current = rule.weekdays?.length ? rule.weekdays : [dueWeekday];
    const next = current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort();
    if (next.length) onChange({ ...rule, weekdays: next });
  };

  const next = hasDue ? nextDueDate(rule, dueDate, dueDate) : null;
  const shownDays = rule?.weekdays?.length ? rule.weekdays : [dueWeekday];

  return <div className="due-panel flex flex-col gap-4">
    <div role="radiogroup" aria-label={t('project.task.recurrence.repeats', 'Repeats')}
      className="grid grid-cols-5 gap-1 rounded-xl bg-slate-200/60 p-1 dark:bg-white/8">
      {FREQUENCIES.map((item) => {
        const active = key === item.key;
        return <button key={item.key} type="button" role="radio" aria-checked={active} onClick={() => setFrequency(item.key)}
          className={`cursor-pointer rounded-lg px-1 py-1.5 text-xs font-semibold leading-tight transition-colors duration-200 ${active
            ? 'bg-white text-indigo-700 shadow-sm dark:bg-indigo-500 dark:text-white'
            : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'}`}>
          {t(`project.task.recurrence.freq.${item.key}`, item.label)}
        </button>;
      })}
    </div>
    {rule.freq === 'weekly' && <div>
      <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        {t('project.task.recurrence.onDays', 'On these days')}</div>
      <div className="flex justify-between gap-1">
        {dayLabels.map((label, day) => {
          const active = shownDays.includes(day);
          return <button key={day} type="button" aria-pressed={active} title={dayNames[day]} onClick={() => toggleDay(day)}
            className={`flex size-9 cursor-pointer items-center justify-center rounded-full text-xs font-semibold transition-colors duration-200 ${active
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'bg-slate-200/70 text-slate-600 hover:bg-slate-300/80 dark:bg-white/8 dark:text-slate-300 dark:hover:bg-white/15'}`}>
            {label.slice(0, 2)}
          </button>;
        })}
      </div>
    </div>}
    <p className="m-0 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
      <MdRepeat className="mt-px size-4 shrink-0" aria-hidden="true" />
      <span>
        {next
          ? t('project.task.recurrence.nextFull', 'Next: {{date}}. A new copy appears when you complete the task.', {
            date: next.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long' }) })
          : t('project.task.recurrence.hint', 'When you complete the task, a new copy appears with the next due date.')}
      </span>
    </p>
  </div>;
}

import React from 'react';
import { useTranslation } from 'react-i18next';
import { MdAccessTime, MdRepeat } from 'react-icons/md';
import RecurrencePanel, { DEFAULT_RULE, frequencyLabel } from '../Recurrence/RecurrenceEditor';

const TIME_CHIPS = ['09:00', '12:00', '18:00'];

function ToolButton({ icon, label, value, active, onClick, disabled }) {
  return <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active}
    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${active
      ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200'
      : 'bg-slate-200/60 text-slate-600 hover:bg-slate-200 dark:bg-white/8 dark:text-slate-300 dark:hover:bg-white/14'}`}>
    {icon}
    <span>{active && value ? value : label}</span>
  </button>;
}

/**
 * Нижняя панель окна срока, как в Asana: «Время» и «Повтор» включаются кнопками,
 * настройки выезжают карточкой ниже. Состояние хранит родитель и сохраняет вместе со сроком.
 */
export default function DueOptions({ time, onTimeChange, rule, onRuleChange, dueDate, locale, canRepeat, onClear }) {
  const { t } = useTranslation();
  const hasDue = dueDate instanceof Date && !Number.isNaN(dueDate.getTime());

  return <div className="mt-4 border-t border-gray-200 pt-4 dark:border-white/8">
    <div className="flex flex-wrap items-center gap-2">
      <ToolButton icon={<MdAccessTime className="size-5" aria-hidden="true" />} label={t('project.task.recurrence.time', 'Time')}
        value={time} active={Boolean(time)} disabled={!hasDue} onClick={() => onTimeChange(time ? null : '12:00')} />
      {canRepeat && <ToolButton icon={<MdRepeat className="size-5" aria-hidden="true" />}
        label={t('project.task.recurrence.add', 'Repeat')} value={rule ? frequencyLabel(rule, t) : ''} active={Boolean(rule)}
        disabled={!hasDue && !rule} onClick={() => onRuleChange(rule ? null : DEFAULT_RULE(dueDate))} />}
      {onClear && <button type="button" onClick={onClear} disabled={!hasDue && !time && !rule}
        className="ml-auto cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition-colors duration-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:bg-red-900/25 dark:hover:text-red-300">
        {t('project.task.recurrence.clear', 'Clear')}</button>}
    </div>
    {time && <div className="due-panel mt-3 rounded-2xl bg-slate-100 p-4 dark:bg-white/6">
      <div className="flex flex-wrap items-center gap-2">
        <input type="time" value={time} onChange={(event) => event.target.value && onTimeChange(event.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold tabular-nums text-slate-900 dark:border-white/15 dark:bg-white/8 dark:text-slate-100" />
        {TIME_CHIPS.map((chip) => <button key={chip} type="button" onClick={() => onTimeChange(chip)}
          className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-200 ${time === chip
            ? 'bg-indigo-600 text-white dark:bg-indigo-500'
            : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/16'}`}>{chip}</button>)}
      </div>
    </div>}
    {rule && <div className="due-panel mt-3 rounded-2xl bg-slate-100 p-4 dark:bg-white/6">
      <RecurrencePanel rule={rule} onChange={onRuleChange} dueDate={dueDate} locale={locale} />
    </div>}
  </div>;
}

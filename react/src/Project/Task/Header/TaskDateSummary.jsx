import React from 'react';
import { differenceInCalendarDays, format } from 'date-fns';
import { ru, enUS } from 'date-fns/locale';
import { useTranslation } from 'react-i18next';
import { MdAdd, MdRepeat } from 'react-icons/md';

export default function TaskDateSummary({ dateTo, dueTime = null, now = new Date(), onClick, repeating = false }) {
  const { t, i18n } = useTranslation();
  const hasDate = dateTo instanceof Date && !Number.isNaN(dateTo.getTime());
  const Tag = onClick ? 'button' : 'div';
  if (!hasDate) return <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="task-add-date">
    {onClick && <span className="task-add-date-icon"><MdAdd /></span>}
    <span>{t(onClick ? 'project.task.header.addDueDate' : 'project.task.header.noDueDate', onClick ? 'Add due date' : 'No due date')}</span>
  </Tag>;
  const days = differenceInCalendarDays(dateTo, now);
  const count = Math.abs(days);
  const russian = (i18n.resolvedLanguage || i18n.language).startsWith('ru');
  const form = russian ? count % 10 === 1 && count % 100 !== 11 ? 'one'
    : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'few' : 'many'
    : count === 1 ? 'one' : 'many';
  const countdown = days === 0 ? t('project.task.date.relative.today', 'Today')
    : t(`project.task.header.countdown.${days < 0 ? 'overdue' : 'remaining'}.${form}`,
      days < 0 ? 'Overdue by {{count}} days' : '{{count}} days left', { count });
  const summary = <Tag type={onClick ? 'button' : undefined} onClick={onClick} className="task-date-summary">
    <span className="task-due-date">{t('project.task.header.dueBy', 'Due {{date}}', { date: format(dateTo,
      dateTo.getFullYear() === now.getFullYear() ? 'd MMMM' : 'd MMMM yyyy', { locale: russian ? ru : enUS }) })}{dueTime ? `, ${dueTime}` : ''}
      {repeating && <MdRepeat className="task-due-repeat" title={t('project.task.recurrence.on', 'Repeats')} aria-label={t('project.task.recurrence.on', 'Repeats')} />}
    </span>
    <span className={`task-countdown${days < 0 ? ' task-overdue' : ''}`}>{countdown}</span>
  </Tag>;
  return summary;
}

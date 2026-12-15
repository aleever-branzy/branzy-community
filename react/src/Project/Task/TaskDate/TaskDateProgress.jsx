import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Hint from '../../../Components/Hint';
import { getTaskTimeProgress } from '../taskProgress';

export default function TaskDateProgress({ dateFrom, dateTo, now = new Date() }) {
  const { t } = useTranslation();
  const [hintAnchor, setHintAnchor] = useState(null);
  const [fallbackStart] = useState(() => new Date());
  if (!(dateTo instanceof Date) || Number.isNaN(dateTo.getTime())) return null;
  const start = dateFrom instanceof Date && !Number.isNaN(dateFrom.getTime()) ? dateFrom : fallbackStart;
  const { remainingFraction, remainingDays, elapsedDays, daysUntilDue } = getTaskTimeProgress(start, dateTo, now);
  const tooltip = daysUntilDue < 0
    ? t('project.task.date.progress.overdue', 'Overdue: {{count}} days', { count: Math.abs(daysUntilDue) })
    : t('project.task.date.progress.summary', 'Elapsed: {{elapsed}} days · Remaining: {{remaining}} days', { elapsed: elapsedDays, remaining: remainingDays });
  const show = (event) => { const rect = event.currentTarget.getBoundingClientRect(); setHintAnchor({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }); };
  return <>
    <button type="button" className="task-time-progress" aria-label={tooltip} aria-expanded={!!hintAnchor}
      onClick={(event) => hintAnchor ? setHintAnchor(null) : show(event)} onMouseEnter={show} onMouseLeave={() => setHintAnchor(null)}
      onFocus={show} onBlur={() => setHintAnchor(null)}>
      <span className="task-time-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(remainingFraction * 100)} aria-label={tooltip}>
        <span className={`task-time-fill${daysUntilDue < 0 ? ' task-time-overdue' : ''}`} style={{ width: `${remainingFraction * 100}%` }} />
      </span>
    </button>
    <Hint isOpen={!!hintAnchor} anchorPoint={hintAnchor} onClose={() => setHintAnchor(null)}>{tooltip}</Hint>
  </>;
}

import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { MdCheck, MdChevronRight } from 'react-icons/md';

export default function TaskStatusCard({ columnName, progress = 0, complete = false, onClick, disabled }) {
  const { t } = useTranslation();
  const gradient = `status-${useId().replace(/:/g, '')}`;
  const circumference = 2 * Math.PI * 16.5;
  const Tag = onClick ? 'button' : 'div';
  return <Tag className="task-status-card" onClick={onClick} disabled={onClick ? disabled : undefined}
    type={onClick ? 'button' : undefined} aria-label={onClick ? `${t('project.column.statusLabel', 'Status')}: ${columnName}` : undefined}>
    <span className="task-status-ring" role="progressbar" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)} aria-label={t('project.task.header.statusProgress', 'Task progress')}>
      <svg viewBox="0 0 38 38" aria-hidden="true">
        <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--task-ring-start)" /><stop offset="1" stopColor="var(--task-ring-end)" /></linearGradient></defs>
        <circle cx="19" cy="19" r="16.5" fill="none" stroke="var(--task-ring-end)" strokeOpacity=".2" strokeWidth="5" />
        <circle cx="19" cy="19" r="16.5" fill="none" stroke={`url(#${gradient})`} strokeWidth="5"
          opacity={progress > 0 ? 1 : 0} strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress)} transform="rotate(-90 19 19)" />
      </svg>
      {complete && <MdCheck className="task-status-check" />}
    </span>
    <span className="task-status-content"><span className="task-status-name">{columnName}</span>
      {onClick && !disabled && <span className="task-status-hint">{t('project.task.header.changeStatus', 'Change status')}</span>}
    </span>
    {onClick && !disabled && <MdChevronRight className="task-status-chevron" />}
  </Tag>;
}

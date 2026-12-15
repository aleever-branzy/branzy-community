import React, { useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectContext } from '../../ProjectContext';
import rest from '../../../http/axios';
import useSocket from '../../../socket/useSocket';
import { TASK_PRIORITIES, TASK_PRIORITY_KEYS, TASK_PRIORITY_LABELS, normalizeTaskPriority } from '../../../utils/taskPriority';

const BARS_PER_DIVISION = 5;
const TOTAL_BARS = TASK_PRIORITIES.length * BARS_PER_DIVISION;
const divisionOfBars = (bars) => Math.min(TASK_PRIORITIES.length - 1, Math.max(0, Math.ceil(bars / BARS_PER_DIVISION) - 1));

/** Горизонтальная шкала из полосок: каждое деление — пять полосок, поднимаем — серые полоски окрашиваются. */
export function PrioritySlider({ activePriority, onChange, disabled }) {
  const { t } = useTranslation();
  const value = normalizeTaskPriority(activePriority);
  const index = TASK_PRIORITIES.indexOf(value);
  const barsRef = useRef(null);
  const [dragBars, setDragBars] = useState(null);
  const liveBars = useRef(0);
  const valueLabel = t(`project.task.priority.${TASK_PRIORITY_KEYS[value]}.label`, TASK_PRIORITY_LABELS[value]);
  const title = t('project.task.priority.modal.title', 'Priority');

  const barsAt = (clientX) => {
    const rect = barsRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.min(TOTAL_BARS, Math.max(1, Math.round(ratio * (TOTAL_BARS - 1)) + 1));
  };
  const update = (clientX) => {
    const bars = barsAt(clientX);
    if (bars === liveBars.current) return;
    liveBars.current = bars;
    setDragBars(bars);
  };
  const finish = (commit) => {
    const bars = liveBars.current;
    liveBars.current = 0;
    setDragBars(null);
    if (!commit || bars === 0) return;
    const next = divisionOfBars(bars);
    if (next !== index) onChange?.(TASK_PRIORITIES[next]);
  };

  const filled = dragBars ?? (index + 1) * BARS_PER_DIVISION;
  const level = divisionOfBars(filled);
  const step = (delta) => {
    const next = index + delta;
    if (!disabled && next >= 0 && next < TASK_PRIORITIES.length) onChange?.(TASK_PRIORITIES[next]);
  };

  return <div className="task-priority-slider" data-level={level} data-disabled={disabled || undefined}>
    <div ref={barsRef} className="task-priority-bars" role="slider" tabIndex={disabled ? -1 : 0}
      aria-label={title} aria-orientation="horizontal" aria-valuemin={1} aria-valuemax={TASK_PRIORITIES.length}
      aria-valuenow={value} aria-valuetext={valueLabel} aria-disabled={disabled || undefined}
      onKeyDown={(event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowRight') { event.preventDefault(); step(1); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      }}
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        liveBars.current = 0;
        update(event.clientX);
      }}
      onPointerMove={(event) => { if (dragBars !== null) update(event.clientX); }}
      onPointerUp={() => finish(true)}
      onPointerCancel={() => finish(false)}>
      {TASK_PRIORITIES.map((_, d) => d).map((division) => <div key={division} className="task-priority-division">
        {Array.from({ length: BARS_PER_DIVISION }, (_, b) => b).map((bar) =>
          <span key={bar} className={`task-priority-bar${division * BARS_PER_DIVISION + bar < filled ? ' is-filled' : ''}`} />)}
      </div>)}
    </div>
    <span className="task-priority-value">{valueLabel}</span>
  </div>;
}

export default function Priority({ taskId, columnId, activePriority, updateTaskPriority }) {
  const { t } = useTranslation();
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const save = (selected) => {
    const payload = { projectId, columnId, taskId, priority: { value: selected,
      label: t(`project.task.priority.${TASK_PRIORITY_KEYS[selected]}.label`, TASK_PRIORITY_LABELS[selected]) },
      clientSocketId: socket?.id ?? null };
    updateTaskPriority?.(payload);
    rest.post('/update_task_priority', payload).catch(() => {});
  };
  return <PrioritySlider activePriority={activePriority} onChange={save} />;
}

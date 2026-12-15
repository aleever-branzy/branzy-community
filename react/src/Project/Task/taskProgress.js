import { differenceInCalendarDays, startOfDay } from 'date-fns';

export function isFinishedTaskColumn(type) {
  return type === 'finish' || type === 'finished';
}

export function getTaskStatusProgress(columns, columnId) {
  const ordered = [...columns].sort((a, b) => a.order - b.order || a.id - b.id);
  const index = ordered.findIndex((column) => column.id === Number(columnId));
  if (index < 0) return 0;
  if (isFinishedTaskColumn(ordered[index].type)) return 1;
  const finish = ordered.findIndex((column) => isFinishedTaskColumn(column.type));
  return finish > 0 ? Math.min(1, index / finish) : 0;
}

export function getTaskTimeProgress(dateFrom, dateTo, now) {
  const today = startOfDay(now);
  const start = startOfDay(dateFrom);
  const daysUntilDue = differenceInCalendarDays(startOfDay(dateTo), today);
  const total = differenceInCalendarDays(startOfDay(dateTo), start);
  const remainingDays = Math.max(0, daysUntilDue);
  return {
    daysUntilDue,
    remainingDays,
    elapsedDays: Math.max(0, differenceInCalendarDays(today, start)),
    remainingFraction: total > 0 ? Math.min(1, remainingDays / total) : 0,
  };
}

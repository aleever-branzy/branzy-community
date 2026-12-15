import { useEffect, useMemo, useSyncExternalStore } from 'react';

const projects = new Map();
const listeners = new Set();
const EMPTY = [];
const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

export function normalizeTaskColumns(columns) {
  return (Array.isArray(columns) ? columns : []).map((column, index) => ({
    id: Number(column.column_id ?? column.id),
    name: column.name || '',
    order: Number(column.order ?? column.order_id ?? index),
    type: Object.prototype.hasOwnProperty.call(column, 'type') ? column.type : column.column_type ?? column.columnType,
  })).filter((column) => column.id > 0).sort((a, b) => a.order - b.order || a.id - b.id);
}

export function rememberTaskColumns(projectId, columns) {
  const id = Number(projectId);
  if (id <= 0) return;
  const next = normalizeTaskColumns(columns);
  const previous = projects.get(id);
  if (previous?.length === next.length && next.every((column, index) => {
    const old = previous[index];
    return old.id === column.id && old.name === column.name && old.order === column.order && old.type === column.type;
  })) return;
  projects.set(id, next);
  listeners.forEach((listener) => listener());
}

export function useTaskColumns(projectId, fallback = EMPTY) {
  const id = Number(projectId);
  const snapshot = useSyncExternalStore(subscribe, () => projects.get(id) ?? EMPTY, () => EMPTY);
  useEffect(() => {
    if (id <= 0 || snapshot.length) return;
    try {
      // Reuse the board's saved snapshot for chat/deep-link opens. No request.
      const saved = localStorage.getItem(`cacheProject_${id}`) ?? localStorage.getItem(`cacheProject_${id}_my`);
      const columns = saved ? JSON.parse(saved).columns : null;
      if (columns?.length) rememberTaskColumns(id, columns);
    } catch { /* A missing or damaged board cache is optional. */ }
  }, [id, snapshot]);
  return useMemo(() => snapshot.length ? snapshot : normalizeTaskColumns(fallback), [snapshot, fallback]);
}

import { useEffect } from 'react';

// Команды из меню задачи («Добавить подзадачу», «Добавить зависимость») для разделов шапки.
// Меню и разделы живут в разных частях дерева, поэтому общаются событием окна.
const EVENT = 'branzy:task-action';

export function requestTaskAction(type, taskId) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { type, taskId: Number(taskId) } }));
}

export function useTaskAction(type, taskId, handler) {
  useEffect(() => {
    const listener = (event) => {
      const detail = event.detail || {};
      if (detail.type === type && Number(detail.taskId) === Number(taskId)) handler();
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  });
}

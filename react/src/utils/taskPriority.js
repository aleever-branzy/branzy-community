export const TASK_PRIORITIES = [1, 2, 3, 4];
export const TASK_PRIORITY_KEYS = { 1: 'low', 2: 'medium', 3: 'high', 4: 'critical' };
export const TASK_PRIORITY_LABELS = { 1: 'Standard', 2: 'Medium', 3: 'High', 4: 'Critical' };

export function normalizeTaskPriority(value) {
  if (value && typeof value === 'object') return normalizeTaskPriority(value.value ?? value.text);
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    const named = TASK_PRIORITIES.find((number) => TASK_PRIORITY_KEYS[number] === key);
    if (named) return named;
    value = Number(key);
  }
  return TASK_PRIORITIES.includes(value) ? value : 1;
}

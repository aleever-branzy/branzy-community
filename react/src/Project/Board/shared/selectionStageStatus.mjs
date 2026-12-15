// Return null for a mixed selection or when any selected task is unavailable.
export function selectionStageStatus(selectedIds, tasks) {
  if (!selectedIds.size) return null;
  const statuses = new Map(tasks.map(task => [String(task.id), Boolean(task.columnSuccessStatus)]));
  let result;
  for (const id of selectedIds) {
    if (!statuses.has(String(id))) return null;
    const status = statuses.get(String(id));
    if (result !== undefined && result !== status) return null;
    result = status;
  }
  return result;
}

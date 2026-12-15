const TASK_RIGHT_COLUMN_DEFAULT_WIDTH = 500;
const TASK_RIGHT_COLUMN_MIN_WIDTH = 420;
const TASK_RIGHT_COLUMN_MAX_WIDTH = 2400;

function getTaskRightColumnWidthKey(projectId) {
  const safeProjectId = projectId ? String(projectId) : "0";
  return "task_right_column_width_v1_" + safeProjectId;
}

export function clampTaskRightColumnWidth(width) {
  const numeric = Number(width);
  if (!Number.isFinite(numeric)) return TASK_RIGHT_COLUMN_DEFAULT_WIDTH;
  return Math.min(
    TASK_RIGHT_COLUMN_MAX_WIDTH,
    Math.max(TASK_RIGHT_COLUMN_MIN_WIDTH, Math.round(numeric)),
  );
}

export function readTaskRightColumnWidth(projectId) {
  try {
    const raw = localStorage.getItem(getTaskRightColumnWidthKey(projectId));
    if (!raw) return TASK_RIGHT_COLUMN_DEFAULT_WIDTH;
    return clampTaskRightColumnWidth(raw);
  } catch (e) {
    return TASK_RIGHT_COLUMN_DEFAULT_WIDTH;
  }
}

export function writeTaskRightColumnWidth(projectId, width) {
  try {
    const safeWidth = clampTaskRightColumnWidth(width);
    localStorage.setItem(getTaskRightColumnWidthKey(projectId), String(safeWidth));
  } catch (e) {
    // ignore
  }
}

export {
  TASK_RIGHT_COLUMN_DEFAULT_WIDTH,
  TASK_RIGHT_COLUMN_MIN_WIDTH,
  TASK_RIGHT_COLUMN_MAX_WIDTH,
};

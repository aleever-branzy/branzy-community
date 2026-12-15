var LS_KEY = "branzy.recent_tasks";
var MAX_ITEMS = 10;

export function pushRecentTask(task) {
  if (!task || !task.taskId || !task.projectId) return;
  var entry = {
    taskId: Number(task.taskId),
    projectId: Number(task.projectId),
    taskName: String(task.taskName || ""),
    openedAt: new Date().toISOString(),
  };
  var list = readRecentTasks(task.userId);
  var filtered = list.filter(function (t) {
    return t.taskId !== entry.taskId;
  });
  var next = [entry].concat(filtered).slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(LS_KEY + "." + task.userId, JSON.stringify(next));
    window.dispatchEvent(new Event("branzy:recent-tasks"));
  } catch (e) {}
}

export function readRecentTasks(userId) {
  if (!userId) return [];
  try {
    var raw = localStorage.getItem(LS_KEY + "." + userId);
    if (!raw) return [];
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

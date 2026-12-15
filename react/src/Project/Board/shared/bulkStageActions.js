import rest from "../../../http/axios";
import { publishProjectTaskEvent } from "../../taskEvents";

// Apply the same validated server operations and side effects as single-task edits.
export async function runBulkStageAction({ projectId, tasks, targetColumnId, socketId, status = true }) {
  const failed = [];
  for (const task of tasks) {
    if (targetColumnId != null && String(task.columnId) === String(targetColumnId)) continue;
    const moving = targetColumnId != null;
    const payload = moving
      ? { projectId, taskId: task.taskId, currentColumnId: task.columnId, targetColumnId, destinationPosition: 0, clientSocketId: socketId }
      : { projectId, taskId: task.taskId, status, clientSocketId: socketId };
    try {
      const response = await rest.post(moving ? "/update_task_column" : "/update_task_column_success_status", payload);
      if (!response.data || response.data.status !== "ok") throw new Error("Task update failed");
      publishProjectTaskEvent(moving ? "update_task_column" : "update_task_column_success_status", moving
        ? { ...payload, isFinished: response.data.isFinished }
        : { projectId, taskId: task.taskId, columnId: response.data.columnId ?? task.columnId, status }, { origin: "local" });
    } catch (error) {
      failed.push(task);
    }
  }
  return failed;
}

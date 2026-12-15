import React, { lazy, Suspense, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { registerTaskWindows, setActiveOpenTask, useOpenTasks } from "./openTasksStore";
import { getTaskAncestors } from "./useOpenTask";

const TaskView = lazy(() => import("./TaskView"));

export default function TaskWindows() {
  const location = useLocation();
  const activeTaskId = Number(new URLSearchParams(location.search).get("task")) || null;
  const ancestors = getTaskAncestors(location.state);
  const stack = useMemo(() => activeTaskId ? [...ancestors, activeTaskId] : [], [ancestors, activeTaskId]);
  const openTasks = useOpenTasks();

  useEffect(() => {
    registerTaskWindows(stack);
    setActiveOpenTask(activeTaskId);
  }, [stack, activeTaskId]);

  const ids = new Set([...openTasks.map((item) => item.taskId), ...stack]);
  if (!ids.size) return null;

  return createPortal(
    <Suspense fallback={null}>
      {[...ids].map((taskId) => {
        const index = stack.indexOf(taskId);
        return <TaskView
          key={taskId}
          taskId={taskId}
          stackDepth={index === -1 ? null : stack.length - 1 - index}
          stackSize={stack.length}
        />;
      })}
    </Suspense>,
    document.body,
  );
}

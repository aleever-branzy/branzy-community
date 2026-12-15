import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const NO_ANCESTORS = [];

export function getTaskAncestors(locationState) {
  return locationState?.taskAncestors ?? NO_ANCESTORS;
}

export function useOpenTask(fromTaskId) {
  const location = useLocation();
  const navigate = useNavigate();
  return useCallback(
    function (taskId, options) {
      const id = Number(taskId);
      if (!id) return;
      const next = new URLSearchParams(location.search);
      const currentId = Number(next.get("task"));
      const fromCurrentTask = currentId > 0 && currentId === Number(fromTaskId);
      const ancestors = getTaskAncestors(location.state);

      if (fromCurrentTask) {
        if (id === currentId) return;
        const ancestorIndex = ancestors.indexOf(id);
        if (ancestorIndex !== -1) {
          navigate(ancestorIndex - ancestors.length);
          return;
        }
      }

      next.set("task", String(id));
      if (options?.chat) next.set("taskChat", String(id));
      else next.delete("taskChat");
      if (options?.repeats) next.set("taskRepeats", String(id));
      else next.delete("taskRepeats");

      // Each child gets its own history entry. Back restores the parent's query and stack.
      const state = fromCurrentTask && !options?.parent
        ? { taskAncestors: [...ancestors, currentId] }
        : null;
      navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { state });
    },
    [fromTaskId, location, navigate],
  );
}

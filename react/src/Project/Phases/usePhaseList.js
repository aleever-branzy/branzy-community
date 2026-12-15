import { useCallback, useEffect, useRef, useState } from "react";
import rest from "../../http/axios";
import useSocketEvent from "../../socket/useSocketEvent";
import { subscribeProjectTaskEvents } from "../taskEvents";

// События, после которых меняются список этапов или их прогресс.
const REFRESH_EVENTS = new Set([
  "phases_changed", "update_task_phase", "add_task_in_project", "delete_task_from_project",
  "update_task_column", "update_task_column_success_status", "update_task_date_to", "update_task_links",
]);

// Этапы проекта. phases === null — ещё не загружены либо сервер их не поддерживает.
export default function usePhaseList(projectId) {
  const [state, setState] = useState({ projectId: null, phases: null });
  const requestId = useRef(0);
  const timer = useRef(null);
  const reload = useCallback(function () {
    if (!projectId) return Promise.resolve();
    const id = ++requestId.current;
    return rest.get("/phases/" + projectId).then(function (response) {
      if (id !== requestId.current) return;
      const list = response.data && response.data.phases;
      setState({ projectId: String(projectId), phases: Array.isArray(list) ? list : null });
    }).catch(function () {});
  }, [projectId]);

  useEffect(function () { reload(); }, [reload]);
  useEffect(function () {
    const unsubscribe = subscribeProjectTaskEvents(function (type, payload) {
      if (!REFRESH_EVENTS.has(type)) return;
      if (payload.projectId != null && Number(payload.projectId) !== Number(projectId)) return;
      // Локальное событие может опережать запись на сервере.
      clearTimeout(timer.current);
      timer.current = setTimeout(reload, 700);
    });
    return function () { unsubscribe(); clearTimeout(timer.current); };
  }, [projectId, reload]);
  useSocketEvent("phases_changed", function (data) {
    if (data && Number(data.projectId) === Number(projectId)) reload();
  });

  // Показываем свой результат сразу; запрос, ушедший раньше, уже устарел.
  const upsert = useCallback(function (phase) {
    requestId.current += 1;
    setState(function (prev) {
      if (!prev.phases) return prev;
      const known = prev.phases.some(item => item.id === phase.id);
      return { projectId: prev.projectId, phases: known
        ? prev.phases.map(item => (item.id === phase.id ? Object.assign({}, item, phase) : item))
        : prev.phases.concat([Object.assign({ totalTasks: 0, doneTasks: 0 }, phase)]) };
    });
  }, []);

  return { upsert: upsert, phases: state.projectId === String(projectId) ? state.phases : null, reload: reload };
}

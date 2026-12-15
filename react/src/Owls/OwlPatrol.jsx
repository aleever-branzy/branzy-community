// Три совёнка обходят задачи, пока не найдут все проблемные. Как часто — решают
// настройки проекта. Находки уходят в общую панель (notifications/NotificationFeed.jsx).
// Выбегают только на экранах проектов (/tasks), не на «Сегодня».
// ?owls=1 в адресе запускает их сразу (для проверки).
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import rest from "../http/axios";
import { TASK_SELECTOR, runOwls, taskIdsOf, visiblePerches } from "./owlEngine";
import { actionable, createHunt, isDue, lastRun, rememberRun, today } from "./owlSchedule";

export const NUDGE_EVENT = "branzy-owl-nudge";
const POLL_MS = 4000;
const SETTLE_MS = 2500;

// Колонки, отключённые колокольчиком, пока совята ещё бегают.
const mutedColumns = new Set();
export function muteColumn(columnId) { mutedColumns.add(columnId); }

function deliver(found) {
  [].concat(found).filter(function (problem) { return !mutedColumns.has(problem.columnId); }).forEach(function (problem) {
    window.dispatchEvent(new CustomEvent(NUDGE_EVENT, { detail: problem }));
  });
}

export default function OwlPatrol() {
  const stopRef = useRef(null);
  const onProject = /\/tasks\/?$/.test(useLocation().pathname);

  useEffect(function () {
    if (!onProject) return undefined;
    let forced = new URLSearchParams(window.location.search).get("owls") === "1";
    let running = false;
    let cancelled = false;
    let busy = false;
    let timer = 0;
    let checked = "";
    let remaining = null;

    async function look() {
      if (!visiblePerches().length) return;
      // Спрашиваем про все задачи экрана, включая те, что ниже: до них дойдут после скролла.
      const ids = Array.from(new Set(Array.from(document.querySelectorAll(TASK_SELECTOR)).flatMap(taskIdsOf)));
      // Час в ключе: при ежечасной частоте тот же экран надо спросить снова.
      const key = new Date().getHours() + ":" + ids.join();
      if (busy || running || document.hidden || !ids.length || key === checked) return;
      busy = true;
      try {
        const response = await rest.post("/task_nudges", { taskIds: ids, today: today() });
        checked = key;
        const problems = actionable(response.data.items || []).filter(function (item) {
          return forced || isDue(lastRun(item.projectId), item.frequency);
        });
        if (cancelled || !problems.length) return;
        forced = false;
        mutedColumns.clear();
        rememberRun(Array.from(new Set(problems.map(function (item) { return item.projectId; }))));
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          deliver(problems);
          return;
        }
        const hunt = createHunt(problems, visiblePerches, taskIdsOf);
        running = true;
        remaining = hunt;
        stopRef.current = runOwls({
          hunt,
          onDeliver: deliver,
          onDone: function () { running = false; deliver(hunt.rest()); },
        });
      } catch {
        // Напоминания не обязательны: не вышло — попробуем на следующем экране.
      } finally {
        busy = false;
      }
    }

    // Даём списку догрузиться, потом заглядываем, появились ли задачи.
    const first = setTimeout(function () { look(); timer = setInterval(look, POLL_MS); }, SETTLE_MS);
    return function () {
      cancelled = true;
      clearTimeout(first);
      clearInterval(timer);
      if (stopRef.current) stopRef.current();
      // Ушли из проекта посреди обхода: недоставленное не теряем.
      if (remaining) deliver(remaining.rest());
    };
  }, [onProject]);

  return null;
}

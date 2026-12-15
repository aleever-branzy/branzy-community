import { useCallback, useEffect, useRef, useState } from "react";

import rest from "../../../http/axios";
import { searchEntities } from "../../../http/searchService";
import useSocketEvent from "../../../socket/useSocketEvent";
import { publishProjectTaskEvent } from "../../taskEvents";

/**
 * Поручение задачи человеку вне проекта: текущее поручение и поиск получателя
 * среди коллег. Получатель у задачи один.
 */
export default function useOutsideAssignment(taskId, currentUserId) {
  const [assignment, setAssignment] = useState(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ query: "", items: [] });
  const [picked, setPicked] = useState(null);
  const memberIds = useRef(new Set());
  const taskRef = useRef(taskId);
  taskRef.current = taskId;
  const url = `/tasks/${taskId}/assignment`;

  // Ответ по задаче, с которой уже ушли, не должен попасть в открытую.
  const apply = useCallback(function (response) {
    const next = response.data?.assignment || null;
    if (!next || Number(next.taskId) === Number(taskRef.current)) setAssignment(next);
  }, []);

  // Состояние поручения ведёт согласование — в том числе согласование главной задачи.
  useSocketEvent("approval_changed", function () {
    if (taskId) rest.get(url).then(apply).catch(function () {});
  });

  useEffect(function () {
    let cancelled = false;
    setAssignment(null);
    if (!taskId) return undefined;
    rest.get(`/tasks/${taskId}/assignment`)
      .then(function (response) { if (!cancelled) apply(response); })
      .catch(function () {});
    return function () { cancelled = true; };
  }, [taskId, apply]);

  // Блок подзадач главной задачи показывает, кому они намечены.
  const changed = useCallback(function (response) {
    apply(response);
    publishProjectTaskEvent("task_assignment_changed", { taskId: Number(taskRef.current) });
  }, [apply]);

  const needle = query.trim();
  const canPick = !assignment || assignment.editable;

  useEffect(function () {
    if (needle.length < 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(function () {
      searchEntities("people", needle)
        .then(function (result) { if (!cancelled) setFound({ query: needle, items: result.items }); })
        .catch(function () { if (!cancelled) setFound({ query: needle, items: [] }); });
    }, 250);
    return function () { cancelled = true; clearTimeout(timer); };
  }, [needle]);

  const people = canPick && needle.length >= 2 && found.query === needle
    ? found.items.filter(function (person) {
        const id = Number(person.id);
        return id !== Number(currentUserId) && id !== Number(assignment?.userId) && !memberIds.current.has(id);
      })
    : [];

  return {
    assignment,
    people,
    picked,
    setQuery,
    /** Перед открытием выбора: кого добавляют напрямую и потому не предлагаем здесь. */
    reset(ids) {
      memberIds.current = new Set(ids.map(Number));
      setQuery("");
      setPicked(null);
    },
    toggle(person) {
      setPicked(function (current) { return current?.id === person.id ? null : person; });
    },
    confirm() {
      if (!picked) return;
      rest.post(url, { userId: Number(picked.id) }).then(changed).catch(function () {});
      setPicked(null);
    },
    remove() {
      rest.delete(url).then(changed).catch(function () {});
    },
  };
}

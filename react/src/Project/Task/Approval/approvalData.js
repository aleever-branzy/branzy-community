import { useCallback, useEffect, useRef, useState } from "react";
import rest from "../../../http/axios";
import { searchEntities } from "../../../http/searchService";
import useSocketEvent from "../../../socket/useSocketEvent";
import { extractErrorText, isPaywallError } from "../../../utils/errorText";

export const MAX_STAGES = 10;
export const MAX_STAGE_DAYS = 30;
export const DAY_OPTIONS = [1, 2, 3, 5, 7, 10, 14, 21, MAX_STAGE_DAYS];

/**
 * Согласование открытой задачи. Перечитывается по сокету `approval_changed`.
 * Ошибка загрузки (нет доступа, старый сервер) — просто «согласования нет».
 */
export function useTaskApproval(taskId) {
  const [state, setState] = useState({ taskId: null, approval: null });
  const requestRef = useRef(0);

  const reload = useCallback(function () {
    if (!taskId) return;
    const requestId = ++requestRef.current;
    rest
      .get(`/approvals/task/${taskId}`)
      .then(function (response) {
        if (requestId !== requestRef.current) return;
        setState({ taskId, approval: response.data?.approval || null });
      })
      .catch(function () {
        if (requestId !== requestRef.current) return;
        setState({ taskId, approval: null });
      });
  }, [taskId]);

  useEffect(function () {
    reload();
  }, [reload]);

  useSocketEvent("approval_changed", function (payload) {
    if (Number(payload?.taskId) === Number(taskId)) reload();
  });

  const setApproval = useCallback(function (approval) {
    requestRef.current += 1;
    setState({ taskId, approval: approval || null });
  }, [taskId]);

  return {
    approval: state.taskId === taskId ? state.approval : null,
    isApprovalLoaded: state.taskId === taskId,
    setApproval,
    reload,
  };
}

/**
 * Список согласований: pending — ждут меня, mine — запущенные мной, done — завершённые.
 * items === null, пока список не загружен.
 */
export function useApprovalList(scope) {
  const [state, setState] = useState({ scope: null, items: [], users: {}, failed: false });
  const requestRef = useRef(0);

  const reload = useCallback(function () {
    const requestId = ++requestRef.current;
    rest
      .get("/approvals", { params: { scope, include: "requests" } })
      .then(function (response) {
        if (requestId !== requestRef.current) return;
        setState({ scope, items: response.data?.items || [], users: response.data?.users || {}, failed: false });
      })
      .catch(function () {
        if (requestId !== requestRef.current) return;
        // Сбой обновления не должен прятать уже показанный список.
        setState(function (prev) {
          return prev.scope === scope && !prev.failed ? prev : { scope, items: [], users: {}, failed: true };
        });
      });
  }, [scope]);

  useEffect(function () {
    reload();
    window.addEventListener("focus", reload);
    return function () { window.removeEventListener("focus", reload); };
  }, [reload]);

  useSocketEvent("approval_changed", reload);

  const ready = state.scope === scope;
  return {
    items: ready ? state.items : null,
    users: ready ? state.users : {},
    failed: ready && state.failed,
    reload,
  };
}

// Коды ошибок сервера, которые пользователь может увидеть и исправить.
const ERROR_TEXTS = {
  already_active: "This task is already being approved.",
  access_denied: "You don't have permission for this.",
  unknown_user: "One of these people can't be added: they are not in the project or your company.",
  unknown_group: "The group is no longer available.",
  empty_stage: "Every stage needs at least one person.",
  too_many_members: "Too many people in one stage.",
  too_many_groups: "You have too many groups.",
  bad_name: "Enter a group name.",
  no_company: "You are not in a company.",
  not_your_turn: "A decision from you is no longer expected.",
  not_active: "The approval is already closed.",
  already_decided: "You have already decided.",
  already_in_stage: "These people are already in this stage.",
  too_deep: "This can't be passed on any further.",
  not_rejected: "Only a rejected approval can be sent again.",
};

/** Текст ошибки для пользователя; "" — окно пейволла уже показано общим перехватчиком. */
export function approvalErrorText(t, error) {
  if (isPaywallError(error)) return "";
  const code = extractErrorText(error, "");
  const fallback = t("approvals.errors.generic", "Something went wrong. Try again.");
  return ERROR_TEXTS[code] ? t(`approvals.errors.${code}`, ERROR_TEXTS[code]) : fallback;
}

export function formatDay(value, language) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(language, { day: "numeric", month: "long" });
}

/**
 * До поиска предлагаем только участников проекта: в компании могут быть сотни
 * людей, их находит usePeopleSearch по запросу.
 */
export function useApproverCandidates(projectId) {
  const [result, setResult] = useState({ people: null, hasCompany: false });

  useEffect(function () {
    let cancelled = false;
    const members = projectId
      ? rest.get(`/load_project_members/${projectId}`).then(function (response) {
          return (Array.isArray(response.data) ? response.data : []).map(function (user) {
            return { userId: user.id, name: user.userName || "", userPic: user.userPic };
          });
        }).catch(function () { return []; })
      : Promise.resolve([]);
    const company = rest.get("/companies/mine")
      .then(function (response) { return Boolean(response.data?.company); })
      .catch(function () { return false; });

    Promise.all([members, company]).then(function ([people, hasCompany]) {
      if (cancelled) return;
      people.sort(function (a, b) { return a.name.localeCompare(b.name); });
      setResult({ people, hasCompany });
    });
    return function () { cancelled = true; };
  }, [projectId]);

  return result;
}

/**
 * Один список людей: без запроса — предложенные, с запросом — совпавшие из них
 * и найденные по всей компании (тот же серверный поиск, что при создании группы).
 */
export function usePeopleSearch(suggested, query) {
  const needle = query.trim();
  const [found, setFound] = useState({ query: "", items: [] });

  useEffect(function () {
    if (needle.length < 2) return undefined;
    let cancelled = false;
    const timer = setTimeout(function () {
      searchEntities("people", needle)
        .then(function (result) {
          if (cancelled) return;
          setFound({
            query: needle,
            items: result.items.map(function (user) {
              return { userId: user.id, name: user.fullName || "", userPic: user.userPic };
            }),
          });
        })
        .catch(function () { if (!cancelled) setFound({ query: needle, items: [] }); });
    }, 250);
    return function () { cancelled = true; clearTimeout(timer); };
  }, [needle]);

  const local = (suggested || []).filter(function (user) { return matchesQuery(user, needle); });
  if (needle.length < 2) return { people: local, searching: false };
  const known = new Set(local.map(function (user) { return Number(user.userId); }));
  const remote = found.query === needle ? found.items : [];
  return {
    people: local.concat(remote.filter(function (user) { return !known.has(Number(user.userId)); })),
    searching: found.query !== needle,
  };
}

/** Сколько уровней вложенности под согласующим этапа разрешает сервер. */
export const MAX_DEPTH = 3;

/* Узел дерева этапа: { userId, name, userPic, children }. */

export function treeIds(nodes) {
  return nodes.flatMap(function (node) { return [node.userId].concat(treeIds(node.children)); });
}

/** Добавляет человека под parentId; без parentId — на уровень этапа. */
export function addNode(nodes, parentId, user) {
  const child = { userId: user.userId, name: user.name, userPic: user.userPic, children: [] };
  if (!parentId) return nodes.concat(child);
  return nodes.map(function (node) {
    return node.userId === parentId
      ? { ...node, children: node.children.concat(child) }
      : { ...node, children: addNode(node.children, parentId, user) };
  });
}

/** Убирает человека вместе с теми, кто стоит под ним. */
export function removeNode(nodes, userId) {
  return nodes
    .filter(function (node) { return node.userId !== userId; })
    .map(function (node) { return { ...node, children: removeNode(node.children, userId) }; });
}

export function routePayload(stages) {
  const strip = function (nodes) {
    return nodes.map(function (node) { return { userId: node.userId, children: strip(node.children) }; });
  };
  return stages.map(function (stage) { return { days: stage.days, members: strip(stage.members) }; });
}

export function matchesQuery(user, query) {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  const haystack = (user.name || "").toLocaleLowerCase();
  return needle.split(/\s+/).every(function (part) { return haystack.includes(part); });
}

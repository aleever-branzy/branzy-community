import { useSyncExternalStore } from "react";
import rest from "../http/axios";

// Приглашения в проект — состояние приложения, а не экрана: их показывают
// список проектов, drawer, LeftMenu и тост. Пока они жили в useState внутри
// ProjectListContent, все остальные поверхности про них знать не могли.

const EMPTY = [];

const state = {
  invitations: EMPTY,
  ready: false,
};

const listeners = new Set();
let loadPromise = null;

function emit() {
  listeners.forEach(function (listener) {
    listener();
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return function () {
    listeners.delete(listener);
  };
}

export { subscribe as subscribeInvitations };

function normalizeInvitation(raw) {
  const id = raw && raw.id != null ? Number(raw.id) : 0;
  if (!id) return null;

  return {
    id: id,
    projectId: raw.projectId != null ? Number(raw.projectId) : 0,
    projectName: String(raw.projectName || ""),
    projectPic: typeof raw.projectPic === "string" ? raw.projectPic : "",
    inviterName: String(raw.inviterName || ""),
  };
}

function setInvitations(next) {
  const list = Array.isArray(next) && next.length ? next : EMPTY;
  state.invitations = list;
  emit();
  return list;
}

export function getInvitations() {
  return state.invitations || EMPTY;
}

export function getInvitationsCount() {
  return (state.invitations || EMPTY).length;
}

export function refreshInvitations() {
  // Дедуп: список тянут сразу несколько поверхностей на маунте.
  if (loadPromise) return loadPromise;

  loadPromise = rest
    .get("/project_invitations/pending")
    .then(function (response) {
      const raw = Array.isArray(response.data) ? response.data : [];
      const list = raw.map(normalizeInvitation).filter(Boolean);
      state.ready = true;
      return setInvitations(list);
    })
    .catch(function () {
      // Офлайн или 401 — сохраняем последнее известное состояние.
      return getInvitations();
    })
    .finally(function () {
      loadPromise = null;
    });

  return loadPromise;
}

export function upsertInvitation(raw) {
  const item = normalizeInvitation(raw);
  if (!item) return getInvitations();

  const prev = getInvitations();
  const index = prev.findIndex(function (inv) {
    return inv.id === item.id;
  });

  if (index === -1) {
    return setInvitations([item].concat(prev));
  }

  const next = prev.slice();
  next[index] = item;
  return setInvitations(next);
}

export function removeInvitation(invitationId) {
  const id = Number(invitationId);
  const prev = getInvitations();
  const next = prev.filter(function (inv) {
    return inv.id !== id;
  });

  if (next.length === prev.length) return prev;
  return setInvitations(next);
}

export function clearInvitations() {
  state.ready = false;
  setInvitations(EMPTY);
}

// Убираем приглашение оптимистично: обе кнопки терминальны, а откат при
// ошибке дешевле, чем ждать ответ с открытым тостом.
function resolveInvitation(invitationId, path) {
  const id = Number(invitationId);
  const snapshot = getInvitations();
  const target = snapshot.find(function (inv) {
    return inv.id === id;
  });

  removeInvitation(id);

  return rest.post("/project_invitations/" + id + path).catch(function (error) {
    if (target) upsertInvitation(target);
    throw error;
  });
}

export function acceptInvitation(invitationId) {
  const target = getInvitations().find(function (inv) {
    return inv.id === Number(invitationId);
  });

  return resolveInvitation(invitationId, "/accept").then(function (response) {
    const data = response && response.data ? response.data : {};
    const projectId = Number(data.projectId) || (target ? target.projectId : 0);
    return projectId;
  });
}

export function declineInvitation(invitationId) {
  return resolveInvitation(invitationId, "/decline");
}

export function usePendingInvitations() {
  return useSyncExternalStore(subscribe, function () {
    return state.invitations || EMPTY;
  });
}

export function useInvitationsCount() {
  return useSyncExternalStore(subscribe, function () {
    return (state.invitations || EMPTY).length;
  });
}

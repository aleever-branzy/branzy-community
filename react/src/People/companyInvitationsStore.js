import { useSyncExternalStore } from "react";
import rest from "../http/axios";

// Приглашения в компанию — состояние приложения: их видят и раздел People,
// и бейдж в левом меню. Принятие ставит пользователю company_id.

const EMPTY = [];

let invitations = EMPTY;
let loadPromise = null;
const listeners = new Set();

function emit() {
  listeners.forEach(function (listener) { listener(); });
}

function subscribe(listener) {
  listeners.add(listener);
  return function () { listeners.delete(listener); };
}

function normalize(raw) {
  var id = raw && raw.id != null ? Number(raw.id) : 0;
  if (!id) return null;
  return {
    id: id,
    companyId: raw.companyId != null ? Number(raw.companyId) : 0,
    companyName: String(raw.companyName || ""),
    inviterName: String(raw.inviterName || ""),
  };
}

function set(next) {
  invitations = Array.isArray(next) && next.length ? next : EMPTY;
  emit();
  return invitations;
}

export function getCompanyInvitations() {
  return invitations;
}

export function refreshCompanyInvitations() {
  if (loadPromise) return loadPromise;
  loadPromise = rest
    .get("/company_invitations/pending")
    .then(function (response) {
      var raw = Array.isArray(response.data) ? response.data : [];
      return set(raw.map(normalize).filter(Boolean));
    })
    .catch(function () { return invitations; })
    .finally(function () { loadPromise = null; });
  return loadPromise;
}

export function upsertCompanyInvitation(raw) {
  var item = normalize(raw);
  if (!item) return invitations;
  var index = invitations.findIndex(function (inv) { return inv.id === item.id; });
  if (index === -1) return set([item].concat(invitations));
  var next = invitations.slice();
  next[index] = item;
  return set(next);
}

export function removeCompanyInvitation(invitationId) {
  var id = Number(invitationId);
  var next = invitations.filter(function (inv) { return inv.id !== id; });
  return next.length === invitations.length ? invitations : set(next);
}

export function clearCompanyInvitations() {
  set(EMPTY);
}

// Принять или отклонить. Карточка убирается сразу, при ошибке возвращается.
function resolve(invitationId, path) {
  var id = Number(invitationId);
  var target = invitations.find(function (inv) { return inv.id === id; });
  removeCompanyInvitation(id);
  return rest.post("/company_invitations/" + id + path).catch(function (error) {
    if (target) upsertCompanyInvitation(target);
    throw error;
  });
}

export function acceptCompanyInvitation(invitationId) {
  return resolve(invitationId, "/accept");
}

export function declineCompanyInvitation(invitationId) {
  return resolve(invitationId, "/decline");
}

export function useCompanyInvitations() {
  return useSyncExternalStore(subscribe, function () { return invitations; });
}

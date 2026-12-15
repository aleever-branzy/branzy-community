import { useSyncExternalStore } from "react";
import rest from "../http/axios";

// Команды компании, видимые текущему человеку. Список приходит с сервера уже
// отфильтрованным (закрытые чужие не попадают). Сокет-событие "team" вызывает
// refreshTeams и поднимает version: открытые диалоги по нему перечитывают состав.

const EMPTY = [];

let state = { teams: EMPTY, version: 0, loaded: false };
let loadPromise = null;
let generation = 0;
const listeners = new Set();

function emit() {
  listeners.forEach(function (listener) { listener(); });
}

function subscribe(listener) {
  listeners.add(listener);
  return function () { listeners.delete(listener); };
}

function set(patch) {
  state = Object.assign({}, state, patch);
  emit();
}

export function refreshTeams() {
  if (loadPromise) return loadPromise;
  var currentGeneration = generation;
  var pending = rest
    .get("/teams")
    .then(function (response) {
      if (currentGeneration !== generation) return;
      var teams = Array.isArray(response.data && response.data.teams) ? response.data.teams : EMPTY;
      set({ teams: teams.length ? teams : EMPTY, version: state.version + 1, loaded: true });
    })
    .catch(function () { /* оставляем прежний список */ })
    .finally(function () { if (loadPromise === pending) loadPromise = null; });
  loadPromise = pending;
  return loadPromise;
}

export function clearTeams() {
  generation += 1;
  loadPromise = null;
  set({ teams: EMPTY, version: state.version + 1, loaded: false });
}

export function useTeams() {
  return useSyncExternalStore(subscribe, function () { return state; });
}

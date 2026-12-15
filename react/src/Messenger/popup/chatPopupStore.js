import { useSyncExternalStore } from "react";

// С кем открыт всплывающий чат (null — окна нет).
let target = null;
const listeners = new Set();

function set(next) {
  target = next;
  listeners.forEach(function (listener) { listener(); });
}

function subscribe(listener) {
  listeners.add(listener);
  return function () { listeners.delete(listener); };
}

/** Открыть личный чат с человеком поверх текущей страницы. */
export function openChatPopup(userId) {
  if (Number(userId) > 0 && Number(target?.userId) !== Number(userId)) set({ userId: Number(userId) });
}

export function closeChatPopup() {
  if (target) set(null);
}

export function useChatPopupTarget() {
  return useSyncExternalStore(subscribe, function () { return target; });
}

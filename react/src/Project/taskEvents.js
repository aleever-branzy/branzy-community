// Локальная шина доменных событий задачи. Сокет и UI публикуют сюда один и
// тот же payload, а доски решают, как применить его к своему представлению.
// Модуль намеренно не зависит от React, чтобы глобальная карточка задачи и
// находящаяся под ней доска могли общаться без проброса callback-ов.
const listeners = new Set();

export function publishProjectTaskEvent(type, payload, meta) {
  if (!type || !payload) return;

  var eventMeta = Object.assign({ origin: "local" }, meta || {});
  listeners.forEach(function (listener) {
    listener(type, payload, eventMeta);
  });
}

export function subscribeProjectTaskEvents(listener) {
  if (typeof listener !== "function") return function () {};

  listeners.add(listener);
  return function () {
    listeners.delete(listener);
  };
}

// Единый источник истины по онлайн-статусам других пользователей.
//
// Чистый JS-модуль (без React), состояние раздаётся через useSyncExternalStore.
// Сетевой транспорт (socket) инжектится мостом PresenceBridge — стор сам сокет
// не держит, поэтому переиспользуется в любом месте через usePresence(userIds).
//
// Модель: refcount по uid. Несколько компонентов, показывающих одного юзера,
// дают одну подписку; отписка — когда ушёл последний потребитель.

const OFFLINE = Object.freeze({ online: false, lastSeen: null });

const state = new Map(); // uid(number) -> { online, lastSeen }
const refcounts = new Map(); // uid(number) -> count
const listeners = new Set();

let transport = null; // { subscribe(ids)->Promise<online|null>, unsubscribe(ids) }
let version = 0;

function emitChange() {
  version += 1;
  listeners.forEach(function (l) {
    try {
      l();
    } catch (e) {}
  });
}

export function subscribe(cb) {
  listeners.add(cb);
  return function () {
    listeners.delete(cb);
  };
}

export function getVersion() {
  return version;
}

export function getEntry(uid) {
  return state.get(Number(uid)) || OFFLINE;
}

function applySnapshot(online) {
  if (!online) return;
  let changed = false;
  Object.keys(online).forEach(function (k) {
    const uid = Number(k);
    if (!uid) return;
    const isOn = !!online[k];
    const prev = state.get(uid);
    if (!prev || prev.online !== isOn) {
      state.set(uid, { online: isOn, lastSeen: prev ? prev.lastSeen : null });
      changed = true;
    }
  });
  if (changed) emitChange();
}

export function applyUpdate(uid, online) {
  uid = Number(uid);
  if (!uid) return;
  if (!refcounts.has(uid)) return; // никто не подписан — игнор
  const isOn = !!online;
  const prev = state.get(uid);
  if (prev && prev.online === isOn) return;
  state.set(uid, { online: isOn, lastSeen: prev ? prev.lastSeen : null });
  emitChange();
}

export function setTransport(t) {
  transport = t || null;
  // при появлении/смене транспорта пере-подписываем всё, что уже нужно
  resubscribeAll();
}

export function resubscribeAll() {
  if (!transport) return;
  const ids = Array.from(refcounts.keys());
  if (!ids.length) return;
  Promise.resolve(transport.subscribe(ids)).then(applySnapshot).catch(function () {});
}

export function acquire(uids) {
  const added = [];
  (uids || []).forEach(function (u) {
    u = Number(u);
    if (!u) return;
    const c = refcounts.get(u) || 0;
    refcounts.set(u, c + 1);
    if (c === 0) added.push(u);
  });
  if (added.length && transport) {
    Promise.resolve(transport.subscribe(added)).then(applySnapshot).catch(function () {});
  }
}

export function release(uids) {
  const removed = [];
  (uids || []).forEach(function (u) {
    u = Number(u);
    if (!u) return;
    const c = refcounts.get(u) || 0;
    if (c <= 1) {
      refcounts.delete(u);
      removed.push(u);
    } else {
      refcounts.set(u, c - 1);
    }
  });
  if (removed.length) {
    removed.forEach(function (u) {
      state.delete(u);
    });
    if (transport) transport.unsubscribe(removed);
    emitChange();
  }
}

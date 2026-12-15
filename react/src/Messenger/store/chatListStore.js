import { useSyncExternalStore } from "react";
import {
  clearChatCache,
  CHAT_PAGE_SIZE,
  loadChats,
  readChatCache,
  sumUnreadChats,
  writeChatCache,
} from "../chatService";

const EMPTY = [];

export function chatKeyOf(item) {
  const chatId = item && item.chatId != null ? Number(item.chatId) : 0;
  if (chatId) return "chat:" + String(chatId);
  const tid = item && item.taskId != null ? Number(item.taskId) : 0;
  const pid = item && item.projectId != null ? Number(item.projectId) : 0;
  return "task:" + String(pid) + ":" + String(tid);
}

const EMPTY_FOLDER_UNREAD = Object.freeze({});

let cachedChats = readChatCache();

const state = {
  chats: Array.isArray(cachedChats) ? cachedChats : EMPTY,
  unreadTotal: sumUnreadChats(cachedChats),
  workUnread: 0,
  folderUnread: EMPTY_FOLDER_UNREAD,
  listMeta: {
    currentPage: cachedChats.length > 0 ? 2 : 1,
    hasMore: cachedChats.length >= CHAT_PAGE_SIZE,
    ready: cachedChats.length > 0,
    loading: false,
  },
};

const listeners = new Set();
let pendingCacheWrite = null;
let cacheWriteTimer = null;
let listLoadPromise = null;
let listRequestGeneration = 0;

function emit() {
  listeners.forEach(function (listener) {
    listener();
  });
}

function scheduleChatCacheWrite(chats) {
  pendingCacheWrite = Array.isArray(chats) ? chats : EMPTY;
  if (cacheWriteTimer !== null) return;

  // localStorage is synchronous. Defer the write so a chat-list update never
  // blocks the render that produced it.
  cacheWriteTimer = setTimeout(function () {
    cacheWriteTimer = null;
    const snapshot = pendingCacheWrite;
    pendingCacheWrite = null;
    cachedChats = Array.isArray(snapshot)
      ? snapshot.slice(0, CHAT_PAGE_SIZE)
      : EMPTY;
    writeChatCache(snapshot);
  }, 0);
}

function subscribe(listener) {
  listeners.add(listener);
  return function () {
    listeners.delete(listener);
  };
}

export { subscribe as subscribeChatList };

export function getChats() {
  return state.chats || EMPTY;
}

export function getUnreadTotal() {
  return typeof state.unreadTotal === "number" ? state.unreadTotal : 0;
}

function getChatListMeta() {
  return state.listMeta;
}

function setChatListMeta(updater) {
  const prev = state.listMeta;
  const next = typeof updater === "function" ? updater(prev) : updater;
  if (!next || next === prev) return prev;
  state.listMeta = next;
  emit();
  return next;
}

export function setChats(updater, opts) {
  const persist = !opts || opts.persist !== false;
  const recomputeUnread = !opts || opts.recomputeUnread !== false;

  const prev = state.chats || EMPTY;
  const next =
    typeof updater === "function"
      ? updater(prev)
      : Array.isArray(updater)
        ? updater
        : prev;

  if (next === prev) return prev;

  state.chats = next;
  if (recomputeUnread) {
    state.unreadTotal = sumUnreadChats(next);
  }
  if (persist) {
    scheduleChatCacheWrite(next);
  }
  emit();
  return next;
}

export function hydrateChatListFromCache() {
  if (state.chats.length > 0 || cachedChats.length === 0) {
    return state.chats || EMPTY;
  }

  state.chats = cachedChats;
  state.unreadTotal = sumUnreadChats(cachedChats);
  state.listMeta = {
    currentPage: 2,
    hasMore: cachedChats.length >= CHAT_PAGE_SIZE,
    ready: true,
    loading: false,
  };
  emit();
  return cachedChats;
}

export function refreshChatList() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setChatListMeta(function (prev) {
      return {
        ...prev,
        currentPage: Math.max(2, prev.currentPage),
        hasMore: false,
        ready: true,
        loading: false,
      };
    });
    return Promise.resolve(getChats());
  }

  if (listLoadPromise) return listLoadPromise;

  const generation = listRequestGeneration;
  setChatListMeta(function (prev) {
    return { ...prev, loading: true };
  });

  const request = loadChats({
    page: 1,
    limit: CHAT_PAGE_SIZE,
    scope: "personal",
  })
    .then(function (result) {
      if (generation !== listRequestGeneration) return [];

      const chats = Array.isArray(result && result.chats) ? result.chats : [];
      const unreadTotal = Number(result && result.unreadTotal);
      setChats(chats, { recomputeUnread: false });
      setUnreadTotal(Number.isFinite(unreadTotal) ? unreadTotal : 0);
      setWorkUnread(result.workUnread);
      if (result && result.folderUnread) {
        state.folderUnread = result.folderUnread;
        emit();
      }
      setChatListMeta({
        currentPage: 2,
        hasMore: Boolean(result && result.hasMore),
        ready: true,
        loading: false,
      });
      return chats;
    })
    .catch(function () {
      if (generation !== listRequestGeneration) return [];
      setChatListMeta(function (prev) {
        return { ...prev, ready: true, loading: false, hasMore: false };
      });
      return [];
    })
    .finally(function () {
      if (listLoadPromise === request) listLoadPromise = null;
    });

  listLoadPromise = request;
  return request;
}

export function loadNextChatListPage() {
  const meta = getChatListMeta();
  if (
    meta.loading ||
    meta.ready === false ||
    meta.hasMore === false ||
    meta.currentPage < 2 ||
    (typeof navigator !== "undefined" && navigator.onLine === false)
  ) {
    return Promise.resolve(getChats());
  }

  const page = meta.currentPage;
  const generation = listRequestGeneration;
  setChatListMeta(function (prev) {
    return { ...prev, loading: true };
  });

  return loadChats({ page: page, limit: CHAT_PAGE_SIZE, scope: "personal" })
    .then(function (result) {
      if (generation !== listRequestGeneration) return getChats();

      const incoming = Array.isArray(result && result.chats)
        ? result.chats
        : [];
      const nextChats = setChats(function (prevChats) {
        const current = Array.isArray(prevChats) ? prevChats : [];
        const knownChatIds = new Set(
          current.map(function (item) {
            return Number(item && item.chatId) || 0;
          }),
        );
        return current.concat(
          incoming.filter(function (item) {
            const chatId = Number(item && item.chatId) || 0;
            if (chatId && knownChatIds.has(chatId)) return false;
            if (chatId) knownChatIds.add(chatId);
            return true;
          }),
        );
      }, { recomputeUnread: false });

      const unreadTotal = Number(result && result.unreadTotal);
      if (Number.isFinite(unreadTotal)) setUnreadTotal(unreadTotal);
      setWorkUnread(result.workUnread);
      setChatListMeta({
        currentPage: page + 1,
        hasMore: Boolean(result && result.hasMore),
        ready: true,
        loading: false,
      });
      return nextChats;
    })
    .catch(function () {
      if (generation === listRequestGeneration) {
        setChatListMeta(function (prev) {
          return { ...prev, loading: false };
        });
      }
      return getChats();
    });
}

export function clearChatListStore() {
  if (cacheWriteTimer !== null) {
    clearTimeout(cacheWriteTimer);
    cacheWriteTimer = null;
  }
  pendingCacheWrite = null;
  listRequestGeneration += 1;
  listLoadPromise = null;
  cachedChats = EMPTY;
  clearChatCache();
  state.chats = EMPTY;
  state.unreadTotal = 0;
  state.workUnread = 0;
  state.folderUnread = EMPTY_FOLDER_UNREAD;
  state.listMeta = {
    currentPage: 1,
    hasMore: false,
    ready: false,
    loading: false,
  };
  emit();
}

export function setUnreadTotal(updater) {
  const prev = getUnreadTotal();
  const nextValue = typeof updater === "function" ? updater(prev) : updater;
  const next = Number(nextValue);
  if (Number.isNaN(next) || next === prev) return prev;
  state.unreadTotal = next;
  emit();
  return next;
}

export function useChats() {
  return useSyncExternalStore(subscribe, function () {
    return state.chats || EMPTY;
  });
}

export function useUnreadTotal() {
  return useSyncExternalStore(subscribe, function () {
    return getUnreadTotal();
  });
}

export function setWorkUnread(value) {
  const next = Math.max(0, Number(value) || 0);
  if (next === state.workUnread) return;
  state.workUnread = next;
  emit();
}

export function useWorkUnread() {
  return useSyncExternalStore(subscribe, function () { return state.workUnread; });
}

export function useFolderUnread() {
  return useSyncExternalStore(subscribe, function () {
    return state.folderUnread || EMPTY_FOLDER_UNREAD;
  });
}

export function useChatListMeta() {
  return useSyncExternalStore(subscribe, function () {
    return state.listMeta;
  });
}

export function useChatUnread(chatId) {
  return useSyncExternalStore(subscribe, function () {
    if (!chatId) return 0;
    const key = "chat:" + String(chatId);
    const item = (state.chats || EMPTY).find(function (c) {
      return chatKeyOf(c) === key;
    });
    return item && item.messageNtfc ? Number(item.messageNtfc) : 0;
  });
}

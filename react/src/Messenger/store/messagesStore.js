import { useSyncExternalStore } from "react";
import { mergeTranslations } from "../translation";

// =====================================================================
// Message persistence and merge helpers. Message arrays live only in ChatView;
// localStorage is the only cache used when opening a chat.
// Shared metadata keeps settings and the translation picker in sync.
// =====================================================================

// ---------------------------------------------------------------------
// CACHE (LocalStorage)
// ---------------------------------------------------------------------
function getChatCacheKey(chatId) {
  const safeId = chatId ? String(chatId) : "0";
  return "chat_cached_v3_" + safeId;
}

export function readChatCache(chatId) {
  try {
    if (!chatId) return null;

    const key = getChatCacheKey(chatId);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const meta = parsed.task ? parsed.task : null;
    const msgs =
      parsed.messages && Array.isArray(parsed.messages) ? parsed.messages : [];

    if (msgs.length === 0) {
      localStorage.removeItem(key);
      return null;
    }

    return { task: meta, messages: msgs };
  } catch (e) {
    return null;
  }
}

export function writeChatCache(chatId, taskMeta, messages) {
  try {
    if (!chatId || !Array.isArray(messages)) return;

    const key = getChatCacheKey(chatId);
    if (messages.length === 0) {
      localStorage.removeItem(key);
      return;
    }
    const payload = {
      task: taskMeta ? taskMeta : null,
      messages,
      savedAt: Date.now(),
    };

    localStorage.setItem(key, JSON.stringify(payload));
  } catch (e) {
    // ignore
  }
}

// ---------------------------------------------------------------------
// UNSYNC (LocalStorage)
// ---------------------------------------------------------------------
function getUnsyncKey() {
  return "unsyncData_v2";
}

export function readUnsync() {
  try {
    const raw = localStorage.getItem(getUnsyncKey());
    if (!raw) return { messages: [] };

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { messages: [] };

    const msgs =
      parsed.messages && Array.isArray(parsed.messages) ? parsed.messages : [];

    return { messages: msgs };
  } catch (e) {
    return { messages: [] };
  }
}

export function writeUnsync(messages) {
  try {
    const payload = {
      messages: messages && Array.isArray(messages) ? messages : [],
    };
    localStorage.setItem(getUnsyncKey(), JSON.stringify(payload));
  } catch (e) {
    // ignore
  }
}

// ---------------------------------------------------------------------
// ID / MERGE HELPERS
// ---------------------------------------------------------------------
export function upsertMessage(list, incoming) {
  if (!incoming) return list;
  const next = Array.isArray(list) ? list.slice() : [];

  const incomingId = incoming.id ? Number(incoming.id) : 0;
  const incomingClientId = incoming.clientId ? String(incoming.clientId) : "";

  let idx = -1;

  // 1) Prefer match by id
  if (incomingId) {
    for (let i = 0; i < next.length; i++) {
      const itemId = next[i] && next[i].id ? Number(next[i].id) : 0;
      if (itemId && itemId === incomingId) {
        idx = i;
        break;
      }
    }
  }

  // 2) Fallback match by clientId
  if (idx < 0 && incomingClientId) {
    for (let i = 0; i < next.length; i++) {
      const cid = next[i] && next[i].clientId ? String(next[i].clientId) : "";
      if (cid && cid === incomingClientId) {
        idx = i;
        break;
      }
    }
  }

  if (idx >= 0) {
    const merged = { ...next[idx], ...incoming };
    // Повторная эмиссия не должна откатить готовый перевод обратно в pending.
    if (incoming.translations !== undefined) {
      merged.translations = mergeTranslations(next[idx].translations, incoming.translations);
    }
    if (JSON.stringify(merged) === JSON.stringify(next[idx])) return list;
    next[idx] = merged;
  } else {
    next.push(incoming);
  }
  if (incomingId) next.sort((a, b) => {
    const ai = Number(a && a.id || 0), bi = Number(b && b.id || 0);
    return ai && bi ? ai - bi : ai ? -1 : bi ? 1 : 0;
  });
  return next;
}


// Reconcile only rows that existed when the request started. A socket event,
// edit or deletion during the request must take precedence over its snapshot.
export function reconcileMessagePage(current, page, baseline, before, hasMore) {
  const rows = Array.isArray(current) ? current : [];
  const incoming = Array.isArray(page) ? page : [];
  const original = new Map((baseline || []).filter(m => m && Number(m.id) > 0).map(m => [Number(m.id), m]));
  const fresh = new Map(incoming.filter(m => m && Number(m.id) > 0).map(m => [Number(m.id), m]));
  const ids = [...fresh.keys()];
  const lower = !hasMore || ids.length === 0 ? 1 : Math.min(...ids);
  const upper = before > 0 ? before - 1 : Infinity;
  let next = rows.filter(m => {
    const id = Number(m && m.id || 0);
    if (!id || id < lower || id > upper || fresh.has(id)) return true;
    return !original.has(id) || original.get(id) !== m;
  });
  const currentById = new Map(rows.filter(m => m && m.id).map(m => [Number(m.id), m]));
  for (const m of incoming) {
    const id = Number(m && m.id || 0);
    const now = currentById.get(id);
    if (id && ((original.has(id) && now !== original.get(id)) || (!original.has(id) && now))) continue;
    next = upsertMessage(next, m);
  }
  return next.sort((a, b) => {
    const ai = Number(a && a.id || 0), bi = Number(b && b.id || 0);
    return ai && bi ? ai - bi : ai ? -1 : bi ? 1 : 0;
  });
}

export function patchMessageById(list, id, patch) {
  const mid = id ? Number(id) : 0;
  if (!mid) return list;

  const next = Array.isArray(list) ? list.slice() : [];

  for (let i = 0; i < next.length; i++) {
    const itemId = next[i] && next[i].id ? Number(next[i].id) : 0;
    if (itemId === mid) {
      next[i] = { ...next[i], ...patch };
      break;
    }
  }

  return next;
}

export function markDeletedById(list, id) {
  const mid = id ? Number(id) : 0;
  if (!mid) return list;

  const next = Array.isArray(list) ? list.slice() : [];

  for (let i = 0; i < next.length; i++) {
    const itemId = next[i] && next[i].id ? Number(next[i].id) : 0;
    if (itemId === mid) {
      next[i] = { ...next[i], deleted: true };
      break;
    }
  }

  return next;
}

export function replaceEmojiesById(list, id, emojies) {
  const mid = id ? Number(id) : 0;
  if (!mid) return list;

  const next = Array.isArray(list) ? list.slice() : [];
  for (let i = 0; i < next.length; i++) {
    const itemId = next[i] && next[i].id ? Number(next[i].id) : 0;
    if (itemId === mid) {
      next[i] = { ...next[i], emojies };
      break;
    }
  }
  return next;
}

export function makeClientId() {
  return "tmp_" + Date.now() + "_" + String(Math.random()).slice(2);
}

export function buildLocalMessageCreatedAt(dateLike) {
  const dt =
    dateLike instanceof Date ? dateLike : new Date(dateLike || Date.now());
  return dt.toISOString();
}

// ---------------------------------------------------------------------
// STORE CORE
// ---------------------------------------------------------------------
const state = {
  // { [chatId:string]: taskMeta|null }
  taskMetaByChat: {},
};

const listeners = new Set();

function emit() {
  listeners.forEach(function (l) {
    l();
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return function () {
    listeners.delete(listener);
  };
}

function keyOf(chatId) {
  return String(chatId || 0);
}

// ---------------------------------------------------------------------
// NON-REACT READS (for refs / imperative code)
// ---------------------------------------------------------------------
export function getChatTaskMeta(chatId) {
  const v = state.taskMetaByChat[keyOf(chatId)];
  return v === undefined ? null : v;
}

// ---------------------------------------------------------------------
// ACTIONS
// Metadata updates preserve the messages already cached in localStorage.
// ---------------------------------------------------------------------
export function setChatTaskMeta(chatId, metaOrUpdater, opts) {
  if (!chatId) return null;
  const key = keyOf(chatId);
  const persist = !opts || opts.persist !== false;

  const prev =
    state.taskMetaByChat[key] === undefined ? null : state.taskMetaByChat[key];
  const next =
    typeof metaOrUpdater === "function" ? metaOrUpdater(prev) : metaOrUpdater;

  if (next === prev) return prev;

  state.taskMetaByChat[key] = next;

  if (persist) {
    const cached = readChatCache(chatId);
    if (cached) writeChatCache(chatId, next, cached.messages);
  }

  emit();
  return next;
}

// Clear shared metadata on logout (localStorage is cleared by the caller).
export function clearMessagesStore() {
  state.taskMetaByChat = {};
  emit();
}

export function resetChat(chatId) {
  if (!chatId) return;
  const key = keyOf(chatId);
  let changed = false;
  if (state.taskMetaByChat[key] !== undefined) {
    delete state.taskMetaByChat[key];
    changed = true;
  }
  if (changed) emit();
}

// ---------------------------------------------------------------------
// REACT HOOKS (selectors)
// ---------------------------------------------------------------------
export function useChatTaskMeta(chatId) {
  const key = keyOf(chatId);
  return useSyncExternalStore(subscribe, function () {
    const v = state.taskMetaByChat[key];
    return v === undefined ? null : v;
  });
}

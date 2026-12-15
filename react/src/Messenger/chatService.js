import rest from "../http/axios";

const CACHE_KEY = "messenger_cached_chats";
export const CHAT_PAGE_SIZE = 50;

export function readChatCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

export function writeChatCache(chats) {
  try {
    const snapshot = Array.isArray(chats)
      ? chats.slice(0, CHAT_PAGE_SIZE)
      : [];
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch (e) {
    // ignore cache write errors
  }
}

export function clearChatCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch (e) {
    // ignore cache removal errors
  }
}

export function isPersonalChat(item) {
  const chatType = String(item && item.chatType ? item.chatType : "task")
    .trim()
    .toLowerCase();
  return chatType === "direct";
}

export function sumUnreadChats(chats) {
  return (Array.isArray(chats) ? chats : []).reduce(function (acc, item) {
    const count = item && item.messageNtfc != null ? Number(item.messageNtfc) : 0;
    return acc + (Number.isFinite(count) && count > 0 ? count : 0);
  }, 0);
}

export async function loadChats(params) {
  const options = params && typeof params === "object" ? params : {};
  const page = Number(options.page || 1);
  const limit = Number(options.limit || CHAT_PAGE_SIZE);
  const scope = typeof options.scope === "string" ? options.scope : "";
  const response = await rest.get(`/load_chats/${page}`, {
    params: {
      limit: limit,
      ...(scope ? { scope: scope } : {}),
    },
  });

  const data = response && response.data ? response.data : {};
  const chats = Array.isArray(data.chats) ? data.chats : [];
  const unreadTotal = Number(
    data.unreadPersonal != null
      ? data.unreadPersonal
      : data.unreadTotal != null
      ? data.unreadTotal
      : data.total != null
        ? data.total
        : 0,
  );

  return {
    chats: chats,
    hasMore:
      typeof data.hasMore === "boolean" ? data.hasMore : chats.length === limit,
    unreadTotal: Number.isFinite(unreadTotal) ? unreadTotal : 0,
    workUnread: Number(data.unreadProject) || 0,
    folderUnread:
      data.folderUnread && typeof data.folderUnread === "object"
        ? data.folderUnread
        : null,
  };
}

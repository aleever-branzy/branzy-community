const MESSENGER_CHAT_LIST_DEFAULT_WIDTH = 420;
const MESSENGER_CHAT_LIST_MIN_WIDTH = 280;
const MESSENGER_CHAT_LIST_MAX_WIDTH = 640;

const MESSENGER_CHAT_LIST_WIDTH_KEY = "messenger_chat_list_width_v1";

export function clampMessengerChatListWidth(width) {
  const numeric = Number(width);
  if (!Number.isFinite(numeric)) return MESSENGER_CHAT_LIST_DEFAULT_WIDTH;
  return Math.min(
    MESSENGER_CHAT_LIST_MAX_WIDTH,
    Math.max(MESSENGER_CHAT_LIST_MIN_WIDTH, Math.round(numeric)),
  );
}

export function readMessengerChatListWidth() {
  try {
    const raw = localStorage.getItem(MESSENGER_CHAT_LIST_WIDTH_KEY);
    if (!raw) return MESSENGER_CHAT_LIST_DEFAULT_WIDTH;
    return clampMessengerChatListWidth(raw);
  } catch (e) {
    return MESSENGER_CHAT_LIST_DEFAULT_WIDTH;
  }
}

export function writeMessengerChatListWidth(width) {
  try {
    const safeWidth = clampMessengerChatListWidth(width);
    localStorage.setItem(MESSENGER_CHAT_LIST_WIDTH_KEY, String(safeWidth));
  } catch (e) {
    // ignore
  }
}

export {
  MESSENGER_CHAT_LIST_DEFAULT_WIDTH,
  MESSENGER_CHAT_LIST_MIN_WIDTH,
  MESSENGER_CHAT_LIST_MAX_WIDTH,
};

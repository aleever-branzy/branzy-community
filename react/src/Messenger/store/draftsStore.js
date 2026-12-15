const STORAGE_PREFIX = "messenger_drafts_v1_";

function storageKeyForUser(userId) {
  const id = Number(userId || 0);
  return id > 0 ? STORAGE_PREFIX + String(id) : "";
}

function readAllDrafts(userId) {
  const key = storageKeyForUser(userId);
  if (!key || typeof localStorage === "undefined") return {};

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};

    return parsed.drafts && typeof parsed.drafts === "object"
      ? parsed.drafts
      : {};
  } catch (e) {
    return {};
  }
}

function writeAllDrafts(userId, drafts) {
  const key = storageKeyForUser(userId);
  if (!key || typeof localStorage === "undefined") return;

  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        drafts: drafts && typeof drafts === "object" ? drafts : {},
      }),
    );
  } catch (e) {
    // A full/blocked localStorage must not prevent typing or sending messages.
  }
}

function htmlHasContent(html) {
  const source = String(html || "");
  if (!source.trim()) return false;

  const text = source
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#160;/gi, " ")
    .trim();

  return text.length > 0 || /data-mention\s*=/.test(source);
}

export function getMessengerDraftKey(chat) {
  const source = chat && typeof chat === "object" ? chat : {};
  const chatId = Number(source.chatId || 0);
  if (chatId > 0) return "chat:" + String(chatId);

  const counterpartUserId = Number(source.counterpartUserId || 0);
  if (source.isDraft && counterpartUserId > 0) {
    return "direct:" + String(counterpartUserId);
  }

  const taskId = Number(source.taskId || 0);
  const projectId = Number(source.projectId || 0);
  if (taskId > 0) return "task:" + String(projectId) + ":" + String(taskId);

  return "";
}

export function readDraft(userId, draftKey) {
  if (!draftKey) return null;
  const draft = readAllDrafts(userId)[draftKey];
  return draft && typeof draft === "object" ? draft : null;
}

export function writeDraft(userId, draftKey, html) {
  if (!draftKey) return;

  const drafts = readAllDrafts(userId);
  if (!htmlHasContent(html)) {
    if (Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
      delete drafts[draftKey];
      writeAllDrafts(userId, drafts);
    }
    return;
  }

  drafts[draftKey] = {
    html: String(html || ""),
    updatedAt: Date.now(),
  };
  writeAllDrafts(userId, drafts);
}

export function clearDraft(userId, draftKey) {
  if (!draftKey) return;

  const drafts = readAllDrafts(userId);
  if (!Object.prototype.hasOwnProperty.call(drafts, draftKey)) return;

  delete drafts[draftKey];
  writeAllDrafts(userId, drafts);
}


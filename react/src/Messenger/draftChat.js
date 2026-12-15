import { formatUserDisplayName } from "./displayName";

// Личный чат, которого ещё нет: настоящий создаётся первым отправленным сообщением.
export function buildDraftChat(draft) {
  const source = draft && typeof draft === "object" ? draft : {};
  const counterpartUserId = Number(source.counterpartUserId || 0);
  const name = formatUserDisplayName(source, source.title || "");
  const userPic = source.userPic || "";

  return {
    isDraft: true,
    chatId: null,
    chatType: "direct",
    counterpartUserId: counterpartUserId,
    counterpart: {
      userId: counterpartUserId,
      userName: name,
      userPic: userPic,
      email: source.email || "",
    },
    title: name,
    taskName: name,
    name: name,
    projectId: null,
    projectPic: "",
    taskId: null,
    subscribers: [],
    author: "",
    userPic: userPic,
    message: "",
    messageId: null,
    lastMessageDatetime: null,
    active: "",
    messageNtfc: 0,
    showEmoji: false,
    needsAnswer: false,
  };
}

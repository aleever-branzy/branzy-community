export function getChatImage(item) {
  const source = item && typeof item === "object" ? item : {};
  const chatType = String(source.chatType || "").trim().toLowerCase();

  // chatPic is the server-resolved image. The remaining fallbacks keep old
  // cached items usable while clients migrate to the new response field.
  if (source.chatPic) return source.chatPic;
  if (chatType === "direct") return source.userPic || "";
  if (chatType === "client") {
    return (source.client && source.client.userPic) || source.userPic || "";
  }
  return source.projectPic || "";
}

export function getDirectUserName(user) {
  if (!user) return "";
  return String(user.name || user.userName || user.fullName || user.email || "").trim();
}

// Только имя, без фамилии (индикатор «печатает»). Фолбэк — полное имя.
export function formatUserFirstName(user, fallback = "") {
  const source = user && typeof user === "object" ? user : {};
  const firstName = String(source.firstName || source.first_name || "").trim();
  return firstName || formatUserDisplayName(user, fallback);
}

export function formatUserDisplayName(user, fallback = "") {
  const source = user && typeof user === "object" ? user : {};
  const firstName = String(source.firstName || source.first_name || "").trim();
  const secondName = String(source.secondName || source.second_name || "").trim();
  const combined = [firstName, secondName].filter(Boolean).join(" ").trim();
  if (combined) return combined;

  const legacy = [source.fullName, source.full_name, source.userName, source.name]
    .find((value) => typeof value === "string" && value.trim());
  return String(legacy || fallback || "").trim();
}

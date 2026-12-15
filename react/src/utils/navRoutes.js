// Маршруты, на которых показывается мобильное нижнее меню (плавающая пилюля).
// Единый источник правды для LeftMenu (рендер меню) и AppRouter (клиренс под меню).
export function hasMobileBottomNav(pathname) {
  var path = typeof pathname === "string" ? pathname : "";
  return (
    path === "/web_app/today" ||
    path === "/web_app/approvals" ||
    path === "/web_app/requests" ||
    path === "/web_app/tasks" ||
    path === "/web_app/projects" ||
    path === "/web_app/records" ||
    path.startsWith("/web_app/records/") ||
    path === "/web_app/messages" ||
    path.startsWith("/web_app/messages/") ||
    path === "/web_app/calls" ||
    path.startsWith("/web_app/profile") ||
    path === "/web_app/integrations_shop"
  );
}

// Есть ли у раздела вторая панель: work, chats.
export function leftMenuHasPanel(pathname) {
  var section = leftMenuSection(pathname);
  return section === "work" || section === "chats";
}

// Раздел левого меню по адресу: work, chats, requests, people.
// null — страница вне разделов (профиль, подписка).
export function leftMenuSection(pathname) {
  var path = typeof pathname === "string" ? pathname : "";
  if (
    path === "/web_app/today" ||
    path === "/web_app/approvals" ||
    path === "/web_app/projects" ||
    path === "/web_app/tasks" ||
    path === "/web_app/project-settings" ||
    // Инструкции MCP открываются из окна агента: колонка и персонаж остаются на месте.
    path === "/web_app/ai"
  ) return "work";
  if (path === "/web_app/messages" || path.startsWith("/web_app/messages/") || path === "/web_app/calls") return "chats";
  if (path === "/web_app/requests") return "requests";
  if (path === "/web_app/people") return "people";
  return null;
}

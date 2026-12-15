import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

/**
 * Глобальный поиск живёт в корне приложения (см. AppRouter.jsx), а не внутри
 * конкретного экрана — так его можно открыть с доски, и из мессенджера одной и той же оверлей-модалкой. Экран задаёт только вкладку,
 * с которой поиск открывается; переключаться между вкладками можно и внутри
 * самого поиска.
 */
const GlobalSearchContext = createContext(null);

// Наборы вкладок для разных экранов: на доске поиск по
// сообщениям не нужен (нет открытого чата, к которому вести), а в
// мессенджере вместо задач ищут сообщения — сам чат уже открыт.
export const PROJECT_SEARCH_TABS = ["tasks", "contacts"];
export const MESSENGER_SEARCH_TABS = ["contacts", "messages"];

export function GlobalSearchProvider({ children }) {
  const [search, setSearch] = useState(null);

  const openSearch = useCallback(function (options) {
    var opts = options || {};
    setSearch({ tab: opts.tab || "tasks", projectId: opts.projectId || null, tabs: opts.tabs || null });
  }, []);

  const closeSearch = useCallback(function () {
    setSearch(null);
  }, []);

  const value = useMemo(
    function () {
      return { search: search, openSearch: openSearch, closeSearch: closeSearch };
    },
    [search, openSearch, closeSearch],
  );

  return (
    <GlobalSearchContext.Provider value={value}>
      {children}
    </GlobalSearchContext.Provider>
  );
}

export function useGlobalSearch() {
  const ctx = useContext(GlobalSearchContext);
  if (!ctx) throw new Error("useGlobalSearch must be used within GlobalSearchProvider");
  return ctx;
}

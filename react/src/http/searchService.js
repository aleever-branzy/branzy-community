import rest from "./axios";

/** Задачи, которые пользователь открывал последними (по last_visit); project_id сужает до одной доски. */
export async function recentTasks(options = {}) {
  const response = await rest.get("/recent_entities", {
    params: { type: "tasks", ...(options.projectId ? { project_id: Number(options.projectId) } : {}) },
  });
  const items = response && response.data ? response.data.items : null;
  return Array.isArray(items) ? items : [];
}

export async function searchEntities(type, query, options = {}) {
  const normalized = String(query || "").trim();
  if (normalized.length < 2) return { items: [], hasMore: false };
  const response = await rest.get("/search_entities", {
    cancelToken: options.cancelToken,
    signal: options.signal,
    params: {
      type: type,
      q: normalized,
      page: Number(options.page || 1),
      limit: Number(options.limit || 20),
      // Без project_id бэк ищет по всем доскам пользователя.
      ...(options.projectId ? { project_id: Number(options.projectId) } : {}),
    },
  });
  const items = response && response.data ? response.data.items : null;
  return {
    items: Array.isArray(items) ? items : [],
    hasMore: Boolean(response && response.data && response.data.hasMore),
  };
}

/**
 * Полнотекстовый поиск по переписке через OpenSearch (гибрид лексики и
 * семантики на бэке). У ручки нет постраничной пагинации — она отдаёт один
 * ранжированный батч до `limit`, поэтому здесь нет loadMore.
 */
export async function searchMessages(query, options = {}) {
  const normalized = String(query || "").trim();
  if (normalized.length < 2) return { items: [] };
  const response = await rest.post(
    "/search_messages",
    {
      q: normalized,
      sort: options.sort || "relevance",
      limit: Number(options.limit || 20),
      ...(options.projectId ? { project_id: Number(options.projectId) } : {}),
    },
    { cancelToken: options.cancelToken, signal: options.signal },
  );
  const items = response && response.data ? response.data.messages : null;
  return { items: Array.isArray(items) ? items : [] };
}

/**
 * Поиск по переписке одного чата — та же ручка `/search_messages`, что и у
 * поиска по всем чатам, но в двух раздельных фазах, ровно как поиск задач:
 * сначала точное текстовое совпадение (mode=lexical), и только для запроса
 * из нескольких слов — отдельно поиск по смыслу (mode=semantic). `chat_ids`
 * сужает выдачу до одного чата.
 */
export async function searchChatMessages(chatId, query, mode, options = {}) {
  const normalized = String(query || "").trim();
  if (normalized.length < 2) return { items: [] };
  const response = await rest.post(
    "/search_messages",
    {
      q: normalized,
      sort: "relevance",
      mode: mode,
      chat_ids: [Number(chatId)],
      limit: Number(options.limit || 20),
    },
    { cancelToken: options.cancelToken, signal: options.signal },
  );
  const items = response && response.data ? response.data.messages : null;
  return { items: Array.isArray(items) ? items : [] };
}

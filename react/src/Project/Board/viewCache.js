// Кэш представлений проекта в localStorage. Он только ускоряет первую отрисовку:
// сохраняется ответ сервера без фильтров, свежий ответ всегда заменяет сохранённое.
const boardKey = id => "cacheProject_" + id;
const scheduleKey = id => "cacheSchedule_" + id;
const metaKey = id => "cacheProjectMeta_" + id;

function read(key) {
  try { return JSON.parse(window.localStorage.getItem(key) || "null"); } catch (e) { return null; }
}

function write(key, value) {
  try {
    // Выход очищает localStorage: запоздавший ответ не должен вернуть туда данные.
    if (!window.localStorage.getItem("authorized")) return;
    const text = JSON.stringify(value);
    try {
      window.localStorage.setItem(key, text);
    } catch (e) {
      // Не хватило места: освобождаем расписания других проектов и пробуем ещё раз.
      Object.keys(window.localStorage).filter(k => k.startsWith("cacheSchedule_")).forEach(k => window.localStorage.removeItem(k));
      window.localStorage.setItem(key, text);
    }
  } catch (e) {
    // Кэш не записался — убираем и старую копию, дальше работаем без него.
    try { window.localStorage.removeItem(key); } catch (ignored) {}
  }
}

export function readBoardCache(projectId) { return read(boardKey(projectId)); }
export function writeBoardCache(projectId, columns) { write(boardKey(projectId), { columns }); }

export function readScheduleCache(projectId) {
  const value = read(scheduleKey(projectId));
  return value && Array.isArray(value.tasks) ? value : null;
}
export function writeScheduleCache(projectId, response) { write(scheduleKey(projectId), response); }

// Метаданные нужны, чтобы при прямом входе открыть тот же вид с тем же фильтром, не дожидаясь сети.
export function readProjectMetaCache(projectId) {
  const value = read(metaKey(projectId));
  return value && Array.isArray(value.enabledViews) ? value : null;
}
export function writeProjectMetaCache(projectId, meta) {
  const { cacheFor, activeSessions, ...rest } = meta;
  write(metaKey(projectId), rest);
}

export function removeProjectCache(projectId) {
  try {
    [boardKey(projectId), boardKey(projectId) + "_my", scheduleKey(projectId), metaKey(projectId)]
      .forEach(key => window.localStorage.removeItem(key));
  } catch (e) {}
}

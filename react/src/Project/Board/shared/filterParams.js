// Единый фильтр проекта — строка filterStr (query-string). Её пишут панель фильтров и заголовки колонок
// таблицы/ганта, читают доска, календарь, таблица и гант. Своих копий фильтра в видах нет.
const CSV_KEYS = ["statuses", "user_ids", "task_roles", "labels", "priorities"];
const FLAG_KEYS = ["overdue", "due_soon"];
// Типы закрытых колонок («Готово», «Отменено»).
const CLOSED_COLUMN_TYPES = ["finish", "finished", "decline"];

export function isClosedColumnType(type) { return CLOSED_COLUMN_TYPES.indexOf(type) >= 0; }

export function readIdsParam(filterStr, key) {
  try {
    const raw = new URLSearchParams(String(filterStr || "").replace(/^[?&]+/, "")).get(key) || "";
    return raw.split(",").map(function (x) { return parseInt(x, 10); }).filter(Number.isFinite);
  } catch (e) { return []; }
}

// Меняет один csv-параметр; если фильтров не осталось совсем — возвращает "" (фильтр выключен).
export function writeIdsParam(filterStr, key, ids) {
  const params = new URLSearchParams(String(filterStr || "").replace(/^[?&]+/, ""));
  params.set(key, (ids || []).join(","));
  const empty = CSV_KEYS.every(function (k) { return !params.get(k); }) && FLAG_KEYS.every(function (k) { return params.get(k) !== "true"; });
  return empty ? "" : params.toString();
}

// Какие статусы отмечены «по умолчанию», пока выбор не задан: у таблицы/ганта без закрытых, у доски — все.
export function defaultStatusIds(options, hideClosed) {
  return (options || []).filter(function (o) { return !(hideClosed && o.closed); }).map(function (o) { return o.id; });
}

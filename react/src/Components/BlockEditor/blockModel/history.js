// История правок документа: стек снапшотов модели. Без DOM и без React —
// на native переезжает как есть, рядом с остальным blockModel/.
//
// Снапшот дешёвый: блоки иммутабельны, а операции возвращают новый массив с
// переиспользованием неизменённых блоков. Поэтому запись в историю — это одна
// ссылка на массив, а не глубокая копия документа.
//
// Запись = { blocks, selection } — состояние и каретка ДО правки.

export const HISTORY_LIMIT = 100;
export const HISTORY_COALESCE_MS = 500;

export function createHistory() {
  return {
    past: [],
    future: [],
    lastKind: null,     // "typing" | "structural" | null
    lastBlockId: null,
    lastAt: 0,
  };
}

function forgetCoalescing(history) {
  history.lastKind = null;
  history.lastBlockId = null;
  history.lastAt = 0;
}

/**
 * Нужно ли заводить новую запись под набор текста. Подряд идущие символы в
 * одном блоке склеиваются в один шаг отката — иначе каждая буква станет
 * отдельным Cmd+Z.
 */
export function shouldRecordTyping(history, blockId, now) {
  if (history.lastKind !== "typing") return true;
  if (String(history.lastBlockId) !== String(blockId)) return true;
  return now - history.lastAt > HISTORY_COALESCE_MS;
}

export function touchTyping(history, blockId, now) {
  history.lastKind = "typing";
  history.lastBlockId = blockId;
  history.lastAt = now;
  return history;
}

/**
 * @param {{blocks: any[], selection: any}} entry состояние ДО правки
 * @param {{kind?: string, blockId?: any, at?: number}} [meta]
 */
export function recordSnapshot(history, entry, meta) {
  const info = meta || {};
  history.past.push(entry);
  if (history.past.length > HISTORY_LIMIT) history.past.shift();
  // Новая правка обрывает ветку redo.
  history.future.length = 0;
  history.lastKind = info.kind || "structural";
  history.lastBlockId = info.blockId != null ? info.blockId : null;
  history.lastAt = info.at || 0;
  return history;
}

/**
 * Обнуление стеков. Нужно после необратимых правок (файл вложения уже удалён
 * на сервере) и после чужого изменения: старые снапшоты относятся к документу,
 * которого больше нет, и откат на них затёр бы чужой текст.
 */
export function resetHistory(history) {
  history.past.length = 0;
  history.future.length = 0;
  forgetCoalescing(history);
  return history;
}

/** @returns {{blocks: any[], selection: any}|null} состояние, которое надо применить */
export function applyUndo(history, current) {
  if (history.past.length === 0) return null;
  const entry = history.past.pop();
  history.future.push(current);
  // После отката следующая правка всегда начинает новую запись.
  forgetCoalescing(history);
  return entry;
}

/** @returns {{blocks: any[], selection: any}|null} */
export function applyRedo(history, current) {
  if (history.future.length === 0) return null;
  const entry = history.future.pop();
  history.past.push(current);
  forgetCoalescing(history);
  return entry;
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

import rest from "../http/axios";

// Типовые обновления карточек-виджетов в чате. Сервер (WidgetsUpdaterKafka)
// присылает сокет-событием update_message_files_meta, какую карточку (kind)
// в каком сообщении (messageId) и какими значениями (patch) обновить.

function sameJson(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (e) {
    return false;
  }
}

// Новое сообщение с обновлённой карточкой либо то же самое, если менять нечего.
// patch мержится в карточку того же вида; если её нет — берём полный снимок
// filesMeta. Карточки читаются из message.filesMeta.
export function applyCardUpdate(message, update) {
  if (!message || !update) return message;
  const current = Array.isArray(message.filesMeta) ? message.filesMeta : [];
  let next = null;

  if (update.patch && update.kind && current.some((f) => f && f.kind === update.kind)) {
    next = current.map((f) =>
      f && f.kind === update.kind ? { ...f, ...update.patch } : f
    );
  } else if (Array.isArray(update.filesMeta)) {
    next = update.filesMeta;
  }

  if (!next || sameJson(current, next)) return message;
  return { ...message, filesMeta: next };
}

// Актуальные карточки чата. Нужны, когда событие сокета не дошло (чат был
// закрыт, офлайн или показан из кеша), а дельта ?after= старые сообщения не
// досылает.
export function loadChatCards(chatId, minId, signal) {
  return rest
    .get(`/chat/${chatId}/cards`, { params: { min_id: minId }, signal })
    .then((rsp) => {
      const cards = rsp && rsp.data && Array.isArray(rsp.data.cards) ? rsp.data.cards : [];
      return cards.map((c) => ({ messageId: Number(c.messageId), filesMeta: c.filesMeta }));
    });
}

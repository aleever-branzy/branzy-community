import { useContext, useEffect, useRef } from "react";
import { SocketContext } from "../socket/SocketProvider";
import { setTransport, applyUpdate, resubscribeAll } from "./presenceStore";

// Единственный мост между сокетом и presence-стором. Монтируется один раз
// внутри SocketProvider. Стор сам сокет не держит — транспорт инжектится здесь.
export default function PresenceBridge() {
  const ctx = useContext(SocketContext);
  const connected = !!(ctx && ctx.connected);
  const prevConnectedRef = useRef(false);

  // Транспорт: subscribe возвращает снапшот из ack, unsubscribe — fire-and-forget.
  useEffect(
    function () {
      if (!ctx) return undefined;

      const transport = {
        subscribe: function (ids) {
          return new Promise(function (resolve) {
            const s = ctx.socketRef ? ctx.socketRef.current : null;
            if (!s || !s.connected || !ids || !ids.length) return resolve(null);
            try {
              s.emit("presence_subscribe", { userIds: ids }, function (ack) {
                resolve(ack && ack.online ? ack.online : null);
              });
            } catch (e) {
              resolve(null);
            }
          });
        },
        unsubscribe: function (ids) {
          const s = ctx.socketRef ? ctx.socketRef.current : null;
          if (!s || !s.connected || !ids || !ids.length) return;
          try {
            s.emit("presence_unsubscribe", { userIds: ids });
          } catch (e) {}
        },
      };

      setTransport(transport);
      return function () {
        setTransport(null);
      };
    },
    [ctx],
  );

  // Дельты присутствия от сервера.
  useEffect(
    function () {
      if (!ctx || typeof ctx.on !== "function") return undefined;
      const off = ctx.on("presence_update", function (payload) {
        if (!payload || payload.userId == null) return;
        applyUpdate(payload.userId, !!payload.online);
      });
      return off;
    },
    [ctx],
  );

  // При (пере)подключении комнаты presence:<uid> на сервере слетают —
  // пере-подписываем всё, что сейчас нужно.
  useEffect(
    function () {
      const was = prevConnectedRef.current;
      prevConnectedRef.current = connected;
      if (connected && !was) {
        resubscribeAll();
      }
    },
    [connected],
  );

  return null;
}

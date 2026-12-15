import { useContext, useEffect, useRef, useState } from "react";
import { SocketContext } from "./SocketProvider";

export default function useJoinChatRoom(chatId, taskId) {
  const ctx = useContext(SocketContext);
  const lastRef = useRef({ chatId: null, sid: null, recoveryEpoch: null });
  const [retryTick, setRetryTick] = useState(0);
  const retryTimerRef = useRef(null);

  useEffect(() => {
    if (!ctx) return;
    if (!ctx.connected) return;
    if (!chatId) return;

    const sid = ctx.socketId || "noid";
    const recoveryEpoch = ctx.recoveryEpoch || 0;
    const last = lastRef.current;
    const needJoin =
      last.chatId !== chatId ||
      last.sid !== sid ||
      last.recoveryEpoch !== recoveryEpoch;

    if (!needJoin) return;

    if (last.chatId && last.chatId !== chatId) {
      ctx.emitSafe(
        "leave_chat_room",
        { chatId: last.chatId },
        { requireConnection: false },
      );
    }
    const rollbackJoin = function () {
      const current = lastRef.current;
      if (
        current &&
        current.chatId === chatId &&
        current.sid === sid &&
        current.recoveryEpoch === recoveryEpoch
      ) {
        lastRef.current = { chatId: null, sid: null, recoveryEpoch: null };
      }
    };
    const retryJoin = function () {
      rollbackJoin();
      if (retryTimerRef.current) return;
      retryTimerRef.current = setTimeout(function () {
        retryTimerRef.current = null;
        setRetryTick(function (prev) {
          return prev + 1;
        });
      }, 1000);
    };

    ctx.emitSafe(
      "join_chat_room",
      { chatId: chatId, taskId: taskId || null },
      function (ack) {
        if (ack && ack.status === "ok") {
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
          lastRef.current = { chatId: chatId, sid: sid, recoveryEpoch: recoveryEpoch };
        } else {
          rollbackJoin();
          if (!ack || ack.message !== "No access to chat") retryJoin();
        }
      },
      {
        onTimeout: retryJoin,
        onEmitError: retryJoin,
      },
    );
  }, [ctx, chatId, taskId, retryTick, ctx && ctx.recoveryEpoch]);

  useEffect(function () {
    return function () {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!ctx) return;
    if (!chatId) return;

    return function () {
      ctx.emitSafe(
        "leave_chat_room",
        { chatId: chatId },
        { requireConnection: false },
      );
    };
  }, [ctx, chatId]);
}

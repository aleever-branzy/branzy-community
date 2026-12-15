import { useContext, useEffect, useRef } from "react";
import { SocketContext } from "./SocketProvider";

export default function useSocketEvent(eventName, handler) {
  const ctx = useContext(SocketContext);
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!ctx) return;
    const unsubscribe = ctx.on(eventName, function (payload) {
      handlerRef.current(payload);
    });
    return unsubscribe;
  }, [ctx, eventName]);
}


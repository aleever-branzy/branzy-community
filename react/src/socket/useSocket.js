import { useContext } from "react";
import { SocketContext } from "./SocketProvider";

// Single access point for the live socket + safe-emit helper.
//
// Phase 4 of the messaging unification: there used to be a second copy of the
// socket on BasicContext (AppRouter re-exposed socketRef.current + emitSafe).
// Everything now reads straight from SocketContext via this hook, so there is
// one socket source of truth.
//
// `socket` is read from socketRef.current at render time. The SocketContext
// value changes when connection state (connected/socketId) changes, which
// re-renders consumers and re-reads a fresh socket — same liveness the old
// BasicContext path had.
export default function useSocket() {
  const ctx = useContext(SocketContext);

  const socket = ctx && ctx.socketRef ? ctx.socketRef.current : null;

  const emitSafe =
    ctx && typeof ctx.emitSafe === "function"
      ? ctx.emitSafe
      : function () {
          return false;
        };

  const handleSocketDisconnect =
    ctx && typeof ctx.handleSocketDisconnect === "function"
      ? ctx.handleSocketDisconnect
      : function () {};

  return { socket, emitSafe, handleSocketDisconnect, socketContext: ctx };
}

import { useContext, useEffect, useRef, useState } from "react";
import { SocketContext } from "./SocketProvider";

export default function useJoinProjectRoom(projectId) {
  const ctx = useContext(SocketContext);
  const lastRef = useRef({ projectId: null, sid: null, recoveryEpoch: null });
  const [retryTick, setRetryTick] = useState(0);
  const retryTimerRef = useRef(null);

  useEffect(() => {
    if (!ctx) return;
    if (!ctx.connected) return;
    if (!projectId) return;

    const sid = ctx.socketId || "noid";
    const recoveryEpoch = ctx.recoveryEpoch || 0;
    const last = lastRef.current;

    const needJoin =
      last.projectId !== projectId ||
      last.sid !== sid ||
      last.recoveryEpoch !== recoveryEpoch;
    if (!needJoin) return;

    const rollbackJoin = function () {
      const current = lastRef.current;
      if (
        current &&
        current.projectId === projectId &&
        current.sid === sid &&
        current.recoveryEpoch === recoveryEpoch
      ) {
        lastRef.current = { projectId: null, sid: null, recoveryEpoch: null };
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
      "join_project_room",
      { projectId: projectId },
      function (ack) {
        if (ack && ack.status === "ok") {
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
          lastRef.current = {
            projectId: projectId,
            sid: sid,
            recoveryEpoch: recoveryEpoch,
          };
          return;
        }
        rollbackJoin();
        if (!ack || ack.message !== "forbidden") retryJoin();
      },
      {
        requireConnection: false,
        onTimeout: retryJoin,
        onEmitError: retryJoin,
      }
    );
  }, [ctx, projectId, retryTick, ctx && ctx.recoveryEpoch]);

  useEffect(function () {
    return function () {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!ctx) return;
    if (!projectId) return;

    return function () {
      ctx.emitSafe(
        "leave_project_room",
        { projectId: projectId },
        { requireConnection: false }
      );
    };
  }, [ctx, projectId]);
}

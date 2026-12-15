import { useContext, useEffect, useRef, useState } from "react";
import { SocketContext } from "./SocketProvider";

export default function useJoinTaskRoom(taskId, projectId) {
  const ctx = useContext(SocketContext);
  const lastRef = useRef({
    taskId: null,
    projectId: null,
    sid: null,
    recoveryEpoch: null,
  });
  const [retryTick, setRetryTick] = useState(0);
  const retryTimerRef = useRef(null);

  useEffect(() => {
    if (!ctx) return;
    if (!ctx.connected) return;
    if (!taskId) return;

    const sid = ctx.socketId || "noid";
    const recoveryEpoch = ctx.recoveryEpoch || 0;
    const last = lastRef.current;

    const needJoin =
      last.taskId !== taskId ||
      last.projectId !== projectId ||
      last.sid !== sid ||
      last.recoveryEpoch !== recoveryEpoch;

    if (!needJoin) return;

    if (
      last.taskId &&
      (last.taskId !== taskId || last.projectId !== projectId)
    ) {
      ctx.emitSafe(
        "leave_task_room",
        { taskId: last.taskId, projectId: last.projectId },
        { requireConnection: false }
      );
    }

    const rollbackJoin = function () {
      const current = lastRef.current;
      if (
        current &&
        current.taskId === taskId &&
        current.projectId === projectId &&
        current.sid === sid &&
        current.recoveryEpoch === recoveryEpoch
      ) {
        lastRef.current = {
          taskId: null,
          projectId: null,
          sid: null,
          recoveryEpoch: null,
        };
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
      "join_task_room",
      projectId ? { taskId: taskId, projectId: projectId } : { taskId: taskId },
      function (ack) {
        if (ack && ack.status === "ok") {
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
          lastRef.current = {
            taskId: taskId,
            projectId: projectId,
            sid: sid,
            recoveryEpoch: recoveryEpoch,
          };
        } else {
          rollbackJoin();
          if (!ack || ack.message !== "No access to project") retryJoin();
        }
      },
      {
        onTimeout: retryJoin,
        onEmitError: retryJoin,
      },
    );
  }, [ctx, taskId, projectId, retryTick, ctx && ctx.recoveryEpoch]);

  useEffect(function () {
    return function () {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!ctx) return;
    if (!taskId) return;

    return function () {
      ctx.emitSafe(
        "leave_task_room",
        { taskId: taskId, projectId: projectId },
        { requireConnection: false }
      );
    };
  }, [ctx, taskId]);
}

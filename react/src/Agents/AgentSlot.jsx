import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { setAgentSlot } from "./agentDockStore";

// Место под чат агента во вкладке задачи: сюда AgentDock переносит разговор.
export default function AgentSlot({ taskId, shown }) {
  const { t } = useTranslation();
  const [node, setNode] = useState(null);
  useEffect(function () {
    if (node) setAgentSlot(taskId, node, shown);
  }, [node, taskId, shown]);
  useEffect(function () {
    return function () { setAgentSlot(taskId, null); };
  }, [taskId]);
  return (
    <div ref={setNode} className={shown ? "h-full" : "hidden"}>
      <p role="status" className="hidden p-4 text-sm text-slate-500 only:block">{t("messages.loading", "Loading...")}</p>
    </div>
  );
}

import React, { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

// Групповая операция, ответа на которую ещё ждём: { kind, ids: Set<string> } или null.
// kind: "delete" | "migrate" | "move" | "complete" | "phase".
export const BulkPendingContext = createContext(null);

export function pendingClassName(pending, taskId) {
  if (!pending || !pending.ids.has(String(taskId))) return "";
  return pending.kind === "delete" ? " bulk-pending bulk-pending-danger" : " bulk-pending";
}

// Класс подсветки для карточки, строки или чипа задачи, над которой идёт операция.
export function useBulkPendingClass() {
  const pending = useContext(BulkPendingContext);
  return taskId => pendingClassName(pending, taskId);
}

// Подпись кнопки на время ожидания: «Удаление» с бегущими точками.
export function PendingLabel({ kind }) {
  const { t } = useTranslation();
  const text = kind === "delete" ? t("project.shell.deleting", "Deleting")
    : kind === "move" || kind === "migrate" ? t("project.shell.moving", "Moving")
    : t("project.shell.updating", "Updating");
  return (
    <span role="status" className="inline-flex items-center gap-1">
      {text}
      <span aria-hidden="true" className="inline-flex items-center gap-0.5">
        {[0, 150, 300].map(delay => <span key={delay} className="h-1 w-1 animate-bounce rounded-full bg-current" style={{ animationDelay: delay + "ms" }} />)}
      </span>
    </span>
  );
}

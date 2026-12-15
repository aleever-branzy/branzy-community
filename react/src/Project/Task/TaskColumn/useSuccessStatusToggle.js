import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import BasicContext from "../../../Context/BasicContext";
import useSocket from "../../../socket/useSocket";
import rest from "../../../http/axios";

/**
 * Отметка «этап выполнен» для задачи: оптимистично меняет состояние, при ошибке откатывает.
 * Общая для кнопки «Mark as done» в верхней строке задачи и для компактного варианта TaskColumn.
 */
export default function useSuccessStatusToggle({
  projectId, taskId, columnId, columnSuccessStatus, updateTaskColumnSuccessStatus, adoptTaskColumnSuccessStatusEvent,
}) {
  const { showSnackbar } = useContext(BasicContext);
  const { socket } = useSocket();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  function toggle(status) {
    if (busy) return;
    setBusy(true);
    const previousStatus = columnSuccessStatus;
    updateTaskColumnSuccessStatus(status, { optimistic: true, columnId });

    function rollback() {
      updateTaskColumnSuccessStatus(previousStatus, { rollback: true, columnId, expectedStatus: status });
    }
    function failed() {
      rollback();
      if (typeof showSnackbar === "function") {
        showSnackbar(t("project.column.successStatusError", "Could not change the “done” mark"), "error");
      }
    }

    rest
      .post("/update_task_column_success_status", {
        projectId, taskId, status, clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function (response) {
        const ack = response && response.data ? response.data : null;
        if (ack && ack.status === "ok") {
          updateTaskColumnSuccessStatus(status, { confirmed: true, columnId, expectedStatus: status });
          if (typeof adoptTaskColumnSuccessStatusEvent === "function") {
            adoptTaskColumnSuccessStatusEvent({ columnId, taskId, status });
          }
          if (typeof showSnackbar === "function") {
            showSnackbar(status
              ? t("project.column.successStatusSet", "Work in this status is complete")
              : t("project.column.successStatusUnset", "Task is back in progress"));
          }
        } else {
          failed();
        }
      })
      .catch(failed)
      .finally(function () { setBusy(false); });
  }

  return { toggle, busy };
}

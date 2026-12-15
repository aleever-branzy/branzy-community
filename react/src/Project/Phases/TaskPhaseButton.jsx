import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdKeyboardArrowDown } from "react-icons/md";
import useSocket from "../../socket/useSocket";
import BasicContext from "../../Context/BasicContext";
import { PickerCell } from "../../Components/AnchoredPopover";
import { extractErrorText, isPaywallError } from "../../utils/errorText";
import { subscribeProjectTaskEvents } from "../taskEvents";
import usePhaseList from "./usePhaseList";
import { assignPhase, phaseColor } from "./phaseUtils";

const ROW = "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800";

/** Этап задачи в верхней строке окна задачи. */
export default function TaskPhaseButton({ taskId, projectId, phase, canEdit }) {
  const { t } = useTranslation();
  const { socket } = useSocket();
  const { showSnackbar } = useContext(BasicContext);
  const { phases } = usePhaseList(projectId);
  const [changed, setChanged] = useState(null); // { taskId, phase }

  useEffect(function () {
    return subscribeProjectTaskEvents(function (type, payload) {
      if (type !== "update_task_phase" || !(payload.taskIds || []).some(id => Number(id) === Number(taskId))) return;
      setChanged({ taskId: Number(taskId), phase: payload.phase || null });
    });
  }, [taskId]);

  if (!phases || !phases.length) return null;

  const current = changed && changed.taskId === Number(taskId) ? changed.phase : phase || null;
  const options = phases.filter(item => item.status === "active" || (current && item.id === current.id));

  function pick(phaseId, close) {
    close();
    assignPhase(projectId, [taskId], phaseId, socket && socket.id).catch(function (error) {
      if (!isPaywallError(error)) showSnackbar(extractErrorText(error, t("phases.assignError", "Could not change the phase")), "error");
    });
  }

  return (
    <PickerCell
      width={240}
      disabled={!canEdit}
      title={t("phases.field", "Phase")}
      className="ml-2 inline-flex min-w-0 max-w-[14rem] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-default disabled:hover:bg-transparent dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
      button={
        <>
          {current ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(current) }} /> : null}
          <span className="truncate">{current ? current.name : t("phases.none", "No phase")}</span>
          {canEdit ? <MdKeyboardArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        </>
      }
    >
      {close => (
        <>
          {options.map(item => (
            <button key={item.id} type="button" className={ROW} onClick={() => pick(item.id, close)}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(item) }} />
              <span className="truncate">{item.name}</span>
            </button>
          ))}
          <button type="button" className={ROW} onClick={() => pick(null, close)}>{t("phases.none", "No phase")}</button>
        </>
      )}
    </PickerCell>
  );
}

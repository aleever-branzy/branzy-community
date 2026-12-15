import React, { useState, useContext, useEffect, useRef } from "react";
import TaskStatusCard from "../Header/TaskStatusCard";
import { normalizeTaskColumns } from "../taskColumnsStore";
import BasicContext from "../../../Context/BasicContext";
import useSocket from "../../../socket/useSocket";
import rest from "../../../http/axios";
import ModalView from "../../../Components/ModalView";
import NavigationButton from "../../../Components/NavigationButton";
import RadioItem from "../../../Components/RadioItem";
import { useProject } from "../../ProjectContext";
import { useTranslation } from "react-i18next";
import { isPaywallError } from "../../../utils/errorText";
import useSuccessStatusToggle from "./useSuccessStatusToggle";

//ICONS
import { BsCheck2Circle } from "react-icons/bs";
import { MdViewWeek } from "react-icons/md";

export default function TaskColumn(props) {
  const { projectId, columnsMeta } = useProject();
  const columns = normalizeTaskColumns(props.columns ?? columnsMeta);
  const { showSnackbar } = useContext(BasicContext);
  const { socket } = useSocket();
  const { t } = useTranslation();

  const {
    columnId,
    columnName,
    updateTaskColumn,
    columnSuccessStatus,
    isFinished,
    updateTaskColumnSuccessStatus,
    adoptTaskColumnSuccessStatusEvent,
    onMoveConfirmed,
    onMoveRejected,
    taskId,
  } = props;

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const moveRequestRef = useRef(0);
  const [selectedItem, setSelectedItem] = useState({
    id: columnId,
    name: columnName,
  });

  useEffect(() => {
    if (!open) setSelectedItem({ id: columnId, name: columnName });
  }, [columnId, columnName, open]);

  function showModal(event) {
    event.preventDefault();

    setSelectedItem({ id: columnId, name: columnName });
    setItems(columns.map((item) => ({ ...item, active: item.id === Number(columnId) ? "selected" : "" })));
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
  }

  function moveTask() {
    if (selectedItem.id !== columnId) {
      const moveRequestId = moveRequestRef.current + 1;
      moveRequestRef.current = moveRequestId;
      const movePayload = {
        projectId: projectId,
        taskId: taskId,
        currentColumnId: columnId,
        targetColumnId: selectedItem.id,
        targetColumnName: selectedItem.name,
        destinationPosition: 0,
      };
      const rollbackPayload = {
        ...movePayload,
        previousColumnId: columnId,
        previousColumnName: columnName,
        previousColumnSuccessStatus: columnSuccessStatus,
        previousIsFinished: isFinished,
        moveRequestId,
      };

      // Сначала меняем только визуальную проекцию. Подписка на задачу —
      // побочный write-запрос и должна выполняться только после подтверждения
      // основного переноса сервером.
      updateTaskColumn({ ...movePayload, _optimistic: true, moveRequestId });
      rest
        .post("/update_task_column", movePayload)
        .then(function (response) {
          var ack = response && response.data ? response.data : null;
          if (
            moveRequestRef.current === moveRequestId &&
            ack &&
            ack.status === "ok" &&
            typeof ack.isFinished === "boolean" &&
            typeof updateTaskColumn === "function"
          ) {
            updateTaskColumn(
              Object.assign({}, movePayload, {
                isFinished: ack.isFinished,
                _silent: true,
                moveRequestId,
              }),
            );
            if (typeof onMoveConfirmed === "function") {
              onMoveConfirmed({ ...movePayload, moveRequestId });
            }
            if (typeof showSnackbar === "function") {
              showSnackbar(t("project.column.moveSuccess", "Задача перенесена"));
            }
            return;
          }

          if (
            moveRequestRef.current === moveRequestId &&
            typeof onMoveRejected === "function"
          ) {
            onMoveRejected(rollbackPayload, null);
          }
        })
        .catch(function (error) {
          if (
            moveRequestRef.current === moveRequestId &&
            typeof onMoveRejected === "function"
          ) {
            onMoveRejected(rollbackPayload, error);
          }
          if (!isPaywallError(error) && typeof showSnackbar === "function") {
            showSnackbar(t("project.column.moveError", "Не удалось переместить задачу"), "error");
          }
        });
    }
    closeModal();
  }

  const { toggle: changeTaskColumnSuccessStatus, busy: successBusy } = useSuccessStatusToggle({
    projectId, taskId, columnId, columnSuccessStatus, updateTaskColumnSuccessStatus, adoptTaskColumnSuccessStatusEvent,
  });

  function changeRadio(event) {
    const targetId = parseInt(event.target.id);
    setItems(
      items.map((item) => ({
        ...item,
        active: item.id === targetId ? "selected" : "",
      })),
    );
    setSelectedItem({ id: targetId, name: event.target.value });
  }

  return (
    <div className={props.variant === "header" ? "task-header-status" : "flex items-center gap-2"}>
      {props.variant === "header" ? <TaskStatusCard columnName={columnName} progress={props.progress}
        complete={props.complete} onClick={showModal} disabled={!columns.length} /> : <>
      <MdViewWeek className="h-5 w-5 text-slate-600 dark:text-slate-300 transition-colors duration-200" />
      <span className="text-sm text-slate-700 dark:text-slate-200 transition-colors duration-200">
        {t("project.column.statusLabel", "Status:")}
      </span>

      <button
        type="button"
        className="cursor-pointer text-sm font-semibold text-indigo-700 dark:text-indigo-300 underline-offset-2 hover:underline transition-colors duration-200"
        onClick={showModal}
      >
        {columnName}
      </button>

      <NavigationButton
        disabled={successBusy}
        className="p-1"
        ariaLabel={t("project.column.markAsDoneAria", { defaultValue: "Mark as done: {{name}}", name: columnName })}
        onClick={function (e) {
          e.preventDefault();
          e.stopPropagation();
          changeTaskColumnSuccessStatus(!columnSuccessStatus);
        }}
      >
        <BsCheck2Circle
          className={[
            "h-5 w-5 transition-colors duration-200",
            columnSuccessStatus
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-slate-400 dark:text-slate-500",
          ].join(" ")}
        />
      </NavigationButton>

      </>}

      {/* Modal */}
      {open && (
        <ModalView
          open={open}
          onClose={closeModal}
          variant="auto"
          showHandle={true}
          stickyFooter={true}
          closeOnBackdrop={true}
          zIndexClass="z-50"
          smWidth="30rem"
          title={t("project.column.changeStatusTitle", "Change status:")}
          footer={
            <button
              type="button"
              className="inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 shadow-sm hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 dark:text-gray-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              onClick={moveTask}
            >
              {t("project.column.saveButton", "Save")}
            </button>
          }
        >
          <div className="max-h-[70vh] overflow-y-auto py-2">
            <div className="grid grid-cols-1 gap-2">
              {items.map((item) => (
                <RadioItem
                  key={item.id}
                  name="moveToColumn"
                  id={item.id}
                  value={item.name}
                  checked={item.active === "selected"}
                  onChange={changeRadio}
                  title={item.name}
                />
              ))}
            </div>
          </div>
        </ModalView>
      )}
    </div>
  );
}

import React, {
  useRef,
  useState,
} from "react";
import { useProject } from "../../ProjectContext";
import useSocket from "../../../socket/useSocket";
import rest from "../../../http/axios";
import ContextMenu from "../../../Components/ContextMenu";
import ModalView from "../../../Components/ModalView";
import SendTaskToChatModal from "./SendTaskToChatModal";
import { useTranslation } from "react-i18next";
import { publishProjectTaskEvent } from "../../taskEvents";
import { requestTaskAction } from "../taskActionEvents";

import { MdDeleteOutline, MdFactCheck, MdLockOutline, MdLogout, MdOutlineAccountTree } from "react-icons/md";
import {
  ChatBubbleLeftRightIcon,
  EllipsisVerticalIcon,
} from "@heroicons/react/24/outline";

/* =============================
 * 1) Компонент-обвязка SettingsView
 *    (собирает остальные секции)
 * ============================= */
function SettingsView(props) {
  const { taskId, columnId, closeTaskModalEvent, currentUserId, subscribers, onSendForApproval } = props;
  const { projectId: contextProjectId } = useProject();
  const projectId = props.projectId || contextProjectId;
  const { socket } = useSocket();
  const { t } = useTranslation();
  const showTrigger = props.showTrigger !== false;

  const triggerRef = useRef(null);
  const movingDeleteRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchorPoint, setAnchorPoint] = useState(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteErrorOpen, setDeleteErrorOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sendToChatOpen, setSendToChatOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaveError, setLeaveError] = useState("");
  const [isLeaving, setIsLeaving] = useState(false);

  const members = Array.isArray(subscribers) ? subscribers : [];
  const isMember = members.some(function (user) {
    return String(user.userId) === String(currentUserId);
  });

  function openModal() {
    const rect = triggerRef.current && triggerRef.current.getBoundingClientRect
      ? triggerRef.current.getBoundingClientRect()
      : null;
    setAnchorPoint({
      x: rect ? rect.right : window.innerWidth - 16,
      y: rect ? rect.bottom : 60,
    });
    setMenuOpen(true);
  }

  function closeModal() {
    setMenuOpen(false);
  }

  function requestDeleteTask() {
    if (!projectId || !taskId || movingDeleteRef.current) return;
    setMenuOpen(false);
    setDeleteConfirmOpen(true);
  }

  function deleteTask() {
    if (!projectId || !taskId || movingDeleteRef.current) return;

    movingDeleteRef.current = true;
    setIsDeleting(true);
    rest
      .post("/delete_task", {
        projectId,
        taskId,
        columnId,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function () {
        publishProjectTaskEvent(
          "delete_task_from_project",
          { projectId, taskId, columnId },
          { origin: "local" },
        );
        setDeleteConfirmOpen(false);
        closeModal();
        closeTaskModalEvent && closeTaskModalEvent();
      })
      .catch(function () {
        setDeleteConfirmOpen(false);
        setDeleteErrorOpen(true);
      })
      .finally(function () {
        movingDeleteRef.current = false;
        setIsDeleting(false);
      });
  }

  function requestLeaveTask() {
    setMenuOpen(false);
    // Последнего участника сервер отписать не даст — говорим об этом сразу.
    if (members.length <= 1) {
      setLeaveError(t("project.task.leave.lastMember", "You are the only member of this task. Add someone else before leaving."));
      return;
    }
    setLeaveConfirmOpen(true);
  }

  function leaveTask() {
    if (!projectId || !taskId || isLeaving) return;
    const payload = { projectId, taskId, columnId, userId: currentUserId, action: "remove" };

    setIsLeaving(true);
    rest
      .post("/remove_subscriber", {
        ...payload,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function () {
        publishProjectTaskEvent("remove_subscriber_from_task", payload, { origin: "local" });
        setLeaveConfirmOpen(false);
        closeTaskModalEvent && closeTaskModalEvent();
      })
      .catch(function () {
        setLeaveConfirmOpen(false);
        setLeaveError(t("project.task.leave.error", "Failed to leave the task"));
      })
      .finally(function () {
        setIsLeaving(false);
      });
  }

  return (
    <>
      {/* Триггер */}
      {showTrigger ? (
        <button
          ref={triggerRef}
          type="button"
          title={t("project.task.settings.triggerTitle", "Settings")}
          aria-label={t("project.task.settings.triggerTitle", "Settings")}
          className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors duration-200 dark:text-slate-300 dark:hover:bg-slate-800"
          onClick={openModal}
        >
          <EllipsisVerticalIcon className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}

      <ContextMenu
        isOpen={menuOpen}
        anchorPoint={anchorPoint}
        onClose={() => setMenuOpen(false)}
        items={[
          {
            id: "add-subtask",
            label: t("project.task.settings.addSubtask", "Add subtask"),
            icon: <MdOutlineAccountTree className="h-5 w-5" aria-hidden="true" />,
            disabled: !taskId,
            onClick: function () {
              requestTaskAction("add-subtask", taskId);
            },
          },
          {
            id: "add-dependency",
            label: t("project.task.settings.addDependency", "Add dependency"),
            icon: <MdLockOutline className="h-5 w-5" aria-hidden="true" />,
            disabled: !taskId,
            onClick: function () {
              requestTaskAction("add-dependency", taskId);
            },
          },
          {
            id: "send-to-chat",
            label: t("project.task.settings.sendToChat", "Отправить в чат"),
            icon: <ChatBubbleLeftRightIcon className="h-5 w-5" aria-hidden="true" />,
            disabled: !projectId || !taskId,
            onClick: function () {
              setSendToChatOpen(true);
            },
          },
          ...(onSendForApproval
            ? [{
                id: "send-for-approval",
                label: t("approvals.send.title", "Send for approval"),
                icon: <MdFactCheck className="h-5 w-5" aria-hidden="true" />,
                onClick: onSendForApproval,
              }]
            : []),
          ...(isMember
            ? [{
                id: "leave",
                label: t("project.task.settings.leaveTask", "Leave task"),
                icon: <MdLogout className="h-5 w-5" aria-hidden="true" />,
                disabled: !projectId || !taskId,
                onClick: requestLeaveTask,
              }]
            : []),
          {
            id: "delete",
            label: "Удалить задачу",
            icon: <MdDeleteOutline className="h-5 w-5" aria-hidden="true" />,
            danger: true,
            disabled: !projectId || !taskId,
            onClick: requestDeleteTask,
          },
        ]}
      />

      {deleteConfirmOpen ? (
        <ModalView
          title={t("project.task.delete.title", "Delete task")}
          closeLabel={t("common.cancel", "Cancel")}
          closeOnBackdrop={!isDeleting}
          onClose={function () {
            setDeleteConfirmOpen(false);
          }}
          footer={
            <button
              type="button"
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600"
              onClick={deleteTask}
              disabled={isDeleting}
            >
              {isDeleting
                ? t("common.loading", "Loading...")
                : t("project.task.delete.confirmButton", "I'm sure I want to delete the task")}
            </button>
          }
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t(
              "project.task.delete.description",
              "If you delete the task, it cannot be restored. The entire history of moving this task will be erased.",
            )}
          </p>
        </ModalView>
      ) : null}

      {deleteErrorOpen ? (
        <ModalView
          title={t("common.errorOccurred", "An error occurred")}
          closeLabel={t("common.close", "Close")}
          onClose={function () {
            setDeleteErrorOpen(false);
          }}
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("project.task.delete.error", "Failed to delete task")}
          </p>
        </ModalView>
      ) : null}

      {leaveConfirmOpen ? (
        <ModalView
          title={t("project.task.leave.title", "Leave task")}
          closeLabel={t("common.cancel", "Cancel")}
          closeOnBackdrop={!isLeaving}
          onClose={function () {
            setLeaveConfirmOpen(false);
          }}
          footer={
            <button
              type="button"
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600"
              onClick={leaveTask}
              disabled={isLeaving}
            >
              {isLeaving
                ? t("common.loading", "Loading...")
                : t("project.task.leave.confirmButton", "Leave")}
            </button>
          }
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("project.task.leave.description", "You will be removed from the task members and its chat.")}
          </p>
        </ModalView>
      ) : null}

      {leaveError ? (
        <ModalView
          title={t("project.task.leave.title", "Leave task")}
          closeLabel={t("common.close", "Close")}
          onClose={function () {
            setLeaveError("");
          }}
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {leaveError}
          </p>
        </ModalView>
      ) : null}

      {sendToChatOpen ? (
        <SendTaskToChatModal
          taskId={taskId}
          onClose={function () { setSendToChatOpen(false); }}
        />
      ) : null}
    </>
  );
}

export default SettingsView;

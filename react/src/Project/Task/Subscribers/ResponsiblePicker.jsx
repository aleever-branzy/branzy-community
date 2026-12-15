import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { FiCheck } from "react-icons/fi";
import { MdAdd } from "react-icons/md";
import rest from "../../../http/axios";
import ContextMenu from "../../../Components/ContextMenu";
import useSocket from "../../../socket/useSocket";
import { ProjectContext } from "../../ProjectContext";

function Avatar({ user }) {
  return <img src={user.userPic} alt="" className="h-5 w-5 rounded-full bg-slate-200 object-cover dark:bg-gray-700" />;
}

/**
 * «Назначить ответственного» — выбор среди участников задачи.
 * Кнопка показывает текущего ответственного или призыв назначить.
 */
export default function ResponsiblePicker({ taskId, columnId, subscribers, canEdit, updateTaskResponsible }) {
  const { t } = useTranslation();
  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const [menu, setMenu] = useState({ open: false, anchorPoint: null });

  const list = (Array.isArray(subscribers) ? subscribers : []).filter((user) => user && user.userId && user.active !== false);
  const current = list.find((user) => user.isResponsible) || null;

  // Бэкенд сам снимает прежнего ответственного: достаточно одного запроса.
  const assign = (userId, isResponsible) => {
    const payload = { projectId, taskId, columnId, userId, isResponsible, clientSocketId: socket?.id || null };
    rest.post("/assign_task_responsible", payload)
      .then((response) => {
        if (typeof updateTaskResponsible === "function") updateTaskResponsible(response && response.data ? response.data : payload);
      })
      .catch(() => {});
  };

  const items = list.map((user) => {
    const selected = current && String(current.userId) === String(user.userId);
    return {
      id: `responsible-${user.userId}`,
      icon: <Avatar user={user} />,
      label: <span className="inline-flex items-center gap-2">{user.userName}{selected ? <FiCheck className="h-4 w-4 text-blue-500" aria-hidden="true" /> : null}</span>,
      nowrap: true,
      onClick: () => assign(user.userId, !selected),
    };
  });

  const openMenu = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({ open: true, anchorPoint: { x: rect.left, y: rect.bottom } });
  };

  const label = current ? current.userName : t("project.task.subscribers.assignResponsibleCta", "Assign responsible");
  const disabled = !canEdit || list.length === 0;
  const title = list.length === 0
    ? t("project.task.subscribers.noParticipantsForResponsible", "Add participants to the task to choose a responsible")
    : t("project.task.subscribers.responsible", "Responsible");

  return <div className="task-field-row">
    <span className="task-field-caption">{t("project.task.subscribers.responsible", "Responsible")}</span>
    <div className="task-field-value">
    {current ? (
      <button type="button" disabled={disabled} title={title} onClick={openMenu} className={`task-cf-box${disabled ? " is-readonly" : ""}`}>
        <span className="task-responsible-pill">
          <img src={current.userPic} alt="" className="task-responsible-pill-avatar" />
          <span className="task-responsible-name">{current.userName}</span>
        </span>
      </button>
    ) : (
      <button type="button" disabled={disabled} title={title} onClick={openMenu}
        className={`task-add-date task-labels-add task-responsible-button${disabled ? " is-disabled" : ""}`}>
        <span className="task-add-date-icon"><MdAdd /></span>
        <span className="task-responsible-name">{canEdit ? label : t("project.task.subscribers.noResponsible", "No responsible")}</span>
      </button>
    )}
    </div>
    <ContextMenu isOpen={menu.open} anchorPoint={menu.anchorPoint} items={items}
      onClose={() => setMenu((state) => ({ ...state, open: false }))} />
  </div>;
}

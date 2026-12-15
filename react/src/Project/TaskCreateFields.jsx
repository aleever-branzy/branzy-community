import React, { forwardRef, useContext } from "react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { MdAdd } from "react-icons/md";
import AppContext from "../Context/AppContext";
import rest from "../http/axios";
import { PickerCell } from "../Components/AnchoredPopover";
import { AvatarStack, PeoplePickerCell, useProjectMembers } from "./Board/shared/inlineEdit.jsx";
import { PrioritySlider } from "./Task/Priority/Priority";
import TaskDueField from "./Task/TaskDueField";
import { DEFAULT_NOTIFY_BEFORE } from "./Task/taskColors";
import "./Task/Header/TaskHeader.css";

/** Значения полей «кто и насколько срочно» у новой задачи; создатель в members не входит. */
export const EMPTY_TASK_DETAILS = { priority: 1, members: [], responsibleId: null };

/** taskObj для /add_task из типовой формы создания задачи. */
export function buildNewTaskObj({ name, dueDate, dueTime, currentUser, details = EMPTY_TASK_DETAILS }) {
  const me = {
    id: currentUser && currentUser.id ? currentUser.id : null,
    userName: currentUser && currentUser.name ? currentUser.name : "",
    userPic: currentUser && currentUser.userPic ? currentUser.userPic : "",
  };
  return {
    id: null,
    name: name,
    daysTo: null,
    dateTo: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
    dueTime: dueDate ? dueTime : null,
    notifyBefore: dueDate ? DEFAULT_NOTIFY_BEFORE : null,
    priority: details.priority,
    color: "grey",
    changeNtfc: 0,
    messsageNtfc: 0,
    countFiles: 0,
    // Сервер подписывает людей по memberIds, а subscribers возвращает как есть — для доски.
    memberIds: details.members.map(function (person) { return person.id; }),
    subscribers: [me].concat(details.members).map(function (person) {
      return {
        userId: person.id,
        userPic: person.userPic || "",
        username: person.userName || "",
        userName: person.userName || "",
        isResponsible: person.id != null && Number(person.id) === Number(details.responsibleId),
        active: true,
      };
    }),
    labels: [],
  };
}

/**
 * Ответственный назначается отдельным запросом после создания: так человек получает уведомление.
 * Не бросает: задача уже создана.
 */
export function assignNewTaskResponsible({ projectId, columnId, taskId, responsibleId, clientSocketId }) {
  if (responsibleId == null || taskId == null) return Promise.resolve();
  return rest
    .post("/assign_task_responsible", {
      projectId: projectId,
      columnId: columnId,
      taskId: taskId,
      userId: responsibleId,
      isResponsible: true,
      clientSocketId: clientSocketId || null,
    })
    .catch(function (error) {
      console.error("[TaskCreateFields] assign responsible failed", error);
    });
}

function getTitleFontSizeClass(title) {
  const len = title ? title.length : 0;
  if (len <= 20) return "text-4xl";
  if (len <= 60) return "text-2xl";
  if (len <= 120) return "text-lg";
  return "text-medium";
}

/** Строка выбора из списка (статус, этап, проект) в том же виде, что и поля TaskView. */
export function TaskSelectRow({ caption, value, onChange, disabled, children }) {
  return (
    <label className="task-field-row">
      <span className="task-field-caption">{caption}</span>
      <span className="task-field-value">
        <select
          className="task-cf-box task-create-select"
          value={value}
          disabled={disabled}
          onChange={function (e) { onChange(e.target.value); }}
        >
          {children}
        </select>
      </span>
    </label>
  );
}

const MENU_ROW = "flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-gray-800";

/** Участники и ответственный: ответственный выбирается среди участников, как в TaskView. */
function TaskPeopleRows({ projectId, details, onChange }) {
  const { t } = useTranslation();
  const { currentUser } = useContext(AppContext);
  const { members, ensureMembers } = useProjectMembers(projectId);

  const myId = currentUser ? Number(currentUser.id) : null;
  const me = { id: myId, userName: currentUser ? currentUser.name : "", userPic: currentUser ? currentUser.userPic : "" };
  const people = [me].concat(details.members);
  const responsible = people.find(function (person) { return Number(person.id) === Number(details.responsibleId); }) || null;
  const stack = people.map(function (person) { return { userId: person.id, username: person.userName, userPic: person.userPic }; });
  const selection = { subscribers: details.members.map(function (person) { return { userId: person.id, active: true }; }) };

  function toggle(_, person) {
    const on = details.members.some(function (item) { return item.id === person.id; });
    onChange({
      ...details,
      members: on ? details.members.filter(function (item) { return item.id !== person.id; }) : details.members.concat(person),
      responsibleId: on && details.responsibleId === person.id ? null : details.responsibleId,
    });
  }

  return (
    <>
      <div className="task-field-row">
        <span className="task-field-caption">{t("project.task.subscribers.participants", "Participants")}</span>
        <div className="task-field-value">
          <PeoplePickerCell
            task={selection}
            // Создателя сервер подписывает всегда, убрать себя нельзя.
            members={members && members.filter(function (person) { return Number(person.id) !== myId; })}
            ensureMembers={ensureMembers}
            onToggle={toggle}
            className="task-cf-box"
          >
            <AvatarStack people={stack} max={6} ring="ring-white dark:ring-gray-900" />
            <MdAdd className="h-5 w-5 text-gray-400" aria-hidden="true" />
          </PeoplePickerCell>
        </div>
      </div>

      <div className="task-field-row">
        <span className="task-field-caption">{t("project.task.subscribers.responsible", "Responsible")}</span>
        <div className="task-field-value">
          <PickerCell
            width={240}
            className={responsible ? "task-cf-box" : "task-add-date task-labels-add"}
            button={responsible ? (
              <span className="task-responsible-pill">
                <img src={responsible.userPic} alt="" className="task-responsible-pill-avatar" />
                <span className="task-responsible-name">{responsible.userName}</span>
              </span>
            ) : (
              <>
                <span className="task-add-date-icon"><MdAdd /></span>
                <span>{t("project.task.subscribers.assignResponsibleCta", "Assign responsible")}</span>
              </>
            )}
          >
            {function (close) {
              return people.map(function (person) {
                const on = responsible !== null && person.id === responsible.id;
                return (
                  <button
                    key={person.id}
                    type="button"
                    className={MENU_ROW}
                    onClick={function () { close(); onChange({ ...details, responsibleId: on ? null : person.id }); }}
                  >
                    <img src={person.userPic} alt="" className="h-5 w-5 rounded-full bg-gray-200 object-cover dark:bg-gray-700" />
                    <span className="min-w-0 flex-1 truncate">{person.userName}</span>
                    {on ? <span className="text-indigo-600">✓</span> : null}
                  </button>
                );
              });
            }}
          </PickerCell>
        </div>
      </div>
    </>
  );
}

/**
 * Типовая форма задачи: название и таблица полей.
 * Строки статуса, этапа или проекта хозяин формы передаёт через children.
 */
const TaskCreateFields = forwardRef(function TaskCreateFields({ name, onNameChange, dueDate, dueTime, onDueChange, projectId, details, onDetailsChange, children }, ref) {
  const { t } = useTranslation();
  return (
    <>
      <div className="mb-3">
        <textarea
          ref={ref}
          aria-label={t("project.addTaskModal.titleLabel", "Title")}
          placeholder={t("project.addTaskModal.descriptionPlaceholder", "Describe the task")}
          className={
            "w-full resize-none rounded-xl border border-gray-300 p-3 text-gray-900 placeholder-gray-400 " +
            "focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all " +
            "dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:placeholder-slate-500 " +
            getTitleFontSizeClass(name)
          }
          value={name}
          onChange={function (e) { onNameChange(e.target.value); }}
          rows={3}
        />
        <div className="mt-1 text-xs text-gray-500 dark:text-slate-400">{name.length}/199</div>
      </div>

      <div className="task-header-fields task-create-fields">
        {children}
        <TaskPeopleRows projectId={projectId} details={details} onChange={onDetailsChange} />
        <div className="task-field-row">
          <span className="task-field-caption">{t("project.addTaskModal.dueLabel", "Due date")}</span>
          <div className="task-field-value">
            <TaskDueField compact dateTo={dueDate} dueTime={dueTime} onChange={onDueChange} />
          </div>
        </div>
        <div className="task-field-row">
          <span className="task-field-caption">{t("project.task.priority.modal.title", "Priority")}</span>
          <div className="task-field-value">
            <PrioritySlider
              activePriority={details.priority}
              onChange={function (priority) { onDetailsChange({ ...details, priority: priority }); }}
            />
          </div>
        </div>
      </div>
    </>
  );
});

export default TaskCreateFields;

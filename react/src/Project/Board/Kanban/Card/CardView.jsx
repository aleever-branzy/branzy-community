// src/components/Project/Board/Card.jsx
import React from "react";
import { Draggable } from "@hello-pangea/dnd";
import NotificationComponent from "../../../Components/NotificationComponent";
import { pillPalette } from "../../../Task/Label/pillPalette";
import { normalizeTaskPriority } from "../../../../utils/taskPriority";
import { PriorityShape } from "../../../Task/Header/TaskPriorityBackground";
import { useTranslation } from "react-i18next";
import { formatDistanceToNowStrict } from "date-fns";
import { ru as ruLocale, enUS as enLocale } from "date-fns/locale";
import Checkbox from "../../../../Components/Checkbox";
import RippleSurface from "../../../../Components/RippleSurface";
import { TASK_DATE_ICON_CLASSES } from "../../../Task/TaskDate/datePresentation";
import StageDoneIndicator from "../../shared/StageDoneIndicator";
import NewTaskMark from "../../shared/NewTaskMark";
import { findMessageAuthor } from "../../shared/messageAuthor";
import { useProjectPhases } from "../../../Phases/ProjectPhaseContext";
import { phaseColor } from "../../../Phases/phaseUtils";
import { useBulkPendingClass } from "../../shared/bulkPending";

// Icons
import {
  CalendarDaysIcon,
  EnvelopeIcon,
  EyeSlashIcon,
} from "@heroicons/react/24/outline";

// Priority-tinted surfaces; same values as native getTaskPriorityPalette().background.
const PRIORITY_SURFACE = {
  2: "bg-[#FFF3C7] border-[#F6AB00]/25 dark:bg-[#3C341C] dark:border-[#FFD45A]/25",
  3: "bg-[#FFE0CB] border-[#FA590B]/25 dark:bg-[#40291F] dark:border-[#FF944E]/25",
  4: "bg-[#FFE0DB] border-[#ED2C44]/25 dark:bg-[#40232B] dark:border-[#FF718A]/25",
};
const DEFAULT_SURFACE = "bg-white border-gray-200 dark:bg-[#121D31] dark:border-[#2B3952]";

export default function Card(props) {
  const {
    task,
    columnId,
    showDaysTo,
    showUsers,
    showMessages = true,
    showTaskModalEvent,
    isSelected,
    onToggleSelect,
  } = props;
  const { t, i18n } = useTranslation();
  const { selected: phaseSelected } = useProjectPhases();
  const pendingClass = useBulkPendingClass();

  function getDueDatePresentation(daysTo) {
    if (daysTo === 2) {
      return {
        text: t("project.task.date.relative.afterTomorrow", "The day after tomorrow"),
        tone: "soon",
      };
    }
    if (daysTo === 1) {
      return { text: t("project.task.date.relative.tomorrow", "Tomorrow"), tone: "soon" };
    }
    if (daysTo === 0) {
      return { text: t("project.task.date.relative.today", "Today"), tone: "soon" };
    }
    if (daysTo === -1) {
      return { text: t("project.task.date.relative.yesterday", "Yesterday"), tone: "overdue" };
    }
    if (daysTo < -1) {
      return { text: t("project.task.date.relative.overdue", "Overdue"), tone: "overdue" };
    }
    return {
      text: t("project.board.card.dueDate.inDays", "In {{count}} days", { count: daysTo }),
      tone: "future",
    };
  }

  const unreadCount = showMessages ? Number(task.messsageNtfc) || 0 : 0;
  const lastMessage = unreadCount > 0 && task.lastMessage ? task.lastMessage : null;
  const subscribers = showUsers === true && Array.isArray(task.subscribers) ? task.subscribers : [];
  const messageAuthor = findMessageAuthor(subscribers, lastMessage);
  const otherSubscribers = messageAuthor ? subscribers.filter(user => user !== messageAuthor) : subscribers;
  let lastMessageAgo = "";
  if (lastMessage && lastMessage.createdAt) {
    try {
      lastMessageAgo = formatDistanceToNowStrict(new Date(lastMessage.createdAt), {
        addSuffix: true,
        locale: String(i18n.language || "").startsWith("ru") ? ruLocale : enLocale,
      });
    } catch (e) {
      lastMessageAgo = "";
    }
  }

  const dueDatePresentation =
    showDaysTo === true && task.daysTo !== null
      ? getDueDatePresentation(task.daysTo)
      : null;
  const daysToNode = dueDatePresentation ? (
    <li className={["inline-flex items-center gap-1 text-xs", TASK_DATE_ICON_CLASSES[dueDatePresentation.tone]].join(" ")}>
      <CalendarDaysIcon className="h-4 w-4" />
      {dueDatePresentation.text}
    </li>
  ) : null;

  return (
    <Draggable
      draggableId={String(task.id)}
      index={props.index}
    >
      {(provided, snapshot) => (
        <RippleSurface
          rippleEnabled={!snapshot.isDragging}
          onClick={function () {
            showTaskModalEvent(task.id);
          }}
          className={`${pendingClass(task.id)}
            relative isolate cursor-grab rounded-[16px] border p-3
            hover:border-gray-300 dark:hover:border-[#3A4B6B]
            transition-colors duration-300
            ${PRIORITY_SURFACE[normalizeTaskPriority(task.priority)] || DEFAULT_SURFACE}
          `}
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          data-owl-task={task.id}
        >
          {normalizeTaskPriority(task.priority) > 1 && (
            <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[16px]" aria-hidden="true">
              <PriorityShape priority={task.priority} align="xMaxYMax" className="absolute bottom-0 right-0 h-20 w-20 opacity-40" />
            </div>
          )}

          <Checkbox
            variant="round"
            className="absolute right-2 top-2 z-10"
            checked={!!isSelected}
            onChange={function () {
              onToggleSelect(task.id, columnId);
            }}
          />

          <div className="flex flex-wrap gap-2">
            {phaseSelected == null && task.phase ? (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-sm font-medium ring-1 ring-gray-200 dark:ring-white/10">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: phaseColor(task.phase) }} />
                <span className="truncate">{task.phase.name}</span>
              </span>
            ) : null}
            {/* Теги */}
            {(task.labels || []).map((label) => (
              <span
                key={label.id}
                className={
                  "inline-flex items-center rounded-full px-2 py-0.5 text-sm font-medium ring-1 " +
                  pillPalette(label.color)
                }
                title={label.name}
              >
                {label.name}
              </span>
            ))}
          </div>

          {/* Заголовок */}
          <div className="mt-2 flex items-end gap-2 sm:text-sm text-base font-medium text-gray-900 dark:text-gray-300">
            <span className="min-w-0 flex-1 break-words">{task.name}</span>
            <NewTaskMark isNew={task.isNew} className="mb-0.5" />
            <StageDoneIndicator done={task.columnSuccessStatus} />
          </div>

          {/* Футер: инфо и показатели */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {/* Дедлайн */}
              {daysToNode}

              {/* Непрочитанные сообщения */}
              {unreadCount > 0 && !lastMessage ? (
                <li className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  <EnvelopeIcon className="h-4 w-4" />
                  {task.messsageNtfc}
                </li>
              ) : null}

              {/* Колокольчик/уведомления по изменениям */}
              {task.changeNtfc && task.changeNtfc.count > 0 ? (
                <li>
                  <NotificationComponent
                    notificationType={task.changeNtfc.action}
                    count={task.changeNtfc.count}
                  />
                </li>
              ) : null}
            </ul>
          </div>

          {/* Участники */}
          {showUsers === true && !lastMessage ? (
            <div className="mt-1.5 mb-3 flex flex-wrap items-center gap-2">
              {task.subscribers &&
                task.subscribers.map(function (user, idx) {
                  return (
                    <div key={idx} className="relative">
                      <img
                        src={user.userPic}
                        alt={user.name}
                        className="h-7 w-7 rounded-full object-cover ring-1 ring-gray-300 dark:ring-slate-600"
                      />
                      {/* Неактивен */}
                      {user.active === false ? (
                        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 dark:bg-gray-900/70">
                          <EyeSlashIcon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                        </span>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          ) : null}

          {/* Последнее сообщение — только для карточек с непрочитанными */}
          {lastMessage ? (
            <div className="mt-3 flex items-center gap-2">
              <div className="flex shrink-0 items-center -space-x-2">
                {otherSubscribers.map(function (user, idx) {
                  return <div key={user.userId || idx} className="relative h-7 w-7 shrink-0 rounded-full ring-1 ring-gray-300 dark:ring-slate-600">
                    <img src={user.userPic} alt={user.username || user.name || ""} className="h-7 w-7 rounded-full object-cover" />
                    {user.active === false && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 dark:bg-gray-900/70"><EyeSlashIcon className="h-4 w-4 text-gray-500 dark:text-gray-400" /></span>}
                  </div>;
                })}
                <div className="relative h-7 w-7 shrink-0 rounded-full ring-1 ring-gray-300 dark:ring-slate-600">
                  {lastMessage.userPic ? (
                    <img src={lastMessage.userPic} alt={lastMessage.userName} className="h-7 w-7 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs font-semibold text-gray-600 dark:bg-gray-700 dark:text-slate-300">
                      {(lastMessage.userName || "?").slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  {messageAuthor && messageAuthor.active === false && <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70 dark:bg-gray-900/70"><EyeSlashIcon className="h-4 w-4 text-gray-500 dark:text-gray-400" /></span>}
                </div>
              </div>
              <div className="relative min-w-0 flex-1 rounded-2xl bg-black/5 px-3 py-2 dark:bg-black/30">
                <div className="flex items-baseline gap-2 pr-6">
                  <span className="truncate text-xs font-semibold text-gray-900 dark:text-gray-100">
                    {lastMessage.userName}
                  </span>
                  {lastMessageAgo ? (
                    <span className="shrink-0 text-[11px] text-gray-500 dark:text-gray-400">
                      {lastMessageAgo}
                    </span>
                  ) : null}
                </div>
                <div className="truncate text-xs text-gray-700 dark:text-gray-300">
                  {lastMessage.text}
                </div>
                <span className="absolute -right-1.5 -top-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              </div>
            </div>
          ) : null}
        </RippleSurface>
      )}
    </Draggable>
  );
}

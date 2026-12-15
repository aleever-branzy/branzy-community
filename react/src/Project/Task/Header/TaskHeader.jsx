import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import TaskNameView from '../TaskName/TaskNameView';
import TaskNameReadOnly from '../TaskName/TaskNameReadOnly';
import Priority from '../Priority/Priority';
import PriorityReadOnly from '../Priority/PriorityReadOnly';
import TaskDate from '../TaskDate/TaskDate';
import TaskDateReadOnly from '../TaskDate/TaskDateReadOnly';
import TaskDateProgress from '../TaskDate/TaskDateProgress';
import ResponsiblePicker from '../Subscribers/ResponsiblePicker';
import LabelField from '../Label/LabelField';
import LabelReadOnly from '../Label/LabelReadOnly';
import Subscribers from '../Subscribers/Subscribers';
import SubscribersReadOnly from '../Subscribers/SubscribersReadOnly';
import TaskColumn from '../TaskColumn/TaskColumn';
import TaskColumnReadOnly from '../TaskColumn/TaskColumnReadOnly';
import TaskCustomFields from '../../CustomFields/TaskCustomFields';
import TaskPriorityBackground from './TaskPriorityBackground';
import TaskHierarchy from './TaskHierarchy';
import TaskSubtasks from '../Subtasks/TaskSubtasks';
import TaskDependencies from '../Dependencies/TaskDependencies';
import { TASK_PRIORITY_KEYS, normalizeTaskPriority } from '../../../utils/taskPriority';
import { getTaskStatusProgress, isFinishedTaskColumn } from '../taskProgress';
import './TaskHeader.css';

export default function TaskHeader({ task, columns, permissions, subscribers, canEditSubscribers, currentUserId, ...actions }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const column = columns.find((item) => item.id === Number(task.columnId));
  // Known column metadata wins over a stale completion flag during an optimistic move back.
  const complete = column?.type !== undefined ? isFinishedTaskColumn(column.type) : Boolean(task.isFinished);
  const statusProgress = complete ? 1 : getTaskStatusProgress(columns, task.columnId);
  const shared = { taskId: task.id, columnId: task.columnId, variant: 'header' };
  const status = { ...shared, columns, columnName: column?.name || task.columnName,
    columnSuccessStatus: task.columnSuccessStatus, isFinished: task.isFinished, progress: statusProgress, complete };

  return <section className="task-header" data-priority={TASK_PRIORITY_KEYS[normalizeTaskPriority(task.priority)]}>
    <div className="task-header-content">
      <div className="task-header-info">
        <TaskPriorityBackground priority={task.priority} />
        <TaskHierarchy taskId={task.id}>
        {permissions.createTask ? <TaskNameView {...shared} name={task.name} updateTaskName={actions.updateTaskName} />
          : <TaskNameReadOnly name={task.name} />}
      </TaskHierarchy>
        <div className="task-header-members">
          {canEditSubscribers ? <Subscribers {...shared} subscribers={subscribers} updateTaskSubscribers={actions.updateTaskSubscribers}
            updateTaskResponsible={actions.updateTaskResponsible} />
            : <SubscribersReadOnly variant="header" subscribers={subscribers} currentUserId={currentUserId} />}
        </div>
        <div className="task-header-fields">
          <ResponsiblePicker taskId={task.id} columnId={task.columnId} subscribers={subscribers}
            canEdit={Boolean(canEditSubscribers)} updateTaskResponsible={actions.updateTaskResponsible} />
          {permissions.updateLabel ? <LabelField taskId={task.id} columnId={task.columnId} activeLabels={task.labels} updateTaskLabels={actions.updateTaskLabels} />
            : <LabelReadOnly variant="field" activeLabels={task.labels} />}
          {!complete && <div className="task-field-row">
            <span className="task-field-caption">{t('project.task.header.dueDateCaption', 'Due date')}</span>
            <div className="task-field-value task-header-date">
              <div className="task-header-date-row">
                {permissions.updateDates ? <TaskDate {...shared} dateTo={task.dateTo} now={now} updateTaskDate={actions.updateTaskDate}
                  recurrence={task.recurrence} updateTaskRecurrence={actions.updateTaskRecurrence} dueTime={task.dueTime} />
                  : <TaskDateReadOnly variant="header" dateTo={task.dateTo} now={now} />}
              </div>
              <TaskDateProgress dateFrom={task.dateFrom} dateTo={task.dateTo} now={now} />
            </div>
          </div>}
          <div className="task-field-row">
            <span className="task-field-caption">{t('project.task.priority.modal.title', 'Priority')}</span>
            <div className="task-field-value">
              {permissions.updatePriority ? <Priority {...shared} activePriority={task.priority} updateTaskPriority={actions.updateTaskPriority} />
                : <PriorityReadOnly activePriority={task.priority} />}
            </div>
          </div>
          <TaskCustomFields taskId={task.id} canEdit={Boolean(permissions.createTask)} />
        </div>
      </div>
      <div className="task-header-rest">
        {permissions.updateColumn ? <TaskColumn {...status} updateTaskColumn={actions.updateTaskColumn}
          onMoveConfirmed={actions.onMoveConfirmed} onMoveRejected={actions.onMoveRejected}
          updateTaskColumnSuccessStatus={actions.updateTaskColumnSuccessStatus} /> : <TaskColumnReadOnly {...status} />}
        <TaskSubtasks taskId={task.id} editable={Boolean(permissions.createTask)} canEditDates={Boolean(permissions.updateDates)} />
        <TaskDependencies dependencies={task.dependencies} canEdit={Boolean(permissions.updateDates)} taskId={task.id}
          addTaskDependency={actions.addTaskDependency} removeTaskDependency={actions.removeTaskDependency} />
      </div>
    </div>
  </section>;
}

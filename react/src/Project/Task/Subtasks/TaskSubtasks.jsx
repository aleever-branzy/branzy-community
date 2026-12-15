import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MdOutlineAccountTree } from 'react-icons/md';
import rest from '../../../http/axios';
import useSocketEvent from '../../../socket/useSocketEvent';
import LinkedTasksBlock from '../../../Components/BlockEditor/LinkedTasksBlock';
import AddSubtaskDialog from './AddSubtaskDialog';
import SubtasksGantt from './SubtasksGantt';
import { useProject } from '../../ProjectContext';
import { publishProjectTaskEvent, subscribeProjectTaskEvents } from '../../taskEvents';
import { useTaskAction } from '../taskActionEvents';
import { useOpenTask } from '../useOpenTask';

const WIDTHS_KEY = 'branzy.subtask_column_widths';
const VIEW_KEY = 'branzy.subtask_view';

function readView() {
  try { return localStorage.getItem(VIEW_KEY) === 'gantt' ? 'gantt' : 'table'; } catch (e) { return 'table'; }
}

function readWidths() {
  try { return JSON.parse(localStorage.getItem(WIDTHS_KEY) || 'null'); } catch (e) { return null; }
}

/**
 * Раздел «Подзадачи» в шапке задачи. Показывается, только когда есть хотя бы одна подзадача;
 * первую добавляют из меню задачи («Добавить подзадачу»), оно открывает окно ниже.
 * Два вида: таблица (LinkedTasksBlock, раньше жил блоком внутри описания) и Гант (SubtasksGantt).
 */
export default function TaskSubtasks({ taskId, editable, canEditDates }) {
  const { t } = useTranslation();
  const { projectId } = useProject();
  const openSubtask = useOpenTask(taskId);
  const [widths, setWidths] = useState(readWidths);
  const [data, setData] = useState(null);
  const [view, setView] = useState(readView);
  const [version, setVersion] = useState(0); // смена key перезагружает таблицу после добавления из окна
  const [open, setOpen] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(() => {
    if (!taskId) return;
    const request = ++requestRef.current;
    rest.get('/load_linked_tasks/' + taskId).then((response) => {
      if (request !== requestRef.current) return;
      setData({
        taskId,
        columnsByProject: response.data?.columnsByProject || {},
        dependencies: response.data?.dependencies || [],
        tasks: (response.data?.tasks || []).filter((item) => item.role === 'child'),
      });
    }).catch(() => {});
  }, [taskId]);

  useEffect(() => { load(); return () => { requestRef.current += 1; }; }, [load]);
  useSocketEvent('update_task_links', load);
  useSocketEvent('link_task_to_task', load);
  useSocketEvent('add_task_in_project', load);
  useSocketEvent('delete_task_from_project', load);
  useSocketEvent('update_task_name', load);
  useSocketEvent('update_task_date_to', load);
  useSocketEvent('update_task_column', load);
  useSocketEvent('update_task_column_success_status', load);
  useSocketEvent('approval_changed', load);
  useSocketEvent('update_task_dependencies', load);
  useEffect(() => subscribeProjectTaskEvents((type) => {
    if (['task_link_changed', 'update_task_links', 'delete_task_from_project', 'task_assignment_changed'].includes(type)) load();
  }), [load]);

  const patchTask = useCallback((id, patch) => setData((prev) => prev && {
    ...prev, tasks: prev.tasks.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }), []);

  const changeView = (next) => {
    setView(next);
    try { localStorage.setItem(VIEW_KEY, next); } catch (e) { /* вид не запомнится */ }
    if (next === 'gantt') load(); // таблица могла изменить даты и статусы
  };

  useTaskAction('add-subtask', taskId, () => editable && setOpen(true));

  const saveWidths = (next) => {
    setWidths(next);
    try { localStorage.setItem(WIDTHS_KEY, JSON.stringify(next)); } catch (e) { /* без сохранения ширин */ }
  };

  const done = () => {
    setOpen(false);
    setVersion((value) => value + 1);
    load();
    publishProjectTaskEvent('task_link_changed', { projectId, taskId });
  };

  return <>
    {data?.taskId === taskId && data.tasks.length > 0 && <section className="task-section" aria-label={t('project.task.subtasks.title', 'Subtasks')}>
      <div className="task-section-head">
        <h3 className="task-section-title"><MdOutlineAccountTree aria-hidden="true" />
          {t('project.task.subtasks.title', 'Subtasks')}</h3>
        <div className="task-section-views">
          {[['table', t('tracks.table', 'Table')], ['gantt', t('tracks.gantt', 'Gantt')]].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => changeView(key)}>{label}</button>
          ))}
        </div>
      </div>
      {view === 'gantt'
        ? <SubtasksGantt key={taskId} taskId={taskId} projectId={projectId} tasks={data.tasks} columnsByProject={data.columnsByProject}
          dependencies={data.dependencies}
          canEdit={Boolean(editable)} canEditDates={Boolean(canEditDates)} onOpenSubtask={openSubtask} onPatch={patchTask} onReload={load} />
        : <LinkedTasksBlock key={version} block={{ columnWidths: widths }} taskId={taskId} editable={Boolean(editable)} hideAdd
          onOpenSubtask={openSubtask} onFocus={() => {}} onColumnWidthsChange={saveWidths} />}
    </section>}
    {open && <AddSubtaskDialog taskId={taskId} projectId={projectId} onClose={() => setOpen(false)} onDone={done} />}
  </>;
}

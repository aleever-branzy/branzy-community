import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import rest from '../../../http/axios';
import useSocketEvent from '../../../socket/useSocketEvent';
import { useProject } from '../../ProjectContext';
import { subscribeProjectTaskEvents } from '../../taskEvents';
import { useOpenTask } from '../useOpenTask';

export default function TaskHierarchy({ taskId, children }) {
  const { t } = useTranslation();
  const { projectId } = useProject();
  const openTask = useOpenTask(taskId);
  const [items, setItems] = useState([]);
  const requestRef = useRef(0);

  const load = useCallback(function () {
    if (!taskId) return;
    const request = ++requestRef.current;
    rest.get('/load_linked_tasks/' + taskId).then(function (response) {
      if (request === requestRef.current) setItems(Array.isArray(response.data?.tasks) ? response.data.tasks : []);
    }).catch(function () {
      // Keep the last successful view on a transient refresh failure.
    });
  }, [taskId]);

  useEffect(function () {
    setItems([]);
    load();
    return function () { requestRef.current += 1; };
  }, [load]);

  const refreshForProject = function (payload) {
    if (payload && payload.projectId != null && Number(payload.projectId) !== Number(projectId)) return;
    load();
  };
  useSocketEvent('update_task_links', refreshForProject);
  useSocketEvent('link_task_to_task', refreshForProject);
  useSocketEvent('add_task_in_project', refreshForProject);
  useSocketEvent('delete_task_from_project', refreshForProject);
  useSocketEvent('update_task_name', refreshForProject);
  useSocketEvent('update_task_column', refreshForProject);
  useSocketEvent('update_task_column_success_status', refreshForProject);
  useEffect(function () {
    return subscribeProjectTaskEvents(function (type, payload) {
      if (['task_link_changed', 'update_task_links', 'update_task_name', 'update_task_column', 'update_task_column_success_status', 'delete_task_from_project'].includes(type)) refreshForProject(payload);
    });
  }, [load, projectId]);

  const parent = items.find(function (item) { return item.role === 'parent'; });
  return <div className="task-hierarchy">
    {parent && <button type="button" className="task-hierarchy-parent" onClick={function () { openTask(parent.id, { parent: true }); }} title={parent.name}>
      <span className="task-hierarchy-parent-name">{parent.name}</span>
      <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-500 dark:bg-gray-800 dark:text-gray-400">{t('components.blockEditor.linkedTasks.parent', 'Parent')}</span>
    </button>}
    <div className="task-header-name">{children}</div>
  </div>;
}

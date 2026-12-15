import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import rest from '../../../http/axios';
import GanttView from '../../Board/Gantt/GanttView.jsx';
import { ProjectContext } from '../../ProjectContext';
import { publishProjectTaskEvent } from '../../taskEvents';

const NARROW_WIDTH = 700; // уже этого статус и период не помещаются рядом с таймлайном
const NO_COLLAPSE = new Set();
const noop = () => {};

/**
 * Подзадачи на Ганте доски (компактный режим): даты тянутся на барах, статус и участники меняются в строке.
 * Подзадачи могут жить в разных проектах, поэтому статусы и участники берутся по проекту строки.
 */
export default function SubtasksGantt({ taskId, projectId, tasks, dependencies, columnsByProject, canEdit, canEditDates, onOpenSubtask, onPatch, onReload }) {
  const { t } = useTranslation();
  const project = useContext(ProjectContext);
  const columns = project?.columnsMeta;
  const [members, setMembers] = useState({});
  const [error, setError] = useState('');
  const [narrow, setNarrow] = useState(false);
  const requestedRef = useRef(new Set());
  const boxRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < NARROW_WIDTH));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => tasks.map((item) => ({ ...item, readOnly: item.hasAccess === false })), [tasks]);

  const ensureMembers = useCallback((id) => {
    if (requestedRef.current.has(id)) return;
    requestedRef.current.add(id);
    rest.get('/load_project_members/' + id)
      .then((response) => setMembers((prev) => ({ ...prev, [id]: Array.isArray(response.data) ? response.data : [] })))
      .catch(() => { requestedRef.current.delete(id); setMembers((prev) => ({ ...prev, [id]: [] })); });
  }, []);

  const save = async (item, patch, request) => {
    setError('');
    onPatch(item.id, patch);
    try {
      await request();
      publishProjectTaskEvent('task_link_changed', { projectId, taskId });
    } catch (e) {
      setError(t('components.blockEditor.linkedTasks.saveFailed', 'Could not save the change.'));
      onReload();
    }
  };

  const savePeriod = useCallback(async (item, startDate, endDate) => {
    onPatch(item.id, { dateFrom: startDate, dateTo: endDate });
    try {
      await rest.post('/update_track_period', { projectId: item.projectId, taskId: item.id, startDate, endDate,
        expectedStartDate: item.dateFrom || null, expectedEndDate: item.dateTo || null });
      publishProjectTaskEvent('task_link_changed', { projectId, taskId });
    } catch (e) {
      onReload();
      throw e; // текст ошибки показывает сам Гант
    }
  }, [projectId, taskId, onPatch, onReload]);

  const editFor = (task) => {
    if (!canEdit || task.readOnly) return null;
    const id = Number(task.projectId);
    return {
      columns: (id === Number(projectId) ? columns : columnsByProject[id]) || [],
      members: members[id] || null,
      ensureMembers: () => ensureMembers(id),
      setStatus: (item, column) => save(item, { columnId: column.id, columnName: column.name },
        () => rest.post('/update_task_column', { projectId: id, taskId: item.id, targetColumnId: Number(column.id),
          currentColumnId: item.columnId, destinationPosition: 0 })),
      toggleMember: (item, person) => {
        const people = item.subscribers || [];
        const active = people.some((s) => s.active && Number(s.userId) === Number(person.id));
        const others = people.filter((s) => Number(s.userId) !== Number(person.id));
        const next = active ? others : others.concat([{ userId: person.id, userPic: person.userPic, username: person.userName, active: true }]);
        return save(item, { subscribers: next }, () => rest.post(active ? '/remove_subscriber' : '/add_subscriber', {
          projectId: id, taskId: Number(item.id), columnId: item.columnId, userId: Number(person.id),
          userPic: person.userPic, userName: person.userName, action: active ? 'remove' : 'add' }));
      },
    };
  };

  const openTask = (id) => {
    if (rows.some((item) => item.id === id && item.readOnly)) return;
    onOpenSubtask(id);
  };

  return <div ref={boxRef}>
    {error && <div role="alert" className="px-1 py-1 text-xs text-red-600">{error}</div>}
    <div className="max-h-[420px] overflow-auto rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
      <GanttView compact narrow={narrow} tasks={rows} dependencies={dependencies} projectId={projectId} canEdit={canEditDates} editFor={editFor}
        statusOptions={columns} openTask={openTask} savePeriod={savePeriod} toggleChildren={noop} savingCollapse={NO_COLLAPSE} />
    </div>
  </div>;
}

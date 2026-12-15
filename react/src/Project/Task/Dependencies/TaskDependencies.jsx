import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { MdCheckCircle, MdClose, MdLockOutline, MdRadioButtonUnchecked, MdSearch } from 'react-icons/md';
import ModalView from '../../../Components/ModalView';
import { recentTasks, searchEntities } from '../../../http/searchService';
import { useTaskAction } from '../taskActionEvents';

/**
 * Раздел «Зависимости» под описанием задачи: «Ждёт» / «Блокирует». Зависимость только предупреждает:
 * колонки и даты она не запрещает.
 */
export default function TaskDependencies({ dependencies, canEdit, taskId, addTaskDependency, removeTaskDependency }) {
  const { t } = useTranslation();
  const [, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(null); // зависимость, которую просят подтвердить удаление
  const [removeBusy, setRemoveBusy] = useState(false);
  const runRef = useRef(0);

  const blockedBy = dependencies?.blockedBy || [];
  const blocks = dependencies?.blocks || [];
  const waiting = blockedBy.filter((item) => !item.isFinished);
  useTaskAction('add-dependency', taskId, () => canEdit && setOpen(true));

  useEffect(() => {
    if (!open) return undefined;
    const run = ++runRef.current;
    // Пока запрос короче двух символов, показываем недавно открытые задачи
    const timer = setTimeout(() => {
      const request = query.trim().length < 2
        ? recentTasks({})
        : searchEntities('tasks', query, { limit: 8 }).then((r) => r.items);
      request.then((items) => {
        if (run === runRef.current) setResults(items);
      }).catch(() => {});
    }, query.trim().length < 2 ? 0 : 250);
    return () => clearTimeout(timer);
  }, [open, query]);

  const openTask = (id) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    next.set('task', String(id));
    return next;
  });

  const close = () => { setOpen(false); setQuery(''); setResults([]); setError(''); };

  const pick = async (item) => {
    const ok = await addTaskDependency(item.id);
    if (ok) close();
    else setError(t('project.task.dependencies.failed', 'Cannot add: it would make a circular dependency.'));
  };

  const candidates = results.filter((item) => item.id !== taskId && !blockedBy.some((b) => b.id === item.id));

  const initials = (name) => String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
  const dash = <span className="text-gray-400">—</span>;

  const row = (item, removable) => {
    const people = (item.subscribers || []).filter((person) => person.active);
    return <tr key={`${removable ? 'b' : 'k'}-${item.id}`}>
      <td className="px-2 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className={item.isFinished ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'}
            title={item.isFinished ? t('project.task.dependencies.done', 'Done') : t('project.task.dependencies.open', 'Not done yet')}>
            {item.isFinished ? <MdCheckCircle className="size-[18px]" aria-hidden="true" /> : <MdRadioButtonUnchecked className="size-[18px]" aria-hidden="true" />}
          </span>
          <button type="button" onClick={() => openTask(item.id)}
            className={`min-w-0 flex-1 cursor-pointer truncate px-1 py-1 text-left font-medium hover:underline ${item.isFinished ? 'text-gray-400 line-through' : ''}`}>
            {item.name}
          </button>
        </div>
      </td>
      <td className="px-2 py-1.5">
        {people.length ? <span className="flex -space-x-1.5">
          {people.slice(0, 3).map((person) => <span key={person.userId} title={person.username}
            className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-[10px] font-semibold text-gray-600 ring-2 ring-white dark:bg-gray-700 dark:text-gray-200 dark:ring-gray-950">
            {person.userPic ? <img src={person.userPic} alt="" className="h-full w-full object-cover" /> : initials(person.username)}</span>)}
          {people.length > 3 && <span className="pl-2 text-xs text-gray-500">+{people.length - 3}</span>}
        </span> : dash}
      </td>
      <td className="px-2 py-1.5"><div className="truncate text-xs text-gray-600 dark:text-gray-300">{item.columnName || '—'}</div></td>
      <td className="px-2 py-1.5"><div className="text-xs text-gray-600 dark:text-gray-300">{item.dateTo ? String(item.dateTo).slice(0, 10) : '—'}</div></td>
      <td className="w-8 px-1 py-1.5 text-right">
        {removable && canEdit && <button type="button" onClick={() => setRemoving(item)}
          title={t('project.task.dependencies.remove', 'Remove dependency')} aria-label={t('project.task.dependencies.remove', 'Remove dependency')}
          className="cursor-pointer rounded p-1 text-gray-400 hover:bg-gray-200/60 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white">
          <MdClose className="size-4" aria-hidden="true" /></button>}
      </td>
    </tr>;
  };

  const groupRow = (title, count) => <tr key={`g-${title}`} className="bg-gray-50/70 dark:bg-gray-900/60">
    <td colSpan={5} className="px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.025em] text-gray-500">{title} · {count}</td>
  </tr>;

  const hasList = blockedBy.length > 0 || blocks.length > 0;
  const headStyle = 'px-3 py-2 text-left text-[11px] font-medium uppercase tracking-[0.025em] text-gray-500';
  const heads = [t('project.task.dependencies.colTask', 'Tasks'), t('project.task.dependencies.colPeople', 'People'),
    t('project.task.dependencies.colStatus', 'Status'), t('project.task.dependencies.colDue', 'Due date')];

  const confirmRemove = async () => {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    await removeTaskDependency(removing.id);
    setRemoveBusy(false);
    setRemoving(null);
  };

  return <>
    {hasList && <section className="task-section" aria-label={t('project.task.dependencies.title', 'Dependencies')}>
      <h3 className="task-section-title"><MdLockOutline aria-hidden="true" />
        {t('project.task.dependencies.title', 'Dependencies')}
        {waiting.length > 0 && <span className="task-section-badge">{t('project.task.dependencies.blocked', 'Blocked')}</span>}
      </h3>
      <div className="overflow-x-auto text-sm">
        <table className="w-full min-w-[560px] table-fixed">
          <colgroup><col style={{ width: '40%' }} /><col style={{ width: '20%' }} /><col style={{ width: '22%' }} /><col style={{ width: '18%' }} /><col style={{ width: 32 }} /></colgroup>
          <thead><tr className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900">
            {heads.map((label) => <th key={label} className={headStyle}>{label}</th>)}<th />
          </tr></thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
            {blockedBy.length > 0 && groupRow(t('project.task.dependencies.blockedBy', 'Waiting for'), blockedBy.length)}
            {blockedBy.map((item) => row(item, true))}
            {blocks.length > 0 && groupRow(t('project.task.dependencies.blocks', 'Blocks'), blocks.length)}
            {blocks.map((item) => row(item, false))}
          </tbody>
        </table>
      </div>
    </section>}
    {removing && <ModalView title={t('project.task.dependencies.removeTitle', 'Remove dependency')}
      closeLabel={t('common.cancel', 'Cancel')} closeOnBackdrop={!removeBusy} onClose={() => setRemoving(null)}
      footer={<button type="button" onClick={confirmRemove} disabled={removeBusy}
        className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600">
        {removeBusy ? t('common.loading', 'Loading...') : t('project.task.dependencies.removeConfirm', "I'm sure I want to remove the dependency")}
      </button>}>
      <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
        {t('project.task.dependencies.removeText', 'This task will stop waiting for “{{name}}”. The other task itself is not deleted.', { name: removing.name })}
      </p>
    </ModalView>}
    {open && <ModalView onClose={close} title={t('project.task.dependencies.addTitle', 'This task waits for…')}
      variant="auto" maxWidthClass="max-w-md">
      <div className="relative my-3">
        <MdSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400 dark:text-slate-400" />
        <input type="text" autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setError(''); }}
          placeholder={t('project.task.dependencies.search', 'Search a task')}
          className="w-full rounded-full border-0 bg-gray-100 py-1.5 pl-9 pr-9 text-sm text-gray-900 placeholder:text-gray-500 transition-colors duration-150 hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:bg-gray-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:bg-gray-700" />
        {query && <button type="button" aria-label={t('common.clear', 'Clear')} onClick={() => { setQuery(''); setError(''); }}
          className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-200/70 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white">
          <MdClose className="size-4" aria-hidden="true" /></button>}
      </div>
      {error && <p className="pb-2 text-sm text-red-500">{error}</p>}
      <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto pb-4">
        {!query.trim() && candidates.length > 0 && <li className="px-3 pb-1 text-xs text-slate-500">{t('project.task.dependencies.recent', 'Recently opened')}</li>}
        {candidates.map((item) => <li key={item.id}>
          <button type="button" className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => pick(item)}>{item.taskName}{item.projectName && <span className="ml-2 text-xs text-slate-400">{item.projectName}</span>}</button>
        </li>)}
      </ul>
    </ModalView>}
  </>;
}

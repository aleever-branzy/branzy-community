import React, { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdClose, MdSearch } from "react-icons/md";

import rest from "../../../http/axios";
import AppContext from "../../../Context/AppContext";
import Button from "../../../Components/Button";
import ModalView from "../../../Components/ModalView";
import { recentTasks, searchEntities } from "../../../http/searchService";
import { createClientId, trackGaEvent } from "../../../UsefullFunctions";
import { isPaywallError } from "../../../utils/errorText";
import TaskCreateFields, { EMPTY_TASK_DETAILS, TaskSelectRow, assignNewTaskResponsible, buildNewTaskObj } from "../../TaskCreateFields";
import useMyProjects from "../../useMyProjects";

/**
 * «Добавить подзадачу»: вкладка поиска существующей задачи (по всем проектам, открыта
 * по умолчанию) и вкладка создания — типовая форма задачи с выбором проекта вместо статуса.
 */
export default function AddSubtaskDialog({ taskId, projectId, onClose, onDone }) {
  const { t } = useTranslation();
  const { currentUser } = useContext(AppContext);

  const [tab, setTab] = useState("search");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);

  const [name, setName] = useState("");
  const [dueDate, setDueDate] = useState(null);
  const [dueTime, setDueTime] = useState(null);
  const [targetProjectId, setTargetProjectId] = useState(Number(projectId));
  const [details, setDetails] = useState(EMPTY_TASK_DETAILS);
  const { projects, failed } = useMyProjects(tab === "create");

  const nameRef = useRef(null);
  const searchRef = useRef(null);
  const requestRef = useRef(0);
  const clientIdRef = useRef(createClientId());

  useEffect(function () {
    // ModalView выезжает снизу: фокус после анимации, чтобы браузер не прокручивал подложку.
    const timer = setTimeout(function () {
      const node = tab === "search" ? searchRef.current : nameRef.current;
      if (node) node.focus({ preventScroll: true });
    }, 320);
    return function () { clearTimeout(timer); };
  }, [tab]);

  useEffect(function () {
    if (tab !== "search") return undefined;
    const run = ++requestRef.current;
    const short = query.trim().length < 2;
    const timer = setTimeout(function () {
      const request = short ? recentTasks() : searchEntities("tasks", query, { limit: 20 }).then(function (r) { return r.items; });
      request.then(function (items) { if (run === requestRef.current) setResults(items); }).catch(function () {});
    }, short ? 0 : 250);
    return function () { clearTimeout(timer); };
  }, [tab, query]);

  // Если в проекте родителя нет права создавать задачи, берём первый доступный.
  useEffect(function () {
    if (!projects || !projects.length) return;
    if (!projects.some(function (p) { return p.id === targetProjectId; })) setTargetProjectId(projects[0].id);
  }, [projects, targetProjectId]);

  // Участники другого проекта не переносятся.
  useEffect(function () {
    setDetails(function (value) { return { ...value, members: [], responsibleId: null }; });
  }, [targetProjectId]);

  const candidates = results
    .filter(function (item) { return Number(item.taskId || item.id) !== Number(taskId); })
    // задачи текущего проекта — первыми (сортировка устойчивая, порядок выдачи сохраняется)
    .sort(function (a, b) {
      return Number(Number(b.projectId) === Number(projectId)) - Number(Number(a.projectId) === Number(projectId));
    });

  async function link(item) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await rest.post("/add_link_between_tasks", {
        projectId: projectId,
        masterTaskId: Number(taskId),
        slaveTaskId: Number(item.taskId || item.id),
      });
      if (response.data && response.data.status === "error") throw new Error("link failed");
      onDone();
    } catch (e) {
      setError(t("project.task.subtasks.linkFailed", "Could not link the task: it may already have a parent task."));
      setBusy(false);
    }
  }

  async function create() {
    const title = name.trim();
    if (!title || busy || !projects || !projects.length) return;
    if (title.length > 199) {
      setError(t("project.task.subtasks.tooLong", "The name is longer than 199 characters."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await rest.post("/add_task", {
        projectId: targetProjectId,
        columnId: null, // первая рабочая колонка выбранного проекта
        parentTaskId: Number(taskId),
        taskObj: buildNewTaskObj({ name: title, dueDate: dueDate, dueTime: dueTime, currentUser: currentUser, details: details }),
        clientId: clientIdRef.current,
        // clientSocketId не передаём: карточку на открытой доске добавляет сокет-событие
      });
      if (!response.data || response.data.status === "error") throw new Error("add_task failed");
      trackGaEvent("create_task", { source: "subtask" });
      const created = response.data.taskData;
      await assignNewTaskResponsible({
        projectId: targetProjectId,
        columnId: created && created.columnId,
        taskId: created && created.taskObj && created.taskObj.id,
        responsibleId: details.responsibleId,
      });
      onDone();
    } catch (e) {
      if (!isPaywallError(e)) setError(t("project.task.subtasks.addFailed", "Could not add the subtask."));
      setBusy(false);
    }
  }

  function tabButton(id, label) {
    const active = tab === id;
    return (
      <button
        type="button"
        onClick={function () { setTab(id); setError(""); }}
        className={"cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors " + (active ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300" : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5")}
      >
        {label}
      </button>
    );
  }

  return (
    <ModalView
      title={t("project.task.subtasks.addTitle", "Add subtask")}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      smWidth="36rem"
      footer={tab === "create" ? (
        <Button rounded="xl" disabled={!name.trim() || busy || !projects || !projects.length} onClick={create}>
          {t("project.task.subtasks.create", "Create")}
        </Button>
      ) : null}
    >
      <div className="flex gap-2">
        {tabButton("search", t("project.task.subtasks.tabSearch", "Find task"))}
        {tabButton("create", t("project.task.subtasks.tabCreate", "Create task"))}
      </div>

      {error ? <p role="alert" className="mt-3 text-sm text-red-500">{error}</p> : null}

      {tab === "search" ? (
        <div className="mt-4">
          <div className="relative mb-2">
            <MdSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400 dark:text-slate-400" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={function (event) { setQuery(event.target.value); setError(""); }}
              placeholder={t("project.task.subtasks.searchPlaceholder", "Find an existing task")}
              className="w-full rounded-full border-0 bg-gray-100 py-1.5 pl-9 pr-9 text-sm text-gray-900 placeholder:text-gray-500 transition-colors duration-150 hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 dark:bg-gray-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:bg-gray-700"
            />
            {query ? (
              <button
                type="button"
                aria-label={t("common.clear", "Clear")}
                onClick={function () { setQuery(""); setError(""); }}
                className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-200/70 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <MdClose className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <ul className="flex h-[40vh] flex-col gap-1 overflow-y-auto">
            {candidates.map(function (item) {
              return (
                <li key={item.taskId || item.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={function () { link(item); }}
                    className="w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
                  >
                    <span className="block truncate text-sm">{item.taskName || item.name}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                      {[item.projectName, item.columnName].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="mt-4">
          <TaskCreateFields
            ref={nameRef}
            name={name}
            onNameChange={function (value) { setName(value); setError(""); }}
            dueDate={dueDate}
            dueTime={dueTime}
            onDueChange={function (date, time) { setDueDate(date); setDueTime(time || null); }}
            projectId={targetProjectId}
            details={details}
            onDetailsChange={setDetails}
          >
            <TaskSelectRow
              caption={t("project.task.subtasks.projectLabel", "Project")}
              value={targetProjectId}
              disabled={!projects}
              onChange={function (value) { setTargetProjectId(Number(value)); }}
            >
              {(projects || []).map(function (project) {
                return <option key={project.id} value={project.id}>{project.name}</option>;
              })}
            </TaskSelectRow>
          </TaskCreateFields>
          {failed ? <p className="mt-1 text-xs text-red-500">{t("project.task.projectMenu.loadFailed", "Could not load projects")}</p> : null}
        </div>
      )}
    </ModalView>
  );
}

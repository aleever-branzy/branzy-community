import React, { Suspense, lazy, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../../http/axios";
import BasicContext from "../../Context/BasicContext";
import Button from "../../Components/Button";
import Checkbox from "../../Components/Checkbox";
import useMyProjects from "../../Project/useMyProjects";
import RouteGroups from "../../Project/Task/Approval/RouteGroups";
import RouteStages, { FIELD } from "../../Project/Task/Approval/RouteStages";
import { DAY_OPTIONS, routePayload } from "../../Project/Task/Approval/approvalData";
import { TASK_PRIORITIES, TASK_PRIORITY_KEYS, TASK_PRIORITY_LABELS } from "../../utils/taskPriority";
import BackLink from "../BackLink";
import ExecutorsEditor from "./ExecutorsEditor";
import { CARD, useCardDraft } from "./formCards";
import { codeText, formErrorText, isTreeQuestion, questionFromForm, questionPayload, treeProblem } from "./formsData";

// Холст тянет свою библиотеку — грузим его только на шаге с деревом.
const TreeCanvas = lazy(function () { return import("./TreeCanvas"); });

const INPUT = FIELD + " min-w-0 px-3 py-1.5";
const SELECT = INPUT + " cursor-pointer pr-8";
const NO_EXECUTORS = { userIds: [], teamIds: [], responsibleUserId: null };

function memberName(member) {
  return [member.firstName, member.secondName].filter(Boolean).join(" ") || member.email || "—";
}

/** Этапы формы для редактора: имена берём из ответа сервера. */
function stagesFromRoute(route, users) {
  const tree = function (nodes) {
    return (nodes || []).map(function (node) {
      const user = users[String(node.userId)];
      return { userId: node.userId, name: user?.name || "—", userPic: user?.userPic, children: tree(node.children) };
    });
  };
  return (route || []).map(function (stage, index) {
    return { key: index, days: stage.days, members: tree(stage.members) };
  });
}

function formState(form, users) {
  return {
    name: form.name,
    description: form.description || "",
    projectId: form.projectId,
    projectName: form.projectName,
    columnId: form.columnId,
    priority: form.priority,
    termDays: form.termDays,
    enabled: form.enabled,
    // Вопросы прежних типов (текст, дата, файл) дерево не поддерживает.
    questions: form.questions.filter(isTreeQuestion).map(questionFromForm),
    stages: stagesFromRoute(form.route, users),
    executors: { ...NO_EXECUTORS, ...form.executors },
  };
}

function Section({ title, hint, children }) {
  return (
    <section className="mt-6 first:mt-0">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
      {hint ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function NameFields({ value, onChange, autoFocus }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <input value={value.name} maxLength={100} autoFocus={autoFocus} className={INPUT + " w-full"}
        aria-label={t("requestForms.name", "Form name")} placeholder={t("requestForms.name", "Form name")}
        onChange={function (event) { onChange({ ...value, name: event.target.value }); }} />
      <textarea value={value.description} rows={2} maxLength={4000} className={INPUT + " w-full resize-y"}
        aria-label={t("requestForms.description", "What this form is for")}
        placeholder={t("requestForms.description", "What this form is for")}
        onChange={function (event) { onChange({ ...value, description: event.target.value }); }} />
    </div>
  );
}

function TaskCard({ form, saved, projects, onChange }) {
  const { t } = useTranslation();
  const [columns, setColumns] = useState([]);
  const projectId = form.projectId;
  const options = projects || [];
  const foreignProject = saved.projectId && projects && !options.some(function (item) { return item.id === saved.projectId; });

  useEffect(function () {
    setColumns([]);
    if (!projectId) return undefined;
    let cancelled = false;
    rest.get(`/load_project_meta/${projectId}`)
      .then(function (response) { if (!cancelled) setColumns(response.data?.columnsMeta || []); })
      .catch(function () {});
    return function () { cancelled = true; };
  }, [projectId]);

  function row(label, control) {
    return (
      <label className="flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span className="w-24">{label}</span>
        {control}
      </label>
    );
  }

  return (
    <div className={CARD + " space-y-3"}>
      {row(t("requestForms.project", "Project"), (
        <select value={projectId || ""} className={SELECT}
          onChange={function (event) { onChange({ projectId: Number(event.target.value) || null, columnId: null }); }}>
          <option value="" disabled>{t("requestForms.chooseProject", "Choose a project")}</option>
          {foreignProject ? <option value={saved.projectId}>{saved.projectName || "—"}</option> : null}
          {options.map(function (item) { return <option key={item.id} value={item.id}>{item.name}</option>; })}
        </select>
      ))}
      {row(t("requestForms.column", "Column"), (
        <select value={form.columnId || ""} disabled={!projectId} className={SELECT}
          onChange={function (event) { onChange({ columnId: Number(event.target.value) || null }); }}>
          <option value="">{t("requestForms.firstColumn", "First column")}</option>
          {columns.map(function (column) { return <option key={column.id} value={column.id}>{column.name}</option>; })}
        </select>
      ))}
      {row(t("requestForms.targets.priority", "Priority"), (
        <select value={form.priority} className={SELECT}
          onChange={function (event) { onChange({ priority: Number(event.target.value) }); }}>
          {TASK_PRIORITIES.map(function (value) {
            return <option key={value} value={value}>{t(`project.task.priority.${TASK_PRIORITY_KEYS[value]}.label`, TASK_PRIORITY_LABELS[value])}</option>;
          })}
        </select>
      ))}
      {row(t("requestForms.term", "Term"), (
        <select value={form.termDays || ""} className={SELECT}
          onChange={function (event) { onChange({ termDays: Number(event.target.value) || null }); }}>
          <option value="">{t("requestForms.noTerm", "No term")}</option>
          {DAY_OPTIONS.map(function (days) {
            return <option key={days} value={days}>{t("approvals.send.workingDays", "{{count}} working days", { count: days })}</option>;
          })}
        </select>
      ))}
    </div>
  );
}

function RouteCard({ form, people, onChange }) {
  const [groups, setGroups] = useState([]);
  const nextKey = useRef(1000);
  const newKey = function () { return nextKey.current++; };

  useEffect(function () {
    rest.get("/approver_groups")
      .then(function (response) { setGroups(response.data?.groups || []); })
      .catch(function () {});
  }, []);

  return (
    <div className={CARD}>
      <RouteGroups groups={groups} onGroupsChange={setGroups} stages={form.stages}
        ready={form.stages.length > 0 && form.stages.every(function (stage) { return stage.members.length > 0; })}
        projectId={form.projectId} hasCompany
        onApply={function (group) {
          onChange({ stages: group.stages.map(function (stage) { return { key: newKey(), days: stage.days, members: stage.members }; }) });
        }} />
      <RouteStages stages={form.stages} people={people} localOnly minStages={0} newKey={newKey}
        onChange={function (next) {
          onChange(function (current) { return { stages: typeof next === "function" ? next(current.stages) : next }; });
        }} />
    </div>
  );
}

function ExecutorsCard({ form, people, teams, members, onChange }) {
  return (
    <div className={CARD}>
      <ExecutorsEditor value={form.executors} people={people} teams={teams} members={members}
        onChange={function (executors) { onChange({ executors }); }} />
    </div>
  );
}

/** То, что уйдёт на сервер: по этому же видно, есть ли несохранённые правки. */
function formPayload(form) {
  return {
    name: form.name.trim(),
    description: form.description,
    enabled: form.enabled,
    projectId: form.projectId,
    columnId: form.columnId,
    priority: form.priority,
    termDays: form.termDays,
    questions: form.questions.map(questionPayload),
    route: routePayload(form.stages),
    executors: form.executors,
  };
}

/** Только изменённые поля: чужой проект, например, повторно не отправляем. */
function formPatch(saved, draft) {
  const before = formPayload(saved);
  const after = formPayload(draft);
  const patch = {};
  Object.keys(after).forEach(function (key) {
    if (JSON.stringify(after[key]) !== JSON.stringify(before[key])) patch[key] = after[key];
  });
  if (patch.route) {
    // Этап без людей ничего не согласует — не сохраняем его.
    patch.route = routePayload(draft.stages.filter(function (stage) { return stage.members.length > 0; }));
  }
  if ("projectId" in patch) {
    Object.assign(patch, { projectId: after.projectId, columnId: after.columnId });
  }
  return patch;
}

const STEPS = [
  ["form", "Form"],
  ["questions", "Questions"],
  ["task", "Task"],
  ["approval", "Approval"],
  ["activate", "Activate"],
];

function Stepper({ step, onStep, locked }) {
  const { t } = useTranslation();
  return (
    <ol className="mt-4 flex flex-wrap items-center gap-2">
      {STEPS.map(function ([key, fallback], index) {
        const active = index === step;
        return (
          <li key={key}>
            <button type="button" disabled={locked && !active} aria-current={active ? "step" : undefined}
              onClick={function () { onStep(index); }}
              className={"flex cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm transition-colors disabled:cursor-default disabled:opacity-50 " +
                (active ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-slate-800 dark:text-indigo-300" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5")}>
              <span className={"flex h-6 w-6 items-center justify-center rounded-full text-xs " + (active ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200")}>{index + 1}</span>
              {t(`requestForms.steps.${key}`, fallback)}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

const EMPTY_FORM = {
  name: "", description: "", projectId: null, projectName: null, columnId: null, priority: 0,
  termDays: null, enabled: false, questions: [], stages: [], executors: NO_EXECUTORS,
};

/**
 * Мастер из пяти шагов поверх одного черновика. «Далее» сохраняет изменения;
 * новая форма создаётся на первом шаге.
 */
function FormWizard({ saved, isNew, step, onStep, projects, members, teams, companyName, onSave, onDone, onDelete }) {
  const { t } = useTranslation();
  const card = useCardDraft(saved, formPayload);
  const form = card.draft;
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isLast = step === STEPS.length - 1;

  useEffect(function () {
    if (!confirmDelete) return undefined;
    const timer = setTimeout(function () { setConfirmDelete(false); }, 4000);
    return function () { clearTimeout(timer); };
  }, [confirmDelete]);

  function change(patch) {
    card.setDraft(function (current) {
      return { ...current, ...(typeof patch === "function" ? patch(current) : patch) };
    });
  }

  const problem = !form.name.trim() ? "bad_name" : step > 0 ? treeProblem(form.questions) : "";
  const error = problem ? codeText(t, problem) : "";

  function next() {
    const forward = function () { if (isLast) onDone(); else onStep(step + 1); };
    if (!isNew && !card.dirty) { forward(); return; }
    setSaving(true);
    onSave(isNew ? { name: form.name.trim(), description: form.description } : formPatch(saved, form))
      .then(function (ok) {
        setSaving(false);
        if (!ok) return;
        card.reset();
        forward();
      });
  }

  const people = members.map(function (member) { return { userId: member.id, name: memberName(member), userPic: member.userPic }; });
  const enabledLabel = t("requestForms.enabled", "Accepting requests");

  return (
    <div className={step === 1 ? "" : "max-w-[860px]"}>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{companyName}</p>
      <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
        {isNew ? t("requestForms.create", "New request form") : saved.name}
      </h1>
      <Stepper step={step} onStep={onStep} locked={isNew} />

      <div className="mt-5">
        {step === 0 ? (
          <>
            <div className={CARD}>
              <NameFields value={form} autoFocus={isNew} onChange={function (value) { change({ name: value.name, description: value.description }); }} />
            </div>
            {isNew ? null : (
              <div className="mt-3">
                <Button rounded="xl" variant="danger" onClick={function () { if (confirmDelete) onDelete(); else setConfirmDelete(true); }}>
                  {confirmDelete ? t("requestForms.confirmDelete", "Delete? Click again") : t("requestForms.deleteForm", "Delete form")}
                </Button>
              </div>
            )}
          </>
        ) : null}

        {step === 1 ? (
          <Suspense fallback={<p className="text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Loading…")}</p>}>
            <TreeCanvas questions={form.questions}
              onChange={function (update) { change(function (current) { return { questions: update(current.questions) }; }); }} />
          </Suspense>
        ) : null}

        {step === 2 ? (
          <>
            <Section title={t("requestForms.taskSection", "Where the task goes")}>
              <TaskCard form={form} saved={saved} projects={projects} onChange={change} />
            </Section>
            <Section title={t("requestForms.executors", "Who does the task")}
              hint={t("requestForms.executorsHint", "They are added to the task once the request is approved.")}>
              <ExecutorsCard form={form} people={people} teams={teams} members={members} onChange={change} />
            </Section>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Section title={t("requestForms.route", "Approval")}
              hint={t("requestForms.routeHint", "Stages go one after another. Without stages the request becomes a task right away.")}>
              <RouteCard form={form} people={people} onChange={change} />
            </Section>
          </>
        ) : null}

        {step === 4 ? (
          <Section title={t("requestForms.activateTitle", "Turn the form on")}
            hint={t("requestForms.activateHint", "Once turned on, colleagues can send requests with this form.")}>
            <div className={CARD}>
              <Checkbox checked={form.enabled} className="py-1" inputClassName="h-5 w-5" ariaLabel={enabledLabel} label={enabledLabel}
                onChange={function (event) { change({ enabled: event.target.checked }); }} />
            </div>
          </Section>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {step > 0 ? <Button rounded="xl" variant="ghost" onClick={function () { onStep(step - 1); }}>{t("requestForms.back", "Back")}</Button> : null}
        <span className="ml-auto text-sm text-rose-500">{error}</span>
        <Button rounded="xl" disabled={saving || Boolean(error)} onClick={next}>
          {isLast ? t("requestForms.done", "Done") : t("requestForms.next", "Next")}
        </Button>
      </div>
    </div>
  );
}

/** Настройка одной формы заявки. formId: число или "new". */
export default function FormEditor({ formId, members, teams, companyName, onBack, onCreated }) {
  const { t } = useTranslation();
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  const { projects } = useMyProjects(true);
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [step, setStep] = useState(0);
  const isNew = formId === "new";
  // Только что созданную форму уже получили в ответе — повторно не грузим.
  const loadedId = useRef(null);

  useEffect(function () {
    if (formId === "new") { setForm(null); setStep(0); loadedId.current = null; return undefined; }
    if (String(loadedId.current) === String(formId)) return undefined;
    let cancelled = false;
    setForm(null);
    setStep(0);
    setLoadError("");
    rest.get(`/request_forms/${formId}`)
      .then(function (response) {
        if (cancelled) return;
        loadedId.current = formId;
        setForm(formState(response.data.form, response.data.users || {}));
      })
      .catch(function (failure) { if (!cancelled) setLoadError(formErrorText(t, failure)); });
    return function () { cancelled = true; };
  }, [formId, t]);

  function report(failure) {
    const text = formErrorText(t, failure);
    if (text) showSnackbar(text);
    return false;
  }

  /** Сохраняет только присланные поля; новую форму создаёт. true — сервер принял. */
  function save(patch) {
    return rest.post(isNew ? "/request_forms" : `/request_forms/${formId}`, patch)
      .then(function (response) {
        const data = response.data.form;
        setForm(formState(data, response.data.users || {}));
        if (isNew) {
          loadedId.current = data.id;
          onCreated(data.id);
        }
        return true;
      })
      .catch(report);
  }

  const back = <BackLink label={t("requestForms.formsTitle", "Request forms")} onClick={onBack} />;
  if (!isNew && !form) {
    return (
      <div>
        {back}
        <p className={"mt-6 text-sm " + (loadError ? "text-rose-600 dark:text-rose-300" : "text-slate-500 dark:text-slate-400")}>
          {loadError || t("people.states.loading", "Loading…")}
        </p>
      </div>
    );
  }

  return (
    <div>
      {back}
      <FormWizard saved={form || EMPTY_FORM} isNew={isNew} step={step} onStep={setStep} projects={projects}
        members={members} teams={teams} companyName={companyName} onSave={save} onDone={onBack}
        onDelete={function () { rest.delete(`/request_forms/${formId}`).then(onBack).catch(report); }} />
    </div>
  );
}

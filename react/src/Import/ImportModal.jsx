import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";
import Button from "../Components/Button";
import Checkbox from "../Components/Checkbox";
import ModalView from "../Components/ModalView";
import BasicContext from "../Context/BasicContext";
import { extractErrorText, isPaywallError } from "../utils/errorText";

const INPUT =
  "min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
const MUTED = "text-sm text-slate-500 dark:text-slate-400";
const HEADING = "mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100";
const POLL_MS = 3000;
const BUSY = ["queued", "running", "rolling_back"];

const FIELDS = [
  ["name", "Task name"],
  ["section", "Section / status"],
  ["assignee", "Assignee"],
  ["assigneeEmail", "Assignee email"],
  ["collaborators", "Collaborators"],
  ["startDate", "Start date"],
  ["dueDate", "Due date"],
  ["completedAt", "Completed at"],
  ["tags", "Tags"],
  ["description", "Description"],
  ["parent", "Parent task"],
  ["priority", "Priority"],
  ["id", "Source ID"],
];

const WARNINGS = {
  no_name: "Row without a task name was skipped",
  name_truncated: "Task name was shortened to 200 characters",
  duplicate_id: "Repeated source ID",
  bad_date: "Date was not recognized",
  start_after_due: "Start date is after due date and was dropped",
  unknown_priority: "Unknown priority",
  ambiguous_parent: "Several tasks match the parent name; the first one was used",
  parent_not_found: "Parent task was not found",
  parent_cycle: "Tasks are parents of each other",
};

const FILE_ERRORS = {
  empty_file: "The file is empty",
  file_too_large: "The file is larger than 5 MB",
  not_csv: "This is not a CSV file",
  no_rows: "There is nothing to import. Check the task name column.",
  too_many_rows: "The file has more than 3000 rows. Split it into parts.",
  too_many_sections: "Too many sections. Check the section column.",
  no_project_name: "Enter a project name",
  import_running: "Another import is still running",
  queue_unavailable: "The import service is unavailable. Try later.",
};

function Warnings({ items, total }) {
  const { t } = useTranslation();
  if (!total) return null;
  return (
    <details className="rounded-lg border border-amber-200 p-3 dark:border-amber-800/60">
      <summary className="cursor-pointer text-sm font-medium text-amber-700 dark:text-amber-300">
        {t("taskImport.warningsTitle", "Remarks")}: {total}
      </summary>
      <ul className={"mt-2 max-h-40 space-y-1 overflow-y-auto " + MUTED}>
        {items.map((item, index) => (
          <li key={index}>
            {t("taskImport.line", "Row")} {item.line}: {t("taskImport.warnings." + item.code, WARNINGS[item.code] || item.code)}
            {item.value ? " — " + item.value : ""}
          </li>
        ))}
      </ul>
    </details>
  );
}

function personTitle(person) {
  return [person.name, person.email].filter(Boolean).join(" · ");
}

/**
 * Импорт задач из CSV и CSV-экспортов Asana и Jira: файл → сопоставление → импорт → отчёт.
 * project = {id, name} добавляет задачи в этот проект, без него создаётся новый.
 */
export default function ImportModal({ project, onBack, onClose }) {
  const { t } = useTranslation();
  const { showSnackbar, refreshSidebarProjects } = useContext(BasicContext) || {};
  const [file, setFile] = useState(null);
  const [projectName, setProjectName] = useState("");
  const [preview, setPreview] = useState(null);
  const [sections, setSections] = useState({});
  const [people, setPeople] = useState({});
  const [completedToDone, setCompletedToDone] = useState(true);
  const [keepExtra, setKeepExtra] = useState(true);
  const [batch, setBatch] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const previewRequest = useRef(0);

  const projectId = project ? Number(project.id) : null;

  const fail = useCallback(
    (error) => {
      if (isPaywallError(error)) return;
      const code = error && error.response && error.response.data && error.response.data.error;
      const text = FILE_ERRORS[code]
        ? t("taskImport.errors." + code, FILE_ERRORS[code])
        : extractErrorText(error, t("taskImport.errors.generic", "Import failed. Try again."));
      if (typeof showSnackbar === "function") showSnackbar(text, "error");
    },
    [showSnackbar, t],
  );

  useEffect(
    function () {
      rest
        .get("/import/batches", { params: projectId ? { projectId } : {} })
        .then((response) => setHistory(Array.isArray(response.data) ? response.data : []))
        .catch(() => setHistory([]));
    },
    [projectId],
  );

  const batchId = batch ? batch.id : null;
  const batchBusy = Boolean(batch && BUSY.includes(batch.status));

  useEffect(
    function () {
      if (!batchBusy) return undefined;
      const timer = setInterval(function () {
        rest
          .get("/import/batches/" + batchId)
          .then(function (response) {
            setBatch(response.data);
            if (!BUSY.includes(response.data.status) && typeof refreshSidebarProjects === "function") {
              refreshSidebarProjects();
            }
          })
          .catch(function () {});
      }, POLL_MS);
      return () => clearInterval(timer);
    },
    [batchId, batchBusy, refreshSidebarProjects],
  );

  function formData(targetFile, options) {
    const form = new FormData();
    form.append("file", targetFile);
    form.append("options", JSON.stringify({ projectId, ...options }));
    return form;
  }

  async function loadPreview(targetFile, options) {
    const request = ++previewRequest.current;
    setBusy(true);
    try {
      const { data } = await rest.post("/import/preview", formData(targetFile, options || {}));
      if (request !== previewRequest.current) return;
      setPreview(data);
      setSections((previous) =>
        Object.fromEntries(
          data.sections.map((section) => [
            section.name,
            previous[section.name] || {
              columnId: section.columnId || null,
              finished: /^(done|completed?|готово|выполнено|сделано)$/i.test(section.name.trim()),
            },
          ]),
        ),
      );
      setPeople((previous) =>
        Object.fromEntries(
          data.people.map((person) => [
            person.key,
            person.key in previous ? previous[person.key] : person.userId || null,
          ]),
        ),
      );
    } catch (error) {
      if (request === previewRequest.current) fail(error);
    } finally {
      if (request === previewRequest.current) setBusy(false);
    }
  }

  function chooseFile(event) {
    const next = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!next) return;
    setFile(next);
    setPreview(null);
    setSections({});
    setPeople({});
    if (!projectName) setProjectName(next.name.replace(/\.[^.]+$/, "").slice(0, 200));
    loadPreview(next);
  }

  // Смена разделителя, формата даты или столбца меняет секции и людей — перечитываем файл.
  function reparse(patch) {
    const options = {
      delimiter: preview.delimiter,
      dateFormat: preview.dateFormat,
      mapping: preview.mapping,
      ...patch,
    };
    // Новый разделитель — другие столбцы, сопоставление угадываем заново.
    if (patch.delimiter) delete options.mapping;
    loadPreview(file, options);
  }

  async function start() {
    setBusy(true);
    try {
      const { data } = await rest.post(
        "/import/start",
        formData(file, {
          projectName,
          delimiter: preview.delimiter,
          dateFormat: preview.dateFormat,
          mapping: preview.mapping,
          sections,
          people: Object.fromEntries(Object.entries(people).filter(([, id]) => id)),
          completedToDone,
          keepExtra,
        }),
      );
      setBatch(data);
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!confirmUndo) {
      setConfirmUndo(true);
      return;
    }
    setConfirmUndo(false);
    setBusy(true);
    try {
      const { data } = await rest.post("/import/batches/" + batch.id + "/rollback");
      setBatch(data);
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  function statusText(item) {
    const labels = {
      queued: "Waiting in the queue…",
      running: "Importing…",
      done: "Done",
      failed: "Stopped with an error",
      rolling_back: "Undoing…",
      rolled_back: "Undone",
    };
    return t("taskImport.status." + item.status, labels[item.status] || item.status);
  }

  function renderFileStep() {
    return (
      <div className="space-y-4">
        <p className={MUTED}>
          {t(
            "taskImport.intro",
            "Any table saved as CSV with a header row. Asana: project menu → Export/Print → CSV. Jira: issue list → Export → CSV (all fields). Up to 5 MB and 3000 rows; attachments are not transferred.",
          )}
        </p>
        <label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-sm font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-600 dark:text-slate-200">
          <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={chooseFile} />
          {file ? file.name : t("taskImport.chooseFile", "Choose a file")}
        </label>
        {busy ? <p className={MUTED}>{t("taskImport.reading", "Reading the file…")}</p> : null}
        {history.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.history", "Previous imports")}</h3>
            <ul className="space-y-1">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setBatch(item)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span className="min-w-0 flex-1 truncate">{item.fileName} → {item.projectName}</span>
                    <span className={MUTED}>{statusText(item)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  function renderMappingStep() {
    const counts = preview.counts;
    return (
      <div className={"space-y-5 " + (busy ? "pointer-events-none opacity-60" : "")}>
        <p className={MUTED}>
          {file.name} · {t("taskImport.counts.tasks", "tasks")}: {counts.tasks} · {t("taskImport.counts.subtasks", "subtasks")}: {counts.subtasks} · {t("taskImport.counts.completed", "completed")}: {counts.completed} · {t("taskImport.counts.tags", "tags")}: {counts.tags}
        </p>

        {project ? null : (
          <div>
            <h3 className={HEADING}>{t("taskImport.projectName", "New project name")}</h3>
            <input className={INPUT} maxLength={200} value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </div>
        )}

        <div>
          <h3 className={HEADING}>{t("taskImport.fileColumns", "File columns")}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={MUTED}>
              {t("taskImport.delimiter", "Delimiter")}
              <select className={INPUT} value={preview.delimiter} onChange={(e) => reparse({ delimiter: e.target.value })}>
                <option value=",">,</option>
                <option value=";">;</option>
                <option value={"\t"}>Tab</option>
                <option value="|">|</option>
              </select>
            </label>
            <label className={MUTED}>
              {t("taskImport.dateFormat", "Date format")}
              <select className={INPUT} value={preview.dateFormat} onChange={(e) => reparse({ dateFormat: e.target.value })}>
                <option value="ymd">2026-12-31</option>
                <option value="dmy">31.12.2026</option>
                <option value="mdy">12/31/2026</option>
              </select>
            </label>
            {FIELDS.map(([field, label]) => (
              <label key={field} className={MUTED}>
                {t("taskImport.fields." + field, label)}
                <select
                  className={INPUT}
                  value={preview.mapping[field] || ""}
                  onChange={(e) => reparse({ mapping: { ...preview.mapping, [field]: e.target.value } })}
                >
                  <option value="">—</option>
                  {preview.headers.map((header) => (
                    <option key={header} value={header}>{header}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>

        {preview.sample.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.sample", "First tasks")}</h3>
            <ul className={"space-y-1 " + MUTED}>
              {preview.sample.map((row, index) => (
                <li key={index} className="truncate">
                  <span className="text-slate-900 dark:text-slate-100">{row.name}</span>
                  {[row.section, row.dueDate, row.parent && "↳ " + row.parent].filter(Boolean).map((part) => " · " + part)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {preview.sections.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.sections", "Sections → columns")}</h3>
            <div className="space-y-2">
              {preview.sections.map(({ name }) => {
                const choice = sections[name] || {};
                const set = (patch) => setSections((all) => ({ ...all, [name]: { ...all[name], ...patch } }));
                return (
                  <div key={name} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                    {project ? (
                      <select
                        className={INPUT + " !w-48"}
                        value={choice.columnId || ""}
                        onChange={(e) => set({ columnId: Number(e.target.value) || null })}
                      >
                        <option value="">{t("taskImport.newColumn", "New status")}</option>
                        {preview.columns.map((column) => (
                          <option key={column.id} value={column.id}>{column.name}</option>
                        ))}
                      </select>
                    ) : null}
                    {choice.columnId ? null : (
                      <Checkbox
                        label={t("taskImport.finishedColumn", "Done status")}
                        checked={choice.finished}
                        onChange={(e) => set({ finished: e.target.checked })}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {preview.people.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.people", "Match people")}</h3>
            <p className={"mb-2 " + MUTED}>
              {t(
                "taskImport.peopleHint",
                "You can choose company colleagues and project members. Unmatched names stay in the task description; invitations are not sent.",
              )}
            </p>
            <div className="space-y-2">
              {preview.people.map((person) => (
                <div key={person.key} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm">{personTitle(person)} ({person.count})</span>
                  <select
                    className={INPUT + " !w-56"}
                    value={people[person.key] || ""}
                    onChange={(e) => setPeople((all) => ({ ...all, [person.key]: Number(e.target.value) || null }))}
                  >
                    <option value="">{t("taskImport.nobody", "Do not assign")}</option>
                    {preview.candidates.map((user) => (
                      <option key={user.id} value={user.id}>{user.fullName || user.email}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <Checkbox
          label={t("taskImport.completedToDone", "Move completed tasks to the Done column")}
          checked={completedToDone}
          onChange={(e) => setCompletedToDone(e.target.checked)}
        />
        <Checkbox
          label={t("taskImport.keepExtra", "Keep other columns in the task description")}
          checked={keepExtra}
          onChange={(e) => setKeepExtra(e.target.checked)}
        />
        <Warnings items={preview.warnings} total={preview.warningsTotal} />
      </div>
    );
  }

  function renderReport() {
    const report = batch.report || {};
    const rows = [
      ["created", "Tasks created", report.created],
      ["subtasks", "of them subtasks", report.subtasks],
      ["skippedExisting", "Skipped: imported earlier", report.skippedExisting],
      ["columnsCreated", "Columns created", report.columnsCreated],
      ["labelsCreated", "Tags created", report.labelsCreated],
    ];
    return (
      <div className="space-y-4">
        <p className="text-sm font-semibold">
          {statusText(batch)} · {batch.projectName}
        </p>
        {report.error === "queue_unavailable" ? (
          <p className="text-sm text-rose-600 dark:text-rose-300">
            {t("taskImport.errors.queue_unavailable", "The import service is unavailable. Undo this import and try later.")}
          </p>
        ) : null}
        {batchBusy ? (
          <>
            <progress className="h-2 w-full accent-indigo-600" max={batch.total || 1} value={batch.status === "running" ? batch.processed : undefined} />
            <p className={MUTED}>{t("taskImport.canClose", "You can close this window, the work will continue.")}</p>
          </>
        ) : null}
        <dl className="space-y-1">
          {rows.map(([key, label, value]) => (
            <div key={key} className="flex justify-between gap-3 text-sm">
              <dt className="text-slate-500 dark:text-slate-400">{t("taskImport.report." + key, label)}</dt>
              <dd className="font-medium">{value || 0}</dd>
            </div>
          ))}
        </dl>
        {report.unmatchedPeople && report.unmatchedPeople.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.unmatched", "Not matched")}</h3>
            <p className={MUTED}>{report.unmatchedPeople.map(personTitle).join(", ")}</p>
          </div>
        ) : null}
        {report.nonMembers && report.nonMembers.length ? (
          <div>
            <h3 className={HEADING}>{t("taskImport.nonMembers", "Added to tasks but not to the project")}</h3>
            <p className={MUTED}>{report.nonMembers.map((user) => user.fullName || user.email).join(", ")}</p>
          </div>
        ) : null}
        <Warnings items={report.warnings || []} total={report.warningsTotal} />
        {!batchBusy && batch.status !== "rolled_back" && !batch.projectDeleted ? (
          <Button variant="danger" disabled={busy} onClick={undo}>
            {confirmUndo
              ? t("taskImport.undoConfirm", "Delete everything this import created?")
              : t("taskImport.undo", "Undo import")}
          </Button>
        ) : null}
      </div>
    );
  }

  const canOpen = batch && batch.status === "done" && !batch.projectDeleted;
  let footer = null;
  if (canOpen) {
    footer = (
      <Button onClick={() => window.location.assign("/web_app/tasks?project=" + batch.projectId)}>
        {t("taskImport.openProject", "Open project")}
      </Button>
    );
  } else if (!batch && !preview && onBack) {
    footer = (
      <Button variant="secondary" onClick={onBack}>
        {t("taskImport.back", "Back")}
      </Button>
    );
  } else if (!batch && preview) {
    footer = (
      <Button disabled={busy || !preview.counts.tasks || (!project && !projectName.trim())} onClick={start}>
        {t("taskImport.start", "Import")}
      </Button>
    );
  }

  return (
    <ModalView
      title={t("taskImport.title", "Import tasks")}
      footer={footer}
      closeOnBackdrop={false}
      smWidth="44rem"
      onClose={onClose}
    >
      {batch ? renderReport() : preview ? renderMappingStep() : renderFileStep()}
    </ModalView>
  );
}

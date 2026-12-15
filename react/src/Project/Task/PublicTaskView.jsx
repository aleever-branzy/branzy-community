import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import rest from "../../http/axios";
import BlockEditor from "../../Components/BlockEditor/BlockEditor";
import PriorityIconInline from "../Components/PriorityComponent";

function formatDate(rawDate) {
  if (!rawDate) return "";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString();
}

export default function PublicTaskView() {
  const { publicName } = useParams();
  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(
    function () {
      let cancelled = false;
      setLoading(true);
      setFailed(false);
      setTask(null);

      if (!publicName) {
        setLoading(false);
        setFailed(true);
        return function () {};
      }

      rest
        .get("/public/task/" + encodeURIComponent(publicName))
        .then(function (rsp) {
          if (!cancelled) setTask(rsp.data && rsp.data.task ? rsp.data.task : null);
        })
        .catch(function () {
          if (!cancelled) setFailed(true);
        })
        .finally(function () {
          if (!cancelled) setLoading(false);
        });

      return function () {
        cancelled = true;
      };
    },
    [publicName],
  );

  if (loading) {
    return <PublicTaskShell>Загрузка задачи…</PublicTaskShell>;
  }

  if (failed || !task) {
    return (
      <PublicTaskShell>
        <div className="text-center">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Задача недоступна
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Ссылка устарела или доступ к задаче был отключён.
          </p>
        </div>
      </PublicTaskShell>
    );
  }

  const description = task.description || {};
  const dateTo = formatDate(task.dateTo);

  return (
    <PublicTaskShell>
      <article className="mx-auto w-full max-w-4xl rounded-2xl bg-white p-5 shadow-sm sm:p-8 dark:bg-gray-900">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {task.name}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {task.columnName ? (
            <span
              className={[
                "inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ring-1",
                task.isFinished
                  ? "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-800"
                  : "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-gray-800 dark:text-slate-200 dark:ring-slate-700",
              ].join(" ")}
            >
              {task.columnName}
            </span>
          ) : null}

          <PriorityIconInline priority={task.priority} />

          {dateTo ? (
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-gray-800 dark:text-slate-200 dark:ring-slate-700">
              До {dateTo}
            </span>
          ) : null}
        </div>

        <div className="mt-5">
          <BlockEditor
            content={description.content || ""}
            contentJson={description.contentJson || null}
            editable={false}
            autofocus={false}
          />
        </div>
      </article>
    </PublicTaskShell>
  );
}

function PublicTaskShell({ children }) {
  return (
    <main className="min-h-screen bg-slate-50 px-3 py-6 text-slate-900 sm:px-6 sm:py-10 dark:bg-gray-950 dark:text-slate-100">
      <div className="mx-auto mb-4 flex max-w-4xl items-center gap-2 px-1 text-sm font-semibold text-indigo-600 dark:text-indigo-300">
        <img
          src={`${import.meta.env.BASE_URL}images/branzy_logo.svg`}
          alt=""
          aria-hidden="true"
          className="h-6 w-6 rounded-md object-cover"
        />
        Branzy
      </div>
      {children}
    </main>
  );
}

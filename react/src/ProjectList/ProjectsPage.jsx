import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import { MdTaskAlt } from "react-icons/md";
import Avatar, { getInitials } from "../Components/Avatar";
import { useProject } from "../Project/ProjectContext";
import rest from "../http/axios";

export default function ProjectsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setProjectId } = useProject();
  const [projects, setProjects] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(function () {
    let active = true;
    setStatus("loading");
    rest.get("/load_project_list", { params: { accepted_only: true } })
      .then(function (response) {
        if (!active) return;
        setProjects(Array.isArray(response.data) ? response.data : []);
        setStatus("ready");
      })
      .catch(function () {
        if (active) setStatus("error");
      });
    return function () { active = false; };
  }, [attempt]);

  function openProject(id, settings) {
    setProjectId(id);
    navigate((settings ? "/web_app/project-settings?tab=general&project=" : "/web_app/tasks?project=") + encodeURIComponent(id));
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-8 sm:px-9 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{t("projectsPage.title")}</h1>
      {status === "loading" ? (
        <p className="mt-8 text-sm text-slate-500 dark:text-slate-400" role="status">{t("projectsPage.loading")}</p>
      ) : status === "error" ? (
        <div className="mt-8 text-sm text-slate-500 dark:text-slate-400" role="alert">
          <p>{t("projectsPage.error")}</p>
          <button type="button" className="mt-2 font-semibold text-indigo-600 hover:underline dark:text-indigo-400" onClick={function () { setAttempt(function (value) { return value + 1; }); }}>{t("projectsPage.retry")}</button>
        </div>
      ) : projects.length === 0 ? (
        <p className="mt-8 text-sm text-slate-500 dark:text-slate-400">{t("projectsPage.empty")}</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map(function (project) {
            const name = String(project.name || "").trim() || t("projectsPage.unnamed");
            return (
              <div key={project.id} className="relative rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-indigo-300 hover:shadow-md dark:border-white/10 dark:bg-slate-800/50 dark:hover:border-indigo-400/50">
                <button type="button" onClick={function () { openProject(project.id, false); }} className="flex min-h-28 w-full items-center gap-4 rounded-2xl p-5 pr-14 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
                  {project.isMyTasks ? (
                    <MdTaskAlt className="h-12 w-12 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
                  ) : (
                    <Avatar src={project.imgUrl} alt={name} fallback={getInitials(name)} size={48} />
                  )}
                  <span className="min-w-0 break-words text-base font-semibold text-slate-900 dark:text-white">{name}</span>
                </button>
                <button type="button" onClick={function () { openProject(project.id, true); }} aria-label={t("projectsPage.settingsFor", { name: name })} title={t("projectsPage.settings")} className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/10 dark:hover:text-white">
                  <EllipsisVerticalIcon className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

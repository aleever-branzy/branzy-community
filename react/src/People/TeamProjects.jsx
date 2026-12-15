import React, { useCallback, useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckIcon, PlusIcon } from "@heroicons/react/24/outline";
import BasicContext from "../Context/BasicContext";
import Avatar, { getInitials } from "../Components/Avatar";
import Button from "../Components/Button";
import ModalView from "../Components/ModalView";
import rest from "../http/axios";
import { useTeams } from "./teamsStore";

function errorMessage(error, fallback) {
  return (error && error.response && error.response.data && error.response.data.message) || fallback;
}

/**
 * Вкладка «Проекты» команды. Пока проект привязан, состав команды повторяется в
 * нём. Видны только те проекты, в которых состоите вы сами.
 */
export default function TeamProjects({ teamId, canLink }) {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  var { version } = useTeams();
  var [projects, setProjects] = useState(null);
  var [failed, setFailed] = useState(false);
  var [options, setOptions] = useState(null);
  var [picked, setPicked] = useState([]);
  var [busy, setBusy] = useState(false);

  var load = useCallback(function () {
    return rest.get("/teams/" + teamId + "/projects")
      .then(function (response) { setProjects(response.data.projects); setFailed(false); })
      .catch(function () { setFailed(true); });
  }, [teamId]);

  useEffect(function () { load(); }, [load, version]);

  function genericError(error) {
    showSnackbar(errorMessage(error, t("people.teams.errors.generic", "Не удалось выполнить действие")), "error");
  }

  function openPicker() {
    rest.get("/load_project_list", { params: { accepted_only: true } })
      .then(function (response) {
        var linked = new Set((projects || []).map(function (item) { return item.id; }));
        setPicked([]);
        setOptions(response.data.filter(function (item) { return !item.isMyTasks && !linked.has(item.id); }));
      })
      .catch(genericError);
  }

  function toggle(id) {
    setPicked(function (current) {
      return current.indexOf(id) === -1 ? current.concat([id]) : current.filter(function (value) { return value !== id; });
    });
  }

  function linkPicked() {
    if (!picked.length || busy) return;
    setBusy(true);
    var chain = Promise.resolve();
    picked.forEach(function (projectId) {
      chain = chain.then(function () { return rest.post("/teams/" + teamId + "/projects", { projectId: projectId }); });
    });
    chain
      .then(function () {
        showSnackbar(t("people.teams.projects.linked", "Проекты привязаны"), "success");
        setOptions(null);
      })
      .catch(genericError)
      .finally(function () { setBusy(false); load(); });
  }

  function unlink(project) {
    if (busy) return;
    setBusy(true);
    rest.delete("/teams/" + teamId + "/projects/" + project.id)
      .then(function () {
        showSnackbar(t("people.teams.projects.unlinked", "Проект отвязан, участники в нём остались"), "success");
        return load();
      })
      .catch(genericError)
      .finally(function () { setBusy(false); });
  }

  if (failed) {
    return <p className="mt-6 text-sm text-rose-600 dark:text-rose-300">{t("people.states.error", "Не удалось загрузить раздел")}</p>;
  }
  if (!projects) {
    return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{t("people.states.loading", "Загрузка…")}</p>;
  }

  return <section className="mt-6">
    <div className="flex items-center gap-3">
      <h2 className="min-w-0 flex-1 text-base font-semibold text-slate-900 dark:text-white">{t("people.teams.projects.title", "Проекты")} · {projects.length}</h2>
      {canLink ? <Button rounded="xl" variant="secondary" onClick={openPicker}><PlusIcon className="h-4 w-4" aria-hidden="true" />{t("people.teams.projects.link", "Привязать проект")}</Button> : null}
    </div>
    <ul className="mt-3 divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white/80 dark:divide-white/10 dark:border-slate-700/60 dark:bg-slate-800/60">
      {projects.length === 0 ? <li className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t("people.teams.projects.empty", "Нет привязанных проектов, к которым у вас есть доступ")}</li> : null}
      {projects.map(function (project) {
        return <li key={project.id} className="flex items-center gap-3 px-4 py-2.5">
          <button type="button" onClick={function () { navigate("/web_app/tasks?project=" + project.id); }} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
            <Avatar src={project.projectPic} alt={project.name} fallback={getInitials(project.name)} size={32} />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-100">{project.name}</span>
          </button>
          {canLink ? <Button rounded="xl" variant="secondary" disabled={busy} onClick={function () { unlink(project); }}>{t("people.teams.projects.unlink", "Отвязать")}</Button> : null}
        </li>;
      })}
    </ul>

    {options ? <ModalView
      title={t("people.teams.projects.link", "Привязать проект")}
      closeLabel={t("people.teams.add.cancel", "Назад")}
      onClose={function () { setOptions(null); }}
      maxWidthClass="max-w-lg"
      footer={<Button rounded="xl" disabled={!picked.length || busy} onClick={linkPicked}>{t("people.teams.projects.submit", "Привязать")}{picked.length ? " · " + picked.length : ""}</Button>}
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t("people.teams.projects.hint", "Все участники команды сразу получат доступ к проекту. Дальше состав команды будет повторяться в нём.")}</p>
      <div className="max-h-80 overflow-y-auto">
        {options.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">{t("people.teams.projects.nothingToLink", "Нет проектов, которые можно привязать")}</p> : null}
        {options.map(function (project) {
          var selected = picked.indexOf(project.id) !== -1;
          return <button key={project.id} type="button" role="checkbox" aria-checked={selected} onClick={function () { toggle(project.id); }} className={"mb-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " + (selected ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30" : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")}>
            <Avatar src={project.imgUrl} alt={project.name} fallback={getInitials(project.name)} size={32} />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-slate-100">{project.name}</span>
            {selected ? <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"><CheckIcon className="h-4 w-4" /></span> : null}
          </button>;
        })}
      </div>
    </ModalView> : null}
  </section>;
}

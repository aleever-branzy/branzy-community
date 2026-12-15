import React, { useState, useContext } from "react";
import { useTranslation } from "react-i18next";
import { MdCheck as CheckIcon, MdEdit as EditIcon } from "react-icons/md";
import ProjectImage from "./ProjectImage";
import AppContext from "../../../Context/AppContext";
import rest from "../../../http/axios"; // для ExitProject
import Button from "../../../Components/Button";
import ModalView from "../../../Components/ModalView";
import ImportModal from "../../../Import/ImportModal";

import { useSettings } from "../SettingsTabView";

export default function GeneralSettings() {
  const {
    projectId,
    projectName,
    projectPic,
    adoptProjectPic,
    isProjectOwner,
  } = useSettings();

  return (
    <div className="space-y-4 p-8">
      <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/40">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="w-full shrink-0 self-center sm:w-56 sm:self-start">
            <ProjectImage
              embedded
              projectPic={projectPic}
              projectId={projectId}
              adoptProjectPicEvent={adoptProjectPic}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {"ID: " + String(projectId || "")}
            </p>
            <div className="mt-2 space-y-4">
              <ProjectName embedded />
            </div>
          </div>
        </div>
      </section>
      <ImportTasks projectId={projectId} projectName={projectName} />
      <ExitProject projectId={projectId} />
      {isProjectOwner && (
        <DeleteProject
          projectId={projectId}
          projectName={projectName}
          isProjectOwner={isProjectOwner}
        />
      )}
    </div>
  );
}

function ImportTasks({ projectId, projectName }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900/40">
      <div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          {t("taskImport.title", "Import tasks")}
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("taskImport.settingsHint", "Add tasks to this project from CSV, Asana or Jira.")}
        </p>
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t("taskImport.chooseFile", "Choose a file")}
      </Button>
      {open ? (
        <ImportModal
          project={{ id: projectId, name: projectName }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </section>
  );
}

function DeleteProject(props) {
  const { t } = useTranslation();
  const { showSnackbar } = useSettings();
  const { projectId, projectName, isProjectOwner } = props;
  const [showModal, setShowModal] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const expectedName = String(projectName || "").trim();
  const isConfirmEnabled =
    !isDeleting && expectedName.length > 0 && confirmName.trim() === expectedName;

  if (!isProjectOwner) {
    return null;
  }

  function closeModal() {
    if (isDeleting) {
      return;
    }
    setShowModal(false);
  }

  function removeProject() {
    if (!isConfirmEnabled) {
      return;
    }
    setIsDeleting(true);
    rest
      .post("/delete_project", {
        projectId: projectId,
        projectName: confirmName.trim(),
      })
      .then(function (response) {
        var redirectPath =
            response &&
          response.data &&
          typeof response.data.redirect === "string" &&
          response.data.redirect
            ? response.data.redirect
            : "/web_app/tasks";
        window.location.href = redirectPath;
      })
      .catch(function (error) {
        var errMessage =
          (error &&
            error.response &&
            error.response.data &&
            error.response.data.message) ||
          t("project.settings.general.deleteProject.errors.default", "Failed to delete project");
        showSnackbar(errMessage, "error");
      })
      .finally(function () {
        setIsDeleting(false);
      });
  }

  return (
    <section className="rounded-2xl border border-red-200 bg-red-50 p-4 shadow-sm transition-colors duration-200 dark:border-red-900/70 dark:bg-red-950/20">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h2 className="mb-2 text-xl font-bold text-red-700 transition-colors duration-200 dark:text-red-300">
            {t("project.settings.general.deleteProject.title", "Delete project")}
          </h2>
          <p className="text-sm text-red-700/90 transition-colors duration-200 dark:text-red-200">
            {t("project.settings.general.deleteProject.description", "The project will immediately disappear from all user lists. After 30 days it will be permanently removed and cannot be restored.")}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600 md:justify-self-end"
          onClick={function () {
            setConfirmName("");
            setShowModal(true);
          }}
          disabled={isDeleting}
        >
          {t("project.settings.general.deleteProject.button", "Delete project")}
        </button>
      </div>

      {showModal && (
        <ModalView
          title={t("project.settings.general.deleteProject.modal.title", "Confirm project deletion")}
          closeLabel={t("project.settings.general.deleteProject.modal.cancel", "Cancel")}
          closeOnBackdrop={!isDeleting}
          onClose={closeModal}
          footer={
            <button
              type="button"
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-700 dark:hover:bg-red-600"
              onClick={removeProject}
              disabled={!isConfirmEnabled}
            >
              {isDeleting
                ? t("project.settings.general.deleteProject.modal.pending", "Deleting...")
                : t("project.settings.general.deleteProject.modal.confirm", "Confirm deletion")}
            </button>
          }
        >
          <div className="space-y-3 text-sm">
            <p className="text-slate-700 transition-colors duration-200 dark:text-slate-300">
              {t("project.settings.general.deleteProject.modal.description", "This action is irreversible. Type the exact project name to confirm.")}
            </p>
            <p className="text-xs text-slate-600 transition-colors duration-200 dark:text-slate-400">
              {t("project.settings.general.deleteProject.modal.inputHint", { defaultValue: "Enter project name: {{projectName}}",
                projectName: expectedName,
              })}
            </p>
            <input
              type="text"
              value={confirmName}
              onChange={function (event) {
                setConfirmName(event.target.value);
              }}
              placeholder={t(
                "project.settings.general.deleteProject.modal.inputPlaceholder", "Project name",
              )}
              className="w-full rounded-xl border border-gray-300 bg-slate-50 px-3 py-2 text-sm text-gray-900 transition-colors duration-200 focus:border-red-500 focus:ring-2 focus:ring-red-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
            />
          </div>
        </ModalView>
      )}
    </section>
  );
}

function ProjectName(props) {
  const { t } = useTranslation();
  const isEmbedded = props && props.embedded === true;
  const { projectName, adoptProjectName } = useSettings();

  const [editableName, setEditableName] = useState("");
  const [editMode, setEditMode] = useState(false);

  function openEditMode() {
    setEditableName(projectName);
    setEditMode(true);
  }

  function closeEditMode() {
    adoptProjectName(editableName);
    setEditMode(false);
  }

  return (
    <section
      className={
        isEmbedded
          ? ""
          : "rounded-2xl border border-gray-200 bg-slate-50 p-4 shadow-sm transition-colors duration-200 dark:border-gray-700 dark:bg-gray-900"
      }
    >
      {editMode ? (
        <React.Fragment>
          <div className="flex items-center gap-2">
            <label className="min-w-0 flex-1">
              <input
                type="text"
                value={editableName}
                aria-label={t("project.settings.general.projectName.label", "Project name")}
                placeholder={t(
                  "project.settings.general.projectName.placeholder", "Project name",
                )}
                onChange={function (event) {
                  setEditableName(event.target.value);
                }}
                className="w-full rounded-xl border border-gray-300 bg-slate-50 px-3 py-2 text-sm text-gray-900 transition-colors duration-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
              />
            </label>
            <Button
              type="button"
              onClick={closeEditMode}
              variant="primary"
              size="icon"
              rounded="full"
              aria-label={t("project.settings.general.projectName.save", "Save")}
              className="shrink-0"
            >
              <CheckIcon className="h-5 w-5" />
            </Button>
          </div>
        </React.Fragment>
      ) : (
        <React.Fragment>
          <div className="flex items-start gap-1">
            <h1 className="text-2xl font-bold text-gray-900 transition-colors duration-200 dark:text-gray-300">
              {projectName}
            </h1>
            <Button
              type="button"
              onClick={openEditMode}
              variant="ghost"
              size="icon"
              rounded="full"
              aria-label={t("project.settings.general.projectName.edit", "Edit")}
              className="mt-1 shrink-0"
            >
              <EditIcon className="h-4 w-4" />
            </Button>
          </div>
        </React.Fragment>
      )}
    </section>
  );
}

function ExitProject(props) {
  const { t } = useTranslation();
  const { projectId } = props;
  const { currentUser } = useContext(AppContext);
  const [showModal, setShowModal] = useState(false);

  const removeUser = function () {
    rest
      .post("/unsubscribe_user_on_project", {
        userId: currentUser.id,
        projectId: projectId,
      })
      .then(function () {
        window.location.href = "/web_app/";
      });
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-transparent p-4 shadow-sm transition-colors duration-200 dark:border-slate-700/60">
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <h1 className="mb-2 text-2xl font-bold text-gray-900 transition-colors duration-200 dark:text-gray-300">
            {t("project.settings.general.exit.title", "Leave project")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("project.settings.general.exit.description", "When you leave the project, its tasks and notifications will no longer be available to you. To regain access to the board, you will need an invitation from one of its members.")}
          </p>
        </div>
        <button
          className="inline-flex cursor-pointer items-center rounded-lg border border-red-500 bg-transparent px-4 py-2 text-sm font-medium text-red-600 transition-colors duration-200 hover:bg-red-50 dark:border-red-500/80 dark:text-red-400 dark:hover:bg-red-500/10 md:justify-self-end"
          onClick={function () {
            setShowModal(true);
          }}
        >
          {t("project.settings.general.exit.button", "Leave project")}
        </button>
      </div>

      {showModal && (
        <ModalView
          title={t("project.settings.general.exit.modal.title", "Leave project")}
          closeLabel={t("project.settings.general.exit.modal.cancel", "Cancel")}
          onClose={function () {
            setShowModal(false);
          }}
          footer={
            <button
              type="button"
              className="cursor-pointer rounded-2xl bg-red-600 px-4 py-2 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-red-700 dark:bg-red-700 dark:hover:bg-red-600"
              onClick={removeUser}
            >
              {t("project.settings.general.exit.modal.confirm", "Yes, leave the project")}
            </button>
          }
        >
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("project.settings.general.exit.modal.description", "When you leave the project, its tasks and notifications will no longer be available to you. To regain access to the board, you will need an invitation from one of its members.")}
          </p>
        </ModalView>
      )}
    </section>
  );
}

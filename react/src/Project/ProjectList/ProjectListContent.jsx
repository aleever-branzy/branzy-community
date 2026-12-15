import React, { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppContext from "../../Context/AppContext";
import BasicContext from "../../Context/BasicContext";
import { useProject } from "../ProjectContext";
import Snackbar from "../../Components/SnackBar";
import rest from "../../http/axios";
import AddProject from "../../ProjectList/AddProject";
import ProjectListCard from "../../ProjectList/ProjectListCard";
import ProjectListSkeleton from "../../ProjectList/ProjectListSkeleton";
import {
  acceptInvitation,
  declineInvitation,
  refreshInvitations,
  usePendingInvitations,
} from "../../ProjectList/invitationsStore";

const defaultSnackbar = {
  status: false,
  message: "",
  link: "/web_app",
  severity: "warning",
};

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(" ");
}

function DashboardSurface(props) {
  return <section className={classNames(props.className)}>{props.children}</section>;
}

export default function ProjectListContent(props) {
  const selectionOnly = props.selectionOnly === true;
  const onProjectSelected =
    typeof props.onProjectSelected === "function"
      ? props.onProjectSelected
      : function () {};
  const containerClassName =
    props.containerClassName || "mx-auto flex w-full max-w-[1180px] flex-col gap-9";
  const gridClassName =
    props.gridClassName || "grid grid-cols-1 gap-2 sm:gap-4 xl:grid-cols-3";
  const contentClassName =
    props.contentClassName ||
    "mobile-nav-clearance w-full flex-1 min-h-0 overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(254,240,208,0.42),transparent_28%),linear-gradient(180deg,#f8fafc_0%,#f5f7fb_100%)] px-6 py-4 text-slate-900 transition-colors duration-200 ease-out sm:px-9 sm:py-5 lg:px-14 dark:bg-[radial-gradient(circle_at_top,_rgba(148,163,184,0.06),transparent_42%),linear-gradient(180deg,#131d33_0%,#0e1626_48%,#0b1120_100%)] dark:text-slate-100";

  const { currentUser } = useContext(AppContext);
  const {
    showSnackbar,
    projectNotifications,
    refreshSidebarProjects,
  } = useContext(BasicContext);
  const projectContext = useProject() || {};
  const setProjectId =
    typeof projectContext.setProjectId === "function"
      ? projectContext.setProjectId
      : function () {};

  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [projectItems, setProjectItems] = useState([]);
  const pendingInvitations = usePendingInvitations();
  const [loadSuccessfull, setLoadSuccessfull] = useState(false);
  const [snackbar, setSnackbar] = useState(defaultSnackbar);
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(
    function () {
      loadProjects();
      refreshInvitations();
    },
    [],
  );

  useEffect(
    function () {
      if (!projectNotifications || Object.keys(projectNotifications).length === 0) {
        return;
      }

      function applyNotifications(items) {
        if (!items || items.length === 0) return items;
        return items.map(function (item) {
          var ntf =
            projectNotifications[item.id] ||
            projectNotifications[String(item.id)] ||
            null;
          if (!ntf) return item;
          return {
            ...item,
            changesNtfc: ntf.changeNtfc || 0,
            msgNtfc: ntf.messageNtfc || 0,
          };
        });
      }

      setProjectItems(function (prev) {
        return applyNotifications(prev);
      });
    },
    [projectNotifications],
  );

  function loadProjects() {
    const cacheKey = "cacheProjectList";
    let localProjectData = [];
    let localProjectElement = localStorage.getItem(cacheKey);

    if (localProjectElement !== null) {
      localProjectData = JSON.parse(localProjectElement);
    }

    setProjectItems(localProjectData);

    rest
      .get("/load_project_list")
      .then(function (response) {
        setProjectItems(response.data);
        setLoadSuccessfull(true);

        let projectRoles = {};
        response.data.map(function (item) {
          projectRoles[item.id] = item.projectRole;
          return item;
        });

        localStorage.setItem("projectRoles", JSON.stringify(projectRoles));
        localStorage.setItem(cacheKey, JSON.stringify(response.data));
      })
      .catch(function (e) {
        console.log("Произошла ошибка при загрузке прокта ", e);
      });
  }

  async function createProject(payload) {
    if (isCreatingProject || !payload) return;

    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    let businessContext = null;

    if (typeof payload.business_context === "string") {
      const trimmedValue = payload.business_context.trim();
      businessContext = trimmedValue === "" ? null : trimmedValue;
    }

    if (name === "") return;

    setIsCreatingProject(true);

    try {
      const response = await rest.post("/add_project", {
        name: name,
        business_context: businessContext,
      });

      const nextProjectId =
        response && response.data ? Number(response.data.id) : 0;

      if (typeof refreshSidebarProjects === "function") {
        refreshSidebarProjects();
      }

      loadProjects();

      if (selectionOnly) {
        if (nextProjectId) {
          setProjectId(nextProjectId);
        }
        onProjectSelected(nextProjectId);
        return;
      }

      navigate("/web_app/project/" + response.data.id);
    } catch (error) {
      const hasResponse = Boolean(error && error.response);
      const status = hasResponse ? error.response.status : null;
      const data = hasResponse ? error.response.data : null;

      console.error("[createProject] Request failed", {
        status: status,
        data: data,
        message: error && error.message ? error.message : String(error),
      });

      showSnackbar("Error creating project. Try again later.", "error");

      throw error;
    } finally {
      setIsCreatingProject(false);
    }
  }

  function acceptInvite(invitationId) {
    acceptInvitation(invitationId)
      .then(function () {
        if (typeof refreshSidebarProjects === "function") {
          refreshSidebarProjects();
        }
        loadProjects();
      })
      .catch(function () {
        showSnackbar("Не удалось принять приглашение", "error");
      });
  }

  function declineInvite(invitationId) {
    declineInvitation(invitationId).catch(function () {
      showSnackbar("Не удалось отклонить приглашение", "error");
    });
  }

  function closeSnackbar() {
    setSnackbar(defaultSnackbar);
  }

  function handleProjectSelected(nextProjectId) {
    onProjectSelected(Number(nextProjectId) || 0);
  }

  return (
    <React.Fragment>
      <div className={contentClassName}>
        <div className={containerClassName}>
          <div className="flex items-center gap-3 px-1 pt-8 sm:pt-10">
            <h1 className="min-w-0 flex-1 text-[clamp(1.2rem,1.45vw,1.55rem)] font-semibold tracking-tight text-slate-900 dark:text-white">
              Все проекты
            </h1>
            <AddProject
              variant="button"
              createProjectEvent={createProject}
              isLoading={isCreatingProject}
            />
          </div>

          {pendingInvitations.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                Приглашения в проекты
              </h2>
              {pendingInvitations.map(function (inv) {
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-200/60 bg-indigo-50/60 px-4 py-3 dark:border-indigo-500/20 dark:bg-indigo-950/30"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {inv.projectName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Пригласил {inv.inviterName}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        onClick={function () {
                          declineInvite(inv.id);
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                      >
                        Отказаться
                      </button>
                      <button
                        onClick={function () {
                          acceptInvite(inv.id);
                        }}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                      >
                        Принять
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {loadSuccessfull || projectItems.length > 0 ? (
            <React.Fragment>
              {projectItems.length === 0 ? (
                <DashboardSurface className="py-6 sm:py-8">
                  <span className="block text-4xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                    {t("projectList.empty.welcome", "Welcome to Branzy!")}
                  </span>

                  <p className="mt-3 max-w-2xl text-base text-slate-600 dark:text-slate-300">
                    {t("projectList.empty.startText", "To get started, create a new project")}
                  </p>

                </DashboardSurface>
              ) : null}

              <div className={gridClassName}>
                {projectItems.map(function (item) {
                  return (
                    <ProjectListCard
                      item={item}
                      key={item.id}
                      selectionOnly={selectionOnly}
                      onSelect={handleProjectSelected}
                    />
                  );
                })}
              </div>
            </React.Fragment>
          ) : (
            <ProjectListSkeleton />
          )}
        </div>
      </div>

      <Snackbar
        open={snackbar.status}
        onClose={closeSnackbar}
        message={snackbar.message}
        severity={snackbar.severity}
        anchorOrigin={{
          vertical: "bottom",
          horizontal: "right",
        }}
        autoHideDuration={5000}
      />
    </React.Fragment>
  );
}

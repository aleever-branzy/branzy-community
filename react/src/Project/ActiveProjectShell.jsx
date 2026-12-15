import React, { useMemo, useState } from "react";
import { Bars3Icon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import { MdTaskAlt } from "react-icons/md";
import { useLocation, useNavigate } from "react-router-dom";
import { ProjectContext, useProject } from "./ProjectContext";
import TopMenu from "../Components/Layout/TopMenu.jsx";
import { TopMenuActionsProvider } from "../Components/Layout/TopMenuActionsContext.jsx";
import ProjectListDrawer from "./ProjectList/ProjectListDrawer.jsx";
import { ProjectViewProvider, ProjectViewSwitcher, useProjectView } from "./ProjectViewContext.jsx";
import ActiveUsers from "./TopMenu/ActiveUsers.jsx";
import {
  ProjectMenuButton,
  ProjectMenuMobileItems,
} from "./TopMenu/ProjectMenu.jsx";
import { ProjectPhaseProvider } from "./Phases/ProjectPhaseContext";
import PhasePicker from "./Phases/PhasePicker";
import PhaseBar from "./Phases/PhaseBar";
import MobileProjectHeader from "./MobileProjectHeader.jsx";

// Этапы фильтруют задачи, поэтому на вкладке «Результаты» их выбор не показываем.
function TaskViewsOnly({ children }) {
  return useProjectView().view === "results" ? null : children;
}

export default function ActiveProjectShell(props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const parentProjectContext = useProject() || {};
  const activeTab = props.activeTab || "";
  const showBack = props.showBack === true;
  const [projectListOpen, setProjectListOpen] = useState(false);
  const contextValue = useMemo(
    function () {
      return Object.assign({}, parentProjectContext, {
        activeTab: activeTab,
        projectListOpen: projectListOpen,
        openProjectListDrawer: function () {
          setProjectListOpen(true);
        },
        closeProjectListDrawer: function () {
          setProjectListOpen(false);
        },
      });
    },
    [parentProjectContext, activeTab, projectListOpen],
  );
  const projectId =
    contextValue && contextValue.projectId
      ? Number(contextValue.projectId)
      : 0;
  const showProjectMenuButton = activeTab === "board";

  if (!projectId) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center px-6 text-center text-sm text-slate-500 dark:text-slate-400">
        {t("sidebar.noActiveProject", "Select a project")}
      </div>
    );
  }

  let titleTo = "/web_app/project-settings?tab=general";
  if (activeTab === "board") {
    const params = new URLSearchParams(location.search);
    if (params.has("phase")) {
      params.delete("phase");
      titleTo = { search: params.toString(), hash: location.hash };
    }
  }

  return (
    <ProjectContext.Provider value={contextValue}>
      <ProjectViewProvider key={projectId} projectId={projectId} initialViews={contextValue.enabledViews} metaReady={contextValue.metaReady} serverView={contextValue.savedView} persistView={contextValue.setBoardView} syncUrl={activeTab === "board"}>
      <ProjectPhaseProvider projectId={projectId} enabled={activeTab === "board"}>
      <TopMenuActionsProvider>
        <div className="flex min-h-0 h-full flex-1 flex-col overflow-hidden primary-bg-surface text-gray-900 dark:bg-gray-950 dark:text-slate-300 transition-colors duration-200 ease-out">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {/* На телефоне у доски своя простая шапка, как в приложении. */}
            {activeTab === "board" ? <MobileProjectHeader title={contextValue.projectName || ""} /> : null}
            <div className={activeTab === "board" ? "hidden md:block" : ""}>
            <TopMenu
                variant="card"
                title={contextValue.projectName || ""}
                titleImage={contextValue.projectPic || ""}
                titleIcon={contextValue.isMyTasks ? MdTaskAlt : null}
                titleTo={titleTo}
                showBack={showBack}
                leadingAction={
                  showProjectMenuButton
                    ? {
                        icon: Bars3Icon,
                        className: "md:hidden",
                        label: t(
                          "project.shell.openProjectList",
                          "Open project list",
                        ),
                        onClick: function () {
                          setProjectListOpen(function (prev) {
                            return !prev;
                          });
                        },
                        active: projectListOpen,
                      }
                    : null
                }
                presenceContent={<ActiveUsers activeSessions={contextValue.activeSessions} />}
                afterTitleContent={activeTab === "board" ? <TaskViewsOnly><PhasePicker /></TaskViewsOnly> : null}
                // На десктопе виды стоят посередине свободного места между этапом и действиями.
                centerContent={activeTab === "board" ? <ProjectViewSwitcher className="mx-auto self-center" /> : null}
                trailingContent={<ProjectMenuButton />}
                mobileMenuFooter={<ProjectMenuMobileItems />}
              />
            </div>
            {activeTab === "board" ? <TaskViewsOnly><PhaseBar /></TaskViewsOnly> : null}

            <div className="flex-1 min-h-0">
              {props.children({
                hasNewChanges: !!contextValue.hasNewChanges,
                clearHasNewChanges:
                  typeof contextValue.clearHasNewChanges === "function"
                    ? contextValue.clearHasNewChanges
                    : function () {},
                loadingMeta: !!contextValue.loading,
                metaReady: contextValue.metaReady !== false,
                errorMeta: contextValue.error || "",
              })}
            </div>
          </div>
        </div>
      </TopMenuActionsProvider>
      </ProjectPhaseProvider>
      </ProjectViewProvider>

      <ProjectListDrawer
        open={projectListOpen}
        onClose={function () {
          setProjectListOpen(false);
        }}
        onProjectSelected={function () {
          setProjectListOpen(false);
          navigate("/web_app/tasks");
        }}
      />
    </ProjectContext.Provider>
  );
}

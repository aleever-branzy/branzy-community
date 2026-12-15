import React from "react";
import ScheduleViews from "./Board/ScheduleViews.jsx";
import ActiveProjectShell from "./ActiveProjectShell.jsx";
import TaskManagerShell from "./Board/TaskManagerShell.jsx";
import KanbanView from "./Board/Kanban/KanbanView.jsx";
import { useProjectView } from "./ProjectViewContext.jsx";
import AnalyticsTabView from "../Analytics/AnalyticsTabView.jsx";

function TasksInner(props) {
  const { view } = useProjectView();
  const metaReady = props.parentContext.metaReady;
  // Результатам не нужны фильтры и действия над задачами, поэтому они вне TaskManagerShell.
  if (view === "results") {
    return metaReady ? <div className="h-full min-h-0 pb-20 lg:pb-0"><AnalyticsTabView /></div> : null;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        <TaskManagerShell parentContext={props.parentContext}>
          <div className="h-full min-h-0">
            {metaReady && (view === "board" ? <KanbanView /> : <ScheduleViews view={view} />)}
          </div>
        </TaskManagerShell>
      </div>
    </div>
  );
}

export default function TasksPage() {
  return (
    <ActiveProjectShell activeTab="board">
      {function (parentContext) {
        return <TasksInner parentContext={parentContext} />;
      }}
    </ActiveProjectShell>
  );
}

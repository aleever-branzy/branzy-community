import React, { useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdKeyboardArrowDown, MdOutlineFolder } from "react-icons/md";

import rest from "../../http/axios";
import useSocket from "../../socket/useSocket";
import BasicContext from "../../Context/BasicContext";
import ContextMenu from "../../Components/ContextMenu";
import useMyProjects from "../useMyProjects";
import { publishProjectTaskEvent } from "../taskEvents";

/** Проект задачи в верхней строке; по нажатию — список проектов для переноса. */
export default function TaskProjectButton({ taskId, projectId, projectName, columnId, canMove, onMoved }) {
  const { t } = useTranslation();
  const { socket } = useSocket();
  const { showSnackbar } = useContext(BasicContext);
  const buttonRef = useRef(null);
  const wasOpenRef = useRef(false);
  const [anchorPoint, setAnchorPoint] = useState(null);
  const [busy, setBusy] = useState(false);
  const open = Boolean(anchorPoint);
  const { projects, failed } = useMyProjects(open);

  if (!projectName) return null;

  function toggle() {
    if (wasOpenRef.current) { wasOpenRef.current = false; setAnchorPoint(null); return; }
    const rect = buttonRef.current.getBoundingClientRect();
    setAnchorPoint({ x: rect.left, y: rect.bottom });
  }

  async function move(targetProjectId) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await rest.post("/migrate_tasks", {
        taskIds: [taskId],
        targetProjectId: targetProjectId,
        clientSocketId: socket && socket.id ? socket.id : null,
      });
      if (!response.data || response.data.status !== "ok") throw new Error("Migration failed");
      publishProjectTaskEvent("delete_task_from_project", { projectId, taskId, columnId }, { origin: "local" });
      if (onMoved) onMoved();
    } catch (e) {
      showSnackbar(t("project.task.projectMenu.moveFailed", "Could not move the task"), "error");
    } finally {
      setBusy(false);
    }
  }

  const targets = (projects || []).filter(function (project) { return project.id !== Number(projectId); });
  const hint = !projects
    ? t("project.task.projectMenu.loading", "Loading projects…")
    : failed
      ? t("project.task.projectMenu.loadFailed", "Could not load projects")
      : !targets.length ? t("project.task.projectMenu.empty", "No projects to move to") : "";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        disabled={!canMove || busy}
        onClick={toggle}
        // pointerdown раньше mousedown, по которому ContextMenu закрывает себя: иначе клик открыл бы меню заново
        onPointerDown={function () { wasOpenRef.current = open; }}
        aria-haspopup="menu"
        aria-expanded={open}
        title={canMove ? t("project.task.projectMenu.title", "Move to another project") : projectName}
        className="inline-flex min-w-0 max-w-[16rem] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors duration-200 hover:bg-slate-100 disabled:cursor-default disabled:hover:bg-transparent dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <MdOutlineFolder className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{projectName}</span>
        {canMove ? <MdKeyboardArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
      </button>

      <ContextMenu
        isOpen={open}
        anchorPoint={anchorPoint}
        onClose={function () { setAnchorPoint(null); }}
        closeOnScroll={false}
        renderTopSlot={
          <div className="px-3 pt-2 text-xs text-gray-500 dark:text-slate-400">
            {hint || t("project.task.projectMenu.title", "Move to another project")}
          </div>
        }
        items={targets.map(function (project) {
          return {
            id: project.id,
            label: project.name,
            icon: project.pic
              ? <img src={project.pic} alt="" className="h-5 w-5 rounded object-cover" />
              : <MdOutlineFolder className="h-5 w-5" aria-hidden="true" />,
            onClick: function () { move(project.id); },
          };
        })}
      />
    </>
  );
}

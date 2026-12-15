import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FiMessageSquare, FiBell } from "react-icons/fi";
import { MdTaskAlt } from "react-icons/md";
import { useTranslation } from "react-i18next";
import { useProject } from "../Project/ProjectContext";

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(" ");
}

export default function ProjectListCard(props) {
  const { item } = props;
  const { t } = useTranslation();
  const projectContext = useProject() || {};
  const activeProjectId =
    projectContext && projectContext.projectId
      ? Number(projectContext.projectId)
      : 0;
  const setProjectId =
    typeof projectContext.setProjectId === "function"
      ? projectContext.setProjectId
      : function () {};
  const selectionOnly = props.selectionOnly === true;
  const handleSelect =
    typeof props.onSelect === "function" ? props.onSelect : function () {};
  const isActive =
    typeof props.isActive === "boolean"
      ? props.isActive
      : Number(item && item.id) === activeProjectId;

  const navigate = useNavigate();

  const [targetLink, setTargetLink] = useState("/web_app/tasks");
  const [ripples, setRipples] = useState([]);

  const animateRippleAndGoTo = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const rippleId = Date.now();
    setRipples((prevRipples) => [...prevRipples, { x, y, id: rippleId }]);

    window.setTimeout(() => {
      setRipples((prevRipples) =>
        prevRipples.filter((ripple) => ripple.id !== rippleId),
      );
    }, 450);
  };

  useEffect(() => {
    if (ripples.length > 0) {
      const timer = setTimeout(() => {
        setProjectId(item.id);
        if (selectionOnly) {
          handleSelect(item.id);
          return;
        }
        navigate(targetLink);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [handleSelect, item.id, navigate, ripples, selectionOnly, setProjectId, targetLink]);

  return (
    <div
      className={classNames(
        "group relative overflow-hidden rounded-2xl border border-slate-200 bg-white",
        "transition-colors duration-150 hover:border-slate-300 dark:hover:border-white/20",
        "dark:border-white/10 dark:bg-white/[0.03]",
        isActive
          ? "ring-2 ring-indigo-500/70 dark:ring-indigo-400/70"
          : "",
      )}
    >
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="pointer-events-none absolute z-10 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-300/35 animate-ping dark:bg-indigo-300/20"
          style={{ left: ripple.x, top: ripple.y }}
        />
      ))}

      <div
        className="relative z-20 cursor-pointer"
        onClick={(event) => {
          setTargetLink("/web_app/tasks");
          animateRippleAndGoTo(event);
        }}
      >
        <div className="flex min-h-[96px] items-center gap-3.5 p-3.5 sm:min-h-[100px] sm:gap-4 sm:p-4">
          {/* «Мои задачи» (Favorites) — личный проект: та же иконка, что в левом меню, вместо картинки. */}
          {item.isMyTasks ? (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center">
              <MdTaskAlt className="h-10 w-10 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
            </div>
          ) : (
            <div
              className="h-20 w-20 shrink-0 rounded-[14px] border border-slate-200/75 bg-slate-100 bg-cover bg-center shadow-[0_10px_20px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.5)] dark:border-white/9 dark:bg-slate-800 dark:shadow-[0_12px_22px_rgba(2,6,23,0.36),inset_0_1px_0_rgba(255,255,255,0.05)]"
              style={{ backgroundImage: `url(${item.imgUrl})` }}
            />
          )}

          <div className="min-w-0 flex-1 space-y-2.5 pr-10">
            <div className="space-y-1.5">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100  pb-2">
                {item.name}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {item.msgNtfc > 0 && (
                <div
                  className="
                  toast toast-badge inline-flex items-center gap-1.5 rounded-full
                  bg-indigo-50/92 px-2.5 py-0.75 text-[11px] font-medium text-indigo-700
                  ring-1 ring-inset ring-indigo-600/12
                  dark:bg-indigo-500/18 dark:text-indigo-100 dark:ring-indigo-400/18
                "
                >
                  <FiMessageSquare className="h-2.5 w-2.5" />
                  <span className="toast">
                    {t("projectList.messages", "Messages")}:&nbsp;{item.msgNtfc}
                  </span>
                </div>
              )}
              {item.changesNtfc > 0 && (
                <div
                  className="
                  toast toast-badge inline-flex items-center gap-1.5 rounded-full
                  bg-emerald-50/92 px-2.5 py-0.75 text-[11px] font-medium text-emerald-700
                  ring-1 ring-inset ring-emerald-600/12
                  dark:bg-emerald-500/18 dark:text-emerald-100 dark:ring-emerald-400/18
                "
                >
                  <FiBell className="h-2.5 w-2.5" />
                  <span className="toast">
                    {t("projectList.changes", "Changes")}:&nbsp;{item.changesNtfc}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

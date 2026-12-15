import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import rest from "../../../http/axios";
import ChangesSkeleton from "./ChangesSkeleton";
import { useTranslation } from "react-i18next";
import { useProject } from "../../ProjectContext";
import { useOpenTask } from "../../Task/useOpenTask";

import {
  XMarkIcon,
  PlusIcon,
  ArrowsRightLeftIcon,
  TrashIcon,
  PencilIcon,
} from "@heroicons/react/24/outline";

// Тип события -> иконка и цвет. Цвета разные, чтобы типы читались с первого взгляда.
const TYPE_STYLES = {
  create: {
    Icon: PlusIcon,
    dot: "bg-emerald-100 text-emerald-600 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30",
    chipOn:
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  move: {
    Icon: ArrowsRightLeftIcon,
    dot: "bg-sky-100 text-sky-600 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:ring-sky-500/30",
    chipOn:
      "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300",
  },
  delete: {
    Icon: TrashIcon,
    dot: "bg-rose-100 text-rose-600 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30",
    chipOn:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
  },
  other: {
    Icon: PencilIcon,
    dot: "bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-700/40 dark:text-slate-400 dark:ring-slate-600/50",
    chipOn: "",
  },
};

const FILTER_TYPES = ["create", "move", "delete"];

function formatTime(iso) {
  var d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function dayKey(iso) {
  var d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
}

function formatDay(iso, t) {
  var d = new Date(iso);
  var now = new Date();
  var yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(iso) === dayKey(now.toISOString()))
    return t("project.shell.changes.today", "Today");
  if (dayKey(iso) === dayKey(yesterday.toISOString()))
    return t("project.shell.changes.yesterday", "Yesterday");
  return d.toLocaleDateString([], {
    day: "numeric",
    month: "long",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export default function ChangesSlideModal(props) {
  const PAGE_SIZE = 20;
  const { projectId, onClose: onCloseProp } = props;
  const { t } = useTranslation();
  const openTask = useOpenTask();

  var onClose =
    typeof onCloseProp === "function" ? onCloseProp : function () {};

  const [showSkeleton, setShowSkeleton] = useState(true);
  const [nextPage, setNextpage] = useState(1);
  const [changes, setChanges] = useState([]);

  // Пустой набор = показывать все типы событий.
  const [activeTypes, setActiveTypes] = useState([]);
  const requestSeqRef = useRef(0);

  function toggleType(type) {
    setActiveTypes(function (prev) {
      return prev.indexOf(type) >= 0
        ? prev.filter(function (x) {
            return x !== type;
          })
        : prev.concat(type);
    });
  }

  const changeContainerRef = useRef(null);
  const isLoadingPageRef = useRef(false);
  const hasMorePagesRef = useRef(true);

  const [visible, setVisible] = useState(false);
  const closingRef = useRef(false);

  useEffect(() => {
    const raf1 = requestAnimationFrame(function () {
      const raf2 = requestAnimationFrame(function () {
        setVisible(true);
      });
      return function () {
        cancelAnimationFrame(raf2);
      };
    });
    return function () {
      cancelAnimationFrame(raf1);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return function () {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") initClose();
    }
    window.addEventListener("keydown", onKey);
    return function () {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  function initClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    setVisible(false);
  }

  function handleTransitionEnd(e) {
    var isKeyProp =
      e.propertyName === "opacity" || e.propertyName === "transform";
    if (!isKeyProp) return;

    if (!visible && closingRef.current) {
      closingRef.current = false;
      try {
        onClose();
      } catch (err) {}
    }
  }

  useEffect(
    function () {
      if (!projectId) return;
      setShowSkeleton(true);
      setNextpage(1);
      setChanges([]);
      isLoadingPageRef.current = false;
      hasMorePagesRef.current = true;
      loadNextPage(1);
    },
    [projectId, activeTypes],
  );

  function loadNextPage(page) {
    var p = page || 1;
    if (!projectId) return;
    if (isLoadingPageRef.current) return;
    if (p > 1 && !hasMorePagesRef.current) return;

    isLoadingPageRef.current = true;
    var seq = ++requestSeqRef.current;
    var query = activeTypes.length ? "?types=" + activeTypes.join(",") : "";

    rest
      .get("/load_changes/" + projectId + "/" + p + "/false" + query)
      .then(function (response) {
        if (seq !== requestSeqRef.current) return;
        var rsp = response.data || {};
        var rspChanges = Array.isArray(rsp.changes) ? rsp.changes : [];
        var hasMorePages = rspChanges.length === PAGE_SIZE;

        hasMorePagesRef.current = hasMorePages;
        if (hasMorePages) {
          setNextpage(p + 1);
        }

        setChanges(function (prevChanges) {
          if (p === 1) {
            return rspChanges;
          }
          return prevChanges.concat(rspChanges);
        });
      })
      .catch(function () {
        if (seq !== requestSeqRef.current) return;
        hasMorePagesRef.current = false;
        if (p === 1) {
          setChanges([]);
        }
      })
      .finally(function () {
        if (seq !== requestSeqRef.current) return;
        isLoadingPageRef.current = false;
        if (p === 1) {
          setShowSkeleton(false);
        }
      });
  }

  function handleOpenTask(taskId) {
    openTask(taskId);
    initClose();
  }

  function handleScroll() {
    var el = changeContainerRef.current;
    if (!el) return;
    var scrollTop = el.scrollTop;
    var clientHeight = el.clientHeight;
    var scrollHeight = el.scrollHeight;

    if (
      scrollTop + clientHeight + 5 > scrollHeight &&
      hasMorePagesRef.current &&
      !isLoadingPageRef.current
    ) {
      loadNextPage(nextPage);
    }
  }

  if (typeof document === "undefined") return null;

  const modal = (
    <div
      className={
        "fixed inset-0 z-[10000]" +
        " flex justify-end" +
        " bg-black/0 transition-opacity duration-200 " +
        (visible ? "opacity-100" : "opacity-0 pointer-events-none")
      }
      onClick={function () {
        initClose();
      }}
      onTransitionEnd={handleTransitionEnd}
      aria-hidden={!visible}
    >
      {/* Backdrop */}
      <div
        className={
          "fixed inset-0 z-[10000] bg-gray-900/40 dark:bg-gray-950/60 transition-opacity duration-200 " +
          (visible ? "opacity-100" : "opacity-0")
        }
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("project.shell.changes.title", "Changes")}
        className={
          "fixed right-0 top-0 z-[10001] h-dvh w-full max-w-md flex flex-col min-h-0 ios-safe-area " +
          "bg-slate-50 dark:bg-gray-900 " +
          "shadow-xl shadow-slate-200/60 dark:shadow-slate-950/40 " +
          "ring-1 ring-slate-200/70 dark:ring-slate-700/70 " +
          "transition-transform duration-200 ease-out transform " +
          (visible ? "translate-x-0" : "translate-x-full")
        }
        onClick={function (e) {
          e.stopPropagation();
        }}
        onTransitionEnd={handleTransitionEnd}
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-4 py-3">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-300">
            {t("project.shell.changes.title", "Changes")}
          </h1>
          <button
            type="button"
            onClick={initClose}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors duration-200"
            title={t("project.shell.changes.close", "Close")}
            aria-label={t("project.shell.changes.ariaClose", "Close changes panel")}
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="shrink-0 flex flex-wrap gap-2 border-b border-gray-200 dark:border-gray-700 px-4 py-2.5">
          {FILTER_TYPES.map(function (type) {
            var st = TYPE_STYLES[type];
            var on = activeTypes.indexOf(type) >= 0;
            var Icon = st.Icon;
            var labels = {
              create: t("project.shell.changes.filterCreate", "Created"),
              move: t("project.shell.changes.filterMove", "Moved"),
              delete: t("project.shell.changes.filterDelete", "Deleted"),
            };
            return (
              <button
                key={type}
                type="button"
                onClick={function () {
                  toggleType(type);
                }}
                aria-pressed={on}
                className={
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-200 " +
                  (on
                    ? st.chipOn
                    : "border-gray-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800")
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {labels[type]}
              </button>
            );
          })}
        </div>

        {/* Content */}
        {showSkeleton ? (
          <div className="p-4 flex-1 min-h-0">
            <ChangesSkeleton />
          </div>
        ) : (
          <div
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3"
            ref={changeContainerRef}
            onScroll={handleScroll}
          >
            {changes.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t("project.shell.changes.empty", "No changes yet")}
              </div>
            ) : null}
            {changes.map(function (item, idx) {
              var isNew = !!(item && item.isNew);
              var st = TYPE_STYLES[item.type] || TYPE_STYLES.other;
              var Icon = st.Icon;
              var isDelete = item.type === "delete";
              var isFirstOfDay =
                idx === 0 ||
                dayKey(changes[idx - 1].createdAt) !== dayKey(item.createdAt);
              var isLast = idx === changes.length - 1;
              return (
                <React.Fragment key={item.id}>
                  {isFirstOfDay && item.createdAt ? (
                    <div className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                      {formatDay(item.createdAt, t)}
                    </div>
                  ) : null}
                  <div className="relative flex gap-3 pb-4">
                    {/* вертикальная линия таймлайна */}
                    {!isLast ? (
                      <div className="absolute left-[15px] top-8 bottom-0 w-px bg-gray-200 dark:bg-gray-700" />
                    ) : null}
                    <div
                      className={
                        "relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 " +
                        st.dot
                      }
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div
                      className={
                        "min-w-0 flex-1 rounded-xl px-2 py-1 -mt-0.5 transition-colors duration-200 " +
                        (isDelete
                          ? ""
                          : "cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800") +
                        (isNew ? " bg-indigo-50 dark:bg-indigo-500/10" : "")
                      }
                      onClick={
                        isDelete
                          ? undefined
                          : function () {
                              handleOpenTask(item.taskId);
                            }
                      }
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {formatTime(item.createdAt)}
                        </span>
                        <span className="truncate">{item.userName}</span>
                        {isNew ? (
                          <span className="ml-auto inline-flex h-2 w-2 rounded-full bg-rose-500" />
                        ) : null}
                      </div>
                      <div
                        className={
                          "text-sm font-semibold break-words " +
                          (isDelete
                            ? "text-slate-500 line-through dark:text-slate-500"
                            : "text-gray-900 dark:text-gray-300")
                        }
                      >
                        {item.taskName}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {item.change}
                      </p>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}

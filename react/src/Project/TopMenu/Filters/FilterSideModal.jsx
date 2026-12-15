import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import rest from "../../../http/axios";
import Avatar from "../../../Components/Avatar";
import { pillPalette } from "../../Task/Label/pillPalette";
import { useTranslation } from "react-i18next";
import { defaultStatusIds } from "../../Board/shared/filterParams.js";

import {
  XMarkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  UsersIcon,
  TagIcon,
  ClipboardDocumentCheckIcon,
  FlagIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";

const PRIORITY_ALLOWED = [1, 2, 3, 4];
const TASK_ROLE_ALLOWED = ["responsible", "watching"];

export default function FilterSideModal(props) {
  const { t } = useTranslation();

  var projectId = props.projectId;
  var filterStr = typeof props.filterStr === "string" ? props.filterStr : "";
  var onApply =
    typeof props.onApply === "function" ? props.onApply : function () {};
  var onClose =
    typeof props.onClose === "function" ? props.onClose : function () {};

  const [usersInfo, setUsersInfo] = useState([]);
  const [labelsInfo, setLabelsInfo] = useState([]);

  const statusOptions = Array.isArray(props.statusOptions) ? props.statusOptions : [];
  const phaseOptions = Array.isArray(props.phaseOptions) ? props.phaseOptions : [];
  // В таблице и ганте без выбора закрытые статусы («Готово», «Отменено») скрыты, на доске — показаны все.
  const statusBase = defaultStatusIds(statusOptions, Boolean(props.statusDefaultHidesClosed));
  const [showStatuses, setShowStatuses] = useState(true);
  const [showTasks, setShowTasks] = useState(true);
  const [showTaskRoles, setShowTaskRoles] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showPriorities, setShowPriorities] = useState(true);

  const noLabelsFilter = useMemo(
    function () {
      return {
        id: 0,
        name: t("project.filter.noLabel", "No label"),
        color: "black",
      };
    },
    [t],
  );

  const PRIORITY_OPTIONS = [
    { value: 4, label: t("project.filter.priority.critical", "Critical importance") },
    { value: 3, label: t("project.filter.priority.high", "High importance") },
    { value: 2, label: t("project.filter.priority.medium", "Medium importance") },
    { value: 1, label: t("project.filter.priority.low", "Standard") },
  ];
  const TASK_ROLE_OPTIONS = [
    {
      value: "responsible",
      label: t("project.task.subscribers.responsible", "Responsible"),
    },
    {
      value: "watching",
      label: t("project.task.subscribers.participant", "Participant"),
    },
  ];

  const defaultUrlFilter = {
    data: {
      statuses: [],
      phases: [],
      user_ids: [],
      task_roles: [],
      labels: [],
      labels_mode: "any",
      priorities: [],
      overdue: false,
      due_soon: false,
    },
    str: "",
  };
  const [urlFilter, setUrlFilter] = useState(defaultUrlFilter);

  const [visible, setVisible] = useState(false);
  const closingRef = useRef(false);

  function buildFilterStr(data) {
    var parts = [];
    // Внутренний URL query-string для API задач:
    // user_ids, task_roles, labels, priorities, overdue, due_soon.
    parts.push("statuses=" + data.statuses.join(","));
    parts.push("user_ids=" + data.user_ids.join(","));
    parts.push("task_roles=" + data.task_roles.join(","));
    parts.push("labels=" + data.labels.join(","));
    // "any" — значение по умолчанию на бэкенде, в строку его не пишем
    if (data.labels_mode === "all" && data.labels.length > 1) {
      parts.push("labels_mode=all");
    }
    parts.push("priorities=" + data.priorities.join(","));
    parts.push("overdue=" + (data.overdue ? "true" : "false"));
    parts.push("due_soon=" + (data.due_soon ? "true" : "false"));
    if (data.phases.length) parts.push("phases=" + data.phases.join(","));
    return parts.join("&");
  }

  function uniqueList(values) {
    var result = [];
    (Array.isArray(values) ? values : []).forEach(function (item) {
      if (!result.includes(item)) result.push(item);
    });
    return result;
  }

  function parseCsvInts(raw, whitelist) {
    if (!raw) return [];
    var hasWhitelist = Array.isArray(whitelist) && whitelist.length > 0;
    var values = String(raw)
      .split(",")
      .map(function (item) {
        return parseInt(String(item).trim(), 10);
      })
      .filter(function (num) {
        if (Number.isNaN(num)) return false;
        if (!hasWhitelist) return true;
        return whitelist.includes(num);
      });
    return uniqueList(values);
  }

  function parseCsvTaskRoles(raw) {
    if (!raw) return [];
    var values = String(raw)
      .split(",")
      .map(function (item) {
        return String(item || "")
          .trim()
          .toLowerCase();
      })
      .filter(function (value) {
        return TASK_ROLE_ALLOWED.includes(value);
      });
    return uniqueList(values);
  }

  function parseBool(raw) {
    return (
      String(raw || "")
        .trim()
        .toLowerCase() === "true"
    );
  }

  function parseFilterStr(rawFilterStr) {
    var normalized = String(rawFilterStr || "").replace(/^[?&]+/, "");
    if (!normalized) {
      return {
        data: { ...defaultUrlFilter.data },
        str: defaultUrlFilter.str,
      };
    }

    var parsed = {
      statuses: [],
      phases: [],
      user_ids: [],
      task_roles: [],
      labels: [],
      labels_mode: "any",
      priorities: [],
      overdue: false,
      due_soon: false,
    };

    try {
      var params = new URLSearchParams(normalized);
      parsed.statuses = parseCsvInts(params.get("statuses"), []);
      parsed.phases = String(params.get("phases") || "").split(",").filter(function (value) {
        return value === "none" || /^\d+$/.test(value);
      });
      parsed.user_ids = parseCsvInts(params.get("user_ids"), []);
      parsed.task_roles = parseCsvTaskRoles(params.get("task_roles"));
      parsed.labels = parseCsvInts(params.get("labels"), []);
      parsed.labels_mode = params.get("labels_mode") === "all" ? "all" : "any";
      parsed.priorities = parseCsvInts(
        params.get("priorities"),
        PRIORITY_ALLOWED,
      );
      parsed.overdue = parseBool(params.get("overdue"));
      parsed.due_soon = parseBool(params.get("due_soon"));
    } catch (e) {
      return {
        data: { ...defaultUrlFilter.data },
        str: defaultUrlFilter.str,
      };
    }

    return {
      data: parsed,
      str: buildFilterStr(parsed),
    };
  }

  function modifyFilterSet(action, filter, data) {
    var next = { data: { ...urlFilter.data }, str: urlFilter.str };

    if (filter === "labels") {
      if (action === "add") {
        // 0 («без тега») несовместим с конкретными тегами — выбираем одно из двух
        var base =
          data === 0
            ? []
            : next.data.labels.filter(function (id) {
                return id !== 0;
              });
        next.data.labels = base.concat([data]);
      }
      if (action === "del")
        next.data.labels = next.data.labels.filter(function (id) {
          return id !== data;
        });
    }

    if (filter === "labels_mode") {
      next.data.labels_mode = data === "all" ? "all" : "any";
    }

    if (filter === "phases") {
      next.data.phases = action === "add"
        ? next.data.phases.concat([data])
        : next.data.phases.filter(function (value) { return value !== data; });
    }

    if (filter === "statuses") {
      // Выбор статусов отсчитывается от умолчания: набор, совпадающий с ним, = «статусы не заданы».
      var current = next.data.statuses.length ? next.data.statuses : statusBase;
      var toggled = current.indexOf(data) >= 0
        ? current.filter(function (id) { return id !== data; })
        : current.concat([data]);
      var same = toggled.length === statusBase.length && statusBase.every(function (id) { return toggled.indexOf(id) >= 0; });
      next.data.statuses = toggled.length === 0 || same ? [] : toggled;
    }

    if (filter === "user_ids") {
      if (action === "add")
        next.data.user_ids = next.data.user_ids.concat([data]);
      if (action === "del")
        next.data.user_ids = next.data.user_ids.filter(function (id) {
          return id !== data;
        });
    }

    if (filter === "task_roles") {
      if (action === "add") {
        if (!next.data.task_roles.includes(data)) {
          next.data.task_roles = next.data.task_roles.concat([data]);
        }
      }
      if (action === "del") {
        next.data.task_roles = next.data.task_roles.filter(function (value) {
          return value !== data;
        });
      }
    }

    if (filter === "priorities") {
      if (action === "add") {
        if (!next.data.priorities.includes(data)) {
          next.data.priorities = next.data.priorities.concat([data]);
        }
      }
      if (action === "del") {
        next.data.priorities = next.data.priorities.filter(function (v) {
          return v !== data;
        });
      }
    }

    if (filter === "overdue") {
      next.data.overdue = Boolean(data);
      if (next.data.overdue) next.data.due_soon = false;
    }
    if (filter === "due_soon") {
      next.data.due_soon = Boolean(data);
      if (next.data.due_soon) next.data.overdue = false;
    }

    next.str = buildFilterStr(next.data);
    setUrlFilter(next);
  }

  function toggleTasks() {
    setShowTasks(function (v) {
      return !v;
    });
  }
  function toggleTaskRoles() {
    setShowTaskRoles(function (v) {
      return !v;
    });
  }
  function toggleLabels() {
    setShowLabels(function (v) {
      return !v;
    });
  }
  function toggleParticipants() {
    setShowParticipants(function (v) {
      return !v;
    });
  }
  function togglePriorities() {
    setShowPriorities(function (v) {
      return !v;
    });
  }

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

  function runSearch(event) {
    if (event && event.preventDefault) event.preventDefault();
    onApply(urlFilter.str);
    initClose();
  }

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

  useEffect(
    function () {
      setUrlFilter(parseFilterStr(filterStr));
    },
    [filterStr],
  );

  useEffect(
    function () {
      if (!projectId) return;

      rest
        .get("/load_filter_options/" + projectId)
        .then(function (response) {
          var rsp = response && response.data ? response.data : {};
          var users = Array.isArray(rsp.usersInfo) ? rsp.usersInfo : [];
          var labels = Array.isArray(rsp.labelsInfo) ? rsp.labelsInfo : [];
          var li = labels.slice();
          li.push(noLabelsFilter);
          setUsersInfo(users);
          setLabelsInfo(li);
        })
        .catch(function (e) {
          console.error("load_filter_options error:", e);
        });
    },
    [projectId, noLabelsFilter],
  );

  if (typeof document === "undefined") return null;

  const modal = (
    <div
      className={
        "fixed inset-0 z-[10000] flex justify-end transition-opacity duration-200 " +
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
          "fixed inset-0 z-[10000] bg-black/40 transition-opacity duration-200 " +
          (visible ? "opacity-100" : "opacity-0")
        }
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("project.filter.title", "Filters")}
        className={
          "fixed right-0 top-0 z-[10001] h-dvh w-full max-w-md flex flex-col min-h-0 ios-safe-area " +
          "bg-slate-50 dark:bg-gray-900 shadow-lg shadow-slate-200/60 dark:shadow-slate-950/40 ring-1 ring-slate-200 dark:ring-slate-700 " +
          "transform transition-transform duration-200 ease-out " +
          (visible ? "translate-x-0" : "translate-x-full")
        }
        onClick={function (e) {
          e.stopPropagation();
        }}
        onTransitionEnd={handleTransitionEnd}
        onWheel={function (e) {
          e.stopPropagation();
        }}
        onTouchMove={function (e) {
          e.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="shrink-0 sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900 px-4 py-3 transition-colors duration-200">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-400 transition-colors duration-200">
            {t("project.filter.title", "Filters")}
          </h2>
          <button
            type="button"
            onClick={initClose}
            className="rounded-md p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-gray-900 dark:hover:text-slate-50 cursor-pointer transition-colors duration-200"
            aria-label={t("project.filter.aria.closePanel", "Close filters panel")}
            title={t("project.filter.tooltip.close", "Close")}
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-1 min-h-0 flex-col">
          <div className="flex-1 overflow-y-auto p-4">
            <div className="flex flex-col gap-6">
              {/* phases */}
              {phaseOptions.length ? (
                <div className="order-1">
                  <h3 className="px-2 py-2 text-sm font-semibold text-slate-700 dark:text-slate-400">{t("phases.field", "Phase")}</h3>
                  <ul role="list" className="ml-4 space-y-2">
                    {phaseOptions.map(function (phase) { return { value: String(phase.id), label: phase.name }; })
                      .concat([{ value: "none", label: t("phases.none", "No phase") }])
                      .map(function (opt) {
                        return (
                          <li key={opt.value}>
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={urlFilter.data.phases.indexOf(opt.value) !== -1}
                                onChange={function (e) { modifyFilterSet(e.target.checked ? "add" : "del", "phases", opt.value); }}
                              />
                              <span className="text-sm text-slate-800 dark:text-slate-400">{opt.label}</span>
                            </label>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ) : null}

              {/* task roles */}
              <div className="order-3">
                <button
                  type="button"
                  onClick={toggleTaskRoles}
                  aria-expanded={showTaskRoles ? "true" : "false"}
                  className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  title={
                    showTaskRoles
                      ? t("project.filter.common.collapse", "Collapse")
                      : t("project.filter.common.expand", "Expand")
                  }
                >
                  <div className="flex items-center gap-2">
                    <UsersIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                      {t("project.filter.taskRoles.title", "By role in task")}
                    </h3>
                  </div>
                  {showTaskRoles ? (
                    <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>

                {showTaskRoles ? (
                  <ul role="list" className="mt-2 space-y-2 ml-4">
                    {TASK_ROLE_OPTIONS.map(function (opt) {
                      var checked =
                        urlFilter.data.task_roles.indexOf(opt.value) !== -1;
                      return (
                        <li key={opt.value}>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={function (e) {
                                if (e.target.checked) {
                                  modifyFilterSet(
                                    "add",
                                    "task_roles",
                                    opt.value,
                                  );
                                } else {
                                  modifyFilterSet(
                                    "del",
                                    "task_roles",
                                    opt.value,
                                  );
                                }
                              }}
                            />
                            <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                              {opt.label}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>

              {/* common */}
              <div className="order-4">
                <button
                  type="button"
                  onClick={toggleTasks}
                  aria-expanded={showTasks ? "true" : "false"}
                  className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  title={
                    showTasks
                      ? t("project.filter.common.collapse", "Collapse")
                      : t("project.filter.common.expand", "Expand")
                  }
                >
                  <div className="flex items-center gap-2">
                    <ClipboardDocumentCheckIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                      {t("project.filter.tasks.title", "Tasks")}
                    </h3>
                  </div>
                  {showTasks ? (
                    <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>

                {showTasks ? (
                  <div className="mt-2 space-y-2 ml-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={urlFilter.data.overdue === true}
                        onChange={function (e) {
                          modifyFilterSet("set", "overdue", e.target.checked);
                        }}
                      />
                      <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                        {t("project.filter.tasks.overdue", "Overdue tasks")}
                      </span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={urlFilter.data.due_soon === true}
                        onChange={function (e) {
                          modifyFilterSet("set", "due_soon", e.target.checked);
                        }}
                      />
                      <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                        {t("project.filter.tasks.dueSoon", "Due soon")}
                      </span>
                    </label>

                  </div>
                ) : null}
              </div>

              {/* statuses */}
              {statusOptions.length > 0 ? (
                <div className="order-first">
                  <button
                    type="button"
                    onClick={function () { setShowStatuses(function (v) { return !v; }); }}
                    aria-expanded={showStatuses ? "true" : "false"}
                    className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  >
                    <div className="flex items-center gap-2">
                      <ViewColumnsIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                        {t("project.filter.statuses.title", "Status")}
                      </h3>
                    </div>
                    {showStatuses ? (
                      <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    ) : (
                      <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    )}
                  </button>
                  {showStatuses ? (
                    <ul role="list" className="mt-2 space-y-2 ml-4">
                      {statusOptions.map(function (opt) {
                        var checked = (urlFilter.data.statuses.length ? urlFilter.data.statuses : statusBase).indexOf(opt.id) !== -1;
                        return (
                          <li key={opt.id}>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input type="checkbox" checked={checked} onChange={function () { modifyFilterSet("toggle", "statuses", opt.id); }} />
                              <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: opt.color || "#9ca3af" }} />
                              <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">{opt.name}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              {/* priority */}
              <div className="order-2">
                <button
                  type="button"
                  onClick={togglePriorities}
                  aria-expanded={showPriorities ? "true" : "false"}
                  className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  title={
                    showPriorities
                      ? t("project.filter.common.collapse", "Collapse")
                      : t("project.filter.common.expand", "Expand")
                  }
                >
                  <div className="flex items-center gap-2">
                    <FlagIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                      {t("project.filter.priority.title", "Importance")}
                    </h3>
                  </div>
                  {showPriorities ? (
                    <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>

                {showPriorities ? (
                  <ul role="list" className="mt-2 space-y-2 ml-4">
                    {PRIORITY_OPTIONS.map(function (opt) {
                      var checked =
                        urlFilter.data.priorities.indexOf(opt.value) !== -1;
                      return (
                        <li key={opt.value}>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={function (e) {
                                if (e.target.checked) {
                                  modifyFilterSet(
                                    "add",
                                    "priorities",
                                    opt.value,
                                  );
                                } else {
                                  modifyFilterSet(
                                    "del",
                                    "priorities",
                                    opt.value,
                                  );
                                }
                              }}
                            />
                            <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                              {opt.label}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>

              {/* labels */}
              <div className="order-1">
                <button
                  type="button"
                  onClick={toggleLabels}
                  aria-expanded={showLabels ? "true" : "false"}
                  className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  title={
                    showLabels
                      ? t("project.filter.common.collapse", "Collapse")
                      : t("project.filter.common.expand", "Expand")
                  }
                >
                  <div className="flex items-center gap-2">
                    <TagIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                      {t("project.filter.labels.title", "Labels")}
                    </h3>
                  </div>
                  {showLabels ? (
                    <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>

                {showLabels ? (
                  <div className="mt-2 ml-4">
                    {urlFilter.data.labels.filter(function (id) {
                      return id !== 0;
                    }).length > 1 ? (
                      <div
                        role="radiogroup"
                        className="mb-3 inline-flex rounded-lg border border-gray-200 p-0.5 text-xs dark:border-gray-700"
                      >
                        {[
                          ["any", t("project.filter.labels.modeAny", "Any of")],
                          ["all", t("project.filter.labels.modeAll", "All of")],
                        ].map(function (opt) {
                          var active = urlFilter.data.labels_mode === opt[0];
                          return (
                            <button
                              key={opt[0]}
                              type="button"
                              role="radio"
                              aria-checked={active ? "true" : "false"}
                              onClick={function () {
                                modifyFilterSet("set", "labels_mode", opt[0]);
                              }}
                              className={
                                "cursor-pointer rounded-md px-3 py-1 font-medium transition-colors duration-200 " +
                                (active
                                  ? "bg-indigo-600 text-white"
                                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800")
                              }
                            >
                              {opt[1]}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    <ul role="list" className="space-y-2">
                      {(Array.isArray(labelsInfo) ? labelsInfo : []).map(
                        function (l) {
                          var checked =
                            urlFilter.data.labels.indexOf(l.id) !== -1;
                          return (
                            <li key={l.id}>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={function (e) {
                                    if (e.target.checked) {
                                      modifyFilterSet("add", "labels", l.id);
                                    } else {
                                      modifyFilterSet("del", "labels", l.id);
                                    }
                                  }}
                                />
                                {l.id === 0 ? (
                                  <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                                    {l.name}
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 " +
                                      pillPalette(l.color)
                                    }
                                  >
                                    {l.name}
                                  </span>
                                )}
                              </label>
                            </li>
                          );
                        },
                      )}
                    </ul>
                  </div>
                ) : null}
              </div>

              {/* participants */}
              <div className="order-5">
                <button
                  type="button"
                  onClick={toggleParticipants}
                  aria-expanded={showParticipants ? "true" : "false"}
                  className="w-full flex items-center justify-between rounded-md px-2 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors duration-200"
                  title={
                    showParticipants
                      ? t("project.filter.common.collapse", "Collapse")
                      : t("project.filter.common.expand", "Expand")
                  }
                >
                  <div className="flex items-center gap-2">
                    <UsersIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-400 transition-colors duration-200">
                      {t("project.filter.participants.title", "Participants")}
                    </h3>
                  </div>
                  {showParticipants ? (
                    <ChevronDownIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                </button>

                {showParticipants ? (
                  <ul role="list" className="mt-2 space-y-2 ml-4">
                    {(Array.isArray(usersInfo) ? usersInfo : []).map(
                      function (user) {
                        var checked =
                          urlFilter.data.user_ids.indexOf(user.id) !== -1;
                        var fullName = [user.name, user.surname]
                          .filter(Boolean)
                          .join(" ");
                        return (
                          <li key={user.id}>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={function (e) {
                                  if (e.target.checked) {
                                    modifyFilterSet("add", "user_ids", user.id);
                                  } else {
                                    modifyFilterSet("del", "user_ids", user.id);
                                  }
                                }}
                              />
                              <Avatar
                                src={user.userPic}
                                alt={fullName}
                                fallback={fullName}
                                size={24}
                              />
                              <span className="text-sm text-slate-800 dark:text-slate-400 transition-colors duration-200">
                                {fullName}
                              </span>
                            </label>
                          </li>
                        );
                      },
                    )}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="shrink-0 border-t border-gray-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900 p-3 transition-colors duration-200">
            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-slate-50 hover:bg-indigo-500 cursor-pointer transition-colors duration-200"
                aria-label={t("project.filter.aria.apply", "Apply filter")}
                title={t("project.filter.tooltip.apply", "Apply filter")}
                onClick={runSearch}
              >
                {t("project.filter.actions.search", "Search")}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}

import usePageTiming from "../../../performance/usePageTiming";
import { rememberTaskColumns } from "../../Task/taskColumnsStore";
import React, {
  useEffect,
  useContext,
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { readIdsParam } from "../shared/filterParams.js";
import {
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import { useOpenTask } from "../../Task/useOpenTask";
import Column from "./Column/Column";
import AddColumnForm from "./AddColumnForm";
import rest from "../../../http/axios";
import { DragDropContext, Droppable } from "@hello-pangea/dnd";
import KanbanSkeleton from "./KanbanSkeleton";
import { readBoardCache, writeBoardCache } from "../viewCache";
import { useProjectPhases } from "../../Phases/ProjectPhaseContext";
import { assignPhase, matchesPhase } from "../../Phases/phaseUtils";
import { extractErrorText, isPaywallError } from "../../../utils/errorText";
import AddTaskModal from "../../AddTaskModal";
import useBoardAdapters from "./useBoardAdapters";
import useBoardRealtime from "../shared/useBoardRealtime";
import { useTranslation } from "react-i18next";

// CONTEXTS
import { useProject } from "../../ProjectContext";
import { BoardContext } from "./BoardContext";
import BasicContext from "../../../Context/BasicContext";
import useSocket from "../../../socket/useSocket";
import { useTaskManagerViewContext } from "../TaskManagerViewContext.jsx";
import { subscribeProjectTaskEvents } from "../../taskEvents";
import { runBulkStageAction } from "../shared/bulkStageActions";
import { selectionStageStatus } from "../shared/selectionStageStatus.mjs";

// Кэшируем витрину только для «совсем без фильтров»: комбинаций фильтров
// сколько угодно, а без кэша доска каждый раз открывалась бы с пустого экрана.
function isCacheableFilter(queryString) {
  return queryString === "";
}


export default function KanbanView() {
  // ── Project context (Command Bus + meta) ────────────────────────────────
  const { projectId, activeTab, permissions, settings, activeColumnIds, updateColumnMeta, removeColumnMeta } =
    useProject();

  const { t } = useTranslation();

  // ── Other hooks/ctx ─────────────────────────────────────────────────────
  const { showSnackbar } = useContext(BasicContext);
  const { socket } = useSocket();

  const { taskId } = useParams();
  const {
    filterStr, reportSelection,
    showFiltersModal, clearFilters, showChangesModal, hasNewChanges,
  } = useTaskManagerViewContext();
  const phaseScope = useProjectPhases();
  // Запрос доски = сохранённый фильтр проекта + выбранный в шапке этап.
  const boardQuery = phaseScope.query(filterStr);

  const projectAreaRef = useRef(null);
  const alertLineRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  // ── Local state ─────────────────────────────────────────────────────────
const [stateIsLoaded, setStateIsLoaded] = useState(false);
  const [timedProjectId, setTimedProjectId] = useState(null);
  usePageTiming("board", projectId, stateIsLoaded && timedProjectId === projectId);
  const [columns, setColumns] = useState([]);
  // Фильтр по статусам (общий filterStr): на доске показываем только выбранные колонки.
  const visibleColumns = useMemo(function () {
    var ids = readIdsParam(filterStr, "statuses");
    return ids.length ? columns.filter(function (c) { return ids.indexOf(Number(c.column_id)) >= 0; }) : columns;
  }, [columns, filterStr]);

  // Управляет открытием/закрытием модального окна создания задачи
  const [addTaskModalSettings, setAddTaskModalSettings] = useState({
    active: false,
    columnId: null,
  });

  const [columnSeq, setColumnSeq] = useState({});

  const [urlFilter, setUrlFilter] = useState("");
  const [shiftScreenToColumnStatus, setShiftScreenToColumnStatus] =
    useState(false);

  const latestColumns = useRef(columns);
  const quickAddHandledRef = useRef(false);
  const loadSeqRef = useRef(0);

  // ── Multi-select ─────────────────────────────────────────────────────────
  const [selectedTasks, setSelectedTasks] = useState([]); // [{ taskId, columnId }]

  const selectedTaskIds = useMemo(
    function () {
      return new Set(
        selectedTasks.map(function (item) {
          return String(item.taskId);
        }),
      );
    },
    [selectedTasks],
  );

  function handleToggleTaskSelect(taskId, columnId) {
    setSelectedTasks(function (prev) {
      var exists = prev.some(function (item) {
        return String(item.taskId) === String(taskId);
      });

      if (exists) {
        return prev.filter(function (item) {
          return String(item.taskId) !== String(taskId);
        });
      }

      return prev.concat([{ taskId: taskId, columnId: columnId }]);
    });
  }

  useEffect(
    function () {
      reportSelection({ count: selectedTasks.length, ids: selectedTaskIds, onDelete: handleBulkDelete, onMigrate: handleBulkMigrate, onSetPhase: permissions.createTask ? handleBulkPhase : null, onMove: permissions.updateColumn ? handleBulkMove : null, onComplete: permissions.updateColumn ? handleBulkComplete : null, stageStatus: selectionStageStatus(selectedTaskIds, columns.flatMap(column => column.tasks || [])) });
    },
    [selectedTasks, selectedTaskIds, columns, reportSelection, permissions, projectId, socket],
  );

  useEffect(
    function () {
      return function () {
        reportSelection({ count: 0, onDelete: null });
      };
    },
    [reportSelection],
  );

  const createTaskRequested = useMemo(
    function () {
      var searchParams = new URLSearchParams(location.search || "");
      return searchParams.get("createTask") === "true";
    },
    [location.search],
  );

  const quickAddColumnId = useMemo(
    function () {
      var ids = Array.isArray(activeColumnIds) ? activeColumnIds : [];
      return ids.length ? ids[0] : null;
    },
    [activeColumnIds],
  );

  const permissionsResolved = useMemo(
    function () {
      if (!permissions || typeof permissions !== "object") return false;
      return Object.keys(permissions).length > 0;
    },
    [permissions],
  );

  const canCreateTask = Boolean(permissionsResolved && permissions.createTask);

  // ─ Board adapters ────── функция для оптимизации загрузки адаптеров ──────
  const getUrlFilter = useCallback(
    function () {
      return urlFilter;
    },
    [urlFilter],
  );

  const {
    addTask,
    deleteTask,
    applyTaskEvent,
  } = useBoardAdapters({
    setColumns: setColumns,
    projectId: projectId,
    getUrlFilter: getUrlFilter,
    showSnackbar: showSnackbar,
  });

  // ── Helpers (иммутабельные апдейты) ─────────────────────────────────────
  function eq(a, b) {
    return String(a) === String(b);
  }

  function updateColumn(prevColumns, columnId, columnUpdater) {
    return prevColumns.map(function (col) {
      if (!eq(col.column_id, columnId)) return col;
      var updated = columnUpdater(col);
      return updated;
    });
  }

  function moveTaskWithinSameColumn(prevColumns, columnId, fromIdx, toIdx) {
    return prevColumns.map(function (col) {
      if (!eq(col.column_id, columnId)) return col;
      var nextTasks = Array.isArray(col.tasks) ? col.tasks.slice() : [];
      var movedArr = nextTasks.splice(fromIdx, 1);
      var moved = movedArr[0];
      nextTasks.splice(toIdx, 0, moved);
      return Object.assign({}, col, { tasks: nextTasks });
    });
  }

  function removeTaskFromColumn(prevColumns, columnId, taskId) {
    var removedTask = null;

    var mid = prevColumns.map(function (col) {
      if (!eq(col.column_id, columnId)) return col;
      var nextTasks = [];
      if (Array.isArray(col.tasks)) {
        col.tasks.forEach(function (t) {
          if (eq(t.id, taskId)) {
            removedTask = t;
          } else {
            nextTasks.push(t);
          }
        });
      }
      var nextCount =
        typeof col.numberOfTasks === "number"
          ? col.numberOfTasks - (removedTask ? 1 : 0)
          : col.numberOfTasks;
      return Object.assign({}, col, {
        tasks: nextTasks,
        numberOfTasks: nextCount,
      });
    });

    return { columns: mid, removedTask: removedTask };
  }

  // ── Middle-click scroll helpers ─────────────────────────────────────────
  const [wheelIsDown, setwheelIsDown] = useState(false);
  const [offsetLeft, setOffsetLeft] = useState(0);
  const lastMouseX = useRef(0);

  // ⭐ мемоизированные обработчики для mousedown / mouseup
  const handleMouseDown = useCallback(function (e) {
    if (e.button === 1) {
      setwheelIsDown(true);
      lastMouseX.current = e.clientX;
      if (projectAreaRef.current) {
        projectAreaRef.current.style.cursor = "grabbing";
        setOffsetLeft(projectAreaRef.current.scrollLeft);
      }
      e.preventDefault();
    }
  }, []);

  const handleMouseUp = useCallback(function (e) {
    if (e.button === 1) {
      setwheelIsDown(false);
      if (projectAreaRef.current) {
        projectAreaRef.current.style.cursor = "grab";
        setOffsetLeft(projectAreaRef.current.scrollLeft);
      }
      e.preventDefault();
    }
  }, []);

  // ⭐ мемоизированный обработчик движения мыши
  const handleMouseMove = useCallback(
    function (e) {
      if (wheelIsDown && projectAreaRef.current) {
        var dx = e.clientX - lastMouseX.current;
        projectAreaRef.current.scrollTo({ left: offsetLeft - dx });
      }
    },
    [wheelIsDown, offsetLeft],
  );

  // ── Loaders ─────────────────────────────────────────────────────────────
  // ⭐ мемоизированная загрузка из localStorage
  const loadProjectFromLocalStorage = useCallback(
    function (queryString) {
      var localProjectData = readBoardCache(projectId);
      if (
        !localProjectData ||
        !Array.isArray(localProjectData.columns) ||
        // Задачи без lastMessage — кэш старого формата. Пустая доска — тоже кэш.
        localProjectData.columns.some(function (c) {
          return (c.tasks || []).some(function (t) {
            return !Object.prototype.hasOwnProperty.call(t, "lastMessage");
          });
        })
      ) {
        return;
      }

      setColumns(localProjectData.columns);
    },
    [projectId],
  );

  // ⭐ мемоизированная основная загрузка проекта
  const loadProject = useCallback(
    function (queryString, softLoad) {
      if (softLoad === undefined) softLoad = true;

      if (softLoad === true && isCacheableFilter(queryString || "")) {
        loadProjectFromLocalStorage(queryString || "");
      }

      setUrlFilter(queryString || "");
      setShiftScreenToColumnStatus(false);

      // Поздний ответ на прежний запрос (другой этап или фильтр) не должен затирать новый.
      loadSeqRef.current += 1;
      var seq = loadSeqRef.current;

      rest
        .get("load_data_for_board/" + projectId + "?" + (queryString || ""))
        .then(function (response) {
          if (seq !== loadSeqRef.current) return;
          var rsp = response.data;

          var cMeta = [];
          rsp.columns.forEach(function (col) {
            cMeta.push({ id: col.column_id, name: col.name });
          });

          setColumns(rsp.columns);
          setStateIsLoaded(true);
          setTimedProjectId(projectId);

          var newColumnSeq = {};
          rsp.columns.map(function (el, idx) {
            newColumnSeq[el.column_id.toString()] = idx;
            return null;
          });
          setColumnSeq(newColumnSeq);
        })
        .catch(function () {
          showSnackbar("Нет доступа к интернету", "warning");
        });
    },
    [projectId, showSnackbar, loadProjectFromLocalStorage],
  );

  // ── Helpers & mutations (refactored immutably) ──────────────────────────
  function shiftScreenToColumn() {
    var idx = columns.findIndex(function (c) {
      return Array.isArray(c.tasks) && c.tasks.length > 0;
    });
    if (idx > 0 && projectAreaRef.current) {
      var el = projectAreaRef.current.children[0].children[idx];
      if (el)
        projectAreaRef.current.scrollTo({
          left: el.offsetLeft,
          behavior: "smooth",
        });
    }
  }

  // ⭐ мемоизированные хендлеры для колонок (идут в пропсы/контекст)
  const adoptColumnName = useCallback(function (columnId, columnName) {
    setColumns(function (prev) {
      return updateColumn(prev, columnId, function (col) {
        return Object.assign({}, col, { name: columnName });
      });
    });
    if (updateColumnMeta) updateColumnMeta(columnId, { name: columnName });
  }, [updateColumnMeta]);

  const adoptColumnColor = useCallback(function (columnId, color) {
    setColumns(function (prev) {
      return updateColumn(prev, columnId, function (col) {
        return Object.assign({}, col, { color: color });
      });
    });
    if (updateColumnMeta) updateColumnMeta(columnId, { color: color });
  }, [updateColumnMeta]);

  const updateColumnData = useCallback(function (columnId, data) {
    setColumns(function (prev) {
      return updateColumn(prev, columnId, function (col) {
        var list = Array.isArray(col.tasks) ? col.tasks : [];
        var incoming = Array.isArray(data) ? data : [];
        if (incoming.length === 0) return col;

        var seenIds = new Set(
          list
            .filter(function (task) {
              return task && typeof task.id !== "undefined";
            })
            .map(function (task) {
              return String(task.id);
            }),
        );

        var uniqueIncoming = incoming.filter(function (task) {
          if (!task || typeof task.id === "undefined") return true;
          var key = String(task.id);
          if (seenIds.has(key)) return false;
          seenIds.add(key);
          return true;
        });

        if (uniqueIncoming.length === 0) return col;
        return Object.assign({}, col, { tasks: list.concat(uniqueIncoming) });
      });
    });
  }, []);

  const addColumn = useCallback(
    function (event) {
      event.preventDefault();
      if (permissions.createTask == false) return;

      var vals = Object.values(columnSeq);
      var nextOrderId = Math.max.apply(Math, vals.concat([-1])) + 1;

      rest
        .post("/add_column", {
          name: event.target[0].value,
          projectId: projectId,
        })
        .then(function (response) {
          var rsp = response.data;
          var newCol = {
            column_id: rsp.id,
            color: rsp.color,
            name: event.target[0].value,
            numberOfTasks: 0,
            tasks: [],
            sortOrder: "id_desc",
            order: nextOrderId,
            type: null,
          };
          setColumns(function (prev) {
            return prev.concat([newCol]);
          });
          var newSeq = Object.assign({}, columnSeq);
          newSeq[rsp.id] = nextOrderId;
          setColumnSeq(newSeq);
        });
    },
    [permissions, columnSeq, projectId],
  );

  const deleteColumn = useCallback(
    function (columnId) {
      if (permissions.createTask == false) return;
      setColumns(function (prev) {
        return prev.filter(function (col) {
          return !eq(col.column_id, columnId);
        });
      });
      var newSeq = Object.assign({}, columnSeq);
      delete newSeq[String(columnId)];
      setColumnSeq(newSeq);
      if (removeColumnMeta) removeColumnMeta(columnId);
    },
    [permissions, columnSeq, removeColumnMeta],
  );

  function handleBulkPhase(phaseId) {
    return assignPhase(projectId, selectedTasks.map(item => item.taskId), phaseId, socket && socket.id)
      .then(function () { setSelectedTasks([]); })
      .catch(function (error) {
        if (!isPaywallError(error)) showSnackbar(extractErrorText(error, t("phases.assignError", "Could not change the phase")), "error");
      });
  }

  async function handleBulkStage(targetColumnId, status) {
    const failed = await runBulkStageAction({ projectId, tasks: selectedTasks, targetColumnId, status, socketId: socket && socket.id ? socket.id : null });
    const processed = new Set(selectedTasks.map(item => String(item.taskId)));
    const failedIds = new Set(failed.map(item => String(item.taskId)));
    setSelectedTasks(prev => prev.filter(item => !processed.has(String(item.taskId)) || failedIds.has(String(item.taskId))));
    if (failed.length) {
      showSnackbar(t("project.shell.bulkStageError", "Some tasks could not be updated. Please try again."), "error");
      loadProject(boardQuery, false);
    }
  }

  function handleBulkMove(columnId) { return handleBulkStage(columnId); }
  function handleBulkComplete(status) { return handleBulkStage(null, status); }

  // Выделение снимается только после ответа сервера: до этого задачи подсвечены, а кнопка ждёт.
  function unselect(items) {
    const ids = new Set(items.map(item => String(item.taskId)));
    setSelectedTasks(prev => prev.filter(item => !ids.has(String(item.taskId))));
  }

  async function handleBulkDelete() {
    const tasks = selectedTasks.filter(item => item.columnId != null);
    if (!tasks.length) return;

    const idsByColumn = new Map();
    tasks.forEach(function (item) {
      if (!idsByColumn.has(item.columnId)) idsByColumn.set(item.columnId, []);
      idsByColumn.get(item.columnId).push(item.taskId);
    });

    let failed = false;
    await Promise.all(Array.from(idsByColumn, async function ([columnId, taskIds]) {
      try {
        const response = await rest.post("/delete_multiple_tasks", { projectId, columnId, taskIds, clientSocketId: socket && socket.id ? socket.id : null });
        if (!response.data || response.data.status !== "ok") throw new Error("Bulk delete failed");
        taskIds.forEach(taskId => deleteTask({ projectId, columnId, taskId }));
        unselect(taskIds.map(taskId => ({ taskId })));
      } catch (error) {
        console.error("Bulk delete error", error);
        failed = true;
      }
    }));
    if (failed) showSnackbar(t("project.shell.bulkStageError", "Some tasks could not be updated. Please try again."), "error");
  }

  async function handleBulkMigrate(targetProjectId) {
    const tasks = selectedTasks.slice();
    if (!tasks.length || !targetProjectId) return;
    try {
      const response = await rest.post("/migrate_tasks", {
        taskIds: tasks.map(item => item.taskId),
        targetProjectId,
        clientSocketId: socket && socket.id ? socket.id : null,
      });
      if (!response.data || response.data.status !== "ok") throw new Error("Bulk migrate failed");
      tasks.forEach(item => deleteTask({ projectId, columnId: item.columnId, taskId: item.taskId }));
      unselect(tasks);
    } catch (error) {
      console.error("Bulk migrate error", error);
      showSnackbar(t("project.shell.bulkStageError", "Some tasks could not be updated. Please try again."), "error");
    }
  }

  const openTask = useOpenTask();
  // Открытая задача перестаёт быть «новой» сразу, не дожидаясь ответа сервера.
  const showTaskModal = useCallback(function (taskId, options) {
    setColumns(function (prev) {
      return prev.map(function (col) {
        if (!Array.isArray(col.tasks) || !col.tasks.some(function (task) { return task && task.isNew && String(task.id) === String(taskId); })) return col;
        return Object.assign({}, col, { tasks: col.tasks.map(function (task) {
          return task && task.isNew && String(task.id) === String(taskId) ? Object.assign({}, task, { isNew: false }) : task;
        }) });
      });
    });
    openTask(taskId, options);
  }, [openTask]);

  const showAddTaskModal = useCallback(function (columnId) {
    setAddTaskModalSettings({
      active: true,
      columnId: columnId,
    });
  }, []);

  const closeAddTaskModal = useCallback(function () {
    setAddTaskModalSettings({
      active: false,
      columnId: null,
    });
  }, []);

  const onDragEnd = useCallback(
    function (result) {
      if (permissions.changeColumn == false) return;

      var destination = result && result.destination;
      var source = result && result.source;
      var draggableId = result && result.draggableId;
      var type = result && result.type;

      if (type === "task") {
        if (!destination) return;
        if (
          destination.droppableId === source.droppableId &&
          destination.index === source.index
        )
          return;

        if (destination.droppableId === source.droppableId) {
          setColumns(function (prev) {
            return moveTaskWithinSameColumn(
              prev,
              parseInt(destination.droppableId, 10),
              source.index,
              destination.index,
            );
          });

          var move1 = {
            projectId: projectId,
            taskId: parseInt(draggableId, 10),
            currentColumnId: parseInt(source.droppableId, 10),
            targetColumnId: parseInt(destination.droppableId, 10),
            destinationPosition: destination.index,
            clientSocketId: socket && socket.id ? socket.id : null,
          };
          rest
            .post("/update_task_column", move1)
            .then(function (response) {
              var ack = response && response.data ? response.data : null;
              if (!ack || ack.status !== "ok") return;
              if (typeof ack.isFinished !== "boolean") return;

              setColumns(function (prev) {
                var cols = Array.isArray(prev) ? prev : [];
                return cols.map(function (col) {
                  if (
                    !col ||
                    String(col.column_id) !== String(move1.targetColumnId)
                  )
                    return col;
                  var tasks = Array.isArray(col.tasks) ? col.tasks : [];
                  var nextTasks = tasks.map(function (t) {
                    if (!t || String(t.id) !== String(move1.taskId)) return t;
                    return Object.assign({}, t, { isFinished: ack.isFinished });
                  });
                  return Object.assign({}, col, { tasks: nextTasks });
                });
              });
            })
            .catch(function () {});
          return;
        } else {
          // межколоночный перенос
          var taskIdNum = parseInt(draggableId, 10);
          var srcColId = parseInt(source.droppableId, 10);
          var dstColId = parseInt(destination.droppableId, 10);

          setColumns(function (prev) {
            var removed = removeTaskFromColumn(prev, srcColId, taskIdNum);
            var task = removed.removedTask;
            if (task) {
              task = Object.assign({}, task, {
                columnSuccessStatus: false,
              });
              var withInserted = removed.columns.map(function (col) {
                if (!eq(col.column_id, dstColId)) return col;
                var nextTasks = Array.isArray(col.tasks)
                  ? col.tasks.slice()
                  : [];
                nextTasks.splice(destination.index, 0, task);
                var nextCount =
                  typeof col.numberOfTasks === "number"
                    ? col.numberOfTasks + 1
                    : col.numberOfTasks;
                return Object.assign({}, col, {
                  tasks: nextTasks,
                  numberOfTasks: nextCount,
                });
              });
              return withInserted;
            }
            return prev;
          });

          var move2 = {
            projectId: projectId,
            taskId: taskIdNum,
            currentColumnId: srcColId,
            targetColumnId: dstColId,
            destinationPosition: destination.index,
            clientSocketId: socket && socket.id ? socket.id : null,
          };
          rest
            .post("/update_task_column", move2)
            .then(function (response) {
              var ack = response && response.data ? response.data : null;
              if (!ack || ack.status !== "ok") return;
              if (typeof ack.isFinished !== "boolean") return;

              setColumns(function (prev) {
                var cols = Array.isArray(prev) ? prev : [];
                return cols.map(function (col) {
                  if (
                    !col ||
                    String(col.column_id) !== String(move2.targetColumnId)
                  )
                    return col;
                  var tasks = Array.isArray(col.tasks) ? col.tasks : [];
                  var nextTasks = tasks.map(function (t) {
                    if (!t || String(t.id) !== String(move2.taskId)) return t;
                    return Object.assign({}, t, { isFinished: ack.isFinished });
                  });
                  return Object.assign({}, col, { tasks: nextTasks });
                });
              });
            })
            .catch(function () {});
          return;
        }
      }

      if (type === "column") {
        var myId = parseInt(draggableId.substr(3), 10);
        var draggableItem2 = columns.filter(function (el) {
          return eq(el.column_id, myId);
        })[0];

        // Индексы dnd относятся к видимым колонкам; скрытые фильтром остаются на своих местах.
        var visIds = readIdsParam(filterStr, "statuses");
        var visCols = visIds.length ? columns.filter(function (c) { return visIds.indexOf(Number(c.column_id)) >= 0; }) : columns;
        var movedVis = visCols.slice();
        movedVis.splice(source.index, 1);
        movedVis.splice(destination.index, 0, draggableItem2);
        var visSet = new Set(visCols.map(function (c) { return c.column_id; }));
        var visPos = 0;
        var newCols2 = columns.map(function (c) { return visSet.has(c.column_id) ? movedVis[visPos++] : c; });

        var newSeq2 = {};
        newCols2.map(function (col, index) {
          newSeq2[col.column_id.toString()] = index;
          return null;
        });
        setColumns(newCols2.map((column, index) => ({ ...column, order: index })));
        setColumnSeq(newSeq2);

        rest.post("/update_column_seq", {
          newColumnSeq: newSeq2,
          projectId: projectId,
        });
      }
    },
    [permissions, columns, projectId, socket, filterStr],
  );

  // ── Effects: listeners, cache, initial load ─────────────────────────────
  useEffect(
    function () {
      if (!createTaskRequested) {
        quickAddHandledRef.current = false;
        return;
      }
      if (quickAddHandledRef.current) return;
      if (!permissionsResolved) return;

      if (!canCreateTask) return;

      if (quickAddColumnId == null) return;

      setAddTaskModalSettings({ active: true, columnId: quickAddColumnId });
      quickAddHandledRef.current = true;
    },
    [
      createTaskRequested,
      quickAddColumnId,
      permissionsResolved,
      canCreateTask,
    ],
  );

  useEffect(
    function () {
      document.addEventListener("mousedown", handleMouseDown);
      document.addEventListener("mouseup", handleMouseUp);
      return function () {
        document.removeEventListener("mousedown", handleMouseDown);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    },
    [projectId, handleMouseDown, handleMouseUp],
  );

  // ✅ Реакция на изменение filterStr
  useEffect(
    function () {
      var queryString = boardQuery || "";
      var softLoad = isCacheableFilter(queryString);

      setColumns([]);
      setShiftScreenToColumnStatus(false);

      loadProject(queryString, softLoad);
    },
    [boardQuery, loadProject],
  );

  // ⭐ Mousemove вешаем только когда wheelIsDown === true
  useEffect(
    function () {
      if (!wheelIsDown) return;

      document.addEventListener("mousemove", handleMouseMove);
      return function () {
        document.removeEventListener("mousemove", handleMouseMove);
      };
    },
    [wheelIsDown, handleMouseMove],
  );

  // Кэш и авто-скролл
  const saveCacheTimeoutRef = useRef(null);

  useEffect(
    function () {
      latestColumns.current = columns;
      if (columns.length) rememberTaskColumns(projectId, columns);

      if (isCacheableFilter(urlFilter) && columns.length > 0) {
        if (saveCacheTimeoutRef.current !== null) {
          clearTimeout(saveCacheTimeoutRef.current);
        }

        saveCacheTimeoutRef.current = setTimeout(function () {
          writeBoardCache(projectId, columns);
          saveCacheTimeoutRef.current = null;
        }, 500);
      }

      if (
        shiftScreenToColumnStatus === true ||
        columns.length === 0 ||
        urlFilter === ""
      )
        return;
      shiftScreenToColumn();
      setShiftScreenToColumnStatus(true);
    },
    [columns, urlFilter, projectId, shiftScreenToColumnStatus],
  ); // eslint-disable-line

  // Доска применяет одно и то же доменное событие независимо от источника.
  useEffect(
    function () {
      return subscribeProjectTaskEvents(function (type, payload, meta) {
        if (type === "phases_changed" || type === "update_task_phase") {
          if (Number(payload.projectId) !== Number(projectId)) return;
          // При выбранном этапе меняется сам состав доски, иначе достаточно поправить метки карточек.
          if (type === "phases_changed" || phaseScope.selected != null) {
            loadProject(boardQuery, false);
            return;
          }
          var ids = new Set((payload.taskIds || []).map(String));
          setColumns(function (prev) {
            return prev.map(function (col) {
              if (!Array.isArray(col.tasks) || !col.tasks.some(function (task) { return ids.has(String(task.id)); })) return col;
              return Object.assign({}, col, { tasks: col.tasks.map(function (task) {
                return ids.has(String(task.id)) ? Object.assign({}, task, { phase: payload.phase || null }) : task;
              }) });
            });
          });
          return;
        }
        if (type === "add_task_in_project" && payload.taskObj && !matchesPhase(phaseScope.selected, payload.taskObj.phase)) return;
        applyTaskEvent(type, payload, meta);
      });
    },
    [applyTaskEvent, projectId, boardQuery, loadProject, phaseScope.selected],
  );

  // Socket — только транспорт: бизнес-логика находится в applyTaskEvent.
  useBoardRealtime(setColumns);

  // Глобальная карточка публикует сюда локальные события, а удалённые клиенты
  // приходят тем же путём через socket listeners выше.

  // ── Мемоизированное значение контекста (BoardContext) ───────────────────
  const boardCtxValue = useMemo(
    function () {
      return {
        adoptColumnNameEvent: adoptColumnName,
        adoptColumnColorEvent: adoptColumnColor,
        deleteColumnEvent: deleteColumn,
      };
    },
    [adoptColumnName, adoptColumnColor, deleteColumn],
  );

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full min-h-0 flex-col primary-bg-surface bg-[radial-gradient(circle_at_top,_rgba(254,240,208,0.42),transparent_28%)] text-gray-900 dark:bg-gray-950 dark:text-gray-300 transition-colors duration-300">
      <BoardContext.Provider value={boardCtxValue}>
        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable
            droppableId="columns-area"
            direction="horizontal"
            type="column"
          >
            {function (provided) {
              return (
                <div className="flex-1 min-h-0">
                  {/* ХОЛСТ: горизонтальный скролл, на всю высоту */}
                  <div
                    ref={projectAreaRef}
                    className="
                      relative flex h-full min-h-0 w-full items-start
                      overflow-x-auto
                      px-4 sm:px-6 lg:px-8 py-3
                      cursor-grab bg-cover bg-center
                   
                      transition-colors duration-300
                    "
                    {...provided.droppableProps}
                  >
                    {/* ЛЕНТА КОЛОНОК */}
                    <div
                      className="flex h-full min-h-0 items-start gap-4"
                      ref={provided.innerRef}
                    >
                      {columns.length !== 0 ? (
                        <>
                          {visibleColumns.map(function (column, index) {
                            return (
                              <Column
                                projectId={projectId}
                                createTaskPermission={permissions.createTask}
                                index={index}
                                column={column}
                                key={column.column_id}
                                urlFilter={urlFilter}
                                updateColumnDataEvent={updateColumnData}
                                showTaskModalEvent={showTaskModal}
                                showAddTaskModalEvent={showAddTaskModal}
                                selectedTaskIds={selectedTaskIds}
                                onToggleTaskSelect={handleToggleTaskSelect}
                              />
                            );
                          })}
                          <AddColumnForm addColumn={addColumn} />
                        </>
                      ) : (
                        <KanbanSkeleton />
                      )}
                      {provided.placeholder}
                    </div>
                  </div>
                </div>
              );
            }}
          </Droppable>
        </DragDropContext>

        {addTaskModalSettings.active && (
          <AddTaskModal
            columnId={addTaskModalSettings.columnId}
            addTaskEvent={function (payload) {
              if (payload && payload.taskObj && !matchesPhase(phaseScope.selected, payload.taskObj.phase)) return;
              addTask.apply(null, arguments);
            }}
            onClose={closeAddTaskModal}
          />
        )}
      </BoardContext.Provider>
    </div>
  );
}

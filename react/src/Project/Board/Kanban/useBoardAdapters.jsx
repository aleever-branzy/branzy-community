// src/components/Project/Board/hooks/useBoardAdapters.js
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/**
 * useBoardAdapters
 * Универсальные адаптеры для иммутабельного обновления колонок и задач.
 *
 * options:
 *  - setColumns: React.Dispatch<SetStateAction<Column[]>>
 *  - getUrlFilter?: () => string               // чтобы игнорировать динамические addTask при активных фильтрах
 *  - showSnackbar?: (msg: string, type: string) => void
 *
 * Возвращает набор функций:
 *  clearNotificationsInTask, adoptTaskName, adoptTaskDateTo,
 *  adoptTaskSubscribers, adoptTaskResponsible, adoptTaskLabels,
 *  adoptTaskColumn, adoptTaskColumnSuccessStatus,
 *  addTask, deleteTask, adoptTaskPriority
 */

export default function useBoardAdapters(options) {
  const { t } = useTranslation();

  var setColumns = options.setColumns;
  var projectId = options.projectId;
  var getUrlFilter =
    typeof options.getUrlFilter === "function"
      ? options.getUrlFilter
      : function () {
          return "";
        };
  var showSnackbar =
    typeof options.showSnackbar === "function"
      ? options.showSnackbar
      : function () {};

  // ---------- базовые утилиты ----------
  function eq(a, b) {
    return String(a) === String(b);
  }

  // Единственный примитив: точечная замена одной колонки по columnId
  function updateColumn(prevColumns, columnId, columnUpdater) {
    return prevColumns.map(function (col) {
      if (!eq(col.column_id, columnId)) return col;
      return columnUpdater(col);
    });
  }

  // Шорткат: обновить конкретную задачу внутри конкретной колонки
  function updateTaskInColumn(prevColumns, _columnId, taskId, taskUpdater) {
    // columnId в событии может устареть, если перенос и изменение поля были
    // отправлены подряд. taskId уникален в проекте, поэтому ищем по всей доске.
    return prevColumns.map(function (col) {
      if (!Array.isArray(col.tasks)) return col;
      var changed = false;
      var nextTasks = col.tasks.map(function (task) {
        if (!eq(task.id, taskId)) return task;
        changed = true;
        return taskUpdater(task);
      });
      return changed ? Object.assign({}, col, { tasks: nextTasks }) : col;
    });
  }

  // Удалить задачу из колонки (с подсчётом numberOfTasks)
  function removeTaskFromColumn(prevColumns, columnId, taskId) {
    var removedTask = null;

    var mid = updateColumn(prevColumns, columnId, function (col) {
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

  // Добавить задачу в начало колонки (с инкрементом numberOfTasks)
  function addTaskToColumnTop(prevColumns, columnId, taskObj) {
    return updateColumn(prevColumns, columnId, function (col) {
      var list = Array.isArray(col.tasks) ? col.tasks : [];
      var nextTasks = [taskObj].concat(list);
      var nextCount =
        typeof col.numberOfTasks === "number"
          ? col.numberOfTasks + 1
          : col.numberOfTasks;

      return Object.assign({}, col, {
        tasks: nextTasks,
        numberOfTasks: nextCount,
      });
    });
  }

  // ---------- адаптеры (каждый мемоизирован через useCallback) ----------

  const clearNotificationsInTask = useCallback(
    function (columnId, taskId) {
      setColumns(function (prev) {
        return updateTaskInColumn(prev, columnId, taskId, function (task) {
          return Object.assign({}, task, { messsageNtfc: 0, lastMessage: null, changeNtfc: 0, isNew: false });
        });
      });
    },
    [setColumns]
  );

  const adoptTaskName = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId) return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            return Object.assign({}, t, { name: payload.taskName });
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskDateTo = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId) return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            return Object.assign({}, t, { daysTo: payload.daysTo });
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskSubscribers = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId || !payload.action)
        return;

      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            var prevSubs = Array.isArray(t.subscribers) ? t.subscribers : [];

            if (payload.action === "add") {
              var exists = prevSubs.some(function (s) {
                return String(s.userId) === String(payload.userId);
              });
              var newSub = {
                userId: payload.userId,
                userPic: payload.userPic,
                username: payload.userName,
                isResponsible: payload.isResponsible === true,
                active: true,
              };
              var nextSubs = exists
                ? prevSubs.map(function (s) {
                    return String(s.userId) === String(payload.userId)
                      ? Object.assign({}, s, newSub)
                      : s;
                  })
                : [newSub].concat(prevSubs);
              return Object.assign({}, t, { subscribers: nextSubs });
            }

            if (payload.action === "remove") {
              var filtered = prevSubs.filter(function (s) {
                return String(s.userId) !== String(payload.userId);
              });
              return Object.assign({}, t, { subscribers: filtered });
            }

            return t;
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskResponsible = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId || !payload.userId)
        return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            var list = Array.isArray(t.subscribers) ? t.subscribers : [];
            var responsibleUserId = payload.responsibleUserId;
            var next = list.map(function (s) {
              return Object.assign({}, s, {
                isResponsible: responsibleUserId != null && String(s.userId) === String(responsibleUserId),
              });
            });
            return Object.assign({}, t, { subscribers: next });
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskLabels = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId) return;
      if (!Array.isArray(payload.labels)) return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            return Object.assign({}, t, { labels: payload.labels });
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskColumn = useCallback(
    function (payload) {
      if (!payload) return;

      var currentColumnId = payload.currentColumnId;
      var targetColumnId = payload.targetColumnId;
      var taskId = payload.taskId;

      setColumns(function (prev) {
        // убрать из текущей колонки
        var removed = removeTaskFromColumn(prev, currentColumnId, taskId);
        var taskToMove = removed.removedTask;
        if (!taskToMove) {
          // Повторное/ack-событие после оптимистичного переноса: позиция уже
          // применена, но сервер мог вернуть вычисляемый isFinished.
          if (typeof payload.isFinished !== "boolean") return prev;
          return updateTaskInColumn(
            prev,
            targetColumnId,
            taskId,
            function (task) {
              return Object.assign({}, task, {
                isFinished: payload.isFinished,
              });
            }
          );
        }

        var previousChange =
          taskToMove.changeNtfc && typeof taskToMove.changeNtfc === "object"
            ? taskToMove.changeNtfc
            : {};

        // нормализуем поля после перемещения
        taskToMove = Object.assign({}, taskToMove, {
          columnSuccessStatus: false,
          changeNtfc: {
            count:
              Number(previousChange.count || 0) +
              (payload._local === true ? 0 : 1),
            action:
              typeof payload.moveDirection === "string"
                ? payload.moveDirection
                : previousChange.action || "",
          },
          isFinished:
            payload && typeof payload.isFinished === "boolean"
              ? payload.isFinished
              : taskToMove.isFinished,
        });

        // вставить в начало целевой колонки
        return updateColumn(removed.columns, targetColumnId, function (col) {
          var tasks = Array.isArray(col.tasks) ? col.tasks.slice() : [];
          tasks.unshift(taskToMove);

          var nextCount =
            typeof col.numberOfTasks === "number"
              ? col.numberOfTasks + 1
              : col.numberOfTasks;

          return Object.assign({}, col, {
            tasks: tasks,
            numberOfTasks: nextCount,
          });
        });
      });
    },
    [setColumns]
  );

  const adoptTaskColumnSuccessStatus = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId) return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            return Object.assign({}, t, {
              columnSuccessStatus: payload.status,
            });
          }
        );
      });
    },
    [setColumns]
  );

  const adoptTaskPriority = useCallback(
    function (payload) {
      if (!payload || !payload.columnId || !payload.taskId) return;
      setColumns(function (prev) {
        return updateTaskInColumn(
          prev,
          payload.columnId,
          payload.taskId,
          function (t) {
            return Object.assign({}, t, {
              priority: payload.priority.value,
            });
          }
        );
      });
    },
    [setColumns]
  );


  const addTask = useCallback(
    function (payload, dynamic) {
      if (dynamic === undefined) dynamic = false;

      // игнорируем динамическое добавление при активных фильтрах
      var f = getUrlFilter();
      if (dynamic === true && f && f.length > 0) return;

      setColumns(function (prev) {
        // События должны быть идемпотентными: это защищает от повторной
        // доставки при retry и от старого сервера, который ещё эхо-рассылает
        // событие инициатору.
        var withoutExisting = prev.map(function (col) {
          var tasks = Array.isArray(col.tasks) ? col.tasks : [];
          var nextTasks = tasks.filter(function (task) {
            return !eq(task.id, payload.taskObj.id);
          });
          if (nextTasks.length === tasks.length) return col;
          return Object.assign({}, col, {
            tasks: nextTasks,
            numberOfTasks:
              typeof col.numberOfTasks === "number"
                ? Math.max(0, col.numberOfTasks - 1)
                : col.numberOfTasks,
          });
        });
        return addTaskToColumnTop(
          withoutExisting,
          payload.columnId,
          payload.taskObj,
        );
      });

      setTimeout(function () {
        showSnackbar(
          t("project.board.notifications.taskAdded", { defaultValue: "Task added {{taskName}}",
            taskName: payload.taskObj.name,
          }),
          "success"
        );
      }, 500);
    },
    [setColumns, getUrlFilter, showSnackbar, t]
  );

  const deleteTask = useCallback(
    function (payload) {
      try {
        setColumns(function (prev) {
          var result = removeTaskFromColumn(
            prev,
            payload.columnId,
            payload.taskId
          );
          return result.columns;
        });
      } catch (e) {
        // no-op
      }
    },
    [setColumns]
  );

  const clearBoardChangeNotifications = useCallback(
    function (payload) {
      if (!payload || String(payload.projectId || "") !== String(projectId || "")) return;
      if (payload.stream && String(payload.stream) !== "changes") return;

      setColumns(function (prev) {
        return (Array.isArray(prev) ? prev : []).map(function (col) {
          return Object.assign({}, col, {
            tasks: (Array.isArray(col.tasks) ? col.tasks : []).map(function (task) {
              return Object.assign({}, task, { changeNtfc: 0 });
            }),
          });
        });
      });
    },
    [setColumns, projectId]
  );

  // Единственная точка применения как локальных, так и socket-событий.
  // meta.origin позволяет отличать собственное действие от удалённого, не
  // размножая отдельные local/socket handlers.
  const applyTaskEvent = useCallback(
    function (type, payload, meta) {
      if (!payload) return;
      if (
        payload.projectId != null &&
        projectId != null &&
        !eq(payload.projectId, projectId)
      ) return;

      switch (type) {
        case "update_task_name":
          adoptTaskName(payload);
          break;
        case "update_task_labels":
          adoptTaskLabels(payload);
          break;
        case "update_task_date_to":
          adoptTaskDateTo(payload);
          break;
        case "add_subscriber_to_task":
        case "remove_subscriber_from_task":
        case "remove_subscriber_from_project":
          adoptTaskSubscribers(payload);
          break;
        case "assign_responsible_to_task":
          adoptTaskResponsible(payload);
          break;
        case "update_task_column":
          adoptTaskColumn(
            meta && meta.origin === "local"
              ? Object.assign({}, payload, { _local: true })
              : payload
          );
          break;
        case "update_task_column_success_status":
          adoptTaskColumnSuccessStatus(payload);
          break;
        case "add_task_in_project":
          addTask(payload, !(meta && meta.origin === "local"));
          break;
        case "delete_task_from_project":
          deleteTask(payload);
          break;
        case "update_task_priority":
          adoptTaskPriority(payload);
          break;
        case "clear_notification":
          clearBoardChangeNotifications(payload);
          break;
        default:
          break;
      }
    },
    [
      projectId,
      adoptTaskName,
      adoptTaskLabels,
      adoptTaskDateTo,
      adoptTaskSubscribers,
      adoptTaskResponsible,
      adoptTaskColumn,
      adoptTaskColumnSuccessStatus,
      addTask,
      deleteTask,
      adoptTaskPriority,
      clearBoardChangeNotifications,
    ]
  );

  return {
    clearNotificationsInTask: clearNotificationsInTask,
    adoptTaskName: adoptTaskName,
    adoptTaskDateTo: adoptTaskDateTo,
    adoptTaskSubscribers: adoptTaskSubscribers,
    adoptTaskResponsible: adoptTaskResponsible,
    adoptTaskLabels: adoptTaskLabels,
    adoptTaskColumn: adoptTaskColumn,
    adoptTaskColumnSuccessStatus: adoptTaskColumnSuccessStatus,
    addTask: addTask,
    deleteTask: deleteTask,
    adoptTaskPriority: adoptTaskPriority,
    applyTaskEvent: applyTaskEvent,
  };
}

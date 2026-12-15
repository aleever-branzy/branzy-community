import { normalizeTaskPriority } from "../../utils/taskPriority";
import { useCallback } from "react";

function eq(a, b) {
  return String(a) === String(b);
}

function extractTaskId(payload) {
  if (!payload || typeof payload !== "object") return null;
  if (payload.taskId != null) return payload.taskId;
  if (payload.task_id != null) return payload.task_id;
  return null;
}

function parseLocalDate(value) {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  var s = String(value);
  if (!s) return null;
  var d = s.indexOf("T") >= 0 ? new Date(s) : new Date(s + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function resolvePriorityValue(payload) {
  if (!payload) return undefined;
  if (
    payload.priority &&
    typeof payload.priority === "object" &&
    typeof payload.priority.value !== "undefined"
  ) {
    return payload.priority.value;
  }
  if (typeof payload.priority !== "undefined") {
    return payload.priority;
  }
  if (typeof payload.priorityValue !== "undefined") {
    return payload.priorityValue;
  }
  return undefined;
}

function isSameTask(payload, taskId) {
  var eventTaskId = extractTaskId(payload);
  if (eventTaskId == null || taskId == null) return false;
  return eq(eventTaskId, taskId);
}

export function useTaskAdapters(params) {
  var taskId = params && params.taskId;
  var setTask = params && params.setTask;
  var setSubscribers = params && params.setSubscribers;
  var currentUserId = params && params.currentUserId;
  var closeTaskModal = params && params.closeTaskModal;
  var createEmptyTaskState = params && params.createEmptyTaskState;

  var adoptTaskName = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;
      if (typeof payload.taskName !== "string") return;
      setTask(function (prev) {
        return Object.assign({}, prev, { name: payload.taskName });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskLabels = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;
      if (!payload || !Array.isArray(payload.labels)) return;
      setTask(function (prev) {
        return Object.assign({}, prev, { labels: payload.labels });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskDates = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;

      var nextFromRaw =
        typeof payload.dateFrom !== "undefined"
          ? payload.dateFrom
          : payload.date_from;
      var nextToRaw =
        typeof payload.dateTo !== "undefined" ? payload.dateTo : payload.date_to;

      setTask(function (prev) {
        var nextFrom =
          typeof nextFromRaw === "undefined"
            ? prev.dateFrom
            : parseLocalDate(nextFromRaw);
        var nextTo =
          typeof nextToRaw === "undefined" ? prev.dateTo : parseLocalDate(nextToRaw);

        if (typeof nextFromRaw !== "undefined" && nextFromRaw !== null && !nextFrom) {
          nextFrom = prev.dateFrom;
        }
        if (typeof nextToRaw !== "undefined" && nextToRaw !== null && !nextTo) {
          nextTo = prev.dateTo;
        }

        var nextDueTime =
          typeof payload.dueTime === "undefined"
            ? prev.dueTime
            : nextTo && payload.dueTime
              ? payload.dueTime
              : null;

        return Object.assign({}, prev, {
          dateFrom: nextFrom,
          dateTo: nextTo,
          dueTime: nextDueTime,
        });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskDateTo = useCallback(
    function (payload) {
      if (!payload) return;
      adoptTaskDates(
        Object.assign({}, payload, {
          dateFrom: undefined,
          date_from: undefined,
          dateTo:
            typeof payload.dateTo !== "undefined"
              ? payload.dateTo
              : payload.date_to,
        }),
      );
    },
    [adoptTaskDates],
  );

  var adoptTaskColumn = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;
      setTask(function (prev) {
        var nextColumnId =
          payload && payload.targetColumnId != null
            ? payload.targetColumnId
            : prev.columnId;
        var nextColumnName =
          payload && typeof payload.targetColumnName !== "undefined"
            ? payload.targetColumnName
            : prev.columnName;
        var nextIsFinished =
          payload && typeof payload.isFinished === "boolean"
            ? payload.isFinished
            : prev.isFinished;

        return Object.assign({}, prev, {
          columnId: nextColumnId,
          columnName: nextColumnName,
          columnSuccessStatus: false,
          isFinished: nextIsFinished,
        });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskColumnSuccessStatus = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;
      if (typeof payload.status === "undefined") return;
      setTask(function (prev) {
        return Object.assign({}, prev, { columnSuccessStatus: payload.status });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskPriority = useCallback(
    function (payload) {
      if (!setTask || !isSameTask(payload, taskId)) return;
      var nextPriority = resolvePriorityValue(payload);
      if (typeof nextPriority === "undefined") return;
      setTask(function (prev) {
        return Object.assign({}, prev, { priority: normalizeTaskPriority(nextPriority) });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskSubscribers = useCallback(
    function (payload) {
      if (!setSubscribers || !isSameTask(payload, taskId)) return;
      if (!payload || !payload.action) return;

      setSubscribers(function (prev) {
        var list = Array.isArray(prev) ? prev : [];

        if (payload.action === "add") {
          var exists = list.some(function (u) {
            return eq(u.userId, payload.userId);
          });
          var nextUser = {
            userId: payload.userId,
            userPic: payload.userPic,
            userName: payload.userName || payload.username,
            isResponsible: payload.isResponsible === true,
            active: true,
          };

          return exists
            ? list.map(function (u) {
                return eq(u.userId, payload.userId)
                  ? Object.assign({}, u, nextUser)
                  : u;
              })
            : [nextUser].concat(list);
        }

        if (payload.action === "remove") {
          return list.filter(function (u) {
            return !eq(u.userId, payload.userId);
          });
        }

        return list;
      });

      if (
        setTask &&
        currentUserId != null &&
        payload.userId != null &&
        eq(currentUserId, payload.userId)
      ) {
        setTask(function (prev) {
          return Object.assign({}, prev, {
            subscription: payload.action === "add",
          });
        });
      }
    },
    [setTask, setSubscribers, taskId, currentUserId],
  );

  var adoptTaskResponsible = useCallback(
    function (payload) {
      if (!setSubscribers || !isSameTask(payload, taskId)) return;
      if (!payload) return;
      var responsibleUserId = payload.responsibleUserId;
      setSubscribers(function (prev) {
        var list = Array.isArray(prev) ? prev : [];
        return list.map(function (u) {
          return Object.assign({}, u, {
            isResponsible: responsibleUserId != null && eq(u.userId, responsibleUserId),
          });
        });
      });
    },
    [setSubscribers, taskId],
  );

  // Описание лежит в стейте двумя независимыми слайсами:
  //   descriptionMeta    — версия/права/флаги, меняется на каждом сохранении;
  //   descriptionContent — сам текст, меняется только при реальной смене контента.
  // Разрез нужен, чтобы ответ на НАШЕ собственное сохранение не вливал контент
  // обратно в редактор: пока в BlockEditor печатают, источник правды — он сам.
  var adoptTaskDescriptionMeta = useCallback(
    function (payload) {
      if (!setTask || !payload) return;
      var payloadTaskId = extractTaskId(payload);
      if (payloadTaskId != null && !eq(payloadTaskId, taskId)) return;
      // Дополнительные документы живут в TaskDescription, не в описании задачи.
      if (payload.isMain === false) return;

      setTask(function (prev) {
        return Object.assign({}, prev, {
          descriptionMeta: {
            id: payload.id,
            editable: payload.editable !== false,
            isStructured: payload.isStructured === true,
            editing_method:
              typeof payload.editing_method === "string"
                ? payload.editing_method
                : null,
          },
        });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskDescriptionContent = useCallback(
    function (payload) {
      if (!setTask || !payload) return;
      var payloadTaskId = extractTaskId(payload);
      if (payloadTaskId != null && !eq(payloadTaskId, taskId)) return;
      if (payload.isMain === false) return;

      setTask(function (prev) {
        return Object.assign({}, prev, {
          descriptionContent: {
            content: typeof payload.content === "string" ? payload.content : "",
            // contentJson — источник правды для BlockEditor. Без него редактор
            // пересобирает документ из HTML и генерит новые id блоков, что
            // перемонтирует все строки и выбрасывает каретку.
            contentJson: payload.contentJson || null,
          },
        });
      });
    },
    [setTask, taskId],
  );

  // Полный приём — только для честных внешних источников (чужая правка по
  // сокету). Для ответа на своё сохранение — Meta.
  var adoptTaskDescription = useCallback(
    function (payload) {
      adoptTaskDescriptionMeta(payload);
      adoptTaskDescriptionContent(payload);
    },
    [adoptTaskDescriptionMeta, adoptTaskDescriptionContent],
  );

  var adoptTaskDocuments = useCallback(
    function (payload) {
      if (!setTask || !payload) return;
      var payloadTaskId = extractTaskId(payload);
      if (payloadTaskId != null && !eq(payloadTaskId, taskId)) return;
      var documents = Array.isArray(payload) ? payload : payload.documents;
      if (!Array.isArray(documents)) return;

      setTask(function (prev) {
        return Object.assign({}, prev, { documents: documents });
      });
    },
    [setTask, taskId],
  );

  var adoptTaskDeleted = useCallback(
    function (payload) {
      var deletedTaskId = extractTaskId(payload);
      if (deletedTaskId == null || !eq(deletedTaskId, taskId)) return;

      if (typeof setTask === "function" && typeof createEmptyTaskState === "function") {
        setTask(createEmptyTaskState());
      }
      if (typeof setSubscribers === "function") {
        setSubscribers([]);
      }
      if (typeof closeTaskModal === "function") {
        closeTaskModal();
      }
    },
    [taskId, setTask, setSubscribers, closeTaskModal, createEmptyTaskState],
  );

  return {
    adoptTaskName: adoptTaskName,
    adoptTaskLabels: adoptTaskLabels,
    adoptTaskDates: adoptTaskDates,
    adoptTaskDateTo: adoptTaskDateTo,
    adoptTaskColumn: adoptTaskColumn,
    adoptTaskColumnSuccessStatus: adoptTaskColumnSuccessStatus,
    adoptTaskPriority: adoptTaskPriority,
    adoptTaskSubscribers: adoptTaskSubscribers,
    adoptTaskResponsible: adoptTaskResponsible,
    adoptTaskDescriptionMeta: adoptTaskDescriptionMeta,
    adoptTaskDescriptionContent: adoptTaskDescriptionContent,
    adoptTaskDescription: adoptTaskDescription,
    adoptTaskDocuments: adoptTaskDocuments,
    adoptTaskDeleted: adoptTaskDeleted,
  };
}

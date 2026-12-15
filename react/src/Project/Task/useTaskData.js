import { useCallback, useContext, useEffect, useRef, useState } from "react";
import rest from "../../http/axios";
import useSocketEvent from "../../socket/useSocketEvent";
import useJoinTaskRoom from "../../socket/useJoinTaskRoom";
import { normalizeTaskPriority } from "../../utils/taskPriority";
import { useTaskAdapters } from "./useTaskAdapters";
import { publishProjectTaskEvent } from "../taskEvents";
import AppContext from "../../Context/AppContext";
import BasicContext from "../../Context/BasicContext";
import useSocket from "../../socket/useSocket";

import ChatSettingsModal from "../../Messenger/settings/ChatSettingsModal.jsx";
import MobileChatSheet from "../../Components/MobileChatSheet";

function parseLocalDate(value) {
  if (!value) return null;
  // Server sends YYYY-MM-DD for Date columns; parse as local midnight to avoid timezone shifts.
  return new Date(String(value) + "T00:00:00");
}

function createEmptyTaskState() {
  return {
    id: 0,
    name: "",
    dateFrom: new Date(1990, 1, 1, 9, 0, 0),
    dateOfUpdate: new Date(1990, 1, 1, 9, 0, 0),
    dateTo: new Date(1990, 1, 1, 9, 0, 0),
    dueTime: null,
    color: null,
    notifyBefore: null,
    recurrence: null,
    recurrenceSeriesId: null,
    dependencies: { blockedBy: [], blocks: [] },
    columnId: 0,
    columnName: "",
    columnSuccessStatus: false,
    descriptionMeta: {
      id: 0,
      editable: true,
      isStructured: false,
      editing_method: null,
    },
    descriptionContent: {
      content: "",
      contentJson: null,
    },
    labels: [],
    priority: 1,
    lastChange: "",
    subscription: false,
    files: [],
    documents: [],
    isFinished: false,
  };
}



/**
 * Данные и мутации одной задачи: загрузка /load_task, сокет-события, оптимистичные обновления.
 * Общий слой данных окна TaskView.
 */
export default function useTaskData({
  taskId,
  projectId,
  subscribers,
  setSubscribers,
  closeTaskModal,
  shouldManageDocumentTitle,
}) {
  const { currentUser } = useContext(AppContext);
  const { showSnackbar } = useContext(BasicContext);
  const { socket } = useSocket();
  const projectIdNum = projectId ? Number(projectId) : 0;
  useJoinTaskRoom(taskId, projectIdNum);

  const [task, setTask] = useState(function () {
    return createEmptyTaskState();
  });
  const taskStateRef = useRef(task);

  useEffect(function () {
    taskStateRef.current = task;
  }, [task]);

  const taskLoadRequestRef = useRef(0);

  const {
    adoptTaskName,
    adoptTaskLabels,
    adoptTaskDateTo,
    adoptTaskColumn,
    adoptTaskColumnSuccessStatus,
    adoptTaskPriority,
    adoptTaskSubscribers,
    adoptTaskResponsible,
    adoptTaskDescriptionMeta,
    adoptTaskDescription,
    adoptTaskDocuments,
    adoptTaskDeleted,
  } = useTaskAdapters({
    taskId: taskId,
    setTask: setTask,
    setSubscribers: setSubscribers,
    currentUserId:
      currentUser && typeof currentUser.id !== "undefined"
        ? currentUser.id
        : null,
    closeTaskModal: closeTaskModal,
    createEmptyTaskState: createEmptyTaskState,
  });

  // -------- Load task
  const loadTaskInfo = useCallback(
    function (targetTaskId, requestId) {
      if (targetTaskId == null) return;

      rest
        .get(`/load_task/${targetTaskId}`)
        .then((response) => {
          if (requestId !== taskLoadRequestRef.current) {
            return;
          }
          if (response.status === 200) {
            const tdata = response.data;

            setTask((prev) => ({
              ...prev,
              id: tdata.id,
              name: tdata.name,
              dateFrom: parseLocalDate(tdata.dateFrom),
              dateOfUpdate: new Date(tdata.dateOfUpdate),
              dateTo: tdata.dateTo ? parseLocalDate(tdata.dateTo) : null,
              dueTime: tdata.dueTime || null,
              color: tdata.color || null,
              notifyBefore: typeof tdata.notifyBefore === "number" ? tdata.notifyBefore : null,
              recurrence: tdata.recurrence || null,
              recurrenceSeriesId: tdata.recurrenceSeriesId || null,
              dependencies: tdata.dependencies || { blockedBy: [], blocks: [] },
              columnId: tdata.columnId,
              columnName: tdata.columnName,
              columnSuccessStatus: tdata.columnSuccessStatus,
              descriptionMeta: {
                id: tdata.description.id,
                editable: tdata.description.editable !== false,
                isStructured: tdata.description.isStructured === true,
                editing_method:
                  tdata.description &&
                  typeof tdata.description.editing_method === "string"
                    ? tdata.description.editing_method
                    : null,
              },
              descriptionContent: {
                content: tdata.description.content,
                contentJson: tdata.description.contentJson || null,
              },
              labels: Array.isArray(tdata.labels) ? tdata.labels : [],
              lastChange: tdata.lastChange,
              subscription: tdata.subscription,
              priority: normalizeTaskPriority(tdata.priority),
              isFinished: tdata.isFinished,
              files: tdata.files,
              documents: Array.isArray(tdata.documents) ? tdata.documents : [],
            }));

            if (shouldManageDocumentTitle) {
              document.title = tdata.name;
              const ogTitle = document.querySelector(
                'meta[property="og:title"]',
              );
              if (ogTitle) ogTitle.setAttribute("content", tdata.name);
            }
          }
        })
        .catch((e) => {
          if (requestId !== taskLoadRequestRef.current) {
            return;
          }
          console.error(e);
          setTimeout(() => {
            if (closeTaskModal) closeTaskModal();
          }, 700);
        });
    },
    [closeTaskModal, shouldManageDocumentTitle],
  );

  // -------- Socket listeners
  const updateTaskDescription = useCallback(
    function (payload) {
      adoptTaskDescription(payload);
    },
    [adoptTaskDescription],
  );

  // Ответ на наше собственное сохранение: берём только мету (версия/права).
  // Контент не трогаем — он уже есть в редакторе, и перезалив выбросил бы каретку.
  const updateTaskDescriptionMeta = useCallback(
    function (payload) {
      adoptTaskDescriptionMeta(payload);
    },
    [adoptTaskDescriptionMeta],
  );

  const updateTaskDocuments = useCallback(
    function (documents) {
      adoptTaskDocuments({ documents: documents });
    },
    [adoptTaskDocuments],
  );

  useSocketEvent("update_task_description", function (payload) {
    adoptTaskDescription(payload);
  });

  useSocketEvent("task_documents_changed", function (payload) {
    adoptTaskDocuments(payload);
  });

  useSocketEvent("update_task_name", function (payload) {
    adoptTaskName(payload);
  });

  useSocketEvent("update_task_labels", function (payload) {
    adoptTaskLabels(payload);
  });

  useSocketEvent("update_task_date_to", function (payload) {
    adoptTaskDateTo(payload);
  });

  useSocketEvent("update_task_column", function (payload) {
    adoptTaskColumn(payload);
  });

  useSocketEvent("update_task_column_success_status", function (payload) {
    adoptTaskColumnSuccessStatus(payload);
  });

  useSocketEvent("update_task_color", function (payload) {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    setTask(function (prev) { return Object.assign({}, prev, { color: payload.color || null }); });
  });
  useSocketEvent("update_task_notify", function (payload) {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    setTask(function (prev) {
      return Object.assign({}, prev, {
        notifyBefore: typeof payload.notifyBefore === "number" ? payload.notifyBefore : null,
      });
    });
  });
  // Зависимости обеих задач пары перечитываются целиком: связь могла поменять другой человек.
  useSocketEvent("update_task_dependencies", function (payload) {
    if (!payload || !Array.isArray(payload.taskIds) || !payload.taskIds.map(String).includes(String(taskId))) return;
    reloadDependencies();
  });
  // Закрытие блокирующей задачи снимает «ждёт» с этой: перечитываем, только если она связана.
  useSocketEvent("update_task_column", function (payload) {
    var related = (task.dependencies && task.dependencies.blockedBy || []).concat(task.dependencies && task.dependencies.blocks || []);
    if (payload && related.some(function (item) { return String(item.id) === String(payload.taskId); })) reloadDependencies();
  });
  useSocketEvent("update_task_recurrence", function (payload) {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    setTask(function (prev) { return Object.assign({}, prev, { recurrence: payload.recurrence || null, recurrenceSeriesId: payload.recurrenceSeriesId || prev.recurrenceSeriesId }); });
  });
  useSocketEvent("update_task_priority", function (payload) {
    adoptTaskPriority(payload);
  });

  useSocketEvent("delete_task_from_project", function (payload) {
    adoptTaskDeleted(payload);
  });

  // -------- Lifecycle
  useEffect(
    function () {

      const requestId = taskLoadRequestRef.current + 1;
      taskLoadRequestRef.current = requestId;

      // Task session boundary: when taskId changes, child components should not
      // see stale task data from the previous task.
      setTask(createEmptyTaskState());

      loadTaskInfo(taskId, requestId);

      return function () {
        taskLoadRequestRef.current = requestId + 1;
      };
    },
    [taskId], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // -------- Mutations (handlers)
  const subscribeMeOnTask = useCallback((columnIdOverride) => {
    if (subscribers.find((u) => u.userId === currentUser.id)) return;

    const userData = {
      projectId: projectId,
      taskId: taskId,
      columnId:
        columnIdOverride != null ? columnIdOverride : task.columnId,
      userId: currentUser.id,
      userPic: currentUser.userPic,
      userName: currentUser.name,
      action: "add",
      clientSocketId: socket && socket.id ? socket.id : null,
    };

    rest.post("/add_subscriber", userData).catch(function () {});

    updateTaskSubscribers(userData);
  }, [subscribers, currentUser, projectId, taskId, task.columnId, socket]);

  const confirmTaskColumnMove = useCallback(
    function (payload) {
      // Подписка — отдельная write-операция. Запускаем её только после того,
      // как сам перенос уже принят сервером.
      subscribeMeOnTask(payload && payload.targetColumnId);
    },
    [subscribeMeOnTask],
  );

  const rollbackTaskColumn = useCallback(
    function (payload) {
      if (!payload || String(payload.taskId) !== String(taskId)) return;

      const current = taskStateRef.current;
      if (
        !current ||
        String(current.id) !== String(taskId) ||
        String(current.columnId) !== String(payload.targetColumnId)
      ) {
        // За время запроса уже пришло другое изменение — не затираем его
        // старым rollback. Следующее чтение задачи даст authoritative state.
        return;
      }

      const rollbackPayload = {
        projectId: payload.projectId,
        taskId: payload.taskId,
        currentColumnId: payload.targetColumnId,
        targetColumnId: payload.previousColumnId,
        targetColumnName: payload.previousColumnName,
        isFinished: payload.previousIsFinished,
        _rollback: true,
        moveRequestId: payload.moveRequestId,
      };

      setTask(function (prev) {
        if (
          String(prev.id) !== String(taskId) ||
          String(prev.columnId) !== String(payload.targetColumnId)
        ) {
          return prev;
        }
        return Object.assign({}, prev, {
          columnId: payload.previousColumnId,
          columnName: payload.previousColumnName,
          columnSuccessStatus: payload.previousColumnSuccessStatus,
          isFinished: payload.previousIsFinished,
        });
      });

      // Доска получила то же optimistic-событие, поэтому ей нужен обратный
      // доменный event, иначе карточка останется в целевой колонке.
      publishProjectTaskEvent("update_task_column", rollbackPayload, {
        origin: "local",
      });
    },
    [projectId, taskId],
  );

  // Оптимистичное обновление открытой карточки (TaskView/TaskShell) через
  // адаптеры — карточка на виду, нужна реактивность. Синхронизация с досками
  // (Board/Table) идёт ТОЛЬКО через сокет: бэкенд шлёт эхо в комнату
  // проекта всем, включая инициатора, поэтому доски в его вкладке обновляются
  // теми же сокет-хендлерами, что и у остальных. Отдельный проброс адаптеров в
  // доски (adoptTask*Event / branzy_task_mutation) убран как избыточный.
  const updateTaskDate = (payload) => {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    adoptTaskDateTo(payload);
    publishProjectTaskEvent("update_task_date_to", payload, {
      origin: payload._serverAck === true ? "server-ack" : "local",
    });
    if (payload._serverAck !== true) subscribeMeOnTask();
  };

  // Цвет простой задачи. origin — центр кружка цвета: от него расходится заливка фона.
  const [colorReveal, setColorReveal] = useState(null);
  const updateTaskColor = (color, origin) => {
    if (!task.id) return;
    if (origin) setColorReveal({ x: origin.x, y: origin.y, nonce: Date.now() });
    setTask(function (prev) { return Object.assign({}, prev, { color: color }); });
    var payload = { projectId: projectId, taskId: task.id, columnId: task.columnId, color: color };
    publishProjectTaskEvent("update_task_color", payload, { origin: "local" });
    rest
      .post("/update_task_color", Object.assign({}, payload, { clientSocketId: socket && socket.id ? socket.id : null }))
      .catch(function () {});
    subscribeMeOnTask();
  };

  const updateTaskNotify = (minutes) => {
    if (!task.id) return;
    setTask(function (prev) { return Object.assign({}, prev, { notifyBefore: minutes }); });
    rest
      .post("/update_task_notify", {
        projectId: projectId,
        taskId: task.id,
        minutes: minutes,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .catch(function () {});
  };

  // rule — объект правила или null (повтор выключен). Откатывает состояние, если сервер отказал.
  const updateTaskRecurrence = (rule) => {
    if (!task.id) return;
    var previous = task.recurrence || null;
    setTask(function (prev) { return Object.assign({}, prev, { recurrence: rule }); });
    rest
      .post("/update_task_recurrence", {
        projectId: projectId,
        taskId: task.id,
        recurrence: rule,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function (response) {
        var seriesId = response && response.data && response.data.recurrenceSeriesId;
        if (seriesId) setTask(function (prev) { return Object.assign({}, prev, { recurrenceSeriesId: seriesId }); });
        // Своё сокет-событие сервер не возвращает: календарю под карточкой сообщаем сами.
        publishProjectTaskEvent("update_task_recurrence", { projectId: projectId, taskId: task.id, recurrence: rule }, { origin: "local" });
      })
      .catch(function () {
        setTask(function (prev) { return Object.assign({}, prev, { recurrence: previous }); });
      });
  };

  const reloadDependencies = () => {
    if (!taskId) return;
    rest.get("/load_task/" + taskId).then(function (response) {
      var dependencies = response && response.data && response.data.dependencies;
      if (dependencies) setTask(function (prev) { return Object.assign({}, prev, { dependencies: dependencies }); });
    }).catch(function () {});
  };

  const changeDependency = (path, blockerTaskId) => {
    if (!task.id) return Promise.resolve(false);
    return rest
      .post(path, {
        projectId: projectId,
        taskId: task.id,
        blockerTaskId: blockerTaskId,
        clientSocketId: socket && socket.id ? socket.id : null,
      })
      .then(function (response) {
        var dependencies = response && response.data && response.data.dependencies;
        if (dependencies) setTask(function (prev) { return Object.assign({}, prev, { dependencies: dependencies }); });
        return true;
      })
      .catch(function () { return false; });
  };
  // true — связь создана; false — сервер отказал (например, получился бы цикл)
  const addTaskDependency = (blockerTaskId) => changeDependency("/add_task_dependency", blockerTaskId);
  const removeTaskDependency = (blockerTaskId) => changeDependency("/remove_task_dependency", blockerTaskId);

  const updateTaskColumn = (payload) => {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    var silent = !!(payload && payload._silent);
    adoptTaskColumn(payload);
    publishProjectTaskEvent("update_task_column", payload, { origin: "local" });
    if (!silent) {
      if (payload._optimistic !== true) subscribeMeOnTask();
      if (payload._optimistic !== true) showSnackbar("Задача перенесена");
    }
  };

  const updateTaskSubscribers = (payload) => {
    if (!payload) return;
    if (String(payload.taskId) !== String(taskId)) return;
    adoptTaskSubscribers(payload);
    publishProjectTaskEvent(
      payload.action === "remove"
        ? "remove_subscriber_from_task"
        : "add_subscriber_to_task",
      payload,
      { origin: "local" },
    );
  };

  const updateTaskName = (payload) => {
    adoptTaskName(payload);
    publishProjectTaskEvent("update_task_name", payload, { origin: "local" });
    subscribeMeOnTask();
  };

  const updateTaskLabels = (payload) => {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    adoptTaskLabels(payload);
    publishProjectTaskEvent("update_task_labels", payload, { origin: "local" });
    subscribeMeOnTask();
  };

  const updateTaskColumnSuccessStatus = (status, options = {}) => {
    const current = taskStateRef.current;
    if ((options.rollback || options.confirmed) && (!current || String(current.id) !== String(taskId) ||
      String(current.columnId) !== String(options.columnId) || current.columnSuccessStatus !== options.expectedStatus)) return;
    if (current && String(current.id) === String(taskId) &&
      String(current.columnId) === String(options.columnId != null ? options.columnId : task.columnId)) {
      taskStateRef.current = { ...current, columnSuccessStatus: status };
    }
    var payload = {
      projectId: projectId,
      taskId: task.id,
      columnId: options.columnId != null ? options.columnId : task.columnId,
      status: status,
      _optimistic: !!options.optimistic,
      _rollback: !!options.rollback,
    };
    adoptTaskColumnSuccessStatus(payload);
    publishProjectTaskEvent("update_task_column_success_status", payload, {
      origin: "local",
    });
    if (!options.optimistic && !options.rollback) subscribeMeOnTask();
  };

  const updateTaskPriority = (payload) => {
    if (
      !payload ||
      payload.taskId == null ||
      String(payload.taskId) !== String(taskId)
    ) {
      return;
    }

    adoptTaskPriority(payload);
    publishProjectTaskEvent("update_task_priority", payload, { origin: "local" });
    subscribeMeOnTask();
  };

  const updateTaskResponsible = (payload) => {
    if (!payload || String(payload.taskId) !== String(taskId)) return;
    adoptTaskResponsible(payload);
    publishProjectTaskEvent("assign_responsible_to_task", payload, {
      origin: "local",
    });
  };

  const uploadFileToTask = (file) => {
    const fd = new FormData();
    fd.append("uploadFile", file, file.name);
    fd.append("source", "task");
    fd.append("sourceId", taskId);

    return rest
      .post("/add_file", fd, { onUploadProgress: () => {} })
      .then((response) => {
        const rsp = response.data;
        setTask((prev) => ({
          ...prev,
          files: [
            {
              id: rsp.fileId,
              name: rsp.fileName,
              daysFromPublication: 0,
              thumbName: rsp.thumbName || "",
            },
            ...prev.files,
          ],
        }));
        showSnackbar("Файл добавлен");
        return rsp;
      })
      .catch((e) => {
        showSnackbar("Ошибка добавления файла", "error");
        throw e;
      });
  };

  const deleteFileHandler = (fileId) => {
    return rest
      .post("/remove_file", {
        fileId,
        taskId: parseInt(taskId, 10),
      })
      .then(() => {
        setTask((prev) => ({
          ...prev,
          files: prev.files.filter((f) => f.id !== fileId),
        }));
        subscribeMeOnTask();
        showSnackbar("Файл удален");
      })
      .catch((e) => {
        console.error(e && e.response ? e.response.status : "", e);
        showSnackbar("Ошибка удаления файла", "error");
        throw e;
      });
  };

  const isReady = Number(task.id) > 0 && Number(task.id) === Number(taskId);

  return {
    task,
    setTask,
    isReady,
    colorReveal,
    subscribeMeOnTask,
    confirmTaskColumnMove,
    rollbackTaskColumn,
    updateTaskDescription,
    updateTaskDescriptionMeta,
    updateTaskDocuments,
    updateTaskDate,
    updateTaskColor,
    updateTaskNotify,
    updateTaskRecurrence,
    addTaskDependency,
    removeTaskDependency,
    updateTaskColumn,
    updateTaskSubscribers,
    updateTaskName,
    updateTaskLabels,
    updateTaskColumnSuccessStatus,
    updateTaskPriority,
    updateTaskResponsible,
    uploadFileToTask,
    deleteFileHandler,
  };
}

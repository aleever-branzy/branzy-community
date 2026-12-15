import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import rest from "../../http/axios";
import useSocketEvent from "../../socket/useSocketEvent";
import { useProject } from "../ProjectContext";
import { rememberTaskColumns } from "./taskColumnsStore";

export function resolveTaskProjectId(taskMeta) {
  if (!taskMeta || typeof taskMeta !== "object") return 0;

  const rawProjectId =
    taskMeta.projectId != null
      ? taskMeta.projectId
      : taskMeta.project_id != null
        ? taskMeta.project_id
        : taskMeta.project && taskMeta.project.id != null
          ? taskMeta.project.id
          : 0;
  const projectId = Number(rawProjectId);

  return Number.isFinite(projectId) && projectId > 0 ? projectId : 0;
}

/**
 * Сессия открытой задачи: мета задачи, участники, мета проекта задачи и контекст проекта,
 * в котором живёт окно (права и статусы берутся из проекта самой задачи).
 * Общий слой данных окна TaskView.
 */
export default function useTaskSession({ taskId }) {
  const parentProjectContext = useProject() || {};
  const parentProjectId =
    parentProjectContext && parentProjectContext.projectId
      ? Number(parentProjectContext.projectId)
      : 0;

  const [taskMeta, setTaskMeta] = useState(null);
  const [taskProjectMeta, setTaskProjectMeta] = useState(null);
  const [subscribers, setSubscribers] = useState([]);
  const [canEditSubscribers, setCanEditSubscribers] = useState(false);
  const [taskActiveColumnId, setTaskActiveColumnId] = useState(null);
  const [taskActiveColumnIds, setTaskActiveColumnIds] = useState([]);
  const taskMetaRequestRef = useRef(0);
  const taskProjectMetaRequestRef = useRef(0);

  const resolvedChatId =
    taskMeta && taskMeta.chatId != null ? Number(taskMeta.chatId) || 0 : 0;
  const resolvedTaskProjectId = useMemo(
    function () {
      return resolveTaskProjectId(taskMeta);
    },
    [taskMeta],
  );
  const shouldUseParentProjectContext = useMemo(
    function () {
      if (!parentProjectId) return false;
      if (!resolvedTaskProjectId) return true;
      return parentProjectId === resolvedTaskProjectId;
    },
    [parentProjectId, resolvedTaskProjectId],
  );
  // Load task meta
  useEffect(
    function () {
      if (!taskId) {
        setTaskMeta(null);
        return;
      }

      const requestId = taskMetaRequestRef.current + 1;
      taskMetaRequestRef.current = requestId;
      setTaskMeta(null);
      setTaskProjectMeta(null);
      setTaskActiveColumnId(null);
      setTaskActiveColumnIds([]);

      rest
        .get(`/load_task_meta/${taskId}`)
        .then((res) => {
          if (requestId !== taskMetaRequestRef.current) {
            return;
          }
          setTaskMeta(res.data);
          setSubscribers(Array.isArray(res.data && res.data.subscribers) ? res.data.subscribers : []);
          setCanEditSubscribers(res.data && res.data.canEditSubscribers === true);
        })
        .catch((err) => {
          if (requestId !== taskMetaRequestRef.current) {
            return;
          }
          console.error("load_task_meta error", err);
          setTaskMeta(null);
          setSubscribers([]);
          setCanEditSubscribers(false);
        });

      return function () {
        taskMetaRequestRef.current = requestId + 1;
      };
    },
    [taskId],
  );

  const updateTaskPublicAccess = useCallback(function (publicName, publicUrl) {
    setTaskMeta(function (prev) {
      if (!prev) return prev;
      return { ...prev, publicName: publicName, publicUrl: publicUrl };
    });
  }, []);

  useEffect(
    function () {
      const nextColumnId =
        taskMeta && taskMeta.columnId != null ? taskMeta.columnId : null;
      setTaskActiveColumnId(nextColumnId);
      setTaskActiveColumnIds(nextColumnId != null ? [nextColumnId] : []);
    },
    [taskMeta],
  );

  useEffect(
    function () {
      if (!resolvedTaskProjectId) {
        setTaskProjectMeta(null);
        return;
      }

      const requestId = taskProjectMetaRequestRef.current + 1;
      taskProjectMetaRequestRef.current = requestId;
      // Метаданные прошлого проекта (статусы и т.д.) не должны жить, пока грузятся новые.
      setTaskProjectMeta(null);

      rest
        .get(`/load_project_meta/${resolvedTaskProjectId}`)
        .then(function (response) {
          if (requestId !== taskProjectMetaRequestRef.current) {
            return;
          }
          setTaskProjectMeta(response && response.data ? response.data : null);
          // Свежие статусы проекта перекрывают устаревший снимок в сторе.
          if (response && response.data && Array.isArray(response.data.columnsMeta)) {
            rememberTaskColumns(resolvedTaskProjectId, response.data.columnsMeta);
          }
        })
        .catch(function (error) {
          if (requestId !== taskProjectMetaRequestRef.current) {
            return;
          }
          console.error("load_project_meta error", error);
          setTaskProjectMeta(null);
        });

      return function () {
        taskProjectMetaRequestRef.current = requestId + 1;
      };
    },
    [resolvedTaskProjectId],
  );

  useEffect(() => {
    setSubscribers([]);
    setCanEditSubscribers(false);
  }, [taskId]);


  useSocketEvent("update_task_column", function (data) {
    if (!data) return;
    var eventTaskId =
      data.taskId != null
        ? Number(data.taskId)
        : data.task_id != null
          ? Number(data.task_id)
          : 0;
    if (!eventTaskId || eventTaskId !== Number(taskId)) return;

    setTaskMeta(function (prev) {
      if (!prev) return prev;
      var nextIsFinished =
        typeof data.isFinished === "boolean"
          ? data.isFinished
          : prev.isFinished;
      return {
        ...prev,
        columnId:
          data.targetColumnId != null
            ? data.targetColumnId
            : data.columnId != null
              ? data.columnId
              : prev.columnId,
        isFinished: nextIsFinished,
      };
    });
  });

  function applySubscriberPayload(payload, action) {
    if (!payload || !payload.userId) return;
    if (payload.taskId != null && String(payload.taskId) !== String(taskId)) return;
    setSubscribers(function (prev) {
      var list = Array.isArray(prev) ? prev : [];
      if (action === "add") {
        var exists = list.some(function (u) { return String(u.userId) === String(payload.userId); });
        var nextUser = { userId: payload.userId, userPic: payload.userPic, userName: payload.userName || payload.username || "", isResponsible: payload.isResponsible === true, active: true };
        return exists ? list.map(function (u) { return String(u.userId) === String(payload.userId) ? Object.assign({}, u, nextUser) : u; }) : [nextUser].concat(list);
      }
      if (action === "remove") {
        return list.filter(function (u) { return String(u.userId) !== String(payload.userId); });
      }
      return list;
    });
  }

  useSocketEvent("add_subscriber_to_task", function (payload) {
    applySubscriberPayload(payload, "add");
  });
  useSocketEvent("remove_subscriber_from_task", function (payload) {
    applySubscriberPayload(payload, "remove");
  });
  useSocketEvent("remove_subscriber_from_project", function (payload) {
    applySubscriberPayload(payload, "remove");
  });
  useSocketEvent("assign_responsible_to_task", function (payload) {
    if (!payload || payload.taskId != null && String(payload.taskId) !== String(taskId)) return;
    var responsibleUserId = payload.responsibleUserId;
    setSubscribers(function (prev) {
      return (Array.isArray(prev) ? prev : []).map(function (user) {
        return Object.assign({}, user, {
          isResponsible: responsibleUserId != null && String(user.userId) === String(responsibleUserId),
        });
      });
    });
  });

  const taskProjectContextValue = useMemo(
    function () {
      const parentContext =
        shouldUseParentProjectContext &&
        parentProjectContext &&
        typeof parentProjectContext === "object"
          ? parentProjectContext
          : {};
      const meta =
        taskProjectMeta && typeof taskProjectMeta === "object"
          ? taskProjectMeta
          : {};
      const taskMetaContext =
        taskMeta && typeof taskMeta === "object" ? taskMeta : {};
      const panelsSettings =
        meta && meta.panelsSettings
          ? meta.panelsSettings
          : taskMetaContext && taskMetaContext.panelsSettings
            ? taskMetaContext.panelsSettings
            : null;

      return {
        ...parentContext,
        projectId: resolvedTaskProjectId || parentProjectId || 0,
        project:
          resolvedTaskProjectId > 0
            ? {
                id: resolvedTaskProjectId,
                name:
                  meta.projectName ||
                  (taskMetaContext.projectName ? taskMetaContext.projectName : ""),
                projectPic:
                  meta.projectPic ||
                  (taskMetaContext.projectPic ? taskMetaContext.projectPic : ""),
              }
            : parentContext && parentContext.project
              ? parentContext.project
            : null,
        setProjectId:
          typeof parentContext.setProjectId === "function"
            ? parentContext.setProjectId
            : function () {},
        userRole:
          (meta && meta.userRole) ||
          (taskMetaContext && taskMetaContext.userRole) ||
          (parentContext && parentContext.userRole) ||
          "viewer",
        permissions:
          (meta && meta.permissions) ||
          (taskMetaContext && taskMetaContext.permissions) ||
          (parentContext && parentContext.permissions) ||
          {},
        activeTab:
          parentContext && typeof parentContext.activeTab === "string"
            ? parentContext.activeTab
            : "",
        columnsMeta:
          meta && Array.isArray(meta.columnsMeta)
            ? meta.columnsMeta
            : taskMetaContext && Array.isArray(taskMetaContext.columnsMeta)
              ? taskMetaContext.columnsMeta
              : parentContext && Array.isArray(parentContext.columnsMeta)
                ? parentContext.columnsMeta
              : [],
        activeColumnId: taskActiveColumnId,
        activeColumnIds: taskActiveColumnIds,
        settings:
          (meta && meta.settings) ||
          (taskMetaContext && taskMetaContext.settings) ||
          (parentContext && parentContext.settings) ||
          {},
        favouriteEditingMethod:
          meta && typeof meta.favouriteEditingMethod === "string"
            ? meta.favouriteEditingMethod
            : taskMetaContext &&
                typeof taskMetaContext.favouriteEditingMethod === "string"
              ? taskMetaContext.favouriteEditingMethod
              : parentContext &&
                  typeof parentContext.favouriteEditingMethod === "string"
                ? parentContext.favouriteEditingMethod
            : null,
        setActiveColumnId:
          typeof parentContext.setActiveColumnId === "function"
            ? parentContext.setActiveColumnId
            : setTaskActiveColumnId,
        setActiveColumnIds:
          typeof parentContext.setActiveColumnIds === "function"
            ? parentContext.setActiveColumnIds
            : setTaskActiveColumnIds,
        setFavouriteEditingMethod:
          typeof parentContext.setFavouriteEditingMethod === "function"
            ? parentContext.setFavouriteEditingMethod
            : function () {},
        channelsSidebarOpen: panelsSettings
          ? !!panelsSettings.channelsSidebarOpen
          : parentContext && typeof parentContext.channelsSidebarOpen !== "undefined"
            ? !!parentContext.channelsSidebarOpen
          : false,
      };
    },
    [
      parentProjectContext,
      parentProjectId,
      shouldUseParentProjectContext,
      resolvedTaskProjectId,
      taskProjectMeta,
      taskMeta,
      taskActiveColumnId,
      taskActiveColumnIds,
    ],
  );


  return {
    taskMeta,
    setTaskMeta,
    taskProjectMeta,
    subscribers,
    setSubscribers,
    canEditSubscribers,
    resolvedChatId,
    resolvedTaskProjectId,
    taskProjectContextValue,
    updateTaskPublicAccess,
  };
}

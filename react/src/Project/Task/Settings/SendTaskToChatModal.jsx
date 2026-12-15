import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import SendCardToChatModal from "../../../Components/SendCardToChatModal";
import rest from "../../../http/axios";
import { htmlToSnippet } from "../../../utils/textSnippet";

function getResponsibleUser(task) {
  const subscribers = task && Array.isArray(task.subscribers)
    ? task.subscribers
    : [];
  const responsible = subscribers.find(function (user) {
    return user && user.isResponsible === true;
  });

  if (!responsible) return null;

  return {
    userId: responsible.userId,
    userName: responsible.userName || "",
    userPic: responsible.userPic || "",
  };
}

export default function SendTaskToChatModal(props) {
  const { taskId, onClose, onSent } = props;
  const { t } = useTranslation();

  const [task, setTask] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(function () {
    let active = true;
    setIsLoading(true);
    setError("");

    rest.get(`/load_task/${taskId}`)
      .then(function (taskResponse) {
        if (!active) return;
        const loadedTask = taskResponse && taskResponse.data
          ? taskResponse.data
          : null;

        if (!loadedTask || !loadedTask.id) {
          throw new Error("Task was not loaded");
        }

        setTask(loadedTask);
      })
      .catch(function () {
        if (!active) return;
        setError(t(
          "project.task.sendToChat.loadError",
          "Не удалось загрузить задачу или список чатов",
        ));
      })
      .finally(function () {
        if (active) setIsLoading(false);
      });

    return function () {
      active = false;
    };
  }, [taskId, t]);

  const card = task
    ? {
        kind: "task_card",
        taskId: Number(task.id),
        title: task.name || "",
        assignee: getResponsibleUser(task),
        dateTo: task.dateTo || null,
        priority: task.priority || null,
        projectId: Number(task.projectId || 0),
        columnName: task.columnName || null,
        description: htmlToSnippet(task.description && task.description.content),
        members: (Array.isArray(task.subscribers) ? task.subscribers : [])
          .filter(function (user) { return user && user.active !== false; })
          .map(function (user) {
            return {
              userId: user.userId,
              userName: user.userName || "",
              userPic: user.userPic || "",
            };
          }),
      }
    : null;

  return (
    <SendCardToChatModal
      title={t("project.task.sendToChat.title", "Отправить задачу в чат")}
      card={card}
      loading={isLoading}
      loadError={error}
      successMessage={t("project.task.sendToChat.success", "Задача отправлена в чат")}
      onClose={onClose}
      onSent={onSent}
    />
  );
}

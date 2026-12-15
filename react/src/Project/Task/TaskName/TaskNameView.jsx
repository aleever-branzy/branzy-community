import React, { useState, useEffect, useContext } from "react";
import { ProjectContext } from "../../ProjectContext";
import useSocket from "../../../socket/useSocket";
import rest from "../../../http/axios";
import HeroTitle from "../../../Components/HeroTitle";
import { useTranslation } from "react-i18next";

export default function TaskNameView(props) {
  const { columnId, updateTaskName, name } = props;
  const { t } = useTranslation();
  const [editMode, setEditMode] = useState(false);
  const [taskName, setTaskName] = useState(props.name);
  const [prevTaskName, setPrevTaskName] = useState("");

  const { projectId } = useContext(ProjectContext);
  const { socket } = useSocket();
  const { taskId } = props;

  useEffect(() => {
    setEditMode(false);
    setTaskName(name || "");
    setPrevTaskName("");
  }, [taskId, name]);

  function showEditMode() {
    setEditMode(true);
    setPrevTaskName(taskName);
  }

  function closeEditMode(event) {
    setEditMode(false);

    if (taskName !== prevTaskName && taskName !== "") {
      let nameData = {
        projectId: projectId,
        columnId: columnId,
        taskId: taskId,
        taskName: taskName,
        clientSocketId: socket && socket.id ? socket.id : null,
      };

      updateTaskName(nameData);
      rest.post("/update_task_name", nameData).catch(function () {});
    }
  }

  return (
    <div className="w-full">
      <HeroTitle
        value={editMode ? taskName : name}
        editing={editMode}
        placeholder={t("project.task.name.readOnly.title", "Task name")}
        onChange={setTaskName}
        onStartEdit={showEditMode}
        onCommit={closeEditMode}
      />
    </div>
  );
}

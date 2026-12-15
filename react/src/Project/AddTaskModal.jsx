// File: src/Pages/Project/AddTaskForm.jsx
import React, { useState, useRef, useEffect, useContext } from "react";
import { useProject } from "./ProjectContext";
import { useOpenTask } from "./Task/useOpenTask";
import AppContext from "../Context/AppContext";
import BasicContext from "../Context/BasicContext";
import useSocket from "../socket/useSocket";
import rest from "../http/axios";
import { useTranslation } from "react-i18next";
import { createClientId, trackGaEvent } from "../UsefullFunctions";
import { isPaywallError } from "../utils/errorText";
import usePhaseList from "./Phases/usePhaseList";
import { useProjectPhases } from "./Phases/ProjectPhaseContext";
import TaskCreateFields, { EMPTY_TASK_DETAILS, TaskSelectRow, assignNewTaskResponsible, buildNewTaskObj } from "./TaskCreateFields";

/**
 * AddTaskModal (refactored)
 * - Монтируется по условию: {active && <AddTaskModal ... />}
 * - Плавное появление при монтировании (opacity/scale, Tailwind)
 * - Плавное закрытие: сперва анимация, затем onClose()
 * - Без optional chaining / nullish coalescing
 * - Все кнопки: className включает `cursor-pointer`
 * - Созданную задачу открывает сама: так одинаково во всех видах доски
 */
function AddTaskModal(props) {
  const {
    columnId, // стартовая колонка
    addTaskEvent, // (newTaskData) => void (локальный апдейт)
    onClose, // () => void  (родитель снимет active после колбэка)
    parentTaskId,
    onTaskCreated,
    initialName, // предзаполненное название (из внешней интеграции)
    initialDueDate, // предзаполненный срок (Date), например день, выбранный в календаре
    initialLabel, // ярлык {id,name,color}, который получит новая задача (плюс в группе ганта)
    initialPhaseId, // этап из группы таблицы/ганта; без него берётся выбранный в шапке
  } = props;

  const { t } = useTranslation();

  const { projectId, columnsMeta } = useProject();
  const { currentUser } = useContext(AppContext);
  const { showSnackbar } = useContext(BasicContext);
  const { socket } = useSocket();
  const openTask = useOpenTask();
  const phaseScope = useProjectPhases();
  const { phases } = usePhaseList(projectId);
  const [phaseId, setPhaseId] = useState(function () {
    if (initialPhaseId) return String(initialPhaseId);
    const sameProject = Number(phaseScope.projectId) === Number(projectId);
    return sameProject && typeof phaseScope.selected === "number" ? String(phaseScope.selected) : "";
  });
  const phaseOptions = (phases || []).filter(function (phase) {
    return phase.status === "active" || String(phase.id) === phaseId;
  });

  // --- animation & modal lifecycle ---
  const [mounted, setMounted] = useState(false); // отвечает за анимацию видимости
  const [inputTaskName, setInputTaskName] = useState(initialName || "");
  const [processing, setProcessing] = useState(false);
  // Срок: время не бывает пустым при выбранной дате (12:00 по умолчанию), напоминание — за 15 минут.
  const [dueDate, setDueDate] = useState(initialDueDate || null);
  const [dueTime, setDueTime] = useState(null);
  const [details, setDetails] = useState(EMPTY_TASK_DETAILS);

  const textareaDescriptionRef = useRef(null);
  const closeTimerRef = useRef(null);

  // Ключ идемпотентности этой попытки создания. Живёт всё время, пока открыта
  // модалка, и переживает повторные нажатия «Сохранить»: именно благодаря
  // этому повтор после потерянного ответа не создаёт вторую задачу.
  // Обновляется только после успешного создания — чтобы следующая задача из
  // той же модалки была именно новой, а не возвратом предыдущей.
  const clientIdRef = useRef(createClientId());

  useEffect(function () {
    // lock scroll + ESC
    var prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "contain";

    function onKey(e) {
      if (e && e.key === "Escape") {
        handleClose();
      }
    }
    window.addEventListener("keydown", onKey);

    // анимированное появление на следующий кадр
    requestAnimationFrame(function () {
      setMounted(true);
    });

    return function () {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevOverflow
        ? prevOverflow
        : "";
      document.body.style.overscrollBehavior = "";
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  function handleClose(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    // запускаем анимацию скрытия
    setMounted(false);
    // вызываем onClose после завершения transition (должно совпадать с duration-300)
    closeTimerRef.current = setTimeout(function () {
      closeTimerRef.current = null;
      if (typeof onClose === "function") onClose();
    }, 300);
  }

  var firstColumnId =
    columnsMeta && columnsMeta.length > 0 ? columnsMeta[0].id : null;

  const [selectedColumnId, setSelectedColumnId] = useState(
    columnId !== null ? columnId : firstColumnId,
  );

  // focus textarea after mount animation starts
  useEffect(
    function () {
      if (mounted && textareaDescriptionRef.current) {
        // небольшая задержка — после начала анимации
        setTimeout(function () {
          if (textareaDescriptionRef.current)
            textareaDescriptionRef.current.focus();
        }, 150);
      }
    },
    [mounted],
  );

  function addTask(e) {
    e.preventDefault();

    // Второй клик до перерисовки кнопки в состояние «Сохраняю».
    if (processing) return;

    if (!inputTaskName || inputTaskName.trim().length < 1) {
      showSnackbar("Слишком короткое название", "error");
      return;
    }
    if (inputTaskName.length > 199) {
      var excess = inputTaskName.length - 199;
      showSnackbar("Название превышено на " + excess + " символов", "error");
      return;
    }

    var taskObj = buildNewTaskObj({
      name: inputTaskName,
      dueDate: dueDate,
      dueTime: dueTime,
      currentUser: currentUser,
      details: details,
    });

    var taskData = {
      projectId: projectId,
      columnId: selectedColumnId,
      parentTaskId: parentTaskId ? parentTaskId : null,
      taskObj: taskObj,
      clientId: clientIdRef.current,
      clientSocketId: socket && socket.id ? socket.id : null,
    };
    // Без phaseId подзадача наследует этап главной задачи.
    if (phaseId) taskData.phaseId = Number(phaseId);

    setProcessing(true);

    rest
      .post("/add_task", taskData)
      .then(function (response) {
        var callback = response && response.data ? response.data : null;
        if (!callback || callback.status === "error") {
          console.error("[AddTaskModal] add_task failed", {
            callback: callback,
            taskData: taskData,
          });
          showSnackbar("Ошибка при добавлении задачи", "error");
          setProcessing(false);
          return;
        }

        var newTaskData = callback.taskData;
        var createdTaskId =
          newTaskData &&
          newTaskData.taskObj &&
          newTaskData.taskObj.id !== undefined &&
          newTaskData.taskObj.id !== null
            ? newTaskData.taskObj.id
            : null;

        trackGaEvent("create_task", {
          source: parentTaskId ? "subtask" : "board",
        });

        var finish = function () {
          // Локальный апдейт в списке/доске
          if (typeof addTaskEvent === "function") {
            addTaskEvent(newTaskData);
          }

          // Колбэк для родителей
          if (typeof onTaskCreated === "function") {
            onTaskCreated(newTaskData);
          }

          // Задача создана — следующая из этой же модалки должна быть новой,
          // иначе сервер по прежнему ключу вернул бы только что созданную.
          clientIdRef.current = createClientId();

          setInputTaskName("");
          setProcessing(false);

          openTask(createdTaskId);

          handleClose(e);
        };

        // Ярлык группы: сохраняем до обновления списка, чтобы задача сразу попала в свою группу.
        var labelSaved = Promise.resolve();
        if (initialLabel && initialLabel.id != null && createdTaskId != null) {
          labelSaved = rest
            .post("/update_task_labels", {
              projectId: projectId,
              taskId: createdTaskId,
              labelIds: [initialLabel.id],
            })
            .then(function () {
              if (newTaskData && newTaskData.taskObj) {
                newTaskData.taskObj.labels = [
                  { id: initialLabel.id, name: initialLabel.name, color: initialLabel.color },
                ];
              }
            })
            .catch(function () {});
        }

        Promise.all([
          labelSaved,
          assignNewTaskResponsible({
            projectId: projectId,
            columnId: newTaskData.columnId,
            taskId: createdTaskId,
            responsibleId: details.responsibleId,
            clientSocketId: taskData.clientSocketId,
          }),
        ]).then(finish);
      })
      .catch(function (err) {
        console.error("[AddTaskModal] add_task failed", err);
        if (!isPaywallError(err)) {
          showSnackbar("Ошибка при добавлении задачи", "error");
        }
        setProcessing(false);
      });
  }

  return (
    <>
      {/* Modal root */}
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        {/* Backdrop with fade */}
        <button
          onClick={handleClose}
          aria-label={t("project.addTaskModal.closeAriaLabel", "Close the task creation window")}
          className={
            "absolute inset-0 bg-slate-900/15 backdrop-blur-[8px] transition-opacity duration-300 cursor-pointer dark:bg-black/28 " +
            (mounted ? "opacity-100" : "opacity-0")
          }
        />

        {/* Dialog with scale+fade */}
        <div
          className={
            "relative z-10 w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-gray-200 p-6 " +
            "dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300 " +
            "transition-all duration-300 ease-out " +
            (mounted
              ? "opacity-100 translate-y-0 scale-100"
              : "opacity-0 -translate-y-2 scale-95")
          }
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-300">
              {t("project.addTaskModal.title", "New task")}
            </h2>
            <button
              type="button"
              className="cursor-pointer hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 active:scale-[0.97] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-300"
              onClick={handleClose}
            >
              ✕
            </button>
          </div>

          <TaskCreateFields
            ref={textareaDescriptionRef}
            name={inputTaskName}
            onNameChange={setInputTaskName}
            dueDate={dueDate}
            dueTime={dueTime}
            onDueChange={function (date, time) {
              setDueDate(date);
              setDueTime(time || null);
            }}
            projectId={projectId}
            details={details}
            onDetailsChange={setDetails}
          >
            <TaskSelectRow
              caption={t("project.addTaskModal.statusLabel", "Status")}
              value={selectedColumnId}
              onChange={setSelectedColumnId}
            >
              {(columnsMeta || []).map(function (c) {
                return (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                );
              })}
            </TaskSelectRow>

            {phaseOptions.length ? (
              <TaskSelectRow caption={t("phases.field", "Phase")} value={phaseId} onChange={setPhaseId}>
                <option value="">{t("phases.none", "No phase")}</option>
                {phaseOptions.map(function (phase) {
                  return <option key={phase.id} value={String(phase.id)}>{phase.name}</option>;
                })}
              </TaskSelectRow>
            ) : null}
          </TaskCreateFields>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-end gap-2 border-t border-gray-200 dark:border-gray-700 pt-4">
            <button
              onClick={handleClose}
              className="cursor-pointer px-3 py-1.5 rounded-md text-sm text-gray-700 border border-gray-300 hover:bg-gray-100 dark:text-slate-200 dark:border-gray-600 dark:hover:bg-slate-800 transition-colors duration-150"
            >
              {t("project.addTaskModal.close", "Close")}
            </button>

            {processing ? (
              <button className="cursor-wait px-4 py-1.5 rounded-md text-sm text-gray-700 border border-gray-300 dark:text-slate-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 transition-colors duration-150">
                <div className="lds-ripple">
                  <div></div>
                  <div></div>
                </div>
                {t("project.addTaskModal.saving", "Saving...")}
              </button>
            ) : (
              <button
                onClick={addTask}
                className="cursor-pointer px-4 py-1.5 rounded-md text-sm text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 transition-colors duration-150"
              >
                {t("project.addTaskModal.save", "Save")}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default React.memo(AddTaskModal);

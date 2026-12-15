// src/components/Project/Board/Column.jsx
import React, { useState, useEffect, useRef, useContext } from "react";
import ColumnNameEditor from "../../shared/ColumnNameEditor";
import { Droppable, Draggable } from "@hello-pangea/dnd";
import Card from "../Card/CardView";
import rest from "../../../../http/axios";
import { useTranslation } from "react-i18next";
import { useBoard } from "../BoardContext";
import BasicContext from "../../../../Context/BasicContext";
import DragHandle from "../../../../Components/DragHandle";

// ICONS
import { FcCancel } from "react-icons/fc";
import { CheckCircleIcon } from "@heroicons/react/24/solid";

const TASK_LIMIT = 10;

// Служебные колонки не показывают на карточке срок и сообщения.
const SPECIAL_COLUMN_TYPES = ["finish", "finished", "decline"];

function hasPotentialMoreTasks(col) {
  const tasksCount = Array.isArray(col.tasks) ? col.tasks.length : 0;
  if (typeof col.numberOfTasks === "number") {
    return col.numberOfTasks > tasksCount;
  }
  return tasksCount === TASK_LIMIT;
}

function Column(props) {
  const {
    createTaskPermission,
    projectId,
    column,
    urlFilter,
    showTaskModalEvent,
    showAddTaskModalEvent,
    selectedTaskIds,
    onToggleTaskSelect,
  } = props;

  const { t } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);
  const isSpecialColumn = SPECIAL_COLUMN_TYPES.includes(column.type);

  const { adoptColumnNameEvent, adoptColumnColorEvent, deleteColumnEvent } = useBoard();

  const [enableAdditionalLoad, setEnableAdditionalLoad] = useState(
    hasPotentialMoreTasks(column),
  );
  const [enableLoadOnScroll, setEnableLoadOnScroll] = useState(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const columnBodyRef = useRef(null);

  useEffect(() => {
    setEnableAdditionalLoad(hasPotentialMoreTasks(column));
  }, [column, urlFilter]);

  useEffect(() => {
    setCurrentPage(0);
    setEnableLoadOnScroll(true);
  }, [urlFilter, column.column_id]);

  const loadMoreTasks = () => {
    if (isLoadingMore || !enableAdditionalLoad) return;

    const nextPage = currentPage + 1;

    setIsLoadingMore(true);
    setEnableLoadOnScroll(false);

    rest
      .get(
        `/load_column_page/${projectId}/${column.column_id}/${nextPage}?${urlFilter}`,
      )
      .then((response) => {
        const rsp = response.data.result;

        if (rsp.length > 0) {
          props.updateColumnDataEvent(column.column_id, rsp);
        }

        if (rsp.length === TASK_LIMIT) {
          setEnableLoadOnScroll(true);
          setCurrentPage((p) => p + 1);
          setEnableAdditionalLoad(true);
        } else {
          setEnableAdditionalLoad(false);
        }
      })
      .catch(() => {
        if (typeof showSnackbar === "function") {
          showSnackbar(
            t("common.noInternet", "No internet connection"),
            "warning",
          );
        }
        setEnableLoadOnScroll(true);
      })
      .finally(() => {
        setIsLoadingMore(false);
      });
  };

  const handleScroll = () => {
    const el = columnBodyRef.current;
    if (!el) return;
    if (!enableAdditionalLoad || !enableLoadOnScroll || isLoadingMore) return;

    const { scrollTop, clientHeight, scrollHeight } = el;

    if (scrollTop + clientHeight + 250 > scrollHeight) {
      loadMoreTasks();
    }
  };

  const mergeRefs = (...refs) => {
    const filtered = refs.filter(Boolean);
    if (!filtered.length) return null;
    return (inst) => {
      for (const ref of filtered) {
        if (typeof ref === "function") ref(inst);
        else ref.current = inst;
      }
    };
  };

  const title = (
    <>
      <span className="truncate">{column.name}</span>
      <span
        className="
          ml-2 shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700
          dark:bg-gray-800 dark:text-slate-300
          transition-colors duration-300
        "
      >
        {column.numberOfTasks}
      </span>
    </>
  );

  return (
    <Draggable
      draggableId={`col${String(column.column_id)}`}
      index={props.index}
    >
      {(provided) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          className="
            flex h-full min-h-0 w-80 flex-shrink-0 flex-col
            overflow-hidden rounded-2xl border border-gray-200 bg-slate-50
            dark:border-[#2B3952] dark:bg-[#121D31]
            transition-colors duration-300
          "
        >
          {/* ШАПКА КОЛОНКИ */}
          <div
            className="
              sticky top-0 z-10
              rounded-t-[20px] border-b border-gray-200 bg-white/90 backdrop-blur
              dark:border-[#1A263A] dark:bg-[#1D2940]
              px-3 py-2
              transition-colors duration-300
            "
          >
            <div className="flex items-center gap-2">
              <DragHandle
                {...provided.dragHandleProps}
                ariaLabel={t(
                  "project.column.actions.drag",
                  "Drag column",
                )}
                title={t("project.column.actions.drag", "Drag column")}
              >
                ⋮⋮
              </DragHandle>
              {column.type === "finish" && (
                <div className="flex items-center justify-center">
                  <CheckCircleIcon className="h-5 w-5" style={{ color: column.color }} />
                </div>
              )}
              {column.type === "decline" && (
                <div className="flex items-center justify-center">
                  <FcCancel className="h-5 w-5" />
                </div>
              )}

              <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: column.color }} />
              {createTaskPermission ? (
                <ColumnNameEditor
                  projectId={projectId}
                  columnId={column.column_id}
                  name={column.name}
                  color={column.color}
                  type={column.type}
                  hasTasks={column.numberOfTasks > 0 || column.tasks.length > 0}
                  onRenamed={adoptColumnNameEvent}
                  onColorChanged={adoptColumnColorEvent}
                  onDeleted={deleteColumnEvent}
                  className="
                    flex min-w-0 flex-1 cursor-pointer items-center justify-start
                    text-left text-sm font-semibold text-gray-900
                    hover:underline
                    dark:text-gray-300
                    transition-colors duration-300
                  "
                >
                  {title}
                </ColumnNameEditor>
              ) : (
                <div className="flex min-w-0 flex-1 items-center text-sm font-semibold text-gray-900 dark:text-gray-300">
                  {title}
                </div>
              )}
            </div>
          </div>

          {/* ТЕЛО КОЛОНКИ */}
          <Droppable droppableId={String(column.column_id)} type="task">
            {(droppableProvided) => (
              <div
                ref={mergeRefs(droppableProvided.innerRef, columnBodyRef)}
                {...droppableProvided.droppableProps}
                onScroll={handleScroll}
                className="
                  flex-1 min-h-0 overflow-y-auto space-y-2 p-2 relative
                  scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent
                  dark:scrollbar-thumb-slate-600
                  transition-colors duration-300
                "
              >
                {column.tasks.map((task, index) => (
                  <Card
                    key={`task_${task.id}`}
                    projectId={projectId}
                    task={task}
                    index={index}
                    columnId={column.column_id}
                    columnName={column.name}
                    showDaysTo={!isSpecialColumn}
                    showUsers={true}
                    showMessages={!isSpecialColumn}
                    showTaskModalEvent={showTaskModalEvent}
                    isSelected={selectedTaskIds && selectedTaskIds.has(String(task.id))}
                    onToggleSelect={onToggleTaskSelect}
                  />
                ))}

                {/* Кнопка ручной дозагрузки */}
                {enableAdditionalLoad && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={loadMoreTasks}
                      disabled={isLoadingMore}
                      className="
                        inline-flex items-center justify-center
                        rounded-md border border-indigo-200 bg-white
                        px-3 py-2 text-sm font-semibold text-indigo-700
                        hover:bg-indigo-50 focus:outline-none focus:ring-2
                        focus:ring-indigo-600 focus:ring-offset-2
                        disabled:cursor-not-allowed disabled:opacity-60
                        dark:border-indigo-500/40 dark:bg-gray-900 dark:text-indigo-300 dark:hover:bg-slate-800
                        transition-colors duration-300
                      "
                    >
                      {isLoadingMore
                        ? t("common.loading", "Loading...")
                        : t("project.board.column.loadMore", "More")}
                    </button>
                  </div>
                )}

                {droppableProvided.placeholder}
              </div>
            )}
          </Droppable>

          {/* ФОРМА ДОБАВЛЕНИЯ */}
          {createTaskPermission && (
            <div className="border-t border-gray-200 bg-white p-2 dark:border-[#2B3952] dark:bg-[#121D31] transition-colors duration-300">
              <button
                className="
                  w-full cursor-pointer text-center rounded-md py-2 mt-2 border border-gray-300 text-gray-700 hover:bg-gray-50
                  dark:border-gray-600 dark:text-slate-300 dark:hover:bg-slate-800
                  transition-colors duration-300
                "
                onClick={() => showAddTaskModalEvent(column.column_id)}
              >
                + {t("project.board.column.addTask", "Add task")}
              </button>
            </div>
          )}
        </div>
      )}
    </Draggable>
  );
}

export default React.memo(Column);

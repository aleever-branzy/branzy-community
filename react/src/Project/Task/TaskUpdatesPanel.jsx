import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import rest from "../../http/axios";
import { useTranslation } from "react-i18next";
import Diagram from "./Diagram/Diagram";

/**
 * Вкладка «Task Updates» правой панели задачи: дата создания, время по этапам работ, история изменений.
 * Данные грузятся при монтировании (т.е. при открытии вкладки).
 */
export default function TaskUpdatesPanel(props) {
  const { taskId, dateFrom } = props;
  const { t } = useTranslation();
  const noDate = t("project.task.changes.noDate", "—");
  const [changesData, setChangesData] = useState([]); // [{ userName, userPic, change, dateTime }]

  useEffect(
    function () {
      if (!taskId) return;
      rest
        .get(`/load_task_changes/${taskId}`)
        .then((response) => setChangesData(response.data))
        .catch((e) => console.log(e));
    },
    [taskId],
  );

  const dateText =
    dateFrom instanceof Date && !Number.isNaN(dateFrom.getTime())
      ? format(dateFrom, "dd.MM.yyyy")
      : noDate;

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-white p-4 dark:bg-gray-900">
      <div className="space-y-4 pb-3">
        <div className="text-sm text-gray-700 dark:text-slate-200">
          {t("project.task.changes.createdLabel", "Created")}:&nbsp;
          <strong className="font-semibold">{dateText}</strong>
        </div>

        <Diagram taskId={taskId} />

        <div>
          <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-slate-300">
            {t("project.task.changes.modalTitle", "Change history")}
          </h2>
          <div className="relative">
            {changesData.length === 0 ? (
              <div className="text-sm text-gray-500 dark:text-slate-400">
                {t("project.task.changes.noChanges", "No changes yet.")}
              </div>
            ) : (
              <div className="relative">
                <ul className="space-y-4">
                  {changesData.map((item, index) => (
                    <li
                      key={index}
                      className="
                      relative pl-14
                      before:content-['']
                      before:absolute
                      before:left-[1.25rem]
                      before:top-6
                      before:bottom-[-1rem]
                      before:w-px
                      before:bg-gray-300
                      dark:before:bg-slate-700
                      last:before:hidden
                    "
                    >
                      <div className="absolute left-2 top-0">
                        <div className="h-6 w-6 rounded-full border border-gray-300 ring-2 ring-white overflow-hidden bg-gray-100 dark:border-gray-600 dark:ring-gray-900 dark:bg-gray-800">
                          <img
                            src={item.userPic}
                            alt={item.userName}
                            title={item.userName}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="text-xs text-gray-500 dark:text-slate-400">
                          {item.dateTime}
                        </div>
                        <div className="text-sm text-gray-800 dark:text-slate-300">
                          {item.change}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

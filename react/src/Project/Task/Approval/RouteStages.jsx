import React from "react";
import { useTranslation } from "react-i18next";
import { MdAdd, MdArrowDownward, MdClose } from "react-icons/md";

import UserInfo from "../../../Components/UserInfo";
import ApproverPicker, { PersonAvatar } from "./ApproverPicker";
import { DAY_OPTIONS, MAX_DEPTH, MAX_STAGES, addNode, removeNode, treeIds } from "./approvalData";

export const FIELD = "rounded-lg border border-gray-300 bg-white text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200";

function DaysSelect({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <select value={value} className={FIELD + " cursor-pointer py-1 pl-2 pr-7"}
      aria-label={t("approvals.send.term", "Term")}
      onChange={function (event) { onChange(Number(event.target.value)); }}>
      {DAY_OPTIONS.map(function (days) {
        return <option key={days} value={days}>{t("approvals.send.workingDays", "{{count}} working days", { count: days })}</option>;
      })}
    </select>
  );
}

/** Согласующий в дереве этапа: под ним, правее, — его собственные согласующие. */
function RouteNode({ node, depth, people, localOnly, excluded, onAdd, onRemove }) {
  const { t } = useTranslation();
  const remove = t("approvals.picker.remove", "Remove");
  return (
    <li>
      <div className="flex items-center gap-2 py-1">
        <UserInfo user={node} className="flex min-w-0 flex-1 items-center gap-2">
          <PersonAvatar user={node} />
          <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-200">{node.name}</span>
        </UserInfo>
        <button type="button" onClick={function () { onRemove(node.userId); }} title={remove} aria-label={remove}
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800">
          <MdClose className="h-4 w-4" />
        </button>
      </div>
      {node.children.length || depth < MAX_DEPTH ? (
        <ul className="ml-3 border-l border-gray-200 pl-3 dark:border-gray-700">
          {node.children.map(function (child) {
            return <RouteNode key={child.userId} node={child} depth={depth + 1} people={people} localOnly={localOnly} excluded={excluded} onAdd={onAdd} onRemove={onRemove} />;
          })}
          {depth < MAX_DEPTH ? (
            <li>
              <ApproverPicker compact label={t("approvals.delegate.title", "Add approver")} people={people} localOnly={localOnly}
                excludeUserIds={excluded} onPickUser={function (user) { onAdd(node.userId, user); }} />
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Этапы маршрута по очереди — общие для согласования задачи и трека формы заявки.
 * onChange получает функцию от прошлых этапов; newKey выдаёт ключ нового этапа;
 * localOnly — выбирать только из people, без поиска по всем.
 */
export default function RouteStages({ stages, onChange, people, newKey, localOnly = false, minStages = 1 }) {
  const { t } = useTranslation();

  function updateStage(key, patch) {
    onChange(function (prev) {
      return prev.map(function (stage) { return stage.key === key ? { ...stage, ...patch(stage) } : stage; });
    });
  }

  return (
    <>
      {stages.map(function (stage, index) {
        return (
          <React.Fragment key={stage.key}>
            {index > 0 ? <MdArrowDownward className="mx-auto my-1 h-5 w-5 text-gray-400" aria-hidden="true" /> : null}
            <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-slate-200">
                  {t("approvals.stage", "Stage {{number}}", { number: index + 1 })}
                </span>
                <DaysSelect value={stage.days} onChange={function (days) { updateStage(stage.key, function () { return { days }; }); }} />
                {stages.length > minStages ? (
                  <button type="button" title={t("approvals.send.removeStage", "Remove stage")} aria-label={t("approvals.send.removeStage", "Remove stage")}
                    onClick={function () { onChange(function (prev) { return prev.filter(function (item) { return item.key !== stage.key; }); }); }}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800">
                    <MdClose className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <ul>
                {stage.members.map(function (node) {
                  return (
                    <RouteNode key={node.userId} node={node} depth={0} people={people} localOnly={localOnly} excluded={treeIds(stage.members)}
                      onAdd={function (parentId, user) {
                        updateStage(stage.key, function (current) { return { members: addNode(current.members, parentId, user) }; });
                      }}
                      onRemove={function (userId) {
                        updateStage(stage.key, function (current) { return { members: removeNode(current.members, userId) }; });
                      }} />
                  );
                })}
              </ul>
              <ApproverPicker
                label={t("approvals.delegate.title", "Add approver")}
                people={people}
                localOnly={localOnly}
                excludeUserIds={treeIds(stage.members)}
                onPickUser={function (user) {
                  updateStage(stage.key, function (current) { return { members: addNode(current.members, null, user) }; });
                }}
              />
            </div>
          </React.Fragment>
        );
      })}

      {stages.length < MAX_STAGES ? (
        <button type="button"
          onClick={function () {
            const key = newKey();
            onChange(function (prev) { return prev.concat({ key, days: 2, members: [] }); });
          }}
          className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-gray-300 py-2 text-sm font-medium text-indigo-600 hover:bg-gray-50 dark:border-gray-700 dark:text-indigo-300 dark:hover:bg-slate-800">
          <MdAdd className="h-4 w-4" />
          {t("approvals.send.addStage", "Add stage")}
        </button>
      ) : null}
    </>
  );
}

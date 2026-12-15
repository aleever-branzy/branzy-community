import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import rest from "../../../http/axios";
import Button from "../../../Components/Button";
import RouteGroups from "./RouteGroups";
import RouteStages from "./RouteStages";
import {
  addNode,
  approvalErrorText,
  routePayload,
  treeIds,
  useApproverCandidates,
} from "./approvalData";

const FIELD = "rounded-lg border border-gray-300 bg-white text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200";

/** Этапы отозванного маршрута для правки, со всей вложенностью. */
function stagesFromDraft(draft) {
  return draft.stages.map(function (stage, index) {
    const tree = function (parentId) {
      return stage.members
        .filter(function (member) { return (member.parentId || null) === parentId; })
        .map(function (member) {
          const user = draft.users[String(member.userId)];
          return { userId: member.userId, name: user?.name || "", userPic: user?.userPic, children: tree(member.id) };
        });
    };
    return { key: index, days: stage.days, members: tree(null) };
  });
}

/**
 * Настройка маршрута в правой колонке задачи: этапы по очереди, люди внутри этапа параллельно.
 */
export default function ApprovalRouteEditor({ taskId, projectId, draft, onClose, onSent }) {
  const { t } = useTranslation();
  const { people, hasCompany } = useApproverCandidates(projectId);
  const nextKey = useRef(draft ? draft.stages.length : 1);
  const [groups, setGroups] = useState([]);
  const [stages, setStages] = useState(function () {
    return draft ? stagesFromDraft(draft) : [{ key: 0, days: 2, members: [] }];
  });
  const [note, setNote] = useState(draft?.note || "");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);
  // Получатели поручений из задачи и подзадач: их согласие нужно, чтобы поручить задачу.
  const [recipients, setRecipients] = useState([]);

  useEffect(function () {
    let cancelled = false;
    rest.get(`/approvals/task/${taskId}/assignments`)
      .then(function (response) {
        if (cancelled) return;
        const users = new Map((response.data?.items || []).map(function (item) {
          return [item.userId, { userId: item.userId, name: item.userName, userPic: item.userPic }];
        }));
        const list = Array.from(users.values());
        setRecipients(list);
        setStages(function (prev) {
          const present = new Set(prev.flatMap(function (stage) { return treeIds(stage.members); }));
          const members = list
            .filter(function (user) { return !present.has(user.userId); })
            .reduce(function (nodes, user) { return addNode(nodes, null, user); }, prev[0].members);
          return [{ ...prev[0], members }].concat(prev.slice(1));
        });
      })
      .catch(function () {});
    return function () { cancelled = true; };
  }, [taskId]);

  useEffect(function () {
    rest.get("/approver_groups")
      .then(function (response) { setGroups(response.data?.groups || []); })
      .catch(function () {});
  }, []);

  const ready = stages.every(function (stage) { return stage.members.length > 0; });
  const totalDays = stages.reduce(function (sum, stage) { return sum + stage.days; }, 0);
  const deciding = new Set(stages.flatMap(function (stage) { return stage.members.map(function (node) { return node.userId; }); }));
  const missing = recipients.filter(function (user) { return !deciding.has(user.userId); });

  function send() {
    if (!ready || isSending) return;
    setIsSending(true);
    setError("");
    rest.post("/approvals/start", {
      taskId,
      note,
      stages: routePayload(stages),
    })
      .then(function (response) { onSent(response.data.approval); })
      .catch(function (failure) {
        setError(approvalErrorText(t, failure));
        setIsSending(false);
      });
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-gray-900">
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <h2 className="mb-1 text-base font-semibold text-gray-900 dark:text-slate-100">
        {t("approvals.send.title", "Send for approval")}
      </h2>
      <p className="mb-4 text-sm text-gray-500 dark:text-slate-400">
        {draft
          ? t("approvals.send.withdrawnHint", "The approval is withdrawn. Change the route and send it again.")
          : t("approvals.send.hint", "Stages go one after another, people within a stage approve in parallel. People added under an approver give their opinion, the decision stays with the approver. No answer in time counts as approval.")}
      </p>

      {recipients.length ? (
        <p className="mb-3 rounded-lg bg-amber-100 px-2.5 py-1.5 text-sm text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
          {missing.length
            ? t("approvals.assignments.missing", "Not deciding on the route: {{names}}. Their assignments stay drafts.", { names: missing.map(function (user) { return user.name; }).join(", ") })
            : t("approvals.assignments.routeHint", "The people you assign tasks to are on the route. Move them between stages if the order matters.")}
        </p>
      ) : null}

      <RouteGroups groups={groups} onGroupsChange={setGroups} stages={stages} ready={ready}
        projectId={projectId} hasCompany={hasCompany}
        onApply={function (group) {
          setError("");
          setStages(group.stages.map(function (stage) { return { key: nextKey.current++, days: stage.days, members: stage.members }; }));
        }} />

      <RouteStages stages={stages} people={people} newKey={function () { return nextKey.current++; }}
        onChange={function (next) { setError(""); setStages(next); }} />

      <textarea value={note} onChange={function (event) { setNote(event.target.value); }} rows={3} maxLength={4000}
        placeholder={t("approvals.send.notePlaceholder", "What needs to be approved…")}
        className={FIELD + " mt-3 w-full resize-y p-3"} />
      <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">
        {t("approvals.send.total", "Total: {{count}} working days", { count: totalDays })}
      </p>
      </div>
      <footer className="shrink-0 space-y-2 border-t border-gray-200 p-3 dark:border-gray-800">
        {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
        <div className="flex justify-end gap-2">
          {onClose ? (
            <Button variant="secondary" rounded="xl" onClick={onClose} disabled={isSending}>
              {t("approvals.cancel", "Cancel")}
            </Button>
          ) : null}
          <Button rounded="xl" onClick={send} disabled={!ready || isSending}>
            {isSending ? t("approvals.loading", "Loading...") : t("approvals.send.submit", "Send")}
          </Button>
        </div>
      </footer>
    </div>
  );
}

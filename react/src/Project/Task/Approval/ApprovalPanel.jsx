import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { MdCheck, MdClose, MdLockOutline, MdRadioButtonChecked, MdSchedule } from "react-icons/md";

import rest from "../../../http/axios";
import AppContext from "../../../Context/AppContext";
import ModalView from "../../../Components/ModalView";
import Button from "../../../Components/Button";
import UserInfo from "../../../Components/UserInfo";
import ApproverPicker, { ApproverChip, PersonAvatar } from "./ApproverPicker";
import { approvalErrorText, formatDay, useApproverCandidates } from "./approvalData";
import { useOpenTask } from "../useOpenTask";
import Badge, { TONES } from "./Badge";

const TEXTAREA = "w-full resize-none rounded-xl border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-200";
const MUTED = "text-xs text-gray-500 dark:text-slate-400";

/** Решение человека; «по умолчанию» всегда отличается от личного согласия. */
function Decision({ member, stage, isMe }) {
  const { t } = useTranslation();
  const row = function (Icon, color, text) {
    return (
      <span className={"flex shrink-0 items-center gap-1 text-right text-xs font-medium " + color}>
        {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
        {text}
      </span>
    );
  };
  if (member.decision === "approved") return row(MdCheck, "text-emerald-600 dark:text-emerald-400", t("approvals.decision.approved", "Approved"));
  if (member.decision === "rejected") return row(MdClose, "text-rose-600 dark:text-rose-400", t("approvals.decision.rejected", "Not approved"));
  if (member.decision === "auto") return row(MdSchedule, "text-gray-500 dark:text-slate-400", t("approvals.decision.auto", "Approved by default"));
  if (member.decision === "auto_rejected") return row(MdSchedule, "text-rose-600 dark:text-rose-400", t("approvals.decision.autoRejected", "Not approved (term expired)"));
  if (stage.status !== "active") return null;
  return isMe
    ? row(null, "text-indigo-600 dark:text-indigo-300", t("approvals.decision.yourTurn", "Your decision is needed"))
    : row(null, "text-gray-500 dark:text-slate-400", t("approvals.decision.waiting", "Waiting"));
}

function Comment({ event, round }) {
  const { t } = useTranslation();
  return (
    <p className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-gray-100 px-2.5 py-1.5 text-sm text-gray-700 dark:bg-slate-800 dark:text-slate-300">
      {event.round < round ? (
        <span className={MUTED + " mr-1"}>{t("approvals.round", "Round {{number}}", { number: event.round })}:</span>
      ) : null}
      {event.text}
    </p>
  );
}

/**
 * «Добавить согласующего»: подэтап под моей строкой в дереве. Люди добавляются в
 * пределах моего срока; кнопка подтверждения нужна, потому что убрать их потом нельзя.
 */
function DelegateRow({ stage, projectId, busy, onSubmit }) {
  const { t } = useTranslation();
  const { people } = useApproverCandidates(projectId);
  const [users, setUsers] = useState([]);
  const present = stage.members.map(function (member) { return member.userId; });

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-1">
      {users.map(function (user) {
        return <ApproverChip key={user.userId} user={user} onRemove={function () {
          setUsers(function (prev) { return prev.filter(function (item) { return item.userId !== user.userId; }); });
        }} />;
      })}
      <ApproverPicker
        label={t("approvals.delegate.title", "Add approver")}
        people={people}
        excludeUserIds={present.concat(users.map(function (user) { return user.userId; }))}
        onPickUser={function (user) { setUsers(function (prev) { return prev.concat(user); }); }}
      />
      {users.length ? (
        <Button size="sm" rounded="xl" disabled={busy}
          onClick={function () {
            onSubmit({ userIds: users.map(function (user) { return user.userId; }) }, function () { setUsers([]); });
          }}>
          {t("approvals.delegate.submit", "Add")}
        </Button>
      ) : null}
    </div>
  );
}

/** Строка согласующего и всё, что он расписал дальше. */
function MemberNode({ member, stage, ...shared }) {
  const { approval, myId, comments, homeIds, delegate } = shared;
  const { t } = useTranslation();
  const user = approval.users[String(member.userId)];
  const children = stage.members.filter(function (item) { return item.parentId === member.id; });
  const isMe = member.userId === myId;
  const waitingForMe = isMe && !member.decision && stage.status === "active";
  const canDelegate = waitingForMe && Boolean(delegate);
  return (
    <li>
      <div className={"flex items-center gap-2 rounded-xl border px-2 py-1.5 " + (waitingForMe ? "border-indigo-300 dark:border-indigo-500/60" : "border-transparent")}>
        <UserInfo user={{ userId: member.userId, name: user?.name, userPic: user?.userPic }} className="flex min-w-0 flex-1 items-center gap-2">
          <PersonAvatar user={user} size={28} />
          <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-200">
            {isMe ? t("approvals.you", "You") : user?.name}
          </span>
        </UserInfo>
        <Decision member={member} stage={stage} isMe={isMe} />
      </div>
      <div className="pl-11">
        {homeIds.has(member.id)
          ? (comments.get(member.userId) || []).map(function (event) { return <Comment key={event.id} event={event} round={approval.round} />; })
          : null}
      </div>
      {children.length || canDelegate ? (
        <ul className="ml-4 mt-1 space-y-1 border-l border-gray-200 pl-2 dark:border-gray-700">
          {children.map(function (child) {
            return <MemberNode key={child.id} member={child} stage={stage} {...shared} />;
          })}
          {canDelegate ? <li><DelegateRow stage={stage} {...delegate} /></li> : null}
        </ul>
      ) : null}
    </li>
  );
}

function Stage({ stage, index, ...rest_ }) {
  const { t, i18n } = useTranslation();
  const ids = new Set(stage.members.map(function (member) { return member.id; }));
  const roots = stage.members.filter(function (member) { return !member.parentId || !ids.has(member.parentId); });
  const waiting = stage.status === "waiting";
  const Icon = stage.status === "approved" ? MdCheck : stage.status === "rejected" ? MdClose : waiting ? MdLockOutline : MdRadioButtonChecked;
  const tone = { approved: "green", rejected: "red", active: "indigo", waiting: "grey" }[stage.status];
  const label = {
    approved: t("approvals.stageState.approved", "Passed"),
    rejected: t("approvals.stageState.rejected", "Rejected"),
    active: t("approvals.stageState.activeUntil", "Until {{date}}", { date: formatDay(stage.dueAt, i18n.language) }),
    waiting: t("approvals.stageState.waiting", "After stage {{number}}", { number: index }),
  }[stage.status];
  return (
    <section className={waiting ? "opacity-60" : ""}>
      <div className="mb-1 flex items-center gap-2">
        <span className={"inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full " + TONES[tone]}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <h3 className="flex-1 text-sm font-semibold text-gray-900 dark:text-slate-200">
          {t("approvals.stage", "Stage {{number}}", { number: index + 1 })}
        </h3>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <ul className="space-y-1">
        {roots.map(function (member) { return <MemberNode key={member.id} member={member} stage={stage} {...rest_} />; })}
      </ul>
    </section>
  );
}

/** Что и кому поручают по этому плану; свои задачи — первыми. */
function Assignments({ approval, myId }) {
  const { t, i18n } = useTranslation();
  const openTask = useOpenTask(approval.taskId);
  const items = [...(approval.assignments || [])].sort(function (a, b) {
    return Number(b.userId === myId) - Number(a.userId === myId);
  });
  if (!items.length) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-slate-200">{t("approvals.assignments.title", "Assignments")}</h3>
      <ul className="space-y-1">
        {items.map(function (item) {
          const mine = item.userId === myId;
          const state = {
            sent: t("approvals.assignments.sent", "Sent"),
            returned: t("approvals.assignments.returned", "Returned"),
            accepted: t("approvals.assignments.accepted", "Accepted"),
          }[item.status];
          const dates = [item.dateFrom, item.dateTo].filter(Boolean).map(function (value) { return formatDay(value, i18n.language); }).join(" – ");
          return (
            <li key={item.id}>
              <button type="button" onClick={function () { openTask(item.taskId); }}
                className={"flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-left hover:bg-gray-100 dark:hover:bg-slate-800 " + (mine ? "border-indigo-300 dark:border-indigo-500/60" : "border-transparent")}>
                <PersonAvatar user={item} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-gray-900 dark:text-slate-200">{item.taskName}</span>
                  <span className={"block truncate " + MUTED}>
                    {mine ? t("approvals.you", "You") : item.userName}
                    {dates ? " · " + dates : ""}
                  </span>
                  {item.status === "returned" && item.returnComment ? (
                    <span className="block whitespace-pre-wrap break-words text-xs text-amber-700 dark:text-amber-300">{item.returnComment}</span>
                  ) : null}
                </span>
                {state ? <Badge tone={item.status === "returned" ? "amber" : "green"}>{state}</Badge> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Вкладка «Согласование»: маршрут деревом, комментарии и действия участника или автора. */
export default function ApprovalPanel({ approval, projectId, onChange, onReload, onSendAgain }) {
  const { t, i18n } = useTranslation();
  const { currentUser } = useContext(AppContext);
  const myId = Number(currentUser?.id);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  // Пока вкладка была закрыта, задачу могли изменить: пометка об этом считается на сервере.
  useEffect(function () { onReload(); }, [onReload]);

  const my = approval.my;
  const author = approval.users[String(approval.authorId)];
  const activeStage = approval.stages.find(function (stage) { return stage.status === "active"; });

  // Комментарии показываем под человеком в последнем начатом этапе, где он есть.
  const homeByUser = new Map();
  approval.stages.forEach(function (stage) {
    stage.members.forEach(function (member) {
      if (stage.status !== "waiting" || !homeByUser.has(member.userId)) homeByUser.set(member.userId, member.id);
    });
  });
  const homeIds = new Set(homeByUser.values());
  const comments = new Map();
  const otherComments = [];
  approval.events.forEach(function (event) {
    if (!event.text || event.kind === "started") return;
    if (homeByUser.has(event.userId)) comments.set(event.userId, (comments.get(event.userId) || []).concat(event));
    else otherComments.push(event);
  });

  function act(action, body, onDone) {
    if (busy) return;
    setBusy(true);
    setError("");
    rest.post(`/approvals/${approval.id}/${action}`, body || {})
      .then(function (response) {
        // Расписывая на других, не теряем набранный комментарий к своему решению.
        if (action !== "delegate") setText("");
        if (onDone) onDone();
        onChange(response.data.approval);
      })
      .catch(function (failure) {
        setError(approvalErrorText(t, failure));
        onReload();
      })
      .finally(function () { setBusy(false); });
  }

  const delegate = my.canDelegate
    ? { projectId, busy, onSubmit: function (body, onDone) { act("delegate", body, onDone); } }
    : null;
  const canStartNewRoute = Boolean(onSendAgain) && approval.status !== "active";
  const toSend = my.canSendAssignments
    ? approval.assignments.filter(function (item) { return item.status === "approved" || item.status === "returned"; }).length
    : 0;
  const hasFooter = Boolean(error) || my.canDecide || my.canWithdraw || my.canResend || canStartNewRoute || toSend > 0;

  const title = {
    active: t("approvals.panel.active", "In approval"),
    approved: t("approvals.panel.approved", "Approved"),
    rejected: t("approvals.panel.rejected", "Not approved"),
    withdrawn: t("approvals.panel.withdrawn", "Withdrawn"),
  }[approval.status];

  return (
    <div className="flex h-full min-h-0 flex-col bg-white dark:bg-gray-900">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">{title}</h2>
            {approval.status === "active" && approval.daysLeft != null ? (
              <Badge tone="amber">
                {approval.daysLeft > 0
                  ? t("approvals.panel.daysLeft", "{{count}} days left", { count: approval.daysLeft })
                  : t("approvals.panel.dueToday", "Due today")}
              </Badge>
            ) : null}
          </div>
          <p className={MUTED}>
            {t("approvals.panel.startedBy", "Started by {{name}}", { name: author?.name || "" })}
            {" · " + formatDay(approval.createdAt, i18n.language)}
            {approval.round > 1 ? " · " + t("approvals.round", "Round {{number}}", { number: approval.round }) : ""}
          </p>
          {approval.note ? <p className="whitespace-pre-wrap break-words text-sm text-gray-700 dark:text-slate-300">{approval.note}</p> : null}
          {approval.taskChanged && approval.status === "active" ? (
            <p className={"rounded-lg px-2.5 py-1.5 text-sm " + TONES.amber}>
              {t("approvals.panel.taskChanged", "The task has been changed since it was sent.")}
            </p>
          ) : null}
        </header>

        <Assignments approval={approval} myId={myId} />

        {approval.stages.map(function (stage, index) {
          return <Stage key={stage.id} stage={stage} index={index} approval={approval} myId={myId} comments={comments} homeIds={homeIds} delegate={delegate} />;
        })}

        {otherComments.length ? (
          <section>
            <h3 className="mb-1 text-sm font-semibold text-gray-900 dark:text-slate-200">{t("approvals.panel.comments", "Comments")}</h3>
            {otherComments.map(function (event) {
              return (
                <div key={event.id} className="mt-2">
                  <span className={MUTED}>{approval.users[String(event.userId)]?.name} · {formatDay(event.createdAt, i18n.language)}</span>
                  <Comment event={event} round={approval.round} />
                </div>
              );
            })}
          </section>
        ) : null}
      </div>

      {hasFooter ? (
        <footer className="shrink-0 space-y-2 border-t border-gray-200 p-3 dark:border-gray-800">
          {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
          {my.canDecide ? (
            <>
              <textarea value={text} onChange={function (event) { setText(event.target.value); }} rows={2} maxLength={4000}
                placeholder={t("approvals.panel.decisionPlaceholder", "Comment on your decision…")}
                className={TEXTAREA} />
              <div className="grid grid-cols-2 gap-2">
                <Button rounded="xl" disabled={busy} onClick={function () { act("decide", { decision: "approved", comment: text }); }}>
                  {t("approvals.panel.approve", "Approve")}
                </Button>
                <Button rounded="xl" variant="danger" disabled={busy} onClick={function () { act("decide", { decision: "rejected", comment: text }); }}>
                  {t("approvals.panel.reject", "Don't approve")}
                </Button>
              </div>
            </>
          ) : null}
          {toSend ? (
            <Button rounded="xl" className="w-full" disabled={busy} onClick={function () { act("send_assignments"); }}>
              {t("approvals.assignments.send", "Send to assignees") + ` (${toSend})`}
            </Button>
          ) : null}
          {my.canWithdraw || my.canResend || canStartNewRoute ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {my.canWithdraw ? (
                <Button variant="danger" size="sm" rounded="xl" disabled={busy} onClick={function () { setConfirmWithdraw(true); }}>
                  {t("approvals.panel.withdraw", "Withdraw")}
                </Button>
              ) : null}
              {my.canResend ? (
                <Button size="sm" rounded="xl" disabled={busy} onClick={function () { act("resend", { comment: text }); }}>
                  {t("approvals.panel.resend", "Send again")}
                </Button>
              ) : null}
              {canStartNewRoute ? (
                <Button variant="secondary" size="sm" rounded="xl" onClick={onSendAgain}>
                  {t("approvals.panel.newRoute", "New route")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </footer>
      ) : null}

      {confirmWithdraw ? (
        <ModalView
          title={t("approvals.panel.withdraw", "Withdraw")}
          closeLabel={t("approvals.cancel", "Cancel")}
          onClose={function () { setConfirmWithdraw(false); }}
          footer={
            <Button variant="danger" rounded="xl" onClick={function () { setConfirmWithdraw(false); act("withdraw"); }}>
              {t("approvals.panel.withdraw", "Withdraw")}
            </Button>
          }
        >
          <p className="text-sm text-gray-700 dark:text-slate-300">
            {t("approvals.panel.withdrawText", "The approval will stop, and the people on the route will lose access to the task. The route stays so you can change it and send it again.")}
          </p>
        </ModalView>
      ) : null}
    </div>
  );
}

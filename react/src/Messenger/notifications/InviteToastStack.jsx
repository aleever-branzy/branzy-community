import React, { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import Avatar from "../../Components/Avatar";
import BasicContext from "../../Context/BasicContext";
import { useProject } from "../../Project/ProjectContext";
import {
  acceptInvitation,
  declineInvitation,
  usePendingInvitations,
} from "../../ProjectList/invitationsStore";
import useInviteToasts from "./useInviteToasts";
import { useTranslation } from "react-i18next";

function InviteToast({ toast, onDismiss }) {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var basicContext = useContext(BasicContext) || {};
  var projectContext = useProject() || {};

  var showSnackbar =
    typeof basicContext.showSnackbar === "function"
      ? basicContext.showSnackbar
      : function () {};
  var refreshSidebarProjects =
    typeof basicContext.refreshSidebarProjects === "function"
      ? basicContext.refreshSidebarProjects
      : function () {};
  var setProjectId =
    typeof projectContext.setProjectId === "function"
      ? projectContext.setProjectId
      : function () {};

  function handleAccept() {
    onDismiss(toast.id);

    acceptInvitation(toast.id)
      .then(function (projectId) {
        refreshSidebarProjects();
        if (projectId) {
          setProjectId(projectId);
          navigate("/web_app/tasks");
        }
      })
      .catch(function () {
        showSnackbar(t("messenger.inviteToast.states.acceptError", "Could not accept invitation"), "error");
      });
  }

  function handleDecline() {
    onDismiss(toast.id);

    declineInvitation(toast.id).catch(function () {
      showSnackbar(t("messenger.inviteToast.states.declineError", "Could not decline invitation"), "error");
    });
  }

  return (
    <div className="w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-3 shadow-lg ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700">
      <div className="flex items-start gap-3">
        <Avatar
          src={toast.projectPic}
          fallback={
            toast.projectName ? toast.projectName[0].toUpperCase() : "?"
          }
          size={36}
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {t("messenger.inviteToast.header.title", "Project invitation")}
          </p>
          <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
            {toast.projectName}
          </p>
          {toast.inviterName ? (
            <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-slate-400">
              {t("messenger.inviteToast.states.invitedBy", { name: toast.inviterName, defaultValue: "Invited by {{name}}" })}
            </p>
          ) : null}
        </div>
        <button
          className="mt-0.5 shrink-0 cursor-pointer text-gray-400 hover:text-gray-600 dark:hover:text-slate-300"
          onClick={function () {
            onDismiss(toast.id);
          }}
          aria-label={t("messenger.inviteToast.actions.dismiss", "Hide invitation")}
          title={t("messenger.inviteToast.actions.dismiss", "Hide invitation")}
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={handleDecline}
          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
        >
          {t("messenger.inviteToast.actions.decline", "Decline")}
        </button>
        <button
          type="button"
          onClick={handleAccept}
          className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
        >
          {t("messenger.inviteToast.actions.accept", "Accept")}
        </button>
      </div>
    </div>
  );
}

export default function InviteToastStack() {
  var { toasts, dismiss } = useInviteToasts();
  var pending = usePendingInvitations();

  // Приглашение могли принять или отклонить в другой поверхности (список,
  // LeftMenu). Стор — единственный источник правды, поэтому тост живёт
  // ровно столько, сколько приглашение остаётся в нём.
  var visible = toasts.filter(function (toast) {
    return pending.some(function (inv) {
      return inv.id === toast.id;
    });
  });

  if (!visible.length) return null;

  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col gap-2">
      {visible.map(function (toast) {
        return (
          <div key={toast.id} className="pointer-events-auto">
            <InviteToast toast={toast} onDismiss={dismiss} />
          </div>
        );
      })}
    </div>
  );
}

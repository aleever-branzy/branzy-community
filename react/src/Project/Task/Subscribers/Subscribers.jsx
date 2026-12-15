import React, { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { transliterate } from "../../../UsefullFunctions";
import rest from "../../../http/axios";
import useOutsideAssignment from "./useOutsideAssignment";
import ModalView from "../../../Components/ModalView";
import Button from "../../../Components/Button";
import LastSeen from "../../../Components/LastSeen";
import usePresence from "../../../presence/usePresence";
import ResponsibleBadge from "./ResponsibleBadge";

import { ProjectContext } from "../../ProjectContext";
import AppContext from "../../../Context/AppContext";
import useSocket from "../../../socket/useSocket";
import { FiUserPlus, FiSearch, FiMessageSquare } from "react-icons/fi";
import { MdBlurOn } from "react-icons/md";
import { HiDotsHorizontal } from "react-icons/hi";
import { CheckIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import ContextMenu from "../../../Components/ContextMenu";
import { useTranslation } from "react-i18next";

export default function Subscribers(props) {
  const { updateTaskSubscribers, subscribers, taskId } = props;
  const { projectId } = useContext(ProjectContext);
  const { currentUser } = useContext(AppContext);
  const { socket } = useSocket();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const searchRef = useRef(null);
  const subscriberIds = React.useMemo(
    () => (Array.isArray(subscribers) ? subscribers : [])
      .filter((user) => user && user.userId)
      .map((user) => Number(user.userId)),
    [subscribers],
  );
  const presenceMap = usePresence(subscriberIds);
  const isUserOnline = (userId) => Boolean(presenceMap[Number(userId)]?.online);

  const [optionalUsers, setOptionalUsers] = useState([]);
  const [filteredOptionalUsers, setFilteredOptionalUsers] = useState([]);
  // Отмеченные в модалке добавления; в задачу попадают по кнопке подтверждения.
  const [selectedIds, setSelectedIds] = useState([]);
  const [showModal, setShowModal] = useState(false);
  // Человеку вне проекта задачу не назначают сразу, а поручают через согласование.
  const outside = useOutsideAssignment(taskId, currentUser?.id);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [manageVisible, setManageVisible] = useState(false);
  const [manageQuery, setManageQuery] = useState("");
  const [userCtxMenu, setUserCtxMenu] = useState({
    open: false,
    anchorPoint: null,
    userId: null,
  });

  const openModal = () => {
    rest.get(`load_optional_users/${projectId}/${taskId}`).then((response) => {
      // Только те, кого ещё нет в задаче.
      const members = Array.isArray(response.data) ? response.data : [];
      outside.reset(members.map((user) => user.id).concat(subscriberIds));
      const users = members.filter((user) => !user.addedStatus);
      setOptionalUsers(users);
      setFilteredOptionalUsers(users);
      setSelectedIds([]);
      setShowModal(true);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setAddModalVisible(true));
      });
      setTimeout(() => searchRef.current?.focus(), 100);
    });
  };

  const closeModal = () => setAddModalVisible(false);

  useEffect(() => {
    if (!showModal || addModalVisible) return undefined;
    const timeout = setTimeout(() => setShowModal(false), 300);
    return () => clearTimeout(timeout);
  }, [addModalVisible, showModal]);

  // Отдельный список текущих участников: их можно удалить из задачи.
  const openManage = () => {
    setManageQuery("");
    setShowManage(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setManageVisible(true));
    });
  };

  const closeManage = () => setManageVisible(false);

  useEffect(() => {
    if (!showManage || manageVisible) return undefined;
    const timeout = setTimeout(() => setShowManage(false), 300);
    return () => clearTimeout(timeout);
  }, [manageVisible, showManage]);

  const addSubscriber = (item) => {
    const userData = {
      projectId: Number(projectId),
      taskId: Number(taskId),
      columnId: props.columnId,
      userId: Number(item.id),
      userPic: item.userPic,
      userName: item.userName,
      action: "add",
      clientSocketId: socket?.id || null,
    };
    updateTaskSubscribers(userData);
    rest.post("/add_subscriber", userData).catch(() => {});
  };

  const toggleSelected = (userId) => {
    setSelectedIds((ids) => (
      ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId]
    ));
  };

  const selectedOptionalUsers = optionalUsers.filter((item) => selectedIds.includes(item.id));

  const confirmAdd = () => {
    selectedOptionalUsers.forEach(addSubscriber);
    outside.confirm();
    setSelectedIds([]);
    closeModal();
  };

  const removeSubscriber = (userId) => {
    const userData = {
      projectId,
      taskId,
      columnId: props.columnId,
      userId,
      action: "remove",
      clientSocketId: socket?.id || null,
    };
    updateTaskSubscribers(userData);
    rest.post("/remove_subscriber", userData).catch(() => {});
  };

  const updateResponsible = (userId, isResponsible) => {
    const payload = {
      projectId,
      taskId,
      columnId: props.columnId,
      userId,
      isResponsible,
      clientSocketId: socket?.id || null,
    };
    return rest
      .post("/assign_task_responsible", payload)
      .then((response) => {
        if (typeof props.updateTaskResponsible === "function") {
          props.updateTaskResponsible(response && response.data ? response.data : payload);
        }
      });
  };

  const assignResponsible = (userId, isResponsible) => {
    if (!isResponsible) {
      updateResponsible(userId, false).catch(() => {});
      return;
    }

    const currentResponsible = (Array.isArray(subscribers) ? subscribers : []).find(
      (user) => user.isResponsible && String(user.userId) !== String(userId),
    );

    const removeCurrentResponsible = currentResponsible
      ? updateResponsible(currentResponsible.userId, false)
      : Promise.resolve();

    removeCurrentResponsible
      .then(() => updateResponsible(userId, true))
      .catch(() => {});
  };

  const filterOptionalUsers = (event) => {
    const value = event.target.value.toLowerCase();
    outside.setQuery(event.target.value);
    const translitValue = transliterate(value);
    setFilteredOptionalUsers(
      value
        ? optionalUsers.filter((item) =>
            item.userName.toLowerCase().includes(value) ||
            item.userName.toLowerCase().includes(translitValue),
          )
        : [...optionalUsers],
    );
  };

  const selectedCount = selectedOptionalUsers.length + (outside.picked ? 1 : 0);
  const approvalBadge = (label) => (
    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
      {label}
    </span>
  );
  const assignment = outside.assignment;
  const assignmentState = {
    on_approval: t("project.task.subscribers.onApproval", "In approval"),
    approved: t("project.task.subscribers.approvedAssignment", "Approved"),
    sent: t("approvals.assignments.sent", "Sent"),
    returned: t("approvals.assignments.returned", "Returned"),
  }[assignment?.status] || t("project.task.subscribers.needsApproval", "Needs approval");
  // Отправленный исполнитель уже участник задачи и виден среди участников.
  const draftAssignment = assignment && assignment.status !== "sent" ? assignment : null;
  const assignmentRow = draftAssignment ? (
    <div className="mb-2 flex w-full flex-wrap items-center gap-3 rounded-xl border border-dashed border-amber-400 px-3 py-3">
      <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 bg-cover bg-center" style={{ backgroundImage: `url(${assignment.userPic})` }} />
      <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-300">{assignment.userName}</span>
      {approvalBadge(assignmentState)}
      {assignment.removable ? (
        <button type="button" className="shrink-0 px-2 py-1.5 text-sm font-semibold text-red-600 hover:text-red-700 dark:text-red-400" onClick={outside.remove}>
          {t("project.task.subscribers.deleteButton", "Delete")}
        </button>
      ) : null}
      {assignment.status === "returned" && assignment.returnComment ? (
        <p className="w-full whitespace-pre-wrap break-words text-sm text-amber-700 dark:text-amber-300">{assignment.returnComment}</p>
      ) : null}
    </div>
  ) : null;

  const startDirectChat = (userId) => {
    if (userId) navigate(`/web_app/messages?action=start_direct_chat&userId=${userId}`);
  };

  const openUserContextMenu = (event, userId) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setUserCtxMenu({
      open: true,
      anchorPoint: { x: rect.right, y: rect.bottom },
      userId,
    });
  };

  const addUserModal = showModal ? (
    <ModalView
      onClose={closeModal}
      title={t("project.task.subscribers.addToTaskTitle", "Add to task")}
      smWidth="30rem"
      footer={
        <Button rounded="xl" disabled={selectedCount === 0} onClick={confirmAdd}>
          {t("project.task.subscribers.addButton", "Add")}
          {selectedCount ? ` (${selectedCount})` : ""}
        </Button>
      }
    >
      {selectedOptionalUsers.length ? (
        <div className="mb-3 flex shrink-0 gap-3 overflow-x-auto pb-1">
          {selectedOptionalUsers.map((item) => (
            <button key={item.id} type="button" onClick={() => toggleSelected(item.id)} className="flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1" title={t("components.userPicker.actions.deselect", "Remove")}>
              <span className="relative">
                <span className="block h-12 w-12 rounded-full bg-slate-200 bg-cover bg-center" style={{ backgroundImage: `url(${item.userPic})` }} />
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-700 text-white dark:border-slate-900">
                  <XMarkIcon className="h-2.5 w-2.5" />
                </span>
              </span>
              <span className="w-full truncate text-center text-xs text-slate-600 dark:text-slate-400">{item.userName}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="relative">
        <input
          ref={searchRef}
          type="text"
          className="w-full rounded-xl border border-gray-300 bg-slate-50 px-10 py-2 text-sm text-gray-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
          placeholder={t("project.task.subscribers.searchPlaceholder", "Search team")}
          onChange={filterOptionalUsers}
        />
        <FiSearch className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
      </div>
      <div className="mt-5 max-h-[60vh] flex-1 overflow-y-auto pr-2">
        {filteredOptionalUsers.map((item) => {
          const selected = selectedIds.includes(item.id);
          return (
            <button type="button" role="checkbox" aria-checked={selected} onClick={() => toggleSelected(item.id)} className={"mb-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " + (selected ? "border-emerald-300 bg-emerald-50 dark:border-emerald-500/60 dark:bg-emerald-950/30" : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")} key={item.id}>
              <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 bg-cover bg-center" style={{ backgroundImage: `url(${item.userPic})` }} />
              <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-300">{item.userName}</span>
              {selected ? (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <CheckIcon className="h-4 w-4" />
                </span>
              ) : (
                <span className="shrink-0 px-2 text-sm font-semibold text-indigo-600 dark:text-indigo-300">
                  {t("project.task.subscribers.addButton", "Add")}
                </span>
              )}
            </button>
          );
        })}
        {outside.people.length ? (
          <>
            <p className="mb-2 mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">{t("project.task.subscribers.outsideTitle", "Not in this project")}</p>
            {outside.people.map((person) => {
              const selected = outside.picked?.id === person.id;
              return (
                <button type="button" role="radio" aria-checked={selected} onClick={() => outside.toggle(person)} className={"mb-2 flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition " + (selected ? "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-950/30" : "border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800")} key={person.id}>
                  <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 bg-cover bg-center" style={{ backgroundImage: `url(${person.userPic})` }} />
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-300">{person.fullName}</span>
                  {approvalBadge(t("project.task.subscribers.needsApproval", "Needs approval"))}
                  {selected ? <CheckIcon className="h-4 w-4 shrink-0 text-amber-600" /> : null}
                </button>
              );
            })}
          </>
        ) : null}
        {filteredOptionalUsers.length === 0 && outside.people.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t("project.task.subscribers.notFoundDescription", "We couldn't find the user you were looking for in this project. You can invite them to the project in the Settings section:")}</p>
            <button className="rounded-md border border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700" onClick={() => navigate(`/web_app/project/${projectId}/settings?tab=team`)}>
              {t("project.task.subscribers.inviteUser", "Invite user to the project")}
            </button>
          </div>
        ) : null}
      </div>
    </ModalView>
  ) : null;

  const manageQueryLower = manageQuery.trim().toLowerCase();
  const manageUsers = (Array.isArray(subscribers) ? subscribers : []).filter((user) => !manageQueryLower
    || String(user.userName || "").toLowerCase().includes(manageQueryLower)
    || String(user.userName || "").toLowerCase().includes(transliterate(manageQueryLower)));
  const manageModal = showManage ? (
    <ModalView onClose={closeManage} title={t("project.task.subscribers.sectionTitle", "Participants")} smWidth="30rem">
      <div className="relative">
        <input
          type="text"
          value={manageQuery}
          onChange={(event) => setManageQuery(event.target.value)}
          className="w-full rounded-xl border border-gray-300 bg-slate-50 px-10 py-2 text-sm text-gray-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300"
          placeholder={t("project.task.subscribers.searchPlaceholder", "Search team")}
        />
        <FiSearch className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
      </div>
      <div className="mt-5 max-h-[60vh] flex-1 overflow-y-auto pr-2">
        {assignmentRow}
        {manageUsers.map((user) => (
          <div key={user.userId} className="mb-2 flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-900">
            <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 bg-cover bg-center" style={{ backgroundImage: `url(${user.userPic})` }} />
            <span className="flex min-w-0 flex-1 items-center truncate text-sm text-gray-900 dark:text-slate-300">
              {user.userName}
              {user.isResponsible ? <ResponsibleBadge title={t("project.task.subscribers.responsible", "Responsible")} /> : null}
            </span>
            <button type="button" className="shrink-0 px-2 py-1.5 text-sm font-semibold text-red-600 hover:text-red-700 dark:text-red-400" onClick={() => removeSubscriber(user.userId)}>
              {t("project.task.subscribers.deleteButton", "Delete")}
            </button>
          </div>
        ))}
        {manageUsers.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">{manageQueryLower
            ? t("project.task.subscribers.notFound", "No one found")
            : t("project.task.subscribers.noParticipants", "No participants")}</p>
        ) : null}
      </div>
    </ModalView>
  ) : null;

  const contextUser = (Array.isArray(subscribers) ? subscribers : []).find(
    (user) => String(user.userId) === String(userCtxMenu.userId),
  );
  const contextIsResponsible = Boolean(contextUser?.isResponsible);
  const userContextMenu = (
    <ContextMenu
      isOpen={userCtxMenu.open}
      anchorPoint={userCtxMenu.anchorPoint}
      onClose={() => setUserCtxMenu((state) => ({ ...state, open: false }))}
      items={[
        {
          id: "message",
          visible: Boolean(
            contextUser &&
            currentUser &&
            String(contextUser.userId) !== String(currentUser.id),
          ),
          icon: <FiMessageSquare className="h-4 w-4 text-indigo-500" />,
          label: t("project.task.subscribers.message", "Message"),
          onClick: () => startDirectChat(userCtxMenu.userId),
        },
        {
          id: "responsible",
          icon: <ResponsibleBadge className="ml-0" title={t("project.task.subscribers.responsible", "Responsible")} />,
          nowrap: true,
          label: contextIsResponsible
            ? t("project.task.subscribers.removeResponsible", "Remove responsibility")
            : t("project.task.subscribers.assignResponsible", "Assign as responsible"),
          onClick: () => assignResponsible(userCtxMenu.userId, !contextIsResponsible),
        },
        {
          id: "remove",
          icon: <TrashIcon className="h-4 w-4 text-red-500" />,
          label: t("project.task.subscribers.removeFromTaskButton", "Remove from task"),
          danger: true,
          onClick: () => removeSubscriber(userCtxMenu.userId),
        },
      ]}
    />
  );

  const isHeader = props?.variant === "header";
  const isPanel = props?.variant === "panel";
  if (!isPanel) {
    const peopleItems = (
      (Array.isArray(subscribers) ? subscribers : []).map((user) => (
          <div className={isHeader ? "task-subscriber-item" : "flex w-11 flex-col items-center"} key={user.userId}>
            <button
              type="button"
              className={`${isHeader ? "task-subscriber-avatar focus:outline-none" : "h-8 w-8 focus:outline-none focus:ring-2 focus:ring-indigo-500"} relative rounded-full`}
              onClick={(event) => (isHeader ? openManage() : openUserContextMenu(event, user.userId))}
              title={user.userName}
              aria-label={user.userName}
            >
              <img src={user.userPic} alt="" className={`${isHeader ? "task-subscriber-picture" : "h-8 w-8"} rounded-full bg-slate-200 object-cover ring-1 ring-black/10 dark:bg-gray-700`} />
              {isUserOnline(user.userId) ? <span className="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900" title="online" /> : null}
              {user.active === false ? <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40"><MdBlurOn className="h-3.5 w-3.5 text-white/90" /></span> : null}
            </button>
            {isHeader ? null : <span className={isHeader ? "task-subscriber-name mt-1" : "mt-1 max-w-11 truncate text-center text-[11px] text-slate-600 dark:text-slate-300"}>
              {user.userName}
            </span>}
          </div>
      ))
    );
    return (
      <div className={isHeader ? "task-subscribers-scroll" : "flex flex-wrap items-start gap-2"}>
        {isHeader ? (subscriberIds.length > 0 ? <div className="task-subscribers-people">{peopleItems}</div> : null) : peopleItems}
        {draftAssignment ? (
          <button
            type="button"
            onClick={openManage}
            className="h-8 w-8 shrink-0 cursor-pointer rounded-full border-2 border-dashed border-amber-500 p-px"
            title={`${assignment.userName} — ${assignmentState}`}
            aria-label={`${assignment.userName} — ${assignmentState}`}
          >
            <img src={assignment.userPic} alt="" className="h-full w-full rounded-full bg-slate-200 object-cover opacity-70 dark:bg-gray-700" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={openModal}
          className={isHeader ? "task-subscriber-add" : "inline-flex h-8 w-8 items-center justify-center rounded-full border border-indigo-500 text-indigo-600 transition-colors hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-indigo-400 dark:text-indigo-300 dark:hover:bg-indigo-950/40"}
          title={t("project.task.subscribers.addParticipantTooltip", "Add participant")}
          aria-label={t("project.task.subscribers.addParticipantTooltip", "Add participant")}
        >
          <FiUserPlus className="h-4 w-4" />
        </button>
        {addUserModal}
        {manageModal}
        {userContextMenu}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-900 dark:text-slate-300">{t("project.task.subscribers.sectionTitle", "Participants")}</h2>
        <button type="button" onClick={openModal} className="inline-flex rounded-full border border-gray-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 active:scale-[0.98] dark:border-gray-600 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700" title={t("project.task.subscribers.addParticipantTooltip", "Add participant")}>
          <FiUserPlus className="mr-1 h-4 w-4" />
          {t("project.task.subscribers.addParticipantTooltip", "Add participant")}
        </button>
      </div>

      <div className="space-y-1">
        {assignmentRow}
        {(Array.isArray(subscribers) ? subscribers : []).map((user) => (
          <div key={user.userId} className="group flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-100 dark:hover:bg-slate-800">
            <div className="relative shrink-0">
              <div className="h-8 w-8 rounded-full bg-slate-200 bg-cover bg-center ring-1 ring-black/10 dark:bg-gray-700" style={{ backgroundImage: `url(${user.userPic})` }} />
              {isUserOnline(user.userId) ? <span className="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900" title="online" /> : null}
              {user.active === false ? <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40"><MdBlurOn className="h-3.5 w-3.5 text-white/90" /></span> : null}
            </div>
            <span className="flex min-w-0 flex-1 items-center truncate text-sm text-gray-900 dark:text-slate-300">
              {user.userName}
              {user.isResponsible ? <ResponsibleBadge title={t("project.task.subscribers.responsible", "Responsible")} /> : null}
            </span>
            {currentUser && user.userId !== currentUser.id ? (
              <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-indigo-600" title={t("project.task.subscribers.messageTooltip", "Send message")} onClick={() => startDirectChat(user.userId)}>
                <FiMessageSquare className="h-4 w-4" />
              </button>
            ) : null}
            <LastSeen iso={user.lastVisit} self={Boolean(currentUser && user.userId === currentUser.id)} variant="activity" />
            <button type="button" className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700" title={t("project.task.subscribers.actionsTooltip", "Actions")} onClick={(event) => openUserContextMenu(event, user.userId)}>
              <HiDotsHorizontal className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {addUserModal}
      {userContextMenu}
    </div>
  );
}

import React, { useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowRightStartOnRectangleIcon,
  CheckIcon,
  PencilIcon,
  ShieldCheckIcon,
  TrashIcon,
  UserPlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import rest from "../../http/axios";
import ModalView from "../../Components/ModalView";
import Button from "../../Components/Button";
import BasicContext from "../../Context/BasicContext";
import AppContext from "../../Context/AppContext";
import usePresence from "../../presence/usePresence";
import useSocket from "../../socket/useSocket";
import { useChatTaskMeta, setChatTaskMeta } from "../store/messagesStore";
import { getChatImage } from "../chatImage";
import ChatPicAvatar from "./ChatPicAvatar.jsx";
import UserPicker from "../../Components/UserPicker.jsx";
import ChatSettingsPanelShell from "./ChatSettingsPanelShell.jsx";
import ChatTranslationRow from "./ChatTranslationRow.jsx";
import GroupTeams from "./GroupTeams.jsx";
import { InviteTabs, TeamSelectList } from "../../People/TeamSelect.jsx";
import { refreshTeams, useTeams } from "../../People/teamsStore";
import {
  ChatMembersList,
  getDisplayName,
  getInitials,
  isParticipantActive,
} from "./chatSettingsShared";

/** Настройки группового чата: название, изображение и участники. */
export default function GroupSettingsModal({
  activeChat,
  onClose,
  onChatUpdated,
  onChatLeft,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const basicContext = useContext(BasicContext) || {};
  const appContext = useContext(AppContext) || {};
  const currentUser = appContext.currentUser || null;
  const showSnackbar =
    typeof basicContext.showSnackbar === "function"
      ? basicContext.showSnackbar
      : function () {};
  const { socket } = useSocket();

  const chatId = Number(activeChat?.chatId || 0);
  const taskMeta = useChatTaskMeta(chatId);
  const currentUserId = Number(currentUser?.id || 0);
  const participants = useMemo(function () {
    const source = taskMeta && Array.isArray(taskMeta.subscribers)
      ? taskMeta.subscribers
      : [];
    return source.filter(isParticipantActive);
  }, [taskMeta]);
  const participantIds = useMemo(function () {
    return participants
      .map(function (user) { return user?.userId ? Number(user.userId) : 0; })
      .filter(Boolean);
  }, [participants]);
  const presenceMap = usePresence(participantIds);
  const onlineCount = useMemo(function () {
    return participants.filter(function (user) {
      if (user?.self) return true;
      const entry = presenceMap[Number(user?.userId || 0)];
      return Boolean(entry && entry.online);
    }).length;
  }, [participants, presenceMap]);

  const initialTitle = String(
    taskMeta?.name ||
      taskMeta?.title ||
      activeChat?.taskName ||
      activeChat?.title ||
      t("messages.groupOption", { defaultValue: "Группа" }),
  ).trim();
  const [groupTitle, setGroupTitle] = useState(initialTitle);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [inviteTab, setInviteTab] = useState("users");
  const [selectedUsers, setSelectedUsers] = useState(() => new Map());
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  // Растёт после подключения команды: блок «Команды» перечитывает список.
  const [teamsReloadKey, setTeamsReloadKey] = useState(0);
  const { teams, loaded: teamsLoaded } = useTeams();
  const myTeams = teams.filter(function (item) { return item.myRole != null; });
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [promotingUserId, setPromotingUserId] = useState(0);
  const [removingUserId, setRemovingUserId] = useState(0);

  useEffect(function () {
    setGroupTitle(initialTitle);
    setIsEditingTitle(false);
    setIsAdding(false);
    setIsAddMemberModalOpen(false);
    setIsLeaving(false);
  }, [chatId, initialTitle]);

  const isCurrentUserAdmin = useMemo(function () {
    if (!currentUserId) return false;
    return participants.some(function (user) {
      return (
        Number(user?.userId) === currentUserId &&
        String(user?.channelRole || "").toLowerCase() === "admin"
      );
    });
  }, [currentUserId, participants]);

  const headerTitle = groupTitle || initialTitle;
  const headerAvatarSrc = getChatImage({
    ...(activeChat || {}),
    ...(taskMeta && typeof taskMeta === "object" ? taskMeta : {}),
    chatType: "group",
  });

  function patchSubscribers(updater) {
    setChatTaskMeta(chatId, function (prev) {
      const base = prev && typeof prev === "object" ? prev : {};
      const previous = Array.isArray(base.subscribers) ? base.subscribers : [];
      return {
        ...base,
        subscribers: typeof updater === "function" ? updater(previous) : previous,
      };
    });
  }

  function startDirectChat(userId) {
    const targetUserId = Number(userId || 0);
    if (!targetUserId) return;
    onClose?.();
    navigate("/web_app/messages?action=start_direct_chat&userId=" + String(targetUserId));
  }

  function startTitleEdit() {
    if (!isCurrentUserAdmin || isSavingTitle) return;
    setGroupTitle(initialTitle);
    setIsEditingTitle(true);
  }

  function cancelTitleEdit() {
    if (isSavingTitle) return;
    setGroupTitle(initialTitle);
    setIsEditingTitle(false);
  }

  function handleSaveTitle() {
    const nextTitle = groupTitle.trim();
    if (!chatId || !isCurrentUserAdmin || isSavingTitle) return;
    if (!nextTitle) {
      showSnackbar(
        t("messages.chatSettings.groupNameRequired", {
          defaultValue: "Укажите название группы",
        }),
        "error",
      );
      return;
    }
    if (nextTitle === initialTitle) {
      setIsEditingTitle(false);
      return;
    }

    setIsSavingTitle(true);
    rest
      .post("/rename_chat", { chatId, title: nextTitle })
      .then(function (response) {
        const data = response?.data || {};
        const savedTitle = String(data?.chat?.title || nextTitle).trim();
        setGroupTitle(savedTitle);
        setChatTaskMeta(chatId, function (prev) {
          const base = prev && typeof prev === "object" ? prev : {};
          return { ...base, name: savedTitle, title: savedTitle };
        });
        onChatUpdated?.({
          chatId,
          name: savedTitle,
          title: savedTitle,
          taskName: savedTitle,
        });
        setIsEditingTitle(false);
        showSnackbar(
          t("messages.chatSettings.groupNameUpdateSuccess", {
            defaultValue: "Название группы обновлено",
          }),
          "success",
        );
      })
      .catch(function (error) {
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.groupNameUpdateError", {
              defaultValue: "Не удалось изменить название группы",
            }),
          "error",
        );
      })
      .finally(function () { setIsSavingTitle(false); });
  }

  function openInviteModal() {
    setInviteTab("users");
    setSelectedUsers(new Map());
    setSelectedTeamIds([]);
    refreshTeams();
    setIsAddMemberModalOpen(true);
  }

  function toggleInviteUser(user) {
    const userId = Number(user?.id || 0);
    if (!userId) return;
    setSelectedUsers(function (previous) {
      const next = new Map(previous);
      if (!next.delete(userId)) next.set(userId, user);
      return next;
    });
  }

  function toggleInviteTeam(teamId) {
    setSelectedTeamIds(function (previous) {
      return previous.indexOf(teamId) === -1
        ? previous.concat([teamId])
        : previous.filter(function (id) { return id !== teamId; });
    });
  }

  function appendSubscribers(added) {
    patchSubscribers(function (previous) {
      const known = new Set(previous.map(function (user) { return Number(user?.userId); }));
      return previous.concat(
        added
          .filter(function (user) { return !known.has(Number(user.userId)); })
          .map(function (user) { return { ...user, active: true }; }),
      );
    });
  }

  function addUser(member) {
    const memberId = Number(member.id);
    return rest
      .post("/add_user_to_group", { chatId, userId: memberId, clientSocketId: socket?.id || null })
      .then(function () {
        appendSubscribers([{
          userId: memberId,
          userName: getDisplayName(member),
          userPic: member.userPic || "",
          email: member.email || "",
        }]);
      });
  }

  // Команда привязывается к группе: участники появляются в ней сразу.
  function linkTeam(teamId) {
    return rest.post("/chats/" + chatId + "/teams", { teamId }).then(function (response) {
      appendSubscribers(response.data.added);
    });
  }

  function handleInvite() {
    if (!chatId || isAdding) return;
    const requests = inviteTab === "teams"
      ? selectedTeamIds.map(function (teamId) { return function () { return linkTeam(teamId); }; })
      : Array.from(selectedUsers.values()).map(function (member) {
          return function () { return addUser(member); };
        });
    if (!requests.length) return;

    setIsAdding(true);
    requests
      .reduce(function (chain, request) { return chain.then(request); }, Promise.resolve())
      .then(function () {
        setIsAddMemberModalOpen(false);
      })
      .catch(function (error) {
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.addUserError", {
              defaultValue: "Не удалось добавить участника",
            }),
          "error",
        );
      })
      .finally(function () {
        setIsAdding(false);
        setTeamsReloadKey(function (key) { return key + 1; });
        onChatUpdated?.({ chatId });
      });
  }

  function handlePromote(userId) {
    const targetId = Number(userId || 0);
    if (!chatId || !targetId || promotingUserId) return;
    setPromotingUserId(targetId);
    rest
      .post("/set_group_role", { chatId, userId: targetId, groupRole: "admin" })
      .then(function () {
        patchSubscribers(function (previous) {
          return previous.map(function (user) {
            return Number(user?.userId) === targetId
              ? { ...user, channelRole: "admin" }
              : user;
          });
        });
      })
      .catch(function (error) {
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.promoteError", { defaultValue: "Не удалось назначить админом" }),
          "error",
        );
      })
      .finally(function () { setPromotingUserId(0); });
  }

  function handleRemoveUser(userId) {
    const targetId = Number(userId || 0);
    if (!chatId || !targetId || removingUserId) return;
    const previousMeta = taskMeta;
    setRemovingUserId(targetId);
    patchSubscribers(function (previous) {
      return previous.filter(function (user) { return Number(user?.userId) !== targetId; });
    });
    rest
      .post("/remove_user_from_group", {
        chatId,
        userId: targetId,
        clientSocketId: socket?.id || null,
      })
      .catch(function (error) {
        setChatTaskMeta(chatId, previousMeta);
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.removeUserError", { defaultValue: "Не удалось удалить участника" }),
          "error",
        );
      })
      .finally(function () { setRemovingUserId(0); });
  }

  function getMemberMenuItems(user) {
    if (!isCurrentUserAdmin) return [];
    const targetId = Number(user?.userId || 0);
    if (!targetId || targetId === currentUserId) return [];
    const targetIsAdmin = String(user?.channelRole || "").toLowerCase() === "admin";
    return [
      {
        id: "promote",
        label: t("messages.chatSettings.makeAdmin", { defaultValue: "Сделать админом" }),
        icon: <ShieldCheckIcon className="h-4 w-4" />,
        visible: !targetIsAdmin,
        disabled: promotingUserId === targetId,
        onClick: function () { handlePromote(targetId); },
      },
      {
        id: "remove",
        label: t("messages.chatSettings.removeUser", { defaultValue: "Удалить" }),
        icon: <TrashIcon className="h-4 w-4" />,
        danger: true,
        disabled: removingUserId === targetId,
        onClick: function () { handleRemoveUser(targetId); },
      },
    ];
  }

  function handleLeave() {
    if (!chatId || isLeaving) return;
    setIsLeaving(true);
    rest
      .post("/leave_group", { chatId })
      .then(function () {
        onChatLeft?.(chatId);
        onClose?.();
        showSnackbar(
          t("messages.chatSettings.leaveGroupSuccess", { defaultValue: "Вы вышли из группы" }),
          "success",
        );
      })
      .catch(function (error) {
        showSnackbar(
          error?.response?.data?.message ||
            t("messages.chatSettings.leaveError", { defaultValue: "Не удалось выйти" }),
          "error",
        );
      })
      .finally(function () { setIsLeaving(false); });
  }

  function handleChatImageUpdated(data) {
    const patch = {
      chatPic: typeof data?.chatPic === "string" ? data.chatPic : "",
      chatPicOverride: typeof data?.chatPicOverride === "string" ? data.chatPicOverride : "",
    };
    setChatTaskMeta(chatId, function (prev) {
      const base = prev && typeof prev === "object" ? prev : {};
      return { ...base, ...patch };
    });
    onChatUpdated?.({ chatId, ...patch });
  }

  return (
    <ChatSettingsPanelShell onBack={onClose}>
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          <ChatPicAvatar
            chatId={chatId}
            image={headerAvatarSrc}
            title={headerTitle}
            fallback={getInitials(headerTitle, "#")}
            canEdit={isCurrentUserAdmin}
            onUpdated={handleChatImageUpdated}
            showSnackbar={showSnackbar}
          />

          <div className="mt-4 flex w-full max-w-full items-start justify-center gap-2">
            {isEditingTitle ? (
              <div className="flex w-full max-w-xl items-center gap-2">
                <input
                  value={groupTitle}
                  onChange={function (event) { setGroupTitle(event.target.value); }}
                  onKeyDown={function (event) {
                    if (event.key === "Enter") handleSaveTitle();
                    if (event.key === "Escape") cancelTitleEdit();
                  }}
                  autoFocus
                  maxLength={255}
                  className="min-w-0 flex-1 rounded-xl border border-indigo-400 bg-white px-3 py-2 text-center text-xl font-semibold text-slate-900 outline-none ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-slate-900 dark:text-slate-100"
                  aria-label={t("messages.chatSettings.groupNameLabel", { defaultValue: "Название группы" })}
                />
                <button type="button" onClick={handleSaveTitle} disabled={isSavingTitle} className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 dark:hover:bg-emerald-900/30" aria-label={t("common.save", { defaultValue: "Сохранить" })}>
                  <CheckIcon className="h-5 w-5" />
                </button>
                <button type="button" onClick={cancelTitleEdit} disabled={isSavingTitle} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800" aria-label={t("common.cancel", { defaultValue: "Отмена" })}>
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <>
                <h1 className="max-w-full break-words text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {headerTitle}
                </h1>
                {isCurrentUserAdmin ? (
                  <button type="button" onClick={startTitleEdit} className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400" aria-label={t("messages.chatSettings.editGroupName", { defaultValue: "Изменить название группы" })} title={t("messages.chatSettings.editGroupName", { defaultValue: "Изменить название группы" })}>
                    <PencilIcon className="h-4 w-4" />
                  </button>
                ) : null}
              </>
            )}
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("messages.chatSettings.membersSummary", {
              defaultValue: "Участники {{total}}, Онлайн {{online}}",
              total: participants.length,
              online: onlineCount,
            })}
          </p>
        </div>

        <div className="flex justify-center">
          <div className="flex w-full max-w-md gap-3 overflow-x-auto pb-1">
            <Button
              variant="tile"
              size="tile"
              rounded="xl"
              layout="stacked"
              onClick={openInviteModal}
              className="min-h-24 min-w-28 flex-1"
            >
              <UserPlusIcon className="h-6 w-6" />
              <span>{t("messages.chatSettings.inviteButton", { defaultValue: "Пригласить" })}</span>
            </Button>
            <Button
              variant="tile"
              size="tile"
              rounded="xl"
              layout="stacked"
              onClick={handleLeave}
              disabled={isLeaving}
              className="min-h-24 min-w-28 flex-1"
            >
              <ArrowRightStartOnRectangleIcon className="h-6 w-6" />
              <span>{t("messages.chatSettings.leaveButton", { defaultValue: "Выйти" })}</span>
            </Button>
          </div>
        </div>

        {chatId > 0 ? <ChatTranslationRow chatId={chatId} /> : null}

        {chatId > 0 ? (
          <GroupTeams chatId={chatId} reloadKey={teamsReloadKey} showSnackbar={showSnackbar} />
        ) : null}

        <div>
          <h2 className="mb-2 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t("project.settings.team.sections.users", "Users")}
          </h2>
          <ChatMembersList
            participants={participants}
            presenceMap={presenceMap}
            currentUser={currentUser}
            onStartDirectChat={startDirectChat}
            getMenuItems={getMemberMenuItems}
          />
        </div>
      </div>

      {isAddMemberModalOpen ? (
        <ModalView
          onClose={function () { setIsAddMemberModalOpen(false); }}
          title={t("messages.chatSettings.inviteButton", { defaultValue: "Пригласить" })}
          smWidth="32rem"
          maxWidthClass="sm:max-w-[min(32rem,calc(100vw-2rem))]"
          footer={
            <Button
              rounded="xl"
              disabled={isAdding || !(inviteTab === "teams" ? selectedTeamIds.length : selectedUsers.size)}
              onClick={handleInvite}
            >
              {t("project.task.subscribers.addButton", "Add")}
              {(inviteTab === "teams" ? selectedTeamIds.length : selectedUsers.size)
                ? ` (${inviteTab === "teams" ? selectedTeamIds.length : selectedUsers.size})`
                : ""}
            </Button>
          }
        >
          <InviteTabs value={inviteTab} onChange={setInviteTab} />
          {inviteTab === "teams" ? (
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              {t(
                "project.settings.team.group.hint",
                "Team members join the group right away. While the team is linked, changes in its members are repeated in the group.",
              )}
            </p>
          ) : null}
          <div className="flex h-[24rem] min-h-0 flex-col">
            {inviteTab === "users" ? (
              <UserPicker
                companyOnly
                mode="multi"
                selectionStyle="add"
                excludeIds={participantIds}
                selectedUsers={selectedUsers}
                onToggle={toggleInviteUser}
                actionLabel={t("project.task.subscribers.addButton", "Add")}
              />
            ) : (
              <div className="h-full overflow-y-auto">
                <TeamSelectList
                  teams={myTeams}
                  loaded={teamsLoaded}
                  selectedIds={selectedTeamIds}
                  onToggle={toggleInviteTeam}
                />
              </div>
            )}
          </div>
        </ModalView>
      ) : null}
    </ChatSettingsPanelShell>
  );
}

import React, { useState, useEffect, useMemo } from "react";
import TeamMate from "./TeamMate";
import ProjectTeams from "./ProjectTeams";
import rest from "../../../http/axios";
import Checkbox from "../../../Components/Checkbox";

const PERMISSION_DEFAULTS = {
  "project.settings.team.teamMate.permissions.createTask": "Create tasks",
  "project.settings.team.teamMate.permissions.createChannels": "Create channels",
  "project.settings.team.teamMate.permissions.updateDates": "Edit dates",
  "project.settings.team.teamMate.permissions.updateColumn": "Change status",
  "project.settings.team.teamMate.permissions.updatePriority": "Change priority",
  "project.settings.team.teamMate.permissions.updateLabel": "Edit labels",
  "project.settings.team.teamMate.permissions.projectSettingsEntrance": "Access project settings",
  "project.settings.team.teamMate.permissions.createTaskDesc": "Allows the member to create new tasks in the project.",
  "project.settings.team.teamMate.permissions.createChannelsDesc": "Allows the member to create project channels.",
  "project.settings.team.teamMate.permissions.updateDatesDesc": "Allows changing task start and end dates.",
  "project.settings.team.teamMate.permissions.updateColumnDesc": "Allows changing task status and moving tasks between columns on the board.",
  "project.settings.team.teamMate.permissions.updatePriorityDesc": "Allows editing task priority.",
  "project.settings.team.teamMate.permissions.updateLabelDesc": "Allows assigning and changing task labels.",
  "project.settings.team.teamMate.permissions.projectSettingsEntranceDesc": "Allows access to project settings and changing the configuration.",
};
import ModalView from "../../../Components/ModalView";
import Button from "../../../Components/Button";
import UserPicker from "../../../Components/UserPicker";
import { useSettings } from "../SettingsTabView";
import { useTranslation } from "react-i18next";
import { InviteTabs, TeamSelectList } from "../../../People/TeamSelect";
import { refreshTeams, useTeams } from "../../../People/teamsStore";

// Icons (react-icons)
import {
  MdSearch as SearchIcon,
  MdMailOutline as MailOutlineIcon,
} from "react-icons/md";

function transliterate(text) {
  var engToRusMap = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "yo",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "shch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
    a: "а",
    b: "б",
    c: "к",
    d: "д",
    e: "е",
    f: "ф",
    g: "г",
    h: "х",
    i: "и",
    j: "дж",
    k: "к",
    l: "л",
    m: "м",
    n: "н",
    o: "о",
    p: "п",
    q: "к",
    r: "р",
    s: "с",
    t: "т",
    u: "у",
    v: "в",
    w: "в",
    x: "кс",
    y: "й",
    z: "з",
  };

  return text.replace(/[а-яёa-z]/g, function (char) {
    return engToRusMap[char] || char;
  });
}

// безопасный «viewer по умолчанию» — все права выключены
const INVITE_PERMISSIONS_DEFAULT = {
  pCreateTask: true,
  pCreateChannels: true,
  pUpdateDates: true,
  pUpdateColumn: true,
  pUpdatePriority: true,
  pUpdateLabel: true,
  pProjectSettingsEntrance: true,
};

export default function TeamSettings() {
  const { projectId, showSnackbar } = useSettings();
  const { t } = useTranslation();

  const [team, setTeam] = useState([]);
  // Растёт после подключения команды: блок «Команды» перечитывает список.
  const [teamsReloadKey, setTeamsReloadKey] = useState(0);

  const [inputSearch, setInputSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  // Шаг 1 — отметить людей или команды, шаг 2 — права и отправка.
  const [isPermissionsStep, setIsPermissionsStep] = useState(false);
  // Люди из поиска (id -> объект) и голые email тех, у кого нет аккаунта.
  const [selectedUsers, setSelectedUsers] = useState(() => new Map());
  const [selectedEmails, setSelectedEmails] = useState([]);
  const [isInviteSending, setIsInviteSending] = useState(false);
  // Вкладка первого шага: "users" — люди по одному, "teams" — мои команды целиком.
  const [inviteTab, setInviteTab] = useState("users");
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const { teams, loaded: teamsLoaded } = useTeams();
  const myTeams = teams.filter(function (item) {
    return item.myRole != null;
  });
  const selectedTeams = myTeams.filter(function (item) {
    return selectedTeamIds.indexOf(item.id) !== -1;
  });

  // права, которые назначаем при приглашении
  const [invitePermissions, setInvitePermissions] = useState(
    INVITE_PERMISSIONS_DEFAULT,
  );

  useEffect(function () {
    loadProjectUsers();
  }, []);

  function loadProjectUsers() {
    rest.get("/load_project_users/" + projectId).then(function (response) {
      var rsp = response.data;
      setTeam(rsp.team);
    });
  }

  const filteredTeam = useMemo(
    function () {
      var baseSearch = String(inputSearch).toLowerCase();

      if (baseSearch === "") {
        return team;
      }

      var translitSearch = transliterate(baseSearch);

      return team.filter(function (user) {
        var userString =
          String(user.userName).toLowerCase() +
          "/" +
          String(user.email).toLowerCase();

        if (
          userString.indexOf(baseSearch) !== -1 ||
          userString.indexOf(translitSearch) !== -1
        ) {
          return true;
        }
        return false;
      });
    },
    [team, inputSearch],
  );

  const hasSelection =
    inviteTab === "teams"
      ? selectedTeams.length > 0
      : selectedUsers.size + selectedEmails.length > 0;

  function resetInviteSelection() {
    setIsPermissionsStep(false);
    setSelectedUsers(new Map());
    setSelectedEmails([]);
    setSelectedTeamIds([]);
  }

  function openInviteModal() {
    resetInviteSelection();
    setInviteTab("users");
    refreshTeams();
    setInvitePermissions(INVITE_PERMISSIONS_DEFAULT);
    setShowModal(true);
  }

  function closeInviteModal() {
    setShowModal(false);
    resetInviteSelection();
    setInvitePermissions(INVITE_PERMISSIONS_DEFAULT);
    setIsInviteSending(false);
  }

  function toggleInviteUser(user) {
    var userId = Number((user && user.id) || 0);
    if (!userId) return;
    setSelectedUsers(function (prev) {
      var next = new Map(prev);
      if (!next.delete(userId)) next.set(userId, user);
      return next;
    });
  }

  function toggleInviteEmail(email) {
    var normalized = String(email || "").trim().toLowerCase();
    if (!normalized) return;
    setSelectedEmails(function (prev) {
      return prev.indexOf(normalized) === -1
        ? prev.concat([normalized])
        : prev.filter(function (item) {
            return item !== normalized;
          });
    });
  }

  function toggleInviteTeam(teamId) {
    setSelectedTeamIds(function (prev) {
      return prev.indexOf(teamId) === -1
        ? prev.concat([teamId])
        : prev.filter(function (id) {
            return id !== teamId;
          });
    });
  }

  // Команда привязывается к проекту: участники появляются в нём сразу.
  function linkSelectedTeams() {
    if (!selectedTeams.length) return;

    setIsInviteSending(true);
    var added = 0;
    var chain = Promise.resolve();
    selectedTeams.forEach(function (item) {
      chain = chain.then(function () {
        return rest
          .post("/teams/" + item.id + "/projects", { projectId: Number(projectId), permissions: invitePermissions })
          .then(function (response) {
            added += response.data.added;
          });
      });
    });
    chain
      .then(function () {
        showSnackbar(
          added
            ? t("project.settings.team.modal.teams.added", "Added to the project: {{count}}", { count: added })
            : t("project.settings.team.modal.teams.nobody", "Team linked, all its members are already in the project"),
          "success",
        );
        closeInviteModal();
      })
      .catch(function (error) {
        showSnackbar(t("project.settings.team.errors.inviteError", "Invitation error"), "error");
        console.error("Error linking teams:", error);
      })
      .finally(function () {
        setIsInviteSending(false);
        loadProjectUsers();
        setTeamsReloadKey(function (key) {
          return key + 1;
        });
      });
  }

  function sendUsersInvite() {
    var emails = Array.from(selectedUsers.values())
      .map(function (user) {
        return String(user.email || "").trim().toLowerCase();
      })
      .concat(selectedEmails)
      .filter(Boolean);
    if (!emails.length) return;

    setIsInviteSending(true);
    Promise.allSettled(
      emails.map(function (email) {
        return rest.post("/send_project_invitation", {
          userEmail: email,
          projectId: projectId,
          permissions: invitePermissions,
        });
      }),
    ).then(function (results) {
      var failed = emails.filter(function (email, index) {
        return results[index].status === "rejected";
      });
      setIsInviteSending(false);

      if (!failed.length) {
        showSnackbar(
          emails.length === 1
            ? results[0].value.data
            : t("project.settings.team.modal.teams.sent", "Invitations sent: {{count}}", { count: emails.length }),
          "success",
        );
        closeInviteModal();
        return;
      }

      // Оставляем отмеченными только неотправленные, чтобы повторить именно их.
      setSelectedUsers(function (prev) {
        return new Map(
          Array.from(prev).filter(function (entry) {
            return failed.indexOf(String(entry[1].email || "").trim().toLowerCase()) !== -1;
          }),
        );
      });
      setSelectedEmails(function (prev) {
        return prev.filter(function (email) {
          return failed.indexOf(email) !== -1;
        });
      });
      showSnackbar(
        t("project.settings.team.errors.inviteError", "Invitation error") + ": " + failed.join(", "),
        "error",
      );
    });
  }

  function sendInviteToProject() {
    if (isInviteSending) return;
    if (inviteTab === "teams") {
      linkSelectedTeams();
    } else {
      sendUsersInvite();
    }
  }

  function userDisplayName(user) {
    return (
      [user.firstName, user.secondName].filter(Boolean).join(" ") ||
      user.fullName ||
      user.userName ||
      user.email
    );
  }

  function renderInviteSummary() {
    var cardClass = "rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/60";
    var names;
    var description;

    if (inviteTab === "teams") {
      names = selectedTeams.map(function (item) {
        return item.name;
      });
      description = t(
        "project.settings.team.modal.teams.description",
        "Team members join the project right away with these permissions. While the team is linked, changes in its members are repeated in the project.",
      );
    } else {
      names = Array.from(selectedUsers.values()).map(userDisplayName).concat(selectedEmails);
      description = t(
        "project.settings.team.modal.lookup.selectedDescription",
        "Invitations with these permissions will be sent to everyone selected.",
      );
    }

    return (
      <div className={cardClass}>
        <p className="break-words text-sm font-semibold text-gray-900 dark:text-gray-100">
          {names.join(", ")}
        </p>
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">{description}</p>
        {inviteTab === "users" && selectedEmails.length ? (
          <p className="mt-2 text-sm text-indigo-700/80 dark:text-indigo-400">
            {selectedEmails.join(", ") + ": "}
            {t(
              "project.settings.team.modal.lookup.notFoundDescription",
              "Пользователь не зарегистрирован в Branzy — мы отправим письмо с приглашением зарегистрироваться. После регистрации он сможет принять приглашение в проект.",
            )}
          </p>
        ) : null}
      </div>
    );
  }

  function removeUser(user) {
    rest
      .post("/unsubscribe_user_on_project", {
        userId: user.id,
        projectId: projectId,
      })
      .then(function (response) {
        var rsp = response.data;

        if (rsp.redirect === true) {
          window.location.href = "/";
        } else {
          setTeam(function (prev) {
            return prev.filter(function (member) {
              return member.id !== user.id;
            });
          });

          showSnackbar(rsp.message);
        }
      });
  }

  async function updateUserPermission(user, permissions) {
    const changes = Object.keys(permissions).filter(function (key) {
      return !!user[key] !== permissions[key];
    });
    const results = await Promise.allSettled(changes.map(function (key) {
      return rest.post("/update_user_permissions", {
        userId: user.id,
        projectId: projectId,
        permissionAttr: key,
        value: permissions[key],
      });
    }));
    const savedKeys = changes.filter(function (key, index) {
      return results[index].status === "fulfilled";
    });
    setTeam(function (prev) {
      return prev.map(function (member) {
        if (member.id !== user.id) return member;
        const updated = { ...member };
        savedKeys.forEach(function (key) { updated[key] = permissions[key]; });
        return updated;
      });
    });
    if (results.some(function (result) { return result.status === "rejected"; })) {
      showSnackbar(t("project.settings.team.errors.permissionsError", "Some permissions could not be saved. Please try again."), "error");
      throw new Error("Some permissions could not be saved");
    }
    if (changes.length) showSnackbar(t("project.settings.team.teamMate.permissions.updateSuccess", "User permission updated"));
  }

  function toggleInvitePermission(key) {
    setInvitePermissions(function (prev) {
      return {
        ...prev,
        [key]: !prev[key],
      };
    });
  }

  function renderInvitePermissionCheckbox(key, labelKey, descriptionKey) {
    return (
      <Checkbox
        key={key}
        className="mb-2"
        checked={!!invitePermissions[key]}
        onChange={function () {
          toggleInvitePermission(key);
        }}
        label={t(labelKey, { defaultValue: PERMISSION_DEFAULTS[labelKey] || "Permission" })}
        description={descriptionKey ? t(descriptionKey, { defaultValue: PERMISSION_DEFAULTS[descriptionKey] || "Permission details" }) : null}
        inputClassName="mt-0.5 h-4 w-4"
        labelClassName="text-sm font-medium text-slate-800 dark:text-slate-300"
        descriptionClassName="text-xs text-slate-500 dark:text-slate-400"
      />
    );
  }

  return (
    <section className="flex-1 overflow-y-auto rounded-2xl border border-slate-200/80 bg-transparent p-4 shadow-sm transition-colors duration-200 dark:border-slate-700/60">
      {/* Заголовок и кнопка пригласить */}
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 transition-colors duration-200 dark:text-gray-300">
          {t("project.settings.team.title", "Project team")}
        </h1>
        <button
          className="cursor-pointer rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 shadow-sm transition-colors duration-200 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
          onClick={openInviteModal}
        >
          {t("project.settings.team.actions.invite", "Invite")}
        </button>
      </div>

      <ProjectTeams
        projectId={projectId}
        reloadKey={teamsReloadKey}
        showSnackbar={showSnackbar}
        onPermissionsChanged={loadProjectUsers}
      />

      {/* Список участников */}
      <h2 className="mb-3 text-base font-semibold text-gray-900 dark:text-gray-300">
        {t("project.settings.team.sections.users", "Users")}
      </h2>
      <div className=" transition-colors duration-200 ">
        {/* Поиск над пользователями */}
        <div className="mb-3 relative">
          <input
            type="text"
            placeholder={t("project.settings.team.search.placeholder", "Find user by email")}
            onChange={function (event) {
              setInputSearch(event.target.value);
            }}
            className="w-full rounded-xl border border-gray-300 bg-slate-50 px-3 py-2 pl-10 text-sm text-gray-900 shadow-sm transition-colors duration-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 dark:border-gray-600 dark:bg-gray-800 dark:text-slate-300 dark:placeholder-slate-500"
          />
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors duration-200 dark:text-gray-3000" />
        </div>

        {filteredTeam && filteredTeam.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filteredTeam.map(function (user) {
            return (
              <TeamMate
                key={user.id}
                user={user}
                removeUserEvent={removeUser}
                updateUserPermissionEvent={updateUserPermission}
              />
            );
          })}
          </div>
        ) : (
          <p className="text-sm text-slate-700 transition-colors duration-200 dark:text-slate-300">
            {t("project.settings.team.empty", "The user is not in this project...")}{" "}
            <a
              href="#"
              onClick={(event) => {
                event.preventDefault();
                openInviteModal();
              }}
              className="underline text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
            >
              {t("project.settings.team.invite", "Invite to project")}
            </a>
          </p>
        )}
      </div>

      {/* Модалка приглашения: шаг 1 — выбрать человека (UserPicker: мои
          контакты + поиск по имени/email, либо голый email незарегистрированного)
          или свои команды, шаг 2 — права доступа */}
      {showModal ? (
        <ModalView
          onClose={closeInviteModal}
          title={
            isPermissionsStep || inviteTab === "teams"
              ? t("project.settings.team.modal.title", "Invite a member")
              : t("project.settings.team.modal.pickTitle", "Find someone to invite")
          }
          closeLabel={t("project.settings.team.modal.actions.close", "Close")}
          smWidth="650px"
          footer={
            isPermissionsStep ? (
              <button
                type="button"
                className="inline-flex cursor-pointer items-center whitespace-nowrap rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 shadow-sm transition-colors duration-200 hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                onClick={sendInviteToProject}
                disabled={isInviteSending}
              >
                {isInviteSending ? (
                  <span className="mr-2 inline-flex h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-white" />
                ) : (
                  <MailOutlineIcon className="mr-2" />
                )}
                {inviteTab === "teams"
                  ? t("project.settings.team.modal.actions.addTeams", "Add to project")
                  : t("project.settings.team.modal.actions.sendInvite", "Send invitation")}
              </button>
            ) : (
              <Button
                rounded="xl"
                disabled={!hasSelection}
                onClick={function () {
                  setIsPermissionsStep(true);
                }}
              >
                {t("project.settings.team.modal.actions.next", "Next")}
              </Button>
            )
          }
        >
          {!isPermissionsStep ? (
            <div>
              <InviteTabs value={inviteTab} onChange={setInviteTab} />
              <div className="flex h-96 flex-col">
                {inviteTab === "users" ? (
                  <UserPicker
                    mode="multi"
                    companyOnly
                    keepSelectedVisible
                    selectionStyle="add"
                    actionLabel={t("project.task.subscribers.addButton", "Add")}
                    excludeIds={team.map(function (member) {
                      return member.id;
                    })}
                    selectedUsers={selectedUsers}
                    onToggle={toggleInviteUser}
                    selectedEmails={selectedEmails}
                    onToggleEmail={toggleInviteEmail}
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
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={function () {
                  setIsPermissionsStep(false);
                }}
                disabled={isInviteSending}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:text-indigo-300"
              >
                {"← " + t("project.settings.team.modal.changeTarget", "Change selection")}
              </button>

              {renderInviteSummary()}

              <fieldset className="mt-2">
                <span className="mb-2 block text-sm text-slate-500 transition-colors duration-200 dark:text-slate-400">
                  {t("project.settings.team.modal.permissionsLabel", "User permissions")}
                </span>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="space-y-2">
                      {renderInvitePermissionCheckbox(
                        "pCreateTask",
                        "project.settings.team.teamMate.permissions.createTask",
                        "project.settings.team.teamMate.permissions.createTaskDesc",
                      )}
                      {renderInvitePermissionCheckbox(
                        "pUpdateDates",
                        "project.settings.team.teamMate.permissions.updateDates",
                        "project.settings.team.teamMate.permissions.updateDatesDesc",
                      )}
                      {renderInvitePermissionCheckbox(
                        "pUpdateColumn",
                        "project.settings.team.teamMate.permissions.updateColumn",
                        "project.settings.team.teamMate.permissions.updateColumnDesc",
                      )}
                      {renderInvitePermissionCheckbox(
                        "pUpdatePriority",
                        "project.settings.team.teamMate.permissions.updatePriority",
                        "project.settings.team.teamMate.permissions.updatePriorityDesc",
                      )}
                      {renderInvitePermissionCheckbox(
                        "pUpdateLabel",
                        "project.settings.team.teamMate.permissions.updateLabel",
                        "project.settings.team.teamMate.permissions.updateLabelDesc",
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="space-y-2">
                      {renderInvitePermissionCheckbox(
                        "pCreateChannels",
                        "project.settings.team.teamMate.permissions.createChannels",
                        "project.settings.team.teamMate.permissions.createChannelsDesc",
                      )}
                      {renderInvitePermissionCheckbox(
                        "pProjectSettingsEntrance",
                        "project.settings.team.teamMate.permissions.projectSettingsEntrance",
                        "project.settings.team.teamMate.permissions.projectSettingsEntranceDesc",
                      )}
                    </div>
                  </div>
                </div>
              </fieldset>
            </div>
          )}
        </ModalView>
      ) : null}
    </section>
  );
}

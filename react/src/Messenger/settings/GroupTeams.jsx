import React, { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { EllipsisVerticalIcon, LinkSlashIcon } from "@heroicons/react/24/outline";
import rest from "../../http/axios";
import ContextMenu from "../../Components/ContextMenu";
import { getInitials } from "../../Components/Avatar";
import { TeamPageLink } from "../../People/TeamSelect.jsx";

/**
 * Команды, подключённые к группе. Отключение прекращает синхронизацию состава,
 * но людей из группы не убирает.
 */
export default function GroupTeams({ chatId, reloadKey, showSnackbar }) {
  const { t } = useTranslation();
  const [data, setData] = useState({ teams: [], canDisconnect: false });
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState({ team: null, anchor: null });

  const load = useCallback(
    function () {
      return rest
        .get("/chats/" + chatId + "/teams")
        .then(function (response) {
          setData(response.data);
        })
        .catch(function (error) {
          console.error("Error loading group teams:", error);
        });
    },
    [chatId],
  );

  useEffect(
    function () {
      setData({ teams: [], canDisconnect: false });
      load();
    },
    [load, reloadKey],
  );

  function disconnect(item) {
    if (busy) return;
    setBusy(true);
    rest
      .delete("/chats/" + chatId + "/teams/" + item.id)
      .then(function () {
        showSnackbar(
          t("project.settings.team.group.disconnected", "Team disconnected, its people stayed in the group"),
          "success",
        );
        return load();
      })
      .catch(function (error) {
        console.error(error);
        showSnackbar(t("project.settings.team.linked.error", "Could not update the team"), "error");
      })
      .finally(function () {
        setBusy(false);
      });
  }

  if (!data.teams.length) return null;

  return (
    <div>
      <h2 className="mb-2 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
        {t("project.settings.team.sections.teams", "Teams")}
      </h2>
      {data.teams.map(function (item) {
    const identity = (
      <>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
          {getInitials(item.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{item.name}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {t("people.teams.memberCount", "Members: {{count}}", { count: item.memberCount })}
          </span>
        </span>
      </>
    );
    return (
      <div key={item.id} className="flex items-center gap-3 px-2 py-2">
        <TeamPageLink
          teamId={item.id}
          className="-m-1 flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          fallback={<span className="flex min-w-0 flex-1 items-center gap-3">{identity}</span>}
        >
          {identity}
        </TeamPageLink>
        {data.canDisconnect ? (
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors duration-200 hover:bg-slate-200 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
            title={t("messages.chatSettings.memberMenu", { defaultValue: "Действия" })}
            onClick={function (event) {
              const rect = event.currentTarget.getBoundingClientRect();
              setMenu({ team: item, anchor: { x: rect.right, y: rect.bottom } });
            }}
          >
            <EllipsisVerticalIcon className="h-5 w-5" />
          </button>
        ) : null}
      </div>
    );
  })}
      <ContextMenu
        isOpen={menu.team !== null}
        anchorPoint={menu.anchor}
        items={[
          {
            id: "disconnect",
            label: t("project.settings.team.linked.disconnect", "Disconnect team"),
            icon: <LinkSlashIcon className="h-4 w-4" />,
            danger: true,
            disabled: busy,
            onClick: function () {
              if (menu.team) disconnect(menu.team);
            },
          },
        ]}
        onClose={function () {
          setMenu({ team: null, anchor: null });
        }}
        // Как у меню участника: поверх ModalView.
        style={{ zIndex: 10001 }}
      />
    </div>
  );
}

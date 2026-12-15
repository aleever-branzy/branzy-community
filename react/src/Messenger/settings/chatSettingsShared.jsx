import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { EllipsisVerticalIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { FiMessageSquare } from "react-icons/fi";
import { MdBlurOn } from "react-icons/md";
import LastSeen from "../../Components/LastSeen";
import { getInitials } from "../../Components/Avatar";
import ContextMenu from "../../Components/ContextMenu";

export function getDisplayName(user) {
  if (!user) return "";
  return String(
    user.userName || user.name || user.fullName || user.email || "",
  ).trim();
}

// Живёт рядом с Avatar — им пользуются и пикер участников, и встречи.
export { getInitials };

export function buildParticipantMap(participants) {
  const out = new Map();
  (Array.isArray(participants) ? participants : []).forEach(function (user) {
    if (!user || !user.userId) return;
    out.set(Number(user.userId), user);
  });
  return out;
}

export function isParticipantActive(user) {
  if (!user) return false;
  if (typeof user.active === "boolean") return user.active;
  if (typeof user.active === "string") {
    const normalized = user.active.trim().toLowerCase();
    if (!normalized || normalized === "false" || normalized === "0") {
      return false;
    }
    return true;
  }
  return true;
}

function isAdminRole(user) {
  return String((user && user.channelRole) || "").toLowerCase() === "admin";
}

/**
 * Общий список участников чата. Используется настройками приватных,
 * групповых и task-чатов.
 * onStartDirectChat(userId) — необязательный колбэк кнопки «написать».
 * getMenuItems(user) — необязательный колбэк: вернуть массив пунктов
 *   ContextMenu ({id,label,icon,onClick,danger,disabled}). Если пунктов нет —
 *   три точки у строки не показываются.
 */
export function ChatMembersList({
  participants,
  presenceMap,
  currentUser,
  onStartDirectChat,
  getMenuItems,
}) {
  const { t } = useTranslation();
  const list = Array.isArray(participants) ? participants : [];
  const [menu, setMenu] = useState({ open: false, anchor: null, items: [] });

  function openRowMenu(event, items) {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({
      open: true,
      anchor: { x: rect.right, y: rect.bottom },
      items,
    });
  }

  function closeRowMenu() {
    setMenu(function (prev) {
      return { ...prev, open: false };
    });
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3">
        {list.length > 0 ? (
          list.map(function (user) {
            const userId = user && user.userId ? Number(user.userId) : 0;
            const isActiveUser = isParticipantActive(user);
            const online = isActiveUser
              ? user && user.self
                ? true
                : Boolean(presenceMap[userId] && presenceMap[userId].online)
              : false;
            const displayName = getDisplayName(user) || "Без имени";
            const selfUser = Boolean(
              currentUser && Number(currentUser.id) === Number(userId),
            );
            const userIsAdmin = isAdminRole(user);
            const rowMenuItems =
              typeof getMenuItems === "function" ? getMenuItems(user) || [] : [];
            const hasRowMenu =
              Array.isArray(rowMenuItems) &&
              rowMenuItems.some(function (it) {
                return it && it.visible !== false;
              });
            return (
              <div
                key={userId || displayName}
                className="group flex items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <div className="relative shrink-0">
                  {user.userPic ? (
                    <div
                      className="h-8 w-8 rounded-full bg-slate-200 bg-cover bg-center ring-1 ring-black/10 dark:bg-gray-700 dark:ring-slate-800 transition-colors duration-200"
                      style={{ backgroundImage: "url(" + user.userPic + ")" }}
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600 ring-1 ring-black/10 dark:bg-gray-700 dark:text-slate-200 dark:ring-slate-800 transition-colors duration-200">
                      {getInitials(displayName, "?")}
                    </div>
                  )}
                  {online ? (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-gray-900"
                      title="online"
                    />
                  ) : null}
                  {!isActiveUser ? (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-[1px]">
                      <MdBlurOn className="h-3.5 w-3.5 text-white/90" />
                    </span>
                  ) : null}
                </div>

                <span className="min-w-0 flex-1 truncate text-sm text-gray-900 dark:text-slate-300 transition-colors duration-200">
                  {displayName}
                  {user.self ? (
                    <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      {t("messages.chatSettings.youBadge", {
                        defaultValue: "Вы",
                      })}
                    </span>
                  ) : null}
                  {userIsAdmin ? (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                      <ShieldCheckIcon className="h-3 w-3" />
                      {t("messages.chatSettings.adminBadge", {
                        defaultValue: "Админ",
                      })}
                    </span>
                  ) : null}
                </span>

                {!selfUser && typeof onStartDirectChat === "function" ? (
                  <button
                    type="button"
                    className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors duration-200 hover:bg-slate-200 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-indigo-400"
                    title={t(
                      "project.task.subscribers.messageTooltip",
                      "Send message",
                    )}
                    onClick={function (event) {
                      event.stopPropagation();
                      onStartDirectChat(userId);
                    }}
                  >
                    <FiMessageSquare className="h-4 w-4" />
                  </button>
                ) : null}

                {hasRowMenu ? (
                  <button
                    type="button"
                    className="shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors duration-200 hover:bg-slate-200 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                    title={t("messages.chatSettings.memberMenu", {
                      defaultValue: "Действия",
                    })}
                    onClick={function (event) {
                      event.stopPropagation();
                      openRowMenu(event, rowMenuItems);
                    }}
                  >
                    <EllipsisVerticalIcon className="h-5 w-5" />
                  </button>
                ) : null}

                <LastSeen
                  iso={user.lastVisit}
                  active={online}
                  self={selfUser}
                  variant="activity"
                />
              </div>
            );
          })
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400">
            {t("messages.chatSettings.membersEmpty", {
              defaultValue: "Список участников пока пуст",
            })}
          </div>
        )}
      </div>

      <ContextMenu
        isOpen={menu.open}
        anchorPoint={menu.anchor}
        items={menu.items}
        onClose={closeRowMenu}
        /* Меню настроек (ModalView) идёт с z-[10000] и портится в body, как и
           само меню. Инлайн-zIndex перебивает класс z-[120] у ContextMenu,
           иначе меню появляется ПОД модалкой. */
        style={{ zIndex: 10001 }}
      />
    </div>
  );
}

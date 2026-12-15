import React, { useContext, useMemo, useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FiMessageSquare } from "react-icons/fi";
import AppContext from "../../Context/AppContext";

export default function ActiveUsers({ activeSessions }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentUser } = useContext(AppContext);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);

  function startDirectChat(userId) {
    if (!userId) return;
    setIsOpen(false);
    navigate(
      "/web_app/messages?action=start_direct_chat&userId=" + String(userId),
    );
  }

  // Убираем дубликаты по userId
  const uniqueUsers = useMemo(
    function () {
      if (!activeSessions || activeSessions.length === 0) return [];

      const seen = new Set();
      const result = [];

      activeSessions.forEach(function (session) {
        if (!seen.has(session.userId)) {
          seen.add(session.userId);
          result.push(session);
        }
      });

      return result;
    },
    [activeSessions],
  );

  const MAX_VISIBLE = 4;
  const visibleUsers = uniqueUsers.slice(0, MAX_VISIBLE);
  const additionalNumberOfUsers = uniqueUsers.length - visibleUsers.length;

  // Закрытие по клику вне компонента
  useEffect(
    function () {
      function handleClickOutside(e) {
        if (!rootRef.current) return;
        if (!rootRef.current.contains(e.target)) {
          setIsOpen(false);
        }
      }

      if (isOpen) {
        document.addEventListener("mousedown", handleClickOutside);
      } else {
        document.removeEventListener("mousedown", handleClickOutside);
      }

      return function () {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    },
    [isOpen],
  );

  if (uniqueUsers.length === 0) {
    return null;
  }

  function toggleOpen() {
    setIsOpen(function (prev) {
      return !prev;
    });
  }

  return (
    <div ref={rootRef} className="relative">
      {/* Кнопка / аватарки */}
      <button
        type="button"
        onClick={toggleOpen}
        className="flex items-center gap-2 pr-2 cursor-pointer transition-colors duration-200"
        aria-label={t("project.shell.activeUsers.toggleLabel", "View the list of active users")}
      >
        <div className="flex -space-x-2">
          {visibleUsers.map(function (user) {
            return (
              <div
                key={user.userId}
                className="h-7 w-7 rounded-full bg-slate-200 bg-center bg-cover ring-2 ring-slate-50 shadow-sm shadow-slate-200 dark:bg-gray-700 dark:ring-gray-900 dark:shadow-gray-900/40 transition-colors duration-200"
                style={{ backgroundImage: "url(" + user.userPic + ")" }}
              />
            );
          })}
        </div>

        {additionalNumberOfUsers > 0 && (
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors duration-200">
            +{additionalNumberOfUsers}
          </span>
        )}
      </button>

      {/* Дропдаун со списком всех онлайн-пользователей */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-gray-200 bg-slate-50 z-30 dark:border-gray-700 dark:bg-gray-900 dark:shadow-slate-950/60 transition-colors duration-200">
          <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700 transition-colors duration-200">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-300 transition-colors duration-200">
              {t("project.shell.activeUsers.currentlyOnline", "Online now")}
            </div>
            <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-400 transition-colors duration-200">
              {t("project.shell.activeUsers.total", { defaultValue: "Total: {{count}}",
                count: uniqueUsers.length,
              })}
            </div>
          </div>

          <ul className="max-h-64 overflow-y-auto py-1">
            {uniqueUsers.map(function (user) {
              return (
                <li
                  key={user.userId + "_" + user.userSessionId}
                  className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors duration-200"
                >
                  <div
                    className="h-7 w-7 flex-shrink-0 rounded-full bg-slate-200 bg-center bg-cover ring-2 ring-slate-50 shadow-sm shadow-slate-200 dark:bg-gray-700 dark:ring-gray-900 dark:shadow-slate-950/60 transition-colors duration-200"
                    style={{ backgroundImage: "url(" + user.userPic + ")" }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-gray-900 dark:text-slate-300 transition-colors duration-200">
                      {user.userName}
                    </div>
                    {/* если нужно, можно вывести ещё что-то (роль, статус и т.п.) */}
                  </div>

                  {currentUser && user.userId !== currentUser.id ? (
                    <button
                      type="button"
                      className="shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-indigo-400 transition-colors duration-200"
                      title={t("project.task.subscribers.messageTooltip", "Send message")}
                      onClick={function (event) {
                        event.stopPropagation();
                        startDirectChat(user.userId);
                      }}
                    >
                      <FiMessageSquare className="h-4 w-4" />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

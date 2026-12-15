import React, { useContext } from "react";
import { useNavigate } from "react-router-dom";
import rest from "../http/axios";
import BasicContext from "../Context/BasicContext";
import { useOpenTask } from "../Project/Task/useOpenTask";
import { useGlobalSearch } from "./GlobalSearchContext";
import GlobalSearchModal from "./GlobalSearchModal";

/**
 * Живёт в корне приложения (AppRouter.jsx), рядом с GlobalRecordOverlay и
 * GlobalCallOverlay: поиск открывается с доски и из мессенджера, а открытие результата не должно зависеть от того, где он был
 * открыт. Задача открывается своим оверлеем поверх поиска и не уводит с
 * экрана — поиск остаётся открытым, чат уводит на другой экран и
 * закрывает поиск перед переходом.
 */
export default function GlobalSearchOverlay() {
  const { search, closeSearch } = useGlobalSearch();
  const openTask = useOpenTask();
  const navigate = useNavigate();
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar =
    typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};

  function openResult(item, tab) {
    if (tab === "tasks") {
      var taskId = item.taskId || item.id;
      openTask(taskId);
      return Promise.resolve();
    }

    if (tab === "contacts") {
      if (item.kind === "group") {
        closeSearch();
        navigate("/web_app/messages/chat/" + String(item.chatId));
        return Promise.resolve();
      }
      // Личного чата с этим человеком может ещё не быть — заводим его перед переходом.
      return rest
        .post("/open_or_create_direct_chat", { targetUserId: item.id })
        .then(function (response) {
          var chat = response && response.data ? response.data.chat : null;
          if (!chat || !chat.chatId) throw new Error("no_chat");
          closeSearch();
          navigate("/web_app/messages/chat/" + String(chat.chatId));
        })
        .catch(function () {
          showSnackbar("Не удалось открыть чат", "error");
        });
    }

    // messages: ведёт в чат, где было найдено сообщение. Прыжок к самому
    // сообщению внутри истории чата пока не поддержан ни на вебе, ни в
    // native — открывается последняя загруженная часть переписки.
    closeSearch();
    navigate("/web_app/messages/chat/" + String(item.chatId));
    return Promise.resolve();
  }

  if (!search) return null;

  return (
    <GlobalSearchModal
      initialTab={search.tab}
      projectId={search.projectId}
      tabs={search.tabs}
      onClose={closeSearch}
      onOpenResult={openResult}
    />
  );
}

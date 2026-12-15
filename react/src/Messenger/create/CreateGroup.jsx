import React, { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";
import Button from "../../Components/Button";
import BasicContext from "../../Context/BasicContext";
import AppContext from "../../Context/AppContext";
import ChatPicAvatar from "../settings/ChatPicAvatar.jsx";
import { getInitials } from "../settings/chatSettingsShared";
import { getDirectUserName } from "./directUserUtils.js";
import UserPicker from "../../Components/UserPicker.jsx";

/**
 * Создание группы — диалогового чата без привязки к проекту. Два шага:
 * сначала выбор участников (UserPicker: контакты при открытии, поиск по всем
 * пользователям при вводе), затем настройки — логотип и название.
 *
 * Картинку нельзя залить до создания: /update_chat_pic требует существующий
 * group-чат и права админа. Поэтому на втором шаге ChatPicAvatar работает в
 * deferred-режиме (только превью), а файл уходит на сервер сразу после
 * /create_group, уже с полученным chatId.
 *
 * Рендерится не модалкой, а панелью в том же слоте, где обычно живёт ChatView.
 */
export default function CreateGroup({ isMobile, onClose, onCreated, onSelectUser }) {
  const { t, i18n } = useTranslation();
  const basicContext = useContext(BasicContext) || {};
  const appContext = useContext(AppContext) || {};
  const currentUser = appContext.currentUser || null;
  const currentUserId = currentUser && currentUser.id ? Number(currentUser.id) : 0;
  const showSnackbar =
    typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};

  const [step, setStep] = useState("members");
  const [title, setTitle] = useState("");
  const [picFile, setPicFile] = useState(null);
  // Превью держим здесь, а не только внутри ChatPicAvatar: при возврате на шаг
  // участников он размонтируется, и выбранный логотип пропал бы с экрана,
  // хотя файл для загрузки остался бы выбран.
  const [picPreview, setPicPreview] = useState("");
  // Храним выбранных целиком, а не их id: человек, выбранный в поиске,
  // исчезает из выдачи при следующем запросе, и в оптимистичный список
  // участников его было бы не из чего собрать.
  const [selectedUsers, setSelectedUsers] = useState(new Map());
  const [creating, setCreating] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [suggesting, setSuggesting] = useState(false);

  function handleSuggest() {
    if (suggesting) return;
    setSuggesting(true);
    rest
      .post("/suggest_group_names", {
        participantIds: Array.from(selectedUsers.keys()),
        language: i18n.language,
        localDatetime: new Date().toString(),
      })
      .then(function (response) {
        const names = response && response.data && response.data.names;
        if (!Array.isArray(names) || names.length === 0) throw new Error("empty");
        setSuggestions(names);
      })
      .catch(function () {
        showSnackbar(
          t("messages.groupSuggestError", { defaultValue: "Не удалось придумать названия" }),
          "error",
        );
      })
      .finally(function () {
        setSuggesting(false);
      });
  }

  useEffect(
    function () {
      return function () {
        if (picPreview) URL.revokeObjectURL(picPreview);
      };
    },
    [picPreview],
  );

  function handlePicSelected(file) {
    setPicFile(file || null);
    setPicPreview(file ? URL.createObjectURL(file) : "");
  }

  function blurActiveElement() {
    // На мобильных поле может оставаться сфокусированным после прокрутки
    // списка. Перед сменой шага или перерисовкой панели закрываем клавиатуру,
    // чтобы visual viewport не оставался сжатым.
    if (
      typeof document !== "undefined" &&
      document.activeElement &&
      typeof document.activeElement.blur === "function"
    ) {
      document.activeElement.blur();
    }
  }

  function toggleUser(user) {
    const userId = Number((user && user.id) || 0);
    if (!userId) return;
    blurActiveElement();

    setSelectedUsers(function (prev) {
      const next = new Map(prev);
      if (next.has(userId)) next.delete(userId);
      else next.set(userId, user);
      return next;
    });
  }

  const isDirect = selectedUsers.size === 1;

  // Один выбранный — личный чат (его открывает родитель), иначе — настройки группы.
  function handleNext() {
    blurActiveElement();
    if (isDirect && typeof onSelectUser === "function") {
      onSelectUser(Array.from(selectedUsers.values())[0]);
      return;
    }
    setStep("settings");
  }

  function goToMembers() {
    blurActiveElement();
    setStep("members");
  }

  const canCreate = Boolean(String(title || "").trim()) && !creating;

  function uploadGroupPic(chatId) {
    if (!picFile) return Promise.resolve(null);

    const formData = new FormData();
    formData.append("chatId", String(chatId));
    formData.append("chatPic", picFile, picFile.name);
    return rest
      .post("/update_chat_pic", formData)
      .then(function (response) {
        return response && response.data ? response.data : null;
      })
      .catch(function () {
        // Группа уже создана — картинку можно поставить из её настроек.
        showSnackbar(
          t("messages.chatSettings.imageUpdateError", {
            defaultValue: "Не удалось обновить картинку чата",
          }),
          "error",
        );
        return null;
      });
  }

  function handleCreate() {
    const trimmedTitle = String(title || "").trim();
    if (!canCreate) return;

    const selectedList = Array.from(selectedUsers.values());
    setCreating(true);
    rest
      .post("/create_group", {
        title: trimmedTitle,
        participantIds: selectedList.map(function (user) {
          return Number(user.id);
        }),
      })
      .then(function (response) {
        const data = response && response.data ? response.data : {};
        const group = data && data.group ? data.group : null;
        if (!group || !group.chatId) {
          throw new Error("Group was not created");
        }

        return uploadGroupPic(group.chatId).then(function (picData) {
          const createdGroup = picData
            ? {
                ...group,
                chatPic: picData.chatPic || group.chatPic || "",
                chatPicOverride: picData.chatPicOverride || group.chatPicOverride || "",
              }
            : group;

          const selectedMembers = selectedList.map(function (user) {
            return {
              userId: Number(user.id),
              userName: getDirectUserName(user),
              userPic: user.userPic || "",
            };
          });
          const currentSubscriber = currentUserId
            ? {
                userId: currentUserId,
                userName: getDirectUserName(currentUser),
                userPic: currentUser.userPic || "",
              }
            : null;
          const subscribers = currentSubscriber
            ? [currentSubscriber].concat(
                selectedMembers.filter(function (member) {
                  return Number(member.userId) !== currentUserId;
                }),
              )
            : selectedMembers;

          if (typeof onCreated === "function") {
            onCreated(createdGroup, { subscribers: subscribers });
          }
          if (typeof onClose === "function") {
            onClose();
          }
        });
      })
      .catch(function (error) {
        const serverMessage =
          error && error.response && error.response.data && error.response.data.message
            ? String(error.response.data.message)
            : "";
        showSnackbar(
          serverMessage || t("messages.groupCreateError", { defaultValue: "Не удалось создать группу" }),
          "error",
        );
      })
      .finally(function () {
        setCreating(false);
      });
  }

  const isSettingsStep = step === "settings";
  const selectedCount = selectedUsers.size;

  return (
    <div className="relative flex h-full w-full min-h-0 min-w-0 flex-col overflow-hidden bg-white/40 dark:bg-gray-900/20">
      <div className="shrink-0 border-b border-gray-200 dark:border-gray-800 px-3">
        <div className="flex items-center gap-2 py-2">
          <Button
            variant="secondary"
            rounded="xl"
            onClick={isSettingsStep ? goToMembers : onClose}
            type="button"
          >
            {t("common.back", { defaultValue: "Назад" })}
          </Button>
          <h2 className="min-w-0 flex-1 truncate text-center text-lg font-semibold text-gray-900 dark:text-slate-200">
            {isSettingsStep
              ? t("messages.groupSettingsTitle", { defaultValue: "Настройки группы" })
              : t("messages.newChatTitle", { defaultValue: "Новый чат" })}
          </h2>
          {isSettingsStep ? (
            <Button
              variant="primary"
              rounded="xl"
              onClick={handleCreate}
              disabled={!canCreate}
              type="button"
            >
              {creating
                ? t("messages.creatingGroup", { defaultValue: "Создание..." })
                : t("messages.createGroupAction", { defaultValue: "Создать группу" })}
            </Button>
          ) : (
            <Button
              variant="primary"
              rounded="xl"
              onClick={handleNext}
              type="button"
            >
              {isDirect
                ? t("messages.openChatAction", { defaultValue: "Открыть" })
                : t("common.next", { defaultValue: "Далее" })}
            </Button>
          )}
        </div>
      </div>

      {isSettingsStep ? (
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-6 py-6 text-gray-900 dark:text-gray-100">
          <div className="flex flex-col items-center gap-2">
            <ChatPicAvatar
              image={picPreview}
              title={String(title || "").trim()}
              fallback={getInitials(String(title || "").trim(), "#")}
              canEdit
              deferred
              onFileSelected={handlePicSelected}
              showSnackbar={showSnackbar}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {t("messages.groupPicHint", { defaultValue: "Нажмите, чтобы выбрать логотип" })}
            </p>
          </div>

          <div className="mt-6">
            <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400">
              {t("messages.groupNameLabel", { defaultValue: "Название группы" })}
            </label>
            <input
              type="text"
              value={title}
              onChange={function (event) {
                setTitle(event.target.value);
              }}
              placeholder={t("messages.groupNamePlaceholder", {
                defaultValue: "Введите название группы",
              })}
              className="w-full rounded-2xl border border-gray-300 bg-gray-50 px-4 py-2 text-sm text-gray-800 placeholder-gray-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:placeholder-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-400 dark:focus:bg-slate-800 transition-colors duration-200"
              autoFocus
            />
            <Button
              variant="secondary"
              rounded="xl"
              type="button"
              onClick={handleSuggest}
              disabled={suggesting}
              className="mt-2"
            >
              {suggesting
                ? t("messages.groupSuggestLoading", { defaultValue: "Придумываем..." })
                : t("messages.groupSuggest", { defaultValue: "Придумать" })}
            </Button>
            {suggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions.map(function (name) {
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={function () {
                        setTitle(name);
                      }}
                      className="rounded-xl border border-gray-300 bg-gray-50 px-3 py-1.5 text-sm text-gray-800 transition-colors hover:border-indigo-500 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:hover:border-indigo-400"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
            {selectedCount > 0
              ? t("messages.groupMembersChosen", {
                  defaultValue: "Выбрано участников: {{count}}",
                  count: selectedCount,
                })
              : t("messages.groupMembersNoneChosen", {
                  defaultValue: "Участники не выбраны — их можно добавить позже.",
                })}
          </p>
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-6 py-4 text-gray-900 dark:text-gray-100">
          <UserPicker
            mode="multi"
            companyOnly
            keepSelectedVisible
            excludeIds={currentUserId ? [currentUserId] : []}
            selectedUsers={selectedUsers}
            onToggle={toggleUser}
          />
        </div>
      )}
    </div>
  );
}

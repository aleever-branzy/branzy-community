import React, { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageIcon } from "@heroicons/react/24/outline";
import rest from "../../http/axios";
import Button from "../../Components/Button";
import ModalView from "../../Components/ModalView";
import RadioItem from "../../Components/RadioItem";
import BasicContext from "../../Context/BasicContext";
import { setChatTaskMeta, useChatTaskMeta } from "../store/messagesStore";
import { appTranslationLanguage, TRANSLATION_LANGUAGES, translationLanguageName } from "../translation";

export const TRANSLATION_SAVED_EVENT = "branzy:chat-translation-saved";

function applyTranslationState(chatId, state) {
  setChatTaskMeta(chatId, function (prev) {
    return prev ? { ...prev, ...state } : prev;
  });
}

/**
 * Сохраняет настройки переводчика чата: patch = { language?, from?, write? }.
 * Оптимистично обновляет мету, при ошибке откатывает к previous. После успеха
 * сообщает ChatView событием — он переводит загруженные на экране сообщения
 * (на сервере язык к этому моменту уже записан).
 */
export function changeChatTranslation(chatId, patch, previous) {
  const optimistic = {};
  if ("language" in patch) {
    optimistic.translateTo = patch.language;
    if (!patch.language) {
      optimistic.translateFrom = null;
      optimistic.translateWrite = true;
    }
  }
  if ("from" in patch) optimistic.translateFrom = patch.from;
  if ("write" in patch) optimistic.translateWrite = patch.write;
  applyTranslationState(chatId, optimistic);
  return rest
    .post("/chat/translation", { chatId: Number(chatId), ...patch })
    .then(function (rsp) {
      const data = (rsp && rsp.data) || {};
      applyTranslationState(chatId, {
        translateTo: data.translateTo || null,
        translateFrom: data.translateFrom || null,
        translateWrite: data.translateWrite !== false,
      });
      if (data.translateTo && "language" in patch) {
        window.dispatchEvent(
          new CustomEvent(TRANSLATION_SAVED_EVENT, { detail: { chatId: Number(chatId) } }),
        );
      }
      return data.translateTo || null;
    })
    .catch(function (err) {
      applyTranslationState(chatId, previous);
      throw err;
    });
}

/**
 * Модалка выбора языка чтения чата. Открывается из строки настроек и из меню ⋮
 * в шапке чата; выбор личный и на сообщения других участников не влияет.
 */
export function ChatTranslationPicker({ chatId, onClose }) {
  const { t } = useTranslation();
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar =
    typeof basicContext.showSnackbar === "function"
      ? basicContext.showSnackbar
      : function () {};
  const taskMeta = useChatTaskMeta(chatId);
  const translateTo = taskMeta && taskMeta.translateTo ? taskMeta.translateTo : null;
  const [saving, setSaving] = useState(false);

  function choose(language) {
    if (saving) return;
    if (language === translateTo) {
      onClose();
      return;
    }
    const previous = {
      translateTo: translateTo,
      translateFrom: taskMeta && taskMeta.translateFrom ? taskMeta.translateFrom : null,
      translateWrite: !taskMeta || taskMeta.translateWrite !== false,
    };
    setSaving(true);
    onClose();
    changeChatTranslation(chatId, { language: language }, previous)
      .catch(function () {
        showSnackbar(
          t(
            "project.task.messages.translation.saveError",
            "Unable to change the translation language",
          ),
          "error",
        );
      })
      .finally(function () {
        setSaving(false);
      });
  }

  return (
    <ModalView
      onClose={onClose}
      title={t("project.task.messages.translation.pickerTitle", "Read this chat in…")}
      smWidth="28rem"
      maxWidthClass="sm:max-w-[min(28rem,calc(100vw-2rem))]"
      showFooterClose={false}
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        {t(
          "project.task.messages.translation.hint",
          "Other people's messages will be translated into this language. Your own messages stay as you write them.",
        )}
      </p>
      <div className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto pr-1">
        <RadioItem
          name={"chat-translation-" + chatId}
          value=""
          id={"chat-translation-" + chatId + "-off"}
          checked={!translateTo}
          onChange={function () {
            choose(null);
          }}
          title={t("project.task.messages.translation.off", "Off")}
        />
        {TRANSLATION_LANGUAGES.map(function (language) {
          return (
            <RadioItem
              key={language.code}
              name={"chat-translation-" + chatId}
              value={language.code}
              id={"chat-translation-" + chatId + "-" + language.code}
              checked={translateTo === language.code}
              onChange={function () {
                choose(language.code);
              }}
              title={language.name}
            />
          );
        })}
      </div>
    </ModalView>
  );
}

/** Строка настроек чата «Переводить сообщения» с текущим языком. */
export default function ChatTranslationRow({ chatId }) {
  const { t, i18n } = useTranslation();
  const basicContext = useContext(BasicContext) || {};
  const showSnackbar =
    typeof basicContext.showSnackbar === "function" ? basicContext.showSnackbar : function () {};
  const taskMeta = useChatTaskMeta(chatId);
  const translateTo = taskMeta && taskMeta.translateTo ? taskMeta.translateTo : null;

  // Тумблер: выключено — включаем одним нажатием на языке приложения (язык
  // собеседника определяет сервер), включено — выключаем. Язык меняется в виджете чата.
  function handleClick() {
    const previous = {
      translateTo: translateTo,
      translateFrom: taskMeta && taskMeta.translateFrom ? taskMeta.translateFrom : null,
      translateWrite: !taskMeta || taskMeta.translateWrite !== false,
    };
    changeChatTranslation(
      chatId,
      { language: translateTo ? null : appTranslationLanguage(i18n.language) },
      previous,
    ).catch(function () {
      showSnackbar(
        t("project.task.messages.translation.saveError", "Unable to change the translation language"),
        "error",
      );
    });
  }

  return (
    <>
      <div className="flex justify-center">
        <Button
          variant="secondary"
          rounded="xl"
          withBackground
          className="w-full max-w-md justify-between"
          onClick={handleClick}
        >
          <span className="flex items-center gap-2">
            <LanguageIcon className="h-5 w-5" aria-hidden="true" />
            <span>{t("project.task.messages.translation.title", "Translate messages")}</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {translateTo
                ? t("project.task.messages.translation.readingIn", {
                    defaultValue: "Reading in {{language}}",
                    language: translationLanguageName(translateTo),
                  })
                : t("project.task.messages.translation.off", "Off")}
            </span>
            <span
              role="switch"
              aria-checked={Boolean(translateTo)}
              className={[
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                translateTo ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600",
              ].join(" ")}
            >
              <span
                className={[
                  "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                  translateTo ? "translate-x-4" : "translate-x-0.5",
                ].join(" ")}
              />
            </span>
          </span>
        </Button>
      </div>

    </>
  );
}

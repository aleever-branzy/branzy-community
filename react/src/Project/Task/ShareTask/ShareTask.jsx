import React, { useState, useEffect, useCallback, useContext } from "react";
import { ShareIcon } from "@heroicons/react/24/outline";
import ModalView from "../../../Components/ModalView";
import { useTranslation } from "react-i18next";
import CopyTaskPath from "./CopyTaskPath";
import rest from "../../../http/axios";
import BasicContext from "../../../Context/BasicContext";

import {
  EmailShareButton,
  TelegramShareButton,
  WhatsappShareButton,
  EmailIcon,
  TelegramIcon as TgIcon,
  WhatsappIcon,
} from "react-share";

export default function ShareTask(props) {
  const {
    taskId,
    taskName,
    publicName,
    publicUrl,
    canShare = false,
    onPublicAccessChange,
  } = props;
  const { t } = useTranslation();
  const { showSnackbar } = useContext(BasicContext);

  // mounted: узлы в дереве? open: визуально открыто (для анимаций)
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);

  // Публичный доступ. Приходит из taskMeta, но переключается локально, чтобы
  // тумблер не ждал перезагрузки меты.
  const [publicEnabled, setPublicEnabled] = useState(Boolean(publicName));
  const [publicLink, setPublicLink] = useState(publicUrl || "");
  const [publicSaving, setPublicSaving] = useState(false);
  const [publicError, setPublicError] = useState("");

  useEffect(
    function () {
      setPublicEnabled(Boolean(publicName));
      setPublicLink(publicUrl || "");
    },
    [publicName, publicUrl],
  );

  function openModal() {
    setPublicError("");
    setMounted(true); // смонтировать
    // дать кадр, чтобы Tailwind применил начальное состояние translate-y-full
    requestAnimationFrame(function () {
      setOpen(true); // запустить анимацию открытия
    });
  }
  function closeModal() {
    setOpen(false); // анимация закрытия
  }

  // Esc для закрытия
  useEffect(
    function () {
      function onKey(e) {
        if (e.key === "Escape") {
          closeModal();
        }
      }
      if (mounted) {
        window.addEventListener("keydown", onKey);
      }
      return function () {
        window.removeEventListener("keydown", onKey);
      };
    },
    [mounted],
  );

  const handlePublicAccess = useCallback(
    async function (enabled) {
      if (!taskId || publicSaving) return;

      const previousEnabled = publicEnabled;
      const previousLink = publicLink;

      setPublicEnabled(enabled);
      setPublicSaving(true);
      setPublicError("");
      try {
        const rsp = await rest.post("/task/" + taskId + "/public_access", {
          enabled: enabled,
        });
        const data = rsp.data || {};
        setPublicEnabled(data.public === true);
        setPublicLink(data.publicUrl || "");
        if (onPublicAccessChange) {
          onPublicAccessChange(data.publicName || null, data.publicUrl || null);
        }
      } catch (error) {
        setPublicEnabled(previousEnabled);
        setPublicLink(previousLink);
        setPublicError(t("project.task.share.publicAccess.error", "Unable to change task access"));
      } finally {
        setPublicSaving(false);
      }
    },
    [taskId, publicSaving, publicEnabled, publicLink, onPublicAccessChange, t],
  );

  const copyPublicLink = useCallback(
    function () {
      if (!publicLink || !navigator.clipboard) return;
      navigator.clipboard.writeText(publicLink).then(function () {
        showSnackbar(t("project.task.share.publicAccess.copied", "Link copied"), "success");
      });
    },
    [publicLink, showSnackbar, t],
  );

  // Пока публичный доступ выключен, наружу уходит обычный внутренний адрес —
  // он откроется только у того, кто уже состоит в проекте.
  const shareUrl =
    publicEnabled && publicLink
      ? publicLink
      : typeof window !== "undefined"
        ? window.location.href
        : "";

  return (
    <React.Fragment>
      {/* Кнопка открытия */}
      <button
        type="button"
        className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors duration-200 dark:text-slate-300 dark:hover:bg-slate-800"
        onClick={openModal}
        title={t("project.task.share.openButton", "Send")}
        aria-label={t("project.task.share.openButton", "Send")}
      >
        <ShareIcon className="h-5 w-5" />
      </button>

      {/* Оверлей / модалка */}
      {open && (
        <ModalView
          open={open}
          onClose={closeModal}
          title={t("project.task.share.title", "Share task")}
        >
          {canShare ? (
            <div className="space-y-4 border-b border-gray-200 px-5 pb-5 dark:border-gray-800">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={publicEnabled}
                  disabled={publicSaving}
                  onChange={function (event) {
                    void handlePublicAccess(event.target.checked);
                  }}
                  className="mt-1 h-5 w-5 cursor-pointer rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  <span className="block text-base font-semibold text-gray-900 dark:text-slate-100">
                    {t("project.task.share.publicAccess.title", "Link access")}
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-gray-500 dark:text-slate-400">
                    {t("project.task.share.publicAccess.description", "Anyone with the link can open the task without signing up: title, status, due date, description and the files attached to it.")}
                  </span>
                </span>
              </label>

              {publicEnabled && publicLink ? (
                <div className="flex items-center gap-2">
                  <input
                    value={publicLink}
                    readOnly
                    aria-label={t("project.task.share.publicAccess.linkLabel", "Public link")}
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600 outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={copyPublicLink}
                    className="shrink-0 cursor-pointer rounded-xl bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-indigo-700"
                  >
                    {t("project.task.share.publicAccess.copy", "Copy")}
                  </button>
                </div>
              ) : (
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  {t("project.task.share.publicAccess.internalHint", "While the access is off, the regular link is shared — only project members can open it.")}
                </p>
              )}

              {publicError ? (
                <p className="text-sm text-red-600 dark:text-red-400">{publicError}</p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 px-5 py-3 sm:grid-cols-4">
            <div className="flex flex-col items-center">
              <EmailShareButton
                url={shareUrl}
                subject={t("project.task.share.emailSubject", "Link to a Branzy task")}
                body={taskName}
                className="mt-1"
              >
                <EmailIcon className="h-10 w-10 rounded-full" />
              </EmailShareButton>
              <span className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                {t("project.task.share.email", "Email")}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <TelegramShareButton url={shareUrl} title={taskName} className="mt-1">
                <TgIcon className="h-10 w-10 rounded-full" />
              </TelegramShareButton>
              <span className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                {t("project.task.share.telegram", "Telegram")}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <WhatsappShareButton url={shareUrl} title={taskName} className="mt-1">
                <WhatsappIcon className="h-10 w-10 rounded-full" />
              </WhatsappShareButton>
              <span className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                {t("project.task.share.whatsapp", "WhatsApp")}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <CopyTaskPath link={shareUrl} />
              <span className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                {t("project.task.links.copyButtonTitle", "Copy task link")}
              </span>
            </div>
          </div>
        </ModalView>
      )}
    </React.Fragment>
  );
}

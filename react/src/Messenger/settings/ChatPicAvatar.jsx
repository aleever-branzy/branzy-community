import React, { useEffect, useRef, useState } from "react";
import { ArrowPathIcon, PhotoIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import rest from "../../http/axios";

/**
 * Аватар чата с загрузкой картинки.
 *
 * deferred — режим для создания группы: чата ещё нет, значит и грузить некуда.
 * Валидация и превью те же, но вместо запроса файл отдаётся наверх через
 * onFileSelected, а превью держится до самого создания.
 */
export default function ChatPicAvatar({
  chatId,
  image,
  title,
  fallback,
  canEdit,
  onUpdated,
  showSnackbar,
  deferred = false,
  onFileSelected,
}) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [preview, setPreview] = useState("");
  const [isHovered, setIsHovered] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(
    function () {
      return function () {
        if (preview) URL.revokeObjectURL(preview);
      };
    },
    [preview],
  );

  function openPicker() {
    if (!canEdit || isUploading || !inputRef.current) return;
    inputRef.current.click();
  }

  function handleFileChange(event) {
    const nextFile = event && event.target && event.target.files
      ? event.target.files[0]
      : null;
    if (inputRef.current) inputRef.current.value = "";
    if (!nextFile || isUploading) return;

    if (!String(nextFile.type || "").toLowerCase().startsWith("image/")) {
      showSnackbar && showSnackbar(
        t("messages.chatSettings.imageFormatError", {
          defaultValue: "Выберите файл изображения",
        }),
        "error",
      );
      return;
    }

    const nextPreview = URL.createObjectURL(nextFile);
    setPreview(nextPreview);

    if (deferred) {
      if (typeof onFileSelected === "function") onFileSelected(nextFile);
      return;
    }

    setIsUploading(true);

    const formData = new FormData();
    formData.append("chatId", String(chatId));
    formData.append("chatPic", nextFile, nextFile.name);
    rest
      .post("/update_chat_pic", formData)
      .then(function (response) {
        const data = response && response.data ? response.data : {};
        if (typeof onUpdated === "function") onUpdated(data);
        showSnackbar && showSnackbar(
          t("messages.chatSettings.imageUpdateSuccess", {
            defaultValue: "Картинка чата обновлена",
          }),
          "success",
        );
      })
      .catch(function (error) {
        const message =
          error && error.response && error.response.data && error.response.data.message
            ? String(error.response.data.message)
            : t("messages.chatSettings.imageUpdateError", {
                defaultValue: "Не удалось обновить картинку чата",
              });
        showSnackbar && showSnackbar(message, "error");
      })
      .finally(function () {
        setPreview("");
        setIsUploading(false);
      });
  }

  const displayedImage = preview || image;
  const showOverlay = canEdit && (isHovered || isUploading);

  return (
    <div
      className={
        "relative flex h-[88px] w-[88px] items-center justify-center overflow-hidden rounded-full bg-gray-200 text-lg font-semibold text-gray-700 dark:bg-gray-700 dark:text-slate-300 " +
        (canEdit ? "cursor-pointer" : "")
      }
      title={canEdit ? t("messages.chatSettings.changeImage", { defaultValue: "Изменить картинку" }) : title}
      onClick={openPicker}
      onMouseEnter={function () { if (canEdit) setIsHovered(true); }}
      onMouseLeave={function () { setIsHovered(false); }}
    >
      {displayedImage ? (
        <img src={displayedImage} alt={title} className="h-full w-full object-cover" />
      ) : (
        <span>{fallback}</span>
      )}
      {showOverlay ? (
        <div className="absolute inset-0 flex items-center justify-center bg-white/60 text-slate-700 dark:bg-slate-900/55 dark:text-slate-100">
          {isUploading ? (
            <ArrowPathIcon className="h-7 w-7 animate-spin" aria-label={t("messages.loading", "Loading...")} />
          ) : (
            <PhotoIcon className="h-7 w-7" />
          )}
        </div>
      ) : null}
      {canEdit ? (
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
      ) : null}
    </div>
  );
}

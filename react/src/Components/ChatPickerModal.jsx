import React from "react";
import { useTranslation } from "react-i18next";
import ModalView from "./ModalView";
import ChatPicker from "./ChatPicker";

/**
 * ChatPicker в стандартной модалке. Высота задана явно по той же причине, что
 * и у UserPickerModal: ModalView тянется по содержимому, и список схлопнулся бы.
 * Состояние выбора живёт у вызывающего экрана; кнопка подтверждения — onDone.
 */
export default function ChatPickerModal({
  title,
  onClose,
  onDone,
  doneLabel,
  doneDisabled = false,
  error = "",
  closeOnBackdrop = true,
  ...pickerProps
}) {
  const { t } = useTranslation();

  return (
    <ModalView
      title={title || t("components.chatPickerModal.title", "Select chats")}
      smMinWidth="34rem"
      onClose={onClose}
      closeOnBackdrop={closeOnBackdrop}
      showFooterClose={false}
      footer={
        <button
          type="button"
          onClick={onDone || onClose}
          disabled={doneDisabled}
          className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
        >
          {doneLabel || t("components.chatPickerModal.done", "Done")}
        </button>
      }
    >
      <div className="flex h-[60vh] min-h-0 flex-col gap-2">
        <ChatPicker {...pickerProps} />
        {error ? <p className="shrink-0 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </div>
    </ModalView>
  );
}

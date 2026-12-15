import React from "react";
import { useTranslation } from "react-i18next";
import ModalView from "./ModalView";
import UserPicker from "./UserPicker";

/**
 * UserPicker в стандартной модалке.
 *
 * Обёртка нужна из-за высоты: внутри пикер живёт на `flex-1 overflow-y-auto`,
 * а ModalView тянется по содержимому — без явной высоты список схлопнулся бы
 * в ноль. Ровно та же причина у `pickerHost: { height: 420 }` в нативном
 * MeetingParticipantsPicker.
 *
 * Сам выбор состояния не держит: он живёт у вызывающего экрана, а модалка
 * только показывает пикер и закрывается по «Готово».
 */
export default function UserPickerModal({
  title,
  onClose,
  onDone,
  doneLabel,
  ...pickerProps
}) {
  const { t } = useTranslation();

  return (
    <ModalView
      title={
        title ||
        t("components.userPickerModal.header.title", "Add participant")
      }
      smMinWidth="34rem"
      onClose={onClose}
      showFooterClose={false}
      footer={
        <button
          type="button"
          onClick={onDone || onClose}
          className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.99] dark:bg-indigo-500 dark:hover:bg-indigo-600"
        >
          {doneLabel || t("components.userPickerModal.actions.done", "Done")}
        </button>
      }
    >
      <div className="flex h-[60vh] min-h-0 flex-col">
        <UserPicker {...pickerProps} />
      </div>
    </ModalView>
  );
}

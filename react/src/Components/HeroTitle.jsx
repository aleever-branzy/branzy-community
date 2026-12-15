import React, { useEffect, useRef } from "react";

import { CheckIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

import AutoResizeTextarea from "./AutoResizeTextarea";

const HERO_TITLE_STYLE = { fontSize: "2rem", lineHeight: 1.15, fontWeight: 800 };

/**
 * Крупный редактируемый заголовок экрана (запись, задача): кнопка с названием,
 * по клику превращается в поле ввода. Состояние редактирования держит родитель.
 */
export default function HeroTitle({ value, editing, editable = true, placeholder, onChange, onStartEdit, onCommit }) {
  const { t } = useTranslation();
  const saveLabel = t("records.unsaved.save", "Save");
  const inputRef = useRef(null);

  useEffect(
    function () {
      if (!editing) return undefined;
      const timeout = setTimeout(function () {
        const input = inputRef.current;
        if (!input) return;
        input.focus();
        const end = input.value.length;
        input.setSelectionRange(end, end);
      }, 50);
      return function () {
        clearTimeout(timeout);
      };
    },
    [editing],
  );

  if (editable && editing) {
    return (
      <div className="mt-2 flex items-start gap-3">
        <div className="min-w-0 flex-1" style={HERO_TITLE_STYLE}>
          <AutoResizeTextarea
            value={value}
            onBlur={onCommit}
            onChange={onChange}
            minRows={1}
            maxRows={3}
            ref={inputRef}
            className="w-full border-b border-gray-300 bg-transparent p-0 text-gray-900 outline-none placeholder:text-gray-500 dark:border-slate-600 dark:text-slate-100"
            placeholder={placeholder}
          />
        </div>
        <button
          type="button"
          // mousedown без потери фокуса: иначе onBlur размонтирует кнопку раньше клика
          onMouseDown={function (event) {
            event.preventDefault();
          }}
          onClick={onCommit}
          className="mt-1 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-indigo-100/70 text-indigo-600 transition-colors hover:bg-indigo-100 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          title={saveLabel}
          aria-label={saveLabel}
        >
          <CheckIcon className="h-5 w-5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={!editable}
      style={HERO_TITLE_STYLE}
      onClick={onStartEdit}
      className="mt-2 w-full cursor-pointer break-words text-left text-gray-900 transition-opacity duration-150 enabled:hover:opacity-60 enabled:active:opacity-50 disabled:cursor-default dark:text-slate-100"
    >
      {value}
    </button>
  );
}

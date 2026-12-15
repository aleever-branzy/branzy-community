import React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  MdFormatBold,
  MdFormatItalic,
  MdFormatUnderlined,
  MdStrikethroughS,
  MdFormatColorText,
} from "react-icons/md";

// Панель форматирования, всплывающая над выделением текста.
// Вызывает model-first операции в BlockEditor (без execCommand).

export const COLOR_OPTIONS = [
  { name: "default", value: null },
  { name: "red", value: "#ef4444" },
  { name: "blue", value: "#3b82f6" },
  { name: "green", value: "#10b981" },
  { name: "orange", value: "#f97316" },
  { name: "violet", value: "#8b5cf6" },
  { name: "grey", value: "#6b7280" },
];

export default function FloatingToolbar(props) {
  const { t } = useTranslation();
  const {
    position,
    activeMarks,
    onToggleMark,
    onApplyColor,
  } = props;
  const [showColors, setShowColors] = React.useState(false);
  const elRef = React.useRef(null);
  const [pos, setPos] = React.useState(null);

  // Позиционируем по реальному размеру панели: 8px над выделением,
  // по центру; если сверху нет места — уходим под выделение. Клампим к вьюпорту.
  React.useLayoutEffect(
    function () {
      const el = elRef.current;
      if (!position || !el) {
        setPos(null);
        return;
      }
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const gap = 8;
      let top = position.top - h - gap;
      if (top < 8) top = position.bottom + gap;
      let left = position.left + position.width / 2 - w / 2;
      const maxLeft = window.innerWidth - w - 8;
      if (left > maxLeft) left = maxLeft;
      if (left < 8) left = 8;
      setPos({ top: top, left: left });
    },
    [position],
  );

  React.useEffect(
    function () {
      if (!position) setShowColors(false);
    },
    [position],
  );

  if (!position) return null;

  const btn = function (active) {
    return [
      "inline-flex h-7 w-7 items-center justify-center rounded-md text-sm transition-colors",
      active
        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
        : "text-gray-700 hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-slate-700",
    ].join(" ");
  };

  const marks = activeMarks || {};

  const content = (
    <div
      ref={elRef}
      data-be-floating-toolbar="true"
      className="be-floating fixed z-[200] flex items-center gap-0.5 rounded-lg border border-black/10 bg-white/95 p-1 shadow-xl ring-1 ring-black/5 backdrop-blur dark:border-white/10 dark:bg-gray-900/95"
      style={{
        top: (pos ? pos.top : -9999) + "px",
        left: (pos ? pos.left : -9999) + "px",
        visibility: pos ? "visible" : "hidden",
      }}
      onMouseDown={function (e) {
        // не терять выделение при клике по панели
        e.preventDefault();
      }}
    >
      <button type="button" className={btn(marks.bold)} onClick={function () { onToggleMark("bold"); }} title={t("components.blockEditor.floatingToolbar.actions.bold", "Bold")}>
        <MdFormatBold />
      </button>
      <button type="button" className={btn(marks.italic)} onClick={function () { onToggleMark("italic"); }} title={t("components.blockEditor.floatingToolbar.actions.italic", "Italic")}>
        <MdFormatItalic />
      </button>
      <button type="button" className={btn(marks.underline)} onClick={function () { onToggleMark("underline"); }} title={t("components.blockEditor.floatingToolbar.actions.underline", "Underline")}>
        <MdFormatUnderlined />
      </button>
      <button type="button" className={btn(marks.strike)} onClick={function () { onToggleMark("strike"); }} title={t("components.blockEditor.floatingToolbar.actions.strike", "Strikethrough")}>
        <MdStrikethroughS />
      </button>

      <span className="mx-0.5 h-5 w-px bg-gray-200 dark:bg-gray-700" />

      <div className="relative">
        <button
          type="button"
          className={btn(showColors)}
          onClick={function () { setShowColors(function (p) { return !p; }); }}
          title={t("components.blockEditor.floatingToolbar.actions.textColor", "Text color")}
        >
          <MdFormatColorText />
        </button>
        {showColors ? (
          <div className="absolute left-0 top-full z-[210] mt-1 flex flex-wrap gap-1 rounded-lg border border-black/10 bg-white p-2 shadow-lg dark:border-white/10 dark:bg-gray-900" style={{ width: "10rem" }}>
            {COLOR_OPTIONS.map(function (opt) {
              return (
                <button
                  key={opt.name}
                  type="button"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600"
                  style={{ backgroundColor: opt.value || "transparent" }}
                  title={opt.name}
                  onClick={function () {
                    onApplyColor(opt.value);
                    setShowColors(false);
                  }}
                >
                  {opt.value === null ? <span className="text-[10px] font-semibold">A</span> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined" || !document.body) {
    return content;
  }

  return createPortal(content, document.body);
}

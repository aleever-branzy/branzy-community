import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 4;

// Всплывающее окно у кнопки: рисуется в body с fixed-позицией, чтобы не обрезаться прокруткой таблицы.
export function Popover({ anchorRef, onClose, children, width, maxHeight = "16rem", keepOnResize }) {
  const [position, setPosition] = useState(null);
  const boxRef = useRef(null);

  useLayoutEffect(function () {
    function updatePosition() {
      const anchor = anchorRef.current;
      if (!anchor?.getClientRects().length) {
        setPosition(null);
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - (width || 220) - VIEWPORT_MARGIN));
      const spaceBelow = viewportHeight - rect.bottom - ANCHOR_GAP - VIEWPORT_MARGIN;
      const spaceAbove = rect.top - ANCHOR_GAP - VIEWPORT_MARGIN;
      const placeBelow = spaceBelow >= 256 || spaceBelow >= spaceAbove;
      const availableHeight = Math.max(0, placeBelow ? spaceBelow : spaceAbove);
      const heightLimit = typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight;

      setPosition({
        left,
        ...(placeBelow ? { top: rect.bottom + ANCHOR_GAP } : { bottom: viewportHeight - rect.top + ANCHOR_GAP }),
        maxHeight: `min(${heightLimit}, ${availableHeight}px)`,
      });
    }

    updatePosition();
    if (keepOnResize) {
      window.addEventListener("resize", updatePosition);
      return () => window.removeEventListener("resize", updatePosition);
    }
  }, [anchorRef, width, maxHeight, keepOnResize]);

  useEffect(function () {
    function down(event) {
      if (boxRef.current && boxRef.current.contains(event.target)) return;
      if (anchorRef.current && anchorRef.current.contains(event.target)) return;
      onClose();
    }
    // Escape закрывает только всплывашку, а не окно под ней (те слушают window).
    function key(event) { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    // На телефоне клавиатура меняет размер окна: всплывашку с вводом это закрывать не должно.
    if (!keepOnResize) window.addEventListener("resize", onClose);
    return function () {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", onClose);
    };
  }, [anchorRef, onClose, keepOnResize]);

  if (!position) return null;
  // Синтетические события React всплывают и через портал: без stopPropagation клик в меню
  // открывал бы строку таблицы, внутри которой лежит ячейка.
  return createPortal(
    <div
      ref={boxRef}
      onClick={function (event) { event.stopPropagation(); }}
      className="fixed z-[10001] overflow-auto overscroll-contain rounded-lg border border-gray-200 bg-white p-1 text-sm text-gray-900 shadow-lg dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
      style={{ width: width || 220, ...position }}
    >
      {children}
    </div>,
    document.body,
  );
}

// Кнопка + меню: children — функция (close) => содержимое меню.
export function PickerCell({ button, children, width, className, onOpen, disabled, title }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(function () { setOpen(false); }, []);
  return (
    <>
      <button
        ref={ref}
        type="button"
        title={title}
        disabled={disabled}
        className={className || "flex min-h-[28px] w-full cursor-pointer items-center rounded px-1.5 py-1 text-left hover:bg-gray-100 dark:hover:bg-gray-800"}
        onClick={function (event) {
          event.stopPropagation();
          if (!open && onOpen) onOpen();
          setOpen(function (value) { return !value; });
        }}
      >
        {button}
      </button>
      {open ? <Popover anchorRef={ref} onClose={close} width={width}>{children(close)}</Popover> : null}
    </>
  );
}

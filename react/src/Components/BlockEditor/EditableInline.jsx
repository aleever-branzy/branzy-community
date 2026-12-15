import React, { useCallback, useLayoutEffect, useRef } from "react";
import { inlineToHtml, htmlToInline } from "./blockModel/inlineHtml";
import {
  isCaretAtStart,
  isCaretAtEnd,
  splitInlineAtCaret,
} from "./caret";

// Инлайн-поверхность блока: тонкая обёртка над contenteditable.
// Модель (спаны) — источник правды. DOM синхронизируем из модели ТОЛЬКО когда
// меняется `generation` (структурная правка/внешняя загрузка), а во время
// набора текста DOM не трогаем — так каретка не прыгает. Это ровно тот контракт,
// который на native закроет нативный TextInput.

export default function EditableInline(props) {
  const {
    blockId,
    content,
    generation,
    editable,
    placeholder,
    className,
    registerRef,
    onInput,
    onPaste,
    onEnter,
    onBackspaceAtStart,
    onDeleteAtEnd,
    onArrowUp,
    onArrowDown,
    onTab,
    onFocus,
    onBlur,
  } = props;

  const elRef = useRef(null);
  const contentRef = useRef(content);
  contentRef.current = content;

  // Callback-ref: регистрируем DOM-узел у родителя в фазе коммита (ДО
  // useLayoutEffect родителя, который ставит каретку в свежесозданный блок).
  const attachRef = useCallback(
    function (node) {
      elRef.current = node;
      if (typeof registerRef === "function") registerRef(blockId, node);
    },
    [blockId, registerRef],
  );

  // Синхронизация DOM из модели: на маунте и при смене generation.
  useLayoutEffect(
    function () {
      const el = elRef.current;
      if (!el) return;
      const nextHtml = inlineToHtml(contentRef.current);
      if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
    },
    [generation],
  );

  function emitInput() {
    const el = elRef.current;
    if (!el) return;
    if (typeof onInput === "function") onInput(blockId, htmlToInline(el));
  }

  function handlePaste(event) {
    if (!editable || typeof onPaste !== "function") return;

    const clipboard = event.clipboardData;
    if (!clipboard) return;

    const html = clipboard.getData("text/html");
    const text = clipboard.getData("text/plain");
    if (!html && !text) return;

    // Не даём браузеру самостоятельно вставить DOM внутрь contenteditable:
    // модель блоков должна получить весь фрагмент и создать новые Block[] сама.
    event.preventDefault();
    const parts = splitInlineAtCaret(elRef.current);
    onPaste(blockId, parts.before, parts.after, html, text);
  }

  function handleClick(event) {
    if (!editable || event.button !== 0) return;
    const link = event.target.closest("a[href]");
    if (!link || !elRef.current.contains(link)) return;
    event.preventDefault();
    window.open(link.href, "_blank", "noopener,noreferrer");
  }

  function handleKeyDown(event) {
    const el = elRef.current;
    if (!el) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const parts = splitInlineAtCaret(el);
      if (typeof onEnter === "function") onEnter(blockId, parts.before, parts.after);
      return;
    }

    if (event.key === "Backspace") {
      if (isCaretAtStart(el) && typeof onBackspaceAtStart === "function") {
        const handled = onBackspaceAtStart(blockId, htmlToInline(el));
        if (handled) event.preventDefault();
      }
      return;
    }

    if (event.key === "Delete") {
      if (isCaretAtEnd(el) && typeof onDeleteAtEnd === "function") {
        const handled = onDeleteAtEnd(blockId);
        if (handled) event.preventDefault();
      }
      return;
    }

    if (event.key === "Tab") {
      if (typeof onTab === "function") {
        event.preventDefault();
        onTab(blockId, event.shiftKey);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      if (isCaretAtStart(el) && typeof onArrowUp === "function") {
        if (onArrowUp(blockId)) event.preventDefault();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      if (isCaretAtEnd(el) && typeof onArrowDown === "function") {
        if (onArrowDown(blockId)) event.preventDefault();
      }
      return;
    }
  }

  const isEmpty = !Array.isArray(content) || content.length === 0;

  return (
    <div
      ref={attachRef}
      className={className}
      contentEditable={editable ? "true" : "false"}
      suppressContentEditableWarning
      spellCheck={true}
      data-placeholder={placeholder || ""}
      data-empty={isEmpty ? "true" : "false"}
      onInput={emitInput}
      onPaste={handlePaste}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onFocus={function () {
        if (typeof onFocus === "function") onFocus(blockId);
      }}
      onBlur={function () {
        emitInput();
        // При наборе DOM не обновляется, чтобы не сдвигать каретку. После
        // потери фокуса преобразуем набранные URL в ссылки и в самом DOM.
        const el = elRef.current;
        if (el) el.innerHTML = inlineToHtml(htmlToInline(el));
        if (typeof onBlur === "function") onBlur(blockId);
      }}
    />
  );
}

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

export default function ModalView({
  title, // string | number | ReactNode
  titleActions, // ReactNode (кнопки/ссылки/переключатели справа)
  footer,
  showFooterClose = true,
  children,
  closeLabel,
  closeOnBackdrop = true,
  stickyFooter = true,
  variant = "auto",
  smWidth,
  smMinWidth,
  maxWidthClass,
  onClose, // вызывается ПОСЛЕ завершения анимации (родитель размонтирует модалку)
}) {
  const panelRef = useRef(null);
  const backdropRef = useRef(null);
  const titleId = "modal-title";
  const { t } = useTranslation();

  const [visible, setVisible] = useState(false); // управляет классами анимации
  const closingRef = useRef(false); // флаг, чтобы не дублировать закрытие

  // Монтируем модалку в невидимом состоянии, чтобы сработала анимация
  useEffect(() => {
    const raf1 = requestAnimationFrame(function () {
      const raf2 = requestAnimationFrame(function () {
        setVisible(true);
      });
      return function () {
        cancelAnimationFrame(raf2);
      };
    });
    return function () {
      cancelAnimationFrame(raf1);
    };
  }, []);

  // Блокируем скролл body на время жизни модалки
  useEffect(() => {
    if (typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return function () {
      document.body.style.overflow = prev;
    };
  }, []);

  // Унифицированный запуск закрытия
  function initClose() {
    if (closingRef.current) return; // защита от повторных вызовов
    closingRef.current = true; // <-- ВАЖНО: выставляем флаг, иначе onClose не вызовется
    setVisible(false); // запускаем анимацию закрытия
  }

  // Когда анимация завершилась — сообщаем родителю
  function handleTransitionEnd(e) {
    // интересуют ключевые свойства
    var isKeyProp =
      e.propertyName === "opacity" || e.propertyName === "transform";
    if (!isKeyProp) return;

    if (!visible && closingRef.current) {
      closingRef.current = false;
      if (typeof onClose === "function") {
        try {
          onClose();
        } catch (err) {}
      }
    }
  }

  // Закрытие по ESC
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") initClose();
    }
    window.addEventListener("keydown", onKey);
    return function () {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Выравнивание: на мобилке — sheet, на десктопе — центр
  var alignClasses = "items-end sm:items-center";
  if (variant === "sheet") alignClasses = "items-end";
  if (variant === "dialog") alignClasses = "items-center";
  var resolvedMaxWidthClass =
    typeof maxWidthClass === "string" && maxWidthClass.trim()
      ? maxWidthClass.trim()
      : "sm:max-w-[min(42rem,calc(100vw-2rem))]";

  const modal = (
    <div
      ref={backdropRef}
      className={
        "fixed inset-0 z-[10000]" +
        " flex justify-center " +
        alignClasses +
        " bg-slate-900/15 backdrop-blur-[8px] dark:bg-black/28 transition-opacity duration-300 " +
        (visible
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none")
      }
      onClick={function () {
        if (closeOnBackdrop) initClose();
      }}
      onTransitionEnd={handleTransitionEnd}
      aria-hidden={!visible}
    >
      {/* Панель */}
      <div
        ref={panelRef}
        onClick={function (e) {
          e.stopPropagation();
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={t(
          "components.modalView.accessibility.dialog",
          "Modal window",
        )}
        style={
          smWidth || smMinWidth
            ? {
                ...(smWidth ? { "--modal-sm-width": String(smWidth) } : null),
                ...(smMinWidth
                  ? { "--modal-sm-min-width": String(smMinWidth) }
                  : null),
              }
            : undefined
        }
        className={
          "w-full min-w-0 max-w-[calc(100vw-1rem)] " +
          (smWidth ? "sm:w-[var(--modal-sm-width)] " : "sm:w-auto ") +
          (smMinWidth ? "sm:min-w-[var(--modal-sm-min-width)] " : "") +
          resolvedMaxWidthClass +
          " " +
          " max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] overflow-hidden flex flex-col min-h-0" +
          " rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl transition-transform duration-300 ease-out transform " +
          " p-5 sm:p-8 " +
          " dark:bg-gray-900 dark:text-gray-300 dark:shadow-2xl transition-colors duration-300 " +
          (visible ? "translate-y-0" : "translate-y-full")
        }
        onTransitionEnd={handleTransitionEnd}
      >
        <div className="flex justify-center py-2 sm:hidden">
          <span className="h-1.5 w-12 rounded-full bg-gray-300 dark:bg-gray-600 transition-colors duration-300" />
        </div>

        {/* Заголовок с правым слотом */}
        {title || title === 0 || titleActions ? (
          <div className="pb-6">
            <div className="flex items-center justify-between gap-3">
              <div id={titleId} className="min-w-0">
                {typeof title === "string" || typeof title === "number" ? (
                  <h1 className="truncate text-xl font-semibold text-gray-900 dark:text-gray-300 transition-colors duration-300">
                    {title}
                  </h1>
                ) : (
                  title /* можно передать свой узел */
                )}
              </div>
              <div className="shrink-0 flex items-center gap-2">
                {/* Правый слот в заголовке */}
                {titleActions ? <>{titleActions}</> : null}

                <button
                  type="button"
                  className="cursor-pointer hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 active:scale-[0.97] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-300"
                  onClick={initClose}
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Контент + футер: без sticky (iOS прыгает на sticky bottom) */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className=" sm:p-4 ">
            {children}
          </div>

          {!stickyFooter ? (
            <div className="mt-4">
              <div
                className={
                  "shrink-0 flex items-center justify-end gap-3 bg-white px-5 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] " +
                  "border-t border-gray-100 dark:border-gray-800 dark:bg-gray-900 transition-colors duration-300"
                }
              >
                {showFooterClose ? (
                  <button
                    type="button"
                    className="cursor-pointer rounded-2xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 active:scale-[0.99] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-300"
                    onClick={initClose}
                  >
                    {closeLabel || t("components.modalView.actions.close", "Close")}
                  </button>
                ) : null}
                {footer && <>{footer}</>}
              </div>
            </div>
          ) : null}
        </div>

        {stickyFooter ? (
          <div
            className={
              "shrink-0 flex items-center justify-end gap-3 bg-white px-5 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] " +
              "border-t border-gray-100 dark:border-gray-800 dark:bg-gray-900 transition-colors duration-300"
            }
          >
            {showFooterClose ? (
              <button
                type="button"
                className="cursor-pointer rounded-2xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 active:scale-[0.99] dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-300"
                onClick={initClose}
              >
                {closeLabel || t("components.modalView.actions.close", "Close")}
              </button>
            ) : null}
            {footer && <>{footer}</>}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modal, document.body);
}

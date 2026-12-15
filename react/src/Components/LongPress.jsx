import React, { useEffect, useRef } from "react";

/**
 * LongPress (mobile-first)
 * Логика как у dnd-kit: delay + tolerance, и при этом почти не трогаем скролл.
 *
 * Что делаем:
 *  - НЕ вызываем preventDefault на touchstart/touchmove (скролл остаётся нативным)
 *  - Временно (пока палец нажат) блокируем contextmenu в capture на document
 *  - Если палец уехал дальше threshold — считаем что это скролл/свайп и снимаем блокировку
 *  - CSS: отключаем selection/callout (и для детей тоже), чтобы iOS меньше пытался показывать системные штуки
 */
export default function LongPress(props) {
  const {
    children,
    onLongPress,
    delayMs = 350,
    moveThreshold = 10,
    disabled = false,
    className,
    style,
    disableSelection = true,
  } = props;

  const timerRef = useRef(null);
  const startRef = useRef({ x: 0, y: 0 });
  const pointRef = useRef({ x: 0, y: 0 });

  // Состояния "идёт ли сейчас потенциальный long-press"
  const pressingRef = useRef(false);
  const movedTooFarRef = useRef(false);
  const contextMenuBlockedRef = useRef(false);

  function clearTimer() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function setContextMenuBlocked(next) {
    if (!disableSelection) return;

    // Не делаем лишних add/remove
    if (next === contextMenuBlockedRef.current) return;

    contextMenuBlockedRef.current = next;

    if (next) {
      // capture=true: гасим как можно раньше
      document.addEventListener("contextmenu", onDocContextMenu, true);
    } else {
      document.removeEventListener("contextmenu", onDocContextMenu, true);
    }
  }

  function onDocContextMenu(e) {
    if (!contextMenuBlockedRef.current) return;
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }
  }

  useEffect(function () {
    return function () {
      clearTimer();
      // на всякий случай снимаем блокировку
      setContextMenuBlocked(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onTouchStart(e) {
    if (disabled) return;
    if (!e || !e.touches || !e.touches[0]) return;

    pressingRef.current = true;
    movedTooFarRef.current = false;

    // Пока палец нажат — гасим contextmenu (минимально влияет на скролл)
    setContextMenuBlocked(true);

    const pt = e.touches[0];
    const x = pt.clientX || 0;
    const y = pt.clientY || 0;

    startRef.current = { x, y };
    pointRef.current = { x, y };

    clearTimer();

    timerRef.current = setTimeout(function () {
      timerRef.current = null;

      // Если уже ушли в скролл/свайп — не активируем
      if (!pressingRef.current) return;
      if (movedTooFarRef.current) return;

      if (typeof onLongPress !== "function") return;

      const p = pointRef.current || { x: 0, y: 0 };

      // В момент срабатывания long-press держим блокировку contextmenu включённой
      // (она снимется на touchend/touchcancel)
      onLongPress({
        clientX: p.x,
        clientY: p.y,
        preventDefault: function () {},
      });
    }, delayMs);
  }

  function onTouchMove(e) {
    if (!e || !e.touches || !e.touches[0]) return;

    const pt = e.touches[0];
    const x = pt.clientX || 0;
    const y = pt.clientY || 0;
    pointRef.current = { x, y };

    const sx = startRef.current.x || 0;
    const sy = startRef.current.y || 0;

    const dx = x - sx;
    const dy = y - sy;

    // Как у dnd-kit: пока не активировались — следим за tolerance
    if (Math.sqrt(dx * dx + dy * dy) > moveThreshold) {
      movedTooFarRef.current = true;
      clearTimer();

      // Если это похоже на скролл/свайп — отпускаем блокировку меню
      // чтобы не мешать браузеру/странице
      setContextMenuBlocked(false);
    }
  }

  function endPress() {
    pressingRef.current = false;
    movedTooFarRef.current = false;
    clearTimer();
    setContextMenuBlocked(false);
  }

  function onTouchEnd() {
    endPress();
  }

  function onTouchCancel() {
    endPress();
  }

  function onContextMenu(e) {
    // На Android/desktop иногда прилетает на самом элементе — тоже гасим
    if (!disableSelection) return;
    if (e && typeof e.preventDefault === "function") e.preventDefault();
  }

  var combinedStyle = style;
  if (disableSelection) {
    combinedStyle = Object.assign(
      {
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",

        // Важно для "не мешать скроллу":
        // pan-y = вертикальный скролл ок, манипуляции (tap) ок
        touchAction: "pan-y manipulation",
      },
      style || {},
    );
  }

  var wrapperClassName = className;
  if (disableSelection) {
    wrapperClassName =
      (wrapperClassName ? wrapperClassName + " " : "") + "long-press-no-select";
  }

  return (
    <div
      className={wrapperClassName}
      style={combinedStyle}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
      onContextMenu={onContextMenu}
    >
      {children}
    </div>
  );
}

/**
 * Рекомендованный CSS (особенно важно для iOS и вложенных a/img):
 *
 * .long-press-no-select,
 * .long-press-no-select * {
 *   -webkit-touch-callout: none;
 *   -webkit-user-select: none;
 *   user-select: none;
 * }
 *
 * .long-press-no-select img,
 * .long-press-no-select a {
 *   -webkit-user-drag: none;
 *   user-drag: none;
 * }
 */

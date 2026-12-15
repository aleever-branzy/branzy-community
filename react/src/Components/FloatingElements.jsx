import React from "react";
import { createPortal } from "react-dom";

/**
 * FloatingMenu
 * - renders in portal to body
 * - positions itself absolutely to document, anchored to anchorRef
 */
export function FloatingMenu(props) {
  const {
    isOpen,
    onClose,
    children,
    anchorRef,
    align,
    focusTargetRef,
    placement,
    anchorOnMobile,
  } = props;
  var menuContentRef = React.useRef(null);
  var [menuStyle, setMenuStyle] = React.useState(null);

  React.useEffect(
    function () {
      if (!isOpen) return;

      function handlePointerDown(event) {
        var menuEl = menuContentRef.current;
        if (!menuEl) return;

        var target = event && event.target ? event.target : null;
        if (target && menuEl.contains(target)) {
          return;
        }
        if (anchorRef && anchorRef.current && target && anchorRef.current.contains(target)) {
          return;
        }

        if (typeof onClose === "function") {
          onClose();
        }
      }

      document.addEventListener("pointerdown", handlePointerDown, true);
      return function () {
        document.removeEventListener("pointerdown", handlePointerDown, true);
      };
    },
    [isOpen, onClose, anchorRef],
  );

  function handleMenuClickCapture(event) {
    if (!focusTargetRef || !focusTargetRef.current) {
      return;
    }

    var target = event && event.target ? event.target : null;
    if (!target || typeof target.closest !== "function") {
      return;
    }

    var actionable = target.closest("button, [role='button'], a");
    if (!actionable) {
      return;
    }

    if (actionable.getAttribute("data-return-focus") !== "true") {
      return;
    }

    requestAnimationFrame(function () {
      var focusEl = focusTargetRef.current;
      if (focusEl && typeof focusEl.focus === "function") {
        focusEl.focus();
      }
    });
  }

  React.useEffect(
    function () {
      function updateMenuPosition() {
        if (!isOpen || !anchorRef || !anchorRef.current) {
          setMenuStyle(null);
          return;
        }

        var rect = anchorRef.current.getBoundingClientRect();
        var viewportW = typeof window !== "undefined" ? window.innerWidth : 0;
        var scrollX = typeof window !== "undefined" ? window.scrollX : 0;
        var scrollY = typeof window !== "undefined" ? window.scrollY : 0;
        var isMobileViewport = viewportW > 0 && viewportW < 640;
        var margin = 8;
        var menuAlign = align || "center";
        var menuPlacement = placement || "top";

        var left = scrollX + rect.left + rect.width / 2;
        var top = scrollY + rect.top - 8;
        var transform = "translate(-50%, -100%)";

        if (menuPlacement === "left") {
          left = scrollX + rect.left - 8;
          top = scrollY + rect.top + rect.height / 2;
          transform = "translate(-100%, -50%)";
        } else if (menuPlacement === "right") {
          left = scrollX + rect.right + 8;
          top = scrollY + rect.top + rect.height / 2;
          transform = "translate(0, -50%)";
        } else if (menuPlacement === "bottom") {
          top = scrollY + rect.bottom + 8;
          transform = "translate(-50%, 0)";
        } else if (menuAlign === "start") {
          left = scrollX + rect.left;
          transform = "translate(0, -100%)";
        } else if (menuAlign === "end") {
          left = scrollX + rect.right;
          transform = "translate(-100%, -100%)";
        }

        if (isMobileViewport && !anchorOnMobile) {
          left = scrollX + viewportW / 2;
          top =
            menuPlacement === "bottom"
              ? scrollY + rect.bottom + 8
              : scrollY + rect.top - 8;
          transform =
            menuPlacement === "bottom"
              ? "translate(-50%, 0)"
              : "translate(-50%, -100%)";
        } else if (viewportW && anchorOnMobile) {
          var halfWidth = Math.min(144, (viewportW - margin * 2) / 2);
          left = Math.max(scrollX + margin + halfWidth, Math.min(left, scrollX + viewportW - margin - halfWidth));
        } else if (viewportW) {
          var minLeft = scrollX + margin;
          var maxLeft = scrollX + viewportW - margin;
          if (left < minLeft) left = minLeft;
          if (left > maxLeft) left = maxLeft;
        }

        setMenuStyle({
          position: "absolute",
          left: left,
          top: top,
          transform: transform,
          zIndex: 70,
          width: anchorOnMobile ? "min(288px, calc(100vw - 16px))" : isMobileViewport ? "calc(100vw - 16px)" : undefined,
          maxWidth: "calc(100vw - 16px)",
        });
      }

      if (!isOpen) {
        setMenuStyle(null);
        return;
      }

      updateMenuPosition();
      window.addEventListener("resize", updateMenuPosition);
      window.addEventListener("scroll", updateMenuPosition, true);
      return function () {
        window.removeEventListener("resize", updateMenuPosition);
        window.removeEventListener("scroll", updateMenuPosition, true);
      };
    },
    [isOpen, anchorRef, align, placement, anchorOnMobile],
  );

  if (!isOpen || !anchorRef || !anchorRef.current || !menuStyle) {
    return null;
  }

  return createPortal(
    <div style={menuStyle}>
      <div
        ref={menuContentRef}
        data-floating-menu-layer="true"
        className={
          "relative z-[40] mx-auto w-full max-w-lg " +
          "rounded-3xl border backdrop-blur " +
          "px-3 py-2 " +
          "shadow-lg ring-1 ring-black/5 dark:ring-white/10 " +
          "border-black/10 bg-white/90 supports-[backdrop-filter]:bg-white/90 " +
          "dark:border-white/10 dark:bg-gray-900/90 dark:supports-[backdrop-filter]:bg-gray-900/90"
        }
        onClick={function (e) {
          e.stopPropagation();
        }}
        onClickCapture={handleMenuClickCapture}
      >
        <div className="flex max-h-[40vh] min-h-0 flex-col gap-2 overflow-hidden sm:max-h-[50vh]">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * FloatingButton
 * - small rounded button with consistent styling
 * - variant: "default" | "danger" | "gradient"
 */
export function FloatingButton(props) {
  const {
    onClick,
    disabled,
    children,
    title,
    ariaLabel,
    className,
    type,
    buttonRef,
    isPressed,
    returnFocus,
    variant,
    style,
  } = props;

  var isGradient = variant === "gradient";

  var base = isGradient
    ? "cursor-pointer inline-flex items-center justify-center " +
      "rounded-full border-0 " +
      "text-white " +
      "hover:scale-110 active:scale-95 disabled:opacity-40 disabled:pointer-events-none " +
      "transition-all duration-200"
    : "cursor-pointer inline-flex items-center justify-center gap-1.5 " +
      "rounded-2xl px-3 py-2 text-xs font-medium " +
      "border border-black/10 dark:border-white/10 " +
      "bg-white/40 dark:bg-white/5 " +
      "text-slate-700 dark:text-gray-200 " +
      "hover:bg-white/60 dark:hover:bg-white/10 " +
      "active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none " +
      "transition-colors duration-200";

  var dangerClass =
    variant === "danger"
      ? " border-rose-400/80 text-rose-600 hover:bg-rose-50/60 dark:border-rose-500/60 dark:text-rose-300 dark:hover:bg-rose-950/30 "
      : "";

  var pressedClass = isPressed
    ? " bg-amber-300 border-amber-500 text-amber-950 ring-2 ring-amber-300 shadow-inner dark:bg-amber-400 dark:border-amber-300 dark:text-amber-950 dark:ring-amber-500/50 "
    : "";

  var finalClass =
    base + dangerClass + pressedClass + (className ? " " + className : "");

  var finalStyle = isGradient
    ? {
        background: "linear-gradient(135deg, #2f6bff 0%, #6d28f5 100%)",
        boxShadow: "0 4px 16px rgba(109, 40, 245, 0.35)",
        ...(style || {}),
      }
    : style || undefined;

  return (
    <button
      ref={buttonRef}
      type={type || "button"}
      onClick={onClick}
      disabled={disabled}
      className={finalClass}
      style={finalStyle}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={Boolean(isPressed)}
      data-return-focus={returnFocus ? "true" : undefined}
    >
      {children}
    </button>
  );
}

var FAB_SCROLL_THRESHOLD = 8;

/**
 * FloatingActionButton
 * - gradient FAB
 * - mobile: fixed bottom-right (same spot on every screen)
 * - desktop: absolute bottom-right inside its container
 * - hides on scroll down, shows on scroll up
 */
export var FloatingActionButton = React.forwardRef(
  function FloatingActionButton(props, ref) {
    var {
      onClick,
      scrollContainerRef,
      ariaLabel,
      children,
      className,
    } = props;

    var _ref = React.useState(true);
    var visible = _ref[0];
    var setVisible = _ref[1];
    var lastScrollTopRef = React.useRef(0);

    React.useEffect(
      function () {
        var container =
          scrollContainerRef && scrollContainerRef.current
            ? scrollContainerRef.current
            : null;
        if (!container) return undefined;

        function handleScroll() {
          var scrollTop = container.scrollTop;
          var diff = scrollTop - lastScrollTopRef.current;

          if (diff > FAB_SCROLL_THRESHOLD) {
            setVisible(false);
          } else if (diff < -FAB_SCROLL_THRESHOLD) {
            setVisible(true);
          }

          if (scrollTop < 10) {
            setVisible(true);
          }

          lastScrollTopRef.current = scrollTop;
        }

        container.addEventListener("scroll", handleScroll, { passive: true });
        return function () {
          container.removeEventListener("scroll", handleScroll);
        };
      },
      [scrollContainerRef],
    );

    return (
      <FloatingButton
        buttonRef={ref}
        variant="gradient"
        onClick={onClick}
        ariaLabel={ariaLabel}
        className={
          "h-14 w-14 shadow-lg " +
          "fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-5 z-40 " +
          "sm:absolute sm:bottom-5 sm:right-5 sm:z-10" +
          (visible
            ? " translate-y-0 scale-100 opacity-100"
            : " pointer-events-none translate-y-4 scale-90 opacity-0") +
          (className ? " " + className : "")
        }
      >
        {children}
      </FloatingButton>
    );
  },
);

/**
 * FloatingIsland
 * - sticky island wrapper
 * - internally owns anchorRef for FloatingMenu positioning
 * - expects:
 *    children: main island content (always visible buttons)
 *    menuContent: dropdown menu content (shown inside FloatingMenu)
 *    isMenuOpen / onCloseMenu for controlling menu visibility
 */
export function FloatingIsland(props) {
  const {
    children,
    menuContent,
    isMenuOpen,
    onCloseMenu,
    isStatic,
    className,
    islandClassName,
    menuAnchorRef,
  } = props;

  var islandRef = React.useRef(null);
  var wrapperClass = isStatic
    ? "flex justify-center "
    : "pointer-events-none sticky bottom-2 z-[40] flex justify-center ";

  return (
    <div className={wrapperClass + (className ? className : "")}>
      <div
        ref={islandRef}
        className={
          "pointer-events-auto cursor-pointer " +
          "relative overflow-visible " +
          "rounded-3xl border backdrop-blur " +
          "px-3 py-2 " +
          "shadow-lg ring-1 ring-black/5 dark:ring-white/10 " +
          "transform-gpu will-change-transform select-none " +
          "border-black/10 bg-white/70 supports-[backdrop-filter]:bg-white/50 " +
          "dark:border-white/10 dark:bg-gray-900/80 dark:supports-[backdrop-filter]:bg-gray-900/60 " +
          (islandClassName ? islandClassName : "")
        }
      >
        <FloatingMenu
          isOpen={isMenuOpen}
          onClose={onCloseMenu}
          anchorRef={menuAnchorRef || islandRef}
          anchorOnMobile={Boolean(menuAnchorRef)}
        >
          {menuContent}
        </FloatingMenu>

        {children}
      </div>
    </div>
  );
}

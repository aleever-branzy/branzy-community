import React, {
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
  useState,
} from "react";

import { Bars3Icon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";

import NavigationButton from "./NavigationButton";
import { FloatingMenu, FloatingButton } from "./FloatingElements";

var AutoResizeTextarea = forwardRef(function AutoResizeTextarea(props, ref) {
  var { t } = useTranslation();
  var value = props.value;
  var onChange = props.onChange;
  var maxRows = props.maxRows;
  var minRows = props.minRows != null ? props.minRows : 3;
  var className = props.className;
  var placeholder = props.placeholder;
  var disabled = props.disabled;
  var maxLength = props.maxLength;
  var name = props.name;
  var id = props.id;
  var actionButtonLabel = props.actionButtonLabel;
  var actionButtonIcon = props.actionButtonIcon;
  var onActionButtonClick = props.onActionButtonClick;
  var actionButtonDisabled = Boolean(props.actionButtonDisabled);
  var actionButtonAriaLabel = props.actionButtonAriaLabel;
  var actionButtonTitle = props.actionButtonTitle;
  var actionButtonClassName = props.actionButtonClassName;
  var hasActionButton = typeof onActionButtonClick === "function";
  var topRightLabel = props.topRightLabel;
  var topRightLabelClassName = props.topRightLabelClassName;

  // NEW strict props:
  var leftButton = Boolean(props.leftButton);
  var leftButtonMenu = props.leftButtonMenu || [];
  var showMenuToken = props.showMenuToken;

  var hasMenuItems = leftButtonMenu.length > 0;

  var textareaRef = useRef(null);
  var menuButtonRef = useRef(null);
  var lineHeightRef = useRef(20);
  var resizeRafRef = useRef(0);

  var [isMenuOpen, setIsMenuOpen] = useState(false);

  var prevShowMenuTokenRef = useRef(showMenuToken);

  useImperativeHandle(ref, function () {
    return textareaRef.current;
  });

  function autoResize() {
    var el = textareaRef.current;
    if (!el) {
      return;
    }

    var lineHeight = lineHeightRef.current || 20;
    var hasMaxRows = Number.isFinite(maxRows);
    var maxHeight = hasMaxRows ? maxRows * lineHeight : Infinity;
    var minHeight = minRows * lineHeight;

    el.style.height = "auto";
    var newHeight = el.scrollHeight;

    if (newHeight < minHeight) {
      newHeight = minHeight;
    }

    if (hasMaxRows && newHeight > maxHeight) {
      newHeight = maxHeight;
    }

    el.style.height = String(newHeight) + "px";
    el.style.overflowY =
      hasMaxRows && el.scrollHeight > maxHeight ? "auto" : "hidden";
  }

  function scheduleAutoResize() {
    if (resizeRafRef.current) {
      cancelAnimationFrame(resizeRafRef.current);
      resizeRafRef.current = 0;
    }

    resizeRafRef.current = requestAnimationFrame(function () {
      resizeRafRef.current = 0;
      autoResize();
    });
  }

  useEffect(
    function () {
      scheduleAutoResize();
    },
    [value],
  );

  useEffect(function () {
    var el = textareaRef.current;
    if (!el || typeof window === "undefined") {
      return;
    }

    var computedStyle = window.getComputedStyle(el);
    var parsed = parseFloat(computedStyle.lineHeight);
    if (!Number.isNaN(parsed) && parsed > 0) {
      lineHeightRef.current = parsed;
    }

    scheduleAutoResize();
  }, []);

  useEffect(
    function () {
      var el = textareaRef.current;
      if (!el) {
        return;
      }

      var resizeObserver = null;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(function () {
          scheduleAutoResize();
        });
        resizeObserver.observe(el);
      }

      if (typeof window !== "undefined") {
        window.addEventListener("resize", scheduleAutoResize);
      }

      return function () {
        if (resizeObserver) {
          resizeObserver.disconnect();
        }
        if (resizeRafRef.current) {
          cancelAnimationFrame(resizeRafRef.current);
          resizeRafRef.current = 0;
        }
        if (typeof window !== "undefined") {
          window.removeEventListener("resize", scheduleAutoResize);
        }
      };
    },
    [minRows, maxRows, placeholder],
  );

  useEffect(
    function () {
      // Allow parent to force-open the menu by changing showMenuToken.
      // Example usage: setMenuToken((t) => t + 1) -> <AutoResizeTextarea showMenuToken={menuToken} ... />
      if (prevShowMenuTokenRef.current === showMenuToken) {
        return;
      }
      prevShowMenuTokenRef.current = showMenuToken;

      if (!leftButton) return;
      if (!hasMenuItems) return;
      if (disabled) return;

      setIsMenuOpen(true);
    },
    [showMenuToken, leftButton, hasMenuItems, disabled],
  );

  function handleChange(e) {
    if (onChange) {
      onChange(e.target.value);
    }
  }

  function closeMenu() {
    setIsMenuOpen(false);
  }

  function toggleMenu() {
    if (disabled) {
      return;
    }

    // если кнопка включена, но меню пустое — можно просто не открывать
    if (!hasMenuItems) {
      return;
    }

    setIsMenuOpen(function (v) {
      return !v;
    });
  }

  function handleItemClick(item) {
    closeMenu();

    if (item && item.onClick) {
      item.onClick();
    }
  }

  var baseClasses =
    "block w-full resize-none bg-transparent text-inherit [color:inherit] [font-family:inherit] [font-size:inherit] [font-style:inherit] [font-weight:inherit] [font-kerning:inherit] [font-feature-settings:inherit] [font-variation-settings:inherit] [line-height:inherit] [letter-spacing:inherit] [text-align:inherit] [text-decoration:inherit] [text-transform:inherit] " +
    "placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none";

  // место под кнопку только если leftButton=true
  var leftPadding = "";

  if (leftButton) {
    leftPadding = "pl-10";
  }

  var finalClassName = [baseClasses, leftPadding, className]
    .filter(Boolean)
    .join(" ");
  var isTopRightLabelText =
    typeof topRightLabel === "string" || typeof topRightLabel === "number";

  return (
    <div className="relative w-full">
      {leftButton ? (
        <div className="absolute left-0 top-0 z-10">
          <div ref={menuButtonRef}>
            <NavigationButton
              onClick={toggleMenu}
              aria-label={t(
                "components.autoResizeTextarea.accessibility.openMenu",
                "Open menu",
              )}
              title={t("components.autoResizeTextarea.actions.menu", "Menu")}
              disabled={Boolean(disabled) || !hasMenuItems}
            >
              <Bars3Icon className="h-5 w-5" />
            </NavigationButton>
          </div>

          <FloatingMenu
            isOpen={isMenuOpen}
            onClose={closeMenu}
            anchorRef={menuButtonRef}
            align="start"
            focusTargetRef={textareaRef}
          >
            {leftButtonMenu.map(function (item, idx) {
              var key = item.key != null ? item.key : String(idx);

              return (
                <FloatingButton
                  key={key}
                  onClick={function () {
                    handleItemClick(item);
                  }}
                  disabled={Boolean(item.disabled)}
                  title={item.title}
                  ariaLabel={item.ariaLabel || item.label}
                  className={item.className}
                  returnFocus={Boolean(item.returnFocus)}
                >
                  <span className="inline-flex items-center gap-2">
                    {item.icon ? item.icon : null}
                    {item.label ? <span>{item.label}</span> : null}
                  </span>
                </FloatingButton>
              );
            })}
          </FloatingMenu>
        </div>
      ) : null}

      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onBlur={props.onBlur}
        rows={minRows}
        disabled={disabled}
        maxLength={maxLength}
        name={name}
        id={id}
        placeholder={placeholder}
        className={finalClassName}
      />

      {topRightLabel || props.beforeActionButton || hasActionButton ? (
        <div className="flex items-center justify-end gap-2">
          {topRightLabel ? (
            isTopRightLabelText ? (
              <div
                className={
                  "rounded-md border border-amber-400/80 bg-transparent px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:border-amber-300/80 dark:text-amber-300 " +
                  (topRightLabelClassName ? topRightLabelClassName : "")
                }
              >
                {topRightLabel}
              </div>
            ) : (
              topRightLabel
            )
          ) : null}

          {props.beforeActionButton || null}

          {hasActionButton ? (
            <button
              type="button"
              onClick={onActionButtonClick}
              disabled={Boolean(disabled) || actionButtonDisabled}
              className={
                "cursor-pointer inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-slate-50 shadow-sm shadow-indigo-300/60 dark:shadow-slate-950/60 transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none " +
                (actionButtonClassName ? actionButtonClassName : "")
              }
              aria-label={actionButtonAriaLabel}
              title={actionButtonTitle}
            >
              {actionButtonIcon ? actionButtonIcon : null}
              {actionButtonLabel ? <span>{actionButtonLabel}</span> : null}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

export default AutoResizeTextarea;

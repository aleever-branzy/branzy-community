import React, { useId } from "react";
import { CheckIcon } from "@heroicons/react/24/outline";

function classNames() {
  return Array.prototype.slice.call(arguments).filter(Boolean).join(" ");
}

const ROUND_SIZE_STYLES = {
  sm: { box: "h-4 w-4", icon: "h-2.5 w-2.5" },
  md: { box: "h-5 w-5", icon: "h-3 w-3" },
};

/**
 * variant="round" — самостоятельный круглый индикатор без подписи (для
 * массового выбора строк/карточек). Div вместо <input>, т.к. нативный
 * чекбокс игнорирует border-radius при дефолтном appearance.
 */
function RoundCheckbox(props) {
  var sizeStyle = ROUND_SIZE_STYLES[props.size] || ROUND_SIZE_STYLES.md;

  function toggle(e) {
    if (props.disabled) return;
    e.stopPropagation();
    if (typeof props.onChange === "function") props.onChange(!props.checked, e);
  }

  function handleKeyDown(e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    toggle(e);
  }

  return (
    <div
      role="checkbox"
      aria-checked={props.checked ? "true" : "false"}
      aria-label={props.ariaLabel}
      tabIndex={props.disabled ? -1 : 0}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      className={classNames(
        sizeStyle.box,
        "flex shrink-0 items-center justify-center rounded-full border transition-colors",
        props.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        props.checked
          ? "border-indigo-600 bg-indigo-600"
          : "border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800",
        props.className,
      )}
    >
      {props.checked ? (
        <CheckIcon className={classNames(sizeStyle.icon, "text-white")} aria-hidden="true" />
      ) : null}
    </div>
  );
}

export default function Checkbox(props) {
  const reactId = useId();
  const inputId = props.id || `checkbox-${String(reactId).replace(/:/g, "")}`;

  if (props.variant === "round") {
    return (
      <RoundCheckbox
        checked={props.checked}
        onChange={props.onChange}
        disabled={props.disabled}
        size={props.size}
        className={props.className}
        ariaLabel={props.ariaLabel}
      />
    );
  }

  return (
    <div
      className={classNames(
        "flex items-start gap-3",
        props.className,
      )}
    >
      <input
        id={inputId}
        type="checkbox"
        checked={Boolean(props.checked)}
        disabled={Boolean(props.disabled)}
        onChange={props.onChange}
        aria-label={props.ariaLabel}
        className={classNames(
          "mt-1 h-4 w-4 cursor-pointer rounded border-gray-300 text-indigo-600 shadow-sm transition-colors duration-200 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800",
          props.inputClassName,
        )}
      />

      <div className={classNames("flex min-w-0 flex-1 flex-col gap-1", props.contentClassName)}>
        <label
          htmlFor={inputId}
          className={classNames(
            "flex cursor-pointer flex-col gap-1",
            props.labelWrapperClassName,
          )}
        >
          <span
            className={classNames(
              "text-sm font-medium text-gray-900 transition-colors duration-300 dark:text-gray-300",
              props.labelClassName,
            )}
          >
            {props.label}
          </span>

          {props.description ? (
            <span
              className={classNames(
                "text-sm text-slate-600 transition-colors duration-300 dark:text-slate-400",
                props.descriptionClassName,
              )}
            >
              {props.description}
            </span>
          ) : null}
        </label>

        {props.children ? (
          <div className={props.childrenClassName}>{props.children}</div>
        ) : null}
      </div>
    </div>
  );
}

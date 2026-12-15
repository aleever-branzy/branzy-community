import React from "react";
import { useTranslation } from "react-i18next";

import AutoResizeTextarea from "./AutoResizeTextarea";
import { FloatingButton, FloatingMenu } from "./FloatingElements";

function getActionId(action, index) {
  if (action && action.id != null) {
    return String(action.id);
  }
  return "action_" + String(index);
}

function getActionType(action) {
  if (action && typeof action.type === "string") {
    return action.type;
  }
  return "button";
}

function isPinnedOnCollapse(action) {
  return action && action.collapseToMenu === false;
}

function buildActionContent(action, slot) {
  if (!action) return null;

  if (slot === "overflow" && action.overflowContent !== undefined) {
    return action.overflowContent;
  }

  if (slot === "overflow" && action.renderOverflowContent) {
    return action.renderOverflowContent();
  }

  if (slot === "inline" && action.renderContent) {
    return action.renderContent();
  }

  if (action.content !== undefined) {
    return action.content;
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {action.icon ? action.icon : null}
      {action.label ? <span>{action.label}</span> : null}
    </span>
  );
}

function resolveActionMenuContent(action, ctx) {
  if (!action) return null;

  if (typeof action.menuContent === "function") {
    return action.menuContent(ctx);
  }

  return action.menuContent || null;
}

function wrapActionMenuContent(action, content) {
  if (!action || content === null || content === undefined) {
    return content;
  }

  var menuTitle =
    typeof action.menuTitle === "string" ? action.menuTitle.trim() : "";
  var widthClass =
    action.menuWidthClass || "w-[20rem] max-w-[calc(100vw-40px)]";

  if (action.menuScrollable) {
    return (
      <div
        className={
          "flex max-h-[65vh] min-h-0 flex-col overflow-hidden " +
          widthClass
        }
      >
        {menuTitle ? (
          <div className="mb-2 w-full px-1 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {menuTitle}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto p-1">
          <div className="flex flex-col gap-2 items-center sm:items-start">
            {content}
          </div>
        </div>
      </div>
    );
  }

  if (menuTitle || action.menuWidthClass) {
    return (
      <div className={widthClass}>
        {menuTitle ? (
          <div className="mb-2 w-full text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {menuTitle}
          </div>
        ) : null}
        {content}
      </div>
    );
  }

  return content;
}

var DebouncedTextareaField = React.memo(
  React.forwardRef(function DebouncedTextareaField(props, ref) {
    var value = props.value;
    var onChange = props.onChange;
    var maxRows = props.maxRows;
    var minRows = props.minRows;
    var className = props.className;
    var placeholder = props.placeholder;
    var disabled = props.disabled;
    var name = props.name;
    var id = props.id;
    var actionButtonLabel = props.actionButtonLabel;
    var actionButtonIcon = props.actionButtonIcon;
    var onActionButtonClick = props.onActionButtonClick;
    var actionButtonDisabled = props.actionButtonDisabled;
    var actionButtonAriaLabel = props.actionButtonAriaLabel;
    var actionButtonTitle = props.actionButtonTitle;
    var actionButtonClassName = props.actionButtonClassName;
    var topRightLabel = props.topRightLabel;
    var topRightLabelClassName = props.topRightLabelClassName;
    var leftButton = props.leftButton;
    var leftButtonMenu = props.leftButtonMenu;
    var showMenuToken = props.showMenuToken;
    var onChangeDebounceMs = props.onChangeDebounceMs;
    var beforeActionButton = props.beforeActionButton;

    var controlledValue = value !== null && value !== undefined ? value : "";

    var debounceMs = Number(onChangeDebounceMs);
    if (!Number.isFinite(debounceMs)) {
      debounceMs = 100;
    }
    if (debounceMs < 0) {
      debounceMs = 0;
    }

    var timerRef = React.useRef(null);
    var latestValueRef = React.useRef(controlledValue);
    var lastEmittedValueRef = React.useRef(controlledValue);
    var [localValue, setLocalValue] = React.useState(controlledValue);

    React.useEffect(
      function () {
        var hasPendingLocalChanges = Boolean(timerRef.current);
        var isStaleControlledEcho =
          hasPendingLocalChanges &&
          controlledValue === lastEmittedValueRef.current &&
          controlledValue !== latestValueRef.current;

        if (isStaleControlledEcho) {
          return;
        }

        latestValueRef.current = controlledValue;
        lastEmittedValueRef.current = controlledValue;
        setLocalValue(function (prev) {
          return prev === controlledValue ? prev : controlledValue;
        });
      },
      [controlledValue],
    );

    React.useEffect(function () {
      return function () {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      };
    }, []);

    function emitChange(nextValue) {
      if (typeof onChange === "function") {
        lastEmittedValueRef.current = nextValue;
        onChange(nextValue);
      }
    }

    function flushPendingChange() {
      if (!timerRef.current) {
        return;
      }

      clearTimeout(timerRef.current);
      timerRef.current = null;
      emitChange(latestValueRef.current);
    }

    function handleChange(nextValue) {
      latestValueRef.current = nextValue;
      setLocalValue(nextValue);

      if (typeof onChange !== "function") {
        return;
      }

      if (debounceMs === 0) {
        emitChange(nextValue);
        return;
      }

      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      timerRef.current = setTimeout(function () {
        timerRef.current = null;
        emitChange(nextValue);
      }, debounceMs);
    }

    function handleActionButtonClick() {
      flushPendingChange();

      if (typeof onActionButtonClick === "function") {
        onActionButtonClick();
      }
    }

    return (
      <AutoResizeTextarea
        ref={ref}
        value={localValue}
        onChange={handleChange}
        maxRows={maxRows}
        minRows={minRows}
        className={className}
        placeholder={placeholder}
        disabled={disabled}
        name={name}
        id={id}
        actionButtonLabel={actionButtonLabel}
        actionButtonIcon={actionButtonIcon}
        onActionButtonClick={handleActionButtonClick}
        actionButtonDisabled={actionButtonDisabled}
        actionButtonAriaLabel={actionButtonAriaLabel}
        actionButtonTitle={actionButtonTitle}
        actionButtonClassName={actionButtonClassName}
        topRightLabel={topRightLabel}
        topRightLabelClassName={topRightLabelClassName}
        leftButton={leftButton}
        leftButtonMenu={leftButtonMenu}
        showMenuToken={showMenuToken}
        beforeActionButton={beforeActionButton}
      />
    );
  }),
);

var FloatingTextarea = React.forwardRef(function FloatingTextarea(props, ref) {
  var { t } = useTranslation();
  var actions = props.actions;
  var isStatic = props.isStatic;
  var islandClassName = props.islandClassName;
  var wrapperClassName = props.className;
  var textareaClassName = props.textareaClassName;
  var textareaRef = React.useRef(null);
  var actionButtonRefs = React.useRef({});

  var [openActionMenu, setOpenActionMenu] = React.useState({
    id: "",
    slot: "inline",
  });

  var hasResearch = typeof props.onResearch === "function";
  var [isResearchMode, setIsResearchMode] = React.useState(false);

  React.useImperativeHandle(ref, function () {
    return textareaRef.current;
  });

  var visibleActions = React.useMemo(
    function () {
      return (Array.isArray(actions) ? actions : []).filter(function (action) {
        return !(action && action.hidden);
      });
    },
    [actions],
  );

  var openActionConfig = React.useMemo(
    function () {
      if (!openActionMenu.id) {
        return null;
      }

      var found = null;
      for (var i = 0; i < visibleActions.length; i++) {
        var id = getActionId(visibleActions[i], i);
        if (id === openActionMenu.id) {
          found = visibleActions[i];
          break;
        }
      }
      return found;
    },
    [openActionMenu.id, visibleActions],
  );

  var openActionMenuAnchorNode = null;
  if (openActionMenu.id) {
    var bySlot =
      actionButtonRefs.current[
        openActionMenu.id + ":" + String(openActionMenu.slot || "inline")
      ];
    var inlineFallback =
      actionButtonRefs.current[openActionMenu.id + ":inline"];
    var overflowFallback =
      actionButtonRefs.current[openActionMenu.id + ":overflow"];
    openActionMenuAnchorNode =
      bySlot || inlineFallback || overflowFallback || null;
  }

  var openActionMenuAnchorRef = openActionMenuAnchorNode
    ? { current: openActionMenuAnchorNode }
    : null;

  React.useEffect(
    function () {
      if (!openActionMenu.id) {
        return;
      }

      var hasOpenAction = false;
      for (var i = 0; i < visibleActions.length; i++) {
        var id = getActionId(visibleActions[i], i);
        if (
          id === openActionMenu.id &&
          getActionType(visibleActions[i]) === "menu"
        ) {
          hasOpenAction = true;
          break;
        }
      }

      if (!hasOpenAction) {
        setOpenActionMenu({ id: "", slot: "inline" });
      }
    },
    [openActionMenu.id, visibleActions],
  );

  function closeActionMenu() {
    setOpenActionMenu({ id: "", slot: "inline" });
  }

  function setActionButtonRef(actionId, slot, node) {
    var key = String(actionId) + ":" + String(slot);
    if (!node) {
      delete actionButtonRefs.current[key];
      return;
    }
    actionButtonRefs.current[key] = node;
  }

  function handleActionClick(action, actionId, slot) {
    if (!action) return;
    if (action.disabled) return;

    var actionType = getActionType(action);

    if (actionType === "menu") {
      setOpenActionMenu(function (prev) {
        if (prev.id === actionId && prev.slot === slot) {
          return { id: "", slot: "inline" };
        }
        return { id: actionId, slot: slot };
      });

      return;
    }

    if (typeof action.onClick === "function") {
      action.onClick();
    }

    closeActionMenu();
  }

  function renderAction(action, index, slot) {
    var actionId = getActionId(action, index);
    var actionType = getActionType(action);

    if (actionType === "content") {
      var content = buildActionContent(action, slot);
      if (content === null || content === undefined) {
        return null;
      }

      var contentClass =
        slot === "overflow"
          ? action.overflowClassName || action.className
          : action.className;

      return (
        <div key={actionId} className={contentClass}>
          {content}
        </div>
      );
    }

    var className =
      slot === "overflow"
        ? action.overflowClassName || action.className
        : action.className;

    var isPressed =
      Boolean(action.isPressed) ||
      (actionType === "menu" && openActionMenu.id === actionId);

    return (
      <FloatingButton
        key={actionId}
        buttonRef={function (node) {
          setActionButtonRef(actionId, slot, node);
        }}
        onClick={function () {
          handleActionClick(action, actionId, slot);
        }}
        disabled={Boolean(action.disabled)}
        isPressed={isPressed}
        ariaLabel={action.ariaLabel}
        title={action.title}
        className={className}
        returnFocus={Boolean(action.returnFocus)}
      >
        {buildActionContent(action, slot)}
      </FloatingButton>
    );
  }

  var wrapperClass = isStatic
    ? "relative z-[40] flex justify-center "
    : "relative z-[40] pointer-events-none flex justify-center ";

  // When research mode is active, intercept the submit button to call onResearch instead.
  // DebouncedTextareaField will flush pending changes before calling the handler,
  // so we read the latest value from the DOM textarea node.
  var effectiveOnActionButtonClick = (hasResearch && isResearchMode)
    ? function () {
        var latestValue = textareaRef.current ? textareaRef.current.value : (props.value || "");
        props.onResearch(latestValue);
      }
    : props.onActionButtonClick;

  var effectiveActionButtonLabel = (hasResearch && isResearchMode)
    ? (props.researchLoading
      ? t("components.floatingTextarea.states.searching", "Searching...")
      : t("components.floatingTextarea.actions.find", "Find"))
    : props.actionButtonLabel;

  var effectiveActionButtonDisabled =
    Boolean(props.actionButtonDisabled) ||
    (hasResearch && isResearchMode && Boolean(props.researchLoading));

  var researchToggle = hasResearch ? (
    <button
      type="button"
      onClick={function () { setIsResearchMode(function (prev) { return !prev; }); }}
      className={
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium " +
        "border transition-colors duration-200 select-none " +
        (isResearchMode
          ? "border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-900/40 dark:text-indigo-300"
          : "border-slate-200 bg-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-300")
      }
      title={t(
        "components.floatingTextarea.accessibility.research",
        "Research: start a web search",
      )}
    >
      <span
        className={
          "inline-block h-3 w-3 flex-none rounded-sm border transition-colors duration-200 " +
          (isResearchMode
            ? "border-indigo-500 bg-indigo-500 dark:border-indigo-400 dark:bg-indigo-400"
            : "border-slate-400 bg-transparent dark:border-slate-500")
        }
        aria-hidden="true"
      />
      {t("components.floatingTextarea.actions.research", "Research")}
    </button>
  ) : null;

  var textareaProps = {
    value: props.value,
    onChange: props.onChange,
    maxRows: props.maxRows,
    minRows: props.minRows,
    placeholder: props.placeholder,
    disabled: props.disabled,
    name: props.name,
    id: props.id,
    actionButtonLabel: effectiveActionButtonLabel,
    actionButtonIcon: props.actionButtonIcon,
    onActionButtonClick: effectiveOnActionButtonClick,
    actionButtonDisabled: effectiveActionButtonDisabled,
    actionButtonAriaLabel: props.actionButtonAriaLabel,
    actionButtonTitle: props.actionButtonTitle,
    actionButtonClassName: props.actionButtonClassName,
    topRightLabel: props.topRightLabel,
    topRightLabelClassName: props.topRightLabelClassName,
    leftButton: props.leftButton,
    leftButtonMenu: props.leftButtonMenu,
    showMenuToken: props.showMenuToken,
    onChangeDebounceMs: props.onChangeDebounceMs,
    beforeActionButton: researchToggle,
    className: textareaClassName,
  };

  return (
    <div className={wrapperClass + (wrapperClassName ? wrapperClassName : "")}>
      <div
        className={
          "pointer-events-auto relative overflow-visible w-full " +
          "rounded-3xl border backdrop-blur " +
          "shadow-lg ring-1 ring-black/5 dark:ring-white/10 " +
          "transform-gpu will-change-transform " +
          "border-black/10 bg-white/70 supports-[backdrop-filter]:bg-white/50 " +
          "dark:border-white/10 dark:bg-gray-900/80 dark:supports-[backdrop-filter]:bg-gray-900/60 " +
          "focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-200 dark:focus-within:ring-indigo-500/40 " +
          "transition-colors duration-300 " +
          (islandClassName ? islandClassName : "")
        }
      >
        <div className="rounded-t-3xl rounded-b-none px-3 py-2 ">
          <div className="overflow-x-auto overscroll-x-contain sm:overflow-visible pb-2 sm:pb-0">
            <div className="flex min-w-max items-center justify-start gap-2 flex-nowrap sm:min-w-0 sm:w-full sm:justify-center">
              {visibleActions.map(function (action, index) {
                return renderAction(action, index, "inline");
              })}
            </div>
          </div>
        </div>

        {openActionConfig && openActionMenuAnchorRef ? (
          <FloatingMenu
            isOpen={true}
            onClose={closeActionMenu}
            anchorRef={openActionMenuAnchorRef}
            align={openActionConfig.menuAlign || "center"}
            focusTargetRef={textareaRef}
          >
            {wrapActionMenuContent(
              openActionConfig,
              resolveActionMenuContent(openActionConfig, {
                closeMenu: closeActionMenu,
                action: openActionConfig,
                slot: openActionMenu.slot,
              }),
            )}
          </FloatingMenu>
        ) : null}

        <div className="rounded-b-3xl rounded-t-none border-t border-black/10 dark:border-white/10 px-3 py-2">
          <DebouncedTextareaField ref={textareaRef} {...textareaProps} />
        </div>
      </div>
    </div>
  );
});

export default FloatingTextarea;

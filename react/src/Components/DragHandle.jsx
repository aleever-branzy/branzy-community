import React from "react";

const DragHandle = React.forwardRef(function DragHandle(
  {
    className = "",
    children,
    disabled = false,
    ariaLabel = "Перетащить",
    title,
    style,
    ...restProps
  },
  ref,
) {
  const baseClasses = [
    "inline-flex h-5 w-5 items-center justify-center rounded-md",
    "text-lg sm:text-base font-semibold leading-none",
    "text-slate-500 transition-colors duration-150",
    "select-none focus:outline-none",
    "dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200",
    disabled
      ? "cursor-not-allowed opacity-40"
      : "cursor-grab active:cursor-grabbing hover:bg-slate-100 hover:text-slate-700",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={ref}
      aria-disabled={disabled ? "true" : undefined}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={baseClasses}
      style={Object.assign(
        {
          touchAction: disabled ? "auto" : "none",
        },
        style || {},
      )}
      {...restProps}
    >
      {children || "⋮⋮"}
    </div>
  );
});

export default DragHandle;

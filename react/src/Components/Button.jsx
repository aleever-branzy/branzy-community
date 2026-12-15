import React from "react";

function joinClasses() {
  return Array.from(arguments).filter(Boolean).join(" ");
}

const SIZE_STYLES = {
  xs: "gap-1 px-2 py-1 text-xs",
  sm: "gap-1.5 px-3 py-1.5 text-sm",
  base: "gap-2 px-4 py-2 text-sm",
  lg: "gap-2.5 px-5 py-3 text-base",
  icon: "h-7 w-7 p-0",
  "icon-lg": "h-10 w-10 p-0",
  tile: "gap-1.5 px-4 py-3 text-sm",
};

const ROUNDED_STYLES = {
  xs: "rounded-xs",
  sm: "rounded-sm",
  base: "rounded",
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

const VARIANT_STYLES = {
  primary:
    "bg-indigo-600 text-sm font-medium text-slate-50 transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.99] dark:bg-indigo-500 dark:hover:bg-indigo-600",
  secondary:
    "border border-[color:var(--studio-border-subtle)] text-[var(--studio-text-secondary)] dark:border-transparent",
  ghost:
    "border border-transparent text-[var(--studio-text-secondary)] hover:bg-[var(--studio-bg-muted)]",
  warm:
    "border border-transparent bg-[var(--studio-accent-warm)] text-[#2f2f31] shadow-[0_8px_20px_rgba(44,52,76,0.16)] hover:brightness-[0.97]",
  danger:
    "border border-rose-300/80 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-700/70 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-950/20",
  active:
    "border border-transparent bg-indigo-100 text-indigo-700 hover:bg-indigo-200/70 dark:bg-indigo-900/40 dark:text-indigo-300 dark:hover:bg-indigo-900/60",
  icon:
    "border border-[color:var(--studio-border-subtle)] bg-[var(--studio-bg-card)] text-[var(--studio-text-secondary)] hover:bg-[var(--studio-bg-muted)] dark:border-transparent",
  tile:
    "border border-[color:var(--studio-border-subtle)] bg-[var(--studio-bg-card)] text-[var(--studio-text-secondary)] hover:bg-[var(--studio-bg-muted)] dark:border-transparent",
};

const SECONDARY_BACKGROUND_STYLES = {
  solid:
    "bg-[var(--studio-bg-card)] hover:bg-[var(--studio-bg-muted)]",
  transparent: "hover:bg-[var(--studio-bg-muted)]",
};

const Button = React.forwardRef(function Button(
  {
    variant = "primary",
    size = "base",
    rounded = "base",
    withBackground = false,
    layout = "row",
    className = "",
    type = "button",
    children,
    ...props
  },
  ref,
) {
  const resolvedSize = SIZE_STYLES[size] ? size : "base";
  const resolvedRounded = ROUNDED_STYLES[rounded] ? rounded : "base";
  const resolvedVariant = VARIANT_STYLES[variant] ? variant : "primary";
  const resolvedLayout = layout === "stacked" ? "stacked" : "row";

  return (
    <button
      ref={ref}
      type={type}
      className={joinClasses(
        "inline-flex items-center justify-center font-medium cursor-pointer transition-colors duration-200 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--studio-accent-primary)]",
        resolvedLayout === "stacked"
          ? "flex-col text-center"
          : "flex-row",
        SIZE_STYLES[resolvedSize],
        ROUNDED_STYLES[resolvedRounded],
        VARIANT_STYLES[resolvedVariant],
        resolvedVariant === "secondary"
          ? withBackground
            ? SECONDARY_BACKGROUND_STYLES.solid
            : SECONDARY_BACKGROUND_STYLES.transparent
          : null,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

Button.displayName = "Button";

export default Button;

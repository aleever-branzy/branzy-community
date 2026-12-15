import React from "react";

export default function NavigationButton({
  onClick,
  disabled = false,
  ariaLabel,
  title,
  className = "",
  variant = "default",
  children,
}) {
  const baseClasses = `
  inline-flex items-center justify-center
  self-auto h-auto
  rounded-md p-2
  transition-all duration-150 ease-out
  cursor-pointer

  active:translate-y-0 active:scale-95 active:shadow-none
  focus:outline-none
  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600

  disabled:cursor-not-allowed disabled:opacity-50
  disabled:hover:shadow-none disabled:hover:translate-y-0 disabled:hover:bg-transparent
  disabled:active:scale-100
`;

  const variantClasses =
    variant === "outlined"
      ? `
        border border-gray-300 bg-white
        text-gray-700 hover:bg-gray-50 hover:shadow-sm hover:-translate-y-[1px]
        dark:border-gray-600 dark:bg-gray-800 dark:text-slate-200 dark:hover:bg-slate-700
      `
      : `
        text-gray-600 dark:text-slate-300
        hover:bg-gray-100 hover:text-gray-900 hover:shadow-sm hover:-translate-y-[1px]
        dark:hover:bg-slate-800 dark:hover:text-slate-50
      `;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={`${baseClasses} ${variantClasses} ${className}`}
    >
      {children}
    </button>
  );
}

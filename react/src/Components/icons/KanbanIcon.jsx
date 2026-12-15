import React from "react";

// Канбан: три колонки разной высоты. В heroicons такой иконки нет.
export default function KanbanIcon({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="5" height="13" rx="1.2" />
      <rect x="9.5" y="3" width="5" height="18" rx="1.2" />
      <rect x="16" y="3" width="5" height="9" rx="1.2" />
    </svg>
  );
}

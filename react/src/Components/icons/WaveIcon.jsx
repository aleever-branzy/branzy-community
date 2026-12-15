import React from "react";

export default function WaveIcon(props) {
  const { className, title } = props || {};

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-label={title}
      role={title ? "img" : "presentation"}
    >
      {title ? <title>{title}</title> : null}

      <path
        d="M3 9 C6 6.8 9 11.2 12 9 S18 11.2 21 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3 15 C6 12.8 9 17.2 12 15 S18 17.2 21 15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

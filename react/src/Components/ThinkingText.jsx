import React, { useEffect, useState } from "react";

export default function ThinkingText({ text }) {
  const [dots, setDots] = useState(".");

  useEffect(() => {
    const id = setInterval(() => {
      setDots((prev) => {
        if (prev === ".") return "..";
        if (prev === "..") return "...";
        return ".";
      });
    }, 500);

    return () => clearInterval(id);
  }, []);

  return (
    <span className="text-gray-800 dark:text-slate-300 inline-flex items-baseline">
      <span>{text}&nbsp;</span>
      <span className="inline-block w-[3ch] text-left">{dots}</span>
    </span>
  );
}

import React, { useMemo } from "react";
import { motion } from "framer-motion";

function splitText(text, mode) {
  if (mode === "chars") return Array.from(text);

  // words + сохраняем пробелы как отдельные токены
  const words = text.split(" ");
  const result = [];
  for (let i = 0; i < words.length; i += 1) {
    result.push(words[i]);
    if (i !== words.length - 1) result.push(" ");
  }
  return result;
}

export default function SplitTextReveal({
  text = "Split text",
  mode = "chars", // "chars" | "words"
  className = "",
  delay = 0,
  stagger = 0.035,
  duration = 0.7,
  yFrom = 24,
}) {
  const parts = useMemo(() => splitText(text, mode), [text, mode]);

  const container = {
    hidden: {},
    show: {
      transition: {
        delayChildren: delay,
        staggerChildren: stagger,
      },
    },
  };

  const item = {
    hidden: {
      y: yFrom,
      opacity: 0,
      filter: "blur(6px)",
    },
    show: {
      y: 0,
      opacity: 1,
      filter: "blur(0px)",
      transition: {
        duration,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  return (
    <motion.span
      className={className}
      variants={container}
      initial="hidden"
      animate="show"
      style={{ display: "inline-block", whiteSpace: "pre-wrap" }}
    >
      {parts.map((part, i) => {
        // пробел не анимируем, иначе визуально "прыгает"
        if (part === " ") return <span key={i}> </span>;

        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              overflow: "hidden",
              verticalAlign: "bottom",
            }}
          >
            <motion.span
              variants={item}
              style={{
                display: "inline-block",
                willChange: "transform, opacity, filter",
              }}
            >
              {part}
            </motion.span>
          </span>
        );
      })}
    </motion.span>
  );
}

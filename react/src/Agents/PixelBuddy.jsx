import React, { useEffect, useState } from "react";

// Пиксельные персонажи агентов в левом нижнем углу. Один символ — один пиксель.
// eyes — моргающие пиксели, back — чем закрыто место под ними, pulse — мигают, пока агент занят.

// Оттенки берутся из акцентного цвета интерфейса (utils/primaryColor.js подменяет --color-indigo-*).
// Запасные значения — стандартный indigo: Tailwind кладёт в :root только используемые переменные.
const shade = (n, fallback) => "var(--color-indigo-" + n + ", " + fallback + ")";

const ROBOT = {
  rows: [
    ".......aa.......",
    ".......kk.......",
    "...kkkkkkkkkk...",
    "..kbbbbbbbbbbk..",
    "..kbssssssssbk..",
    ".kkbsessssesbkk.",
    ".kkbsessssesbkk.",
    "..kbsssmmsssbk..",
    "..kbbbbbbbbbbk..",
    "...kkkkkkkkkk...",
    "....kbbbbbbk....",
    "..kkbbbaabbbkk..",
    ".khhkbbbbbbkhhk.",
    ".kkk.kbbbbk.kkk.",
    "..kkkkkkkkkkkk..",
    ".kddddk..kddddk.",
    ".kkkkkk..kkkkkk.",
  ],
  colors: {
    k: shade(900, "#312e81"), // контур
    b: shade(400, "#818cf8"), // корпус
    s: shade(950, "#1e1b4b"), // экран
    e: shade(200, "#c7d2fe"), // глаза
    m: shade(200, "#c7d2fe"), // рот
    a: shade(300, "#a5b4fc"), // антенна и огонёк на груди
    h: shade(200, "#c7d2fe"), // руки
    d: shade(600, "#4f46e5"), // ступни
  },
  eyes: "e",
  back: "s",
  pulse: (c, y) => c === "a" && y === 0,
};

// Сова для Claude: тёплая терракота, свои цвета вне акцента.
const OWL = {
  rows: [
    "..kk........kk..",
    ".kaak......kaak.",
    ".kbbkkkkkkkkbbk.",
    ".kbbbbbbbbbbbbk.",
    "kbbllllbbllllbbk",
    "kblwwwwllwwwwlbk",
    "kblweewllweewlbk",
    "kblweewnnweewlbk",
    "kblwwwwnnwwwwlbk",
    "kbbllllbbllllbbk",
    "khbbllllllllbbhk",
    "khhblblllblllhhk",
    "khhbllllllllbhhk",
    ".khbllblllblbhk.",
    "..kkbbbbbbbbkk..",
    "....dd....dd....",
    "...dddd..dddd...",
  ],
  colors: { k: "#5b2a18", b: "#d97757", h: "#b85a3c", l: "#f6e3d0", w: "#ffffff", e: "#2b140c", n: "#f2a93b", a: "#f2a93b", d: "#f2a93b" },
  eyes: "ew",
  back: "l",
  pulse: (c) => c === "a",
};

// Кубик с терминалом вместо лица для Codex: моргает курсор.
const CUBE = {
  rows: [
    "................",
    "....kkkkkkkkkkk.",
    "...ktttttttttgk.",
    "..ktttttttttggk.",
    ".kkkkkkkkkkkggk.",
    ".kbbbbbbbbbkggk.",
    ".kbsssssssbkggk.",
    ".kbsesssssbkggk.",
    ".kbssessssbkggk.",
    ".kbsessccsbkgk..",
    ".kbsssssssbkk...",
    ".kbbbbbbbbbk....",
    ".kkkkkkkkkkk....",
    "...kbk..kbk.....",
    "...kbk..kbk.....",
    "..kddk..kddk....",
    "..kkkk..kkkk....",
  ],
  colors: { k: "#64748b", t: "#e2e8f0", g: "#94a3b8", b: "#cbd5e1", s: "#0f172a", e: "#5eead4", c: "#5eead4", d: "#475569" },
  eyes: "c",
  back: "s",
  pulse: (c) => c === "e",
};

export const AVATARS = ["robot", "owl", "cube"];
const SPRITES = { robot: ROBOT, owl: OWL, cube: CUBE };
const AVATAR_KEY = "branzy.agent.avatar";
const AVATAR_EVENT = "branzy-agent-avatar-change";

function savedAvatar() {
  try { const id = localStorage.getItem(AVATAR_KEY); return SPRITES[id] ? id : null; } catch (e) { return null; }
}
export function setAvatar(id) {
  try { localStorage.setItem(AVATAR_KEY, id); } catch (e) { /* ignore */ }
  window.dispatchEvent(new Event(AVATAR_EVENT));
}
// Выбранный персонаж. Пока не выбирали: у Claude сова, у Codex кубик, без агента робот.
export function useAvatar(agent) {
  const [saved, setSaved] = useState(savedAvatar);
  useEffect(function () {
    function sync() { setSaved(savedAvatar()); }
    window.addEventListener(AVATAR_EVENT, sync);
    window.addEventListener("storage", sync);
    return function () {
      window.removeEventListener(AVATAR_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return saved || (agent === "claude" ? "owl" : agent === "codex" ? "cube" : "robot");
}

// Пиксели одной группы: глаза моргают, pulse мигает отдельно от тела.
function pixels(sprite, match) {
  const rects = [];
  sprite.rows.forEach(function (row, y) {
    for (let x = 0; x < row.length; x += 1) {
      const c = row[x];
      if (c !== "." && match(c, y)) rects.push(<rect key={x + ":" + y} x={x} y={y} width="1" height="1" style={{ fill: sprite.colors[c] }} />);
    }
  });
  return rects;
}

export default function PixelBuddy({ avatar, busy, className }) {
  const sprite = SPRITES[avatar] || ROBOT;
  const isEye = (c) => sprite.eyes.indexOf(c) >= 0;
  const eyes = pixels(sprite, isEye);
  return (
    <svg viewBox="0 0 16 17" shapeRendering="crispEdges" className={className} aria-hidden="true">
      <style>{"@keyframes buddy-blink{0%,94%,100%{opacity:1}96%,98%{opacity:0}}.buddy-eyes{animation:buddy-blink 4s infinite}@media (prefers-reduced-motion:reduce){.buddy-eyes{animation:none}}"}</style>
      {pixels(sprite, function (c, y) { return !isEye(c) && !sprite.pulse(c, y); })}
      {/* Под глазами подложка, чтобы при моргании не было дыры. */}
      {eyes.map(function (r) { return React.cloneElement(r, { key: "back" + r.key, style: { fill: sprite.colors[sprite.back] } }); })}
      <g className="buddy-eyes">{eyes}</g>
      <g className={busy ? "animate-pulse motion-reduce:animate-none" : ""}>{pixels(sprite, sprite.pulse)}</g>
    </svg>
  );
}

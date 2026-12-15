import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { GROUND, OBSTACLES, ROBOT, createGame, jump, release, score, step } from "./runnerGame";

const PIXEL = 3;
const BEST_KEY = "branzy.runner.best";

// Пиксельные спрайты: # — тело, o — глаза и огонёк антенны, . — пусто.
const ROBOT_TOP = [
  "....oo....",
  "....##....",
  ".########.",
  ".#oo##oo#.",
  ".#oo##oo#.",
  ".########.",
  "...####...",
  "##########",
  "#.######.#",
  "#.######.#",
  "..######..",
];
const ROBOT_FRAMES = {
  runA: ROBOT_TOP.concat(["..##..##..", "..##......"]),
  runB: ROBOT_TOP.concat(["..##..##..", "......##.."]),
  jump: ROBOT_TOP.concat([".##....##.", ".........."]),
};
const CACTUS = [
  "..###..",
  "..###..",
  "#.###..",
  "#.###.#",
  "#.###.#",
  "#####.#",
  ".######",
  "..###..",
  "..###..",
  "..###..",
  "..###..",
];
const SPRITES = {
  cactus: [CACTUS],
  cacti: [CACTUS.map(function (row) { return row.slice(0, 6) + "." + row.slice(1); })],
  tall: [["..###..", "..###..", "..###.."].concat(CACTUS)],
  giant: [["..###..", "..###..", "..###..", "..###.#", "..###.#", "..###.#", "#.#####", "#.####.", "#.###..", "#####..", ".####..", "..###.."].concat(CACTUS)],
  // Колючий жук ползёт навстречу и перебирает лапками.
  bug: [
    ["...#.#...", ".#.###.#.", "..#####..", "#o######.", ".########", "..#..#..."],
    ["...#.#...", ".#.###.#.", "..#####..", "#o######.", ".########", "...#..#.."],
  ],
  spider: [
    ["..#####..", ".#######.", "##o###o##", ".#######.", "#.#...#.#", "#.......#"],
    ["..#####..", ".#######.", "##o###o##", ".#######.", ".#.#.#.#.", ".#.....#."],
  ],
};
const COLORS = { bug: "#e2646a", spider: "#8b6cc9" };

function drawSprite(context, rows, x, y, body, light) {
  rows.forEach(function (row, rowIndex) {
    for (let column = 0; column < row.length; column += 1) {
      if (row[column] === ".") continue;
      context.fillStyle = row[column] === "o" ? light : body;
      context.fillRect(Math.round(x) + column * PIXEL, Math.round(y) + rowIndex * PIXEL, PIXEL, PIXEL);
    }
  });
}

function readBest() {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}

function saveBest(value) {
  try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* приватный режим — живём без рекорда */ }
}

export default function GreetingRunner({ height, onExit }) {
  const { t } = useTranslation();
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = createGame();
  const pausedRef = useRef(false);
  const overAtRef = useRef(0);
  const [over, setOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [best, setBest] = useState(readBest);
  const bestRef = useRef(best);

  useEffect(function () {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    let frame = 0;
    let last = null;
    rootRef.current.focus({ preventScroll: true });

    function render(now) {
      const game = gameRef.current;
      // Ограничиваем шаг: после свёрнутой вкладки препятствия не должны прыгнуть сквозь робота.
      const dt = last === null ? 0 : Math.min(0.033, (now - last) / 1000);
      last = now;
      const width = canvas.clientWidth;
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }

      if (!pausedRef.current && !game.over) {
        step(game, dt, width);
        if (game.over) {
          overAtRef.current = now;
          if (score(game) > bestRef.current) {
            bestRef.current = score(game);
            saveBest(bestRef.current);
            setBest(bestRef.current);
          }
          setOver(true);
        }
      }

      // Цвета берём из переменных неба, поэтому игра сама следует за темой и временем суток.
      const style = getComputedStyle(canvas);
      const ink = style.getPropertyValue("--ink").trim();
      const light = style.getPropertyValue("--window").trim();
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = false;

      context.fillStyle = ink;
      context.fillRect(0, GROUND, width, 2);
      for (let x = -(game.distance % 46); x < width; x += 46) context.fillRect(x, GROUND + 7, 6, 2);

      game.obstacles.forEach(function (item) {
        const frames = SPRITES[item.kind];
        const rows = frames[Math.floor(game.time * 8) % frames.length];
        const size = OBSTACLES[item.kind];
        const alt = item.alt || size.alt || 0;
        const y = GROUND - alt - size.height;
        const color = COLORS[item.kind] || "#3f9a68";
        if (alt) {
          context.fillStyle = color;
          context.fillRect(Math.round(item.x + size.width / 2) - 1, 0, 2, y);
        }
        drawSprite(context, rows, item.x, y, color, "#fff");
      });

      const pose = game.lift > 0 ? "jump" : Math.floor(game.time * 10) % 2 ? "runA" : "runB";
      drawSprite(context, ROBOT_FRAMES[pose], game.robotX, GROUND - ROBOT.height - game.lift, ink, light);

      context.fillStyle = ink;
      context.font = "600 13px ui-monospace, Menlo, monospace";
      context.textAlign = "right";
      context.fillText(String(score(game)).padStart(5, "0"), width - 48, 25);

      frame = requestAnimationFrame(render);
    }

    frame = requestAnimationFrame(render);
    return function () { cancelAnimationFrame(frame); };
  }, [height]);

  function act() {
    const game = gameRef.current;
    if (pausedRef.current) return;
    if (!game.over) { jump(game); return; }
    // Нажатие, которым пытались перепрыгнуть, не должно тут же начинать новый забег.
    if (performance.now() - overAtRef.current < 500) return;
    gameRef.current = createGame();
    setOver(false);
  }

  function letGo() {
    release(gameRef.current);
  }

  function setPause(value) {
    pausedRef.current = value;
    setPaused(value);
  }

  // Клавиши слушаем только на самой игре: пробел в чате или поле ввода остаётся пробелом.
  function handleKeyDown(event) {
    if (event.key === "Escape") { event.preventDefault(); onExit(); return; }
    if (event.target !== event.currentTarget) return;
    if (event.key === " " || event.key === "ArrowUp" || event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) act();
    }
  }

  const message = paused ? t("myTasks.runnerPaused", "Click to continue")
    : over ? t("myTasks.runnerOver", { best, defaultValue: "Game over. Best: {{best}}. Click to run again" })
      : null;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="application"
      aria-label={t("myTasks.runnerPlay", "Play with the robot")}
      onKeyDown={handleKeyDown}
      onKeyUp={letGo}
      onPointerUp={letGo}
      onPointerLeave={letGo}
      onPointerCancel={letGo}
      onContextMenu={function (event) { event.preventDefault(); }}
      onPointerDown={function (event) { event.preventDefault(); rootRef.current.focus({ preventScroll: true }); if (pausedRef.current) setPause(false); else act(); }}
      onFocus={function () { setPause(false); }}
      onBlur={function (event) { if (!event.currentTarget.contains(event.relatedTarget)) { letGo(); setPause(true); } }}
      className="absolute inset-0 cursor-pointer touch-manipulation select-none outline-none"
    >
      <canvas ref={canvasRef} className="block w-full" style={{ height }} />
      <p className="pointer-events-none absolute inset-x-4 top-12 text-center text-sm font-semibold" role="status">
        {message || <span className="opacity-60">{t("myTasks.runnerHint", "Tap — low jump, hold — high jump · Esc to exit")}</span>}
      </p>
      <button
        type="button"
        onPointerDown={function (event) { event.stopPropagation(); }}
        onClick={onExit}
        aria-label={t("myTasks.runnerExit", "Close the game")}
        className="absolute right-2 top-2 cursor-pointer rounded-full p-1.5 hover:bg-black/10 dark:hover:bg-white/10"
      >
        <XMarkIcon className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

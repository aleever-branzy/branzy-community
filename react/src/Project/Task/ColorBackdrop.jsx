import React, { useEffect, useRef, useState } from "react";
import { isDarkTheme } from "./taskColors";

const DURATION_MS = 520;

/**
 * Цвет простой задачи на весь экран задачи. Новый цвет расходится кругом от кружка выбора
 * (origin — точка в координатах окна); базой он становится, когда круг дорос до дальнего угла.
 * Без origin (открытие задачи, правка с другого устройства) цвет меняется сразу.
 */
export default function ColorBackdrop({ color, origin }) {
  var fallback = isDarkTheme() ? "#111827" : "#FFFFFF";
  var target = color || fallback;
  const ref = useRef(null);
  const handledRef = useRef(0);
  const [base, setBase] = useState(target);
  const [reveal, setReveal] = useState(null);

  useEffect(
    function () {
      if (target === base && !reveal) return undefined;
      if (!origin || origin.nonce === handledRef.current || !ref.current) {
        if (!reveal) setBase(target);
        return undefined;
      }
      handledRef.current = origin.nonce;
      var rect = ref.current.getBoundingClientRect();
      var cx = origin.x - rect.left;
      var cy = origin.y - rect.top;
      var radius = Math.hypot(Math.max(cx, rect.width - cx), Math.max(cy, rect.height - cy));
      setReveal({ color: target, cx: cx, cy: cy, radius: radius, running: false });
      // Старт анимации — на следующем кадре, иначе браузер не увидит переход от circle(0).
      var raf = requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          setReveal(function (prev) { return prev ? Object.assign({}, prev, { running: true }) : prev; });
        });
      });
      var timer = setTimeout(function () {
        setBase(target);
        setReveal(null);
      }, DURATION_MS + 60);
      return function () {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target, origin ? origin.nonce : 0],
  );

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden" style={{ backgroundColor: base }}>
      {reveal ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: reveal.color,
            clipPath:
              "circle(" + (reveal.running ? reveal.radius : 0) + "px at " + reveal.cx + "px " + reveal.cy + "px)",
            transition: "clip-path " + DURATION_MS + "ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      ) : null}
    </div>
  );
}

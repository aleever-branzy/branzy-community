import React, { useEffect, useMemo, useRef } from "react";

const ITEM_HEIGHT = 36;
const VISIBLE_ROWS = 5;
const REPEAT = 9; // сколько раз дублируем список для эффекта бесконечной прокрутки
const MIDDLE_BLOCK = Math.floor(REPEAT / 2);

function WheelColumn({ items, selectedIndex, onSelect, disabled }) {
  const containerRef = useRef(null);
  const scrollTimeoutRef = useRef(null);
  const programmaticRef = useRef(false);
  const mountedRef = useRef(false);
  const total = items.length;
  const padCount = Math.floor(VISIBLE_ROWS / 2);

  const repeated = useMemo(() => {
    const arr = [];
    for (let block = 0; block < REPEAT; block++) {
      for (let i = 0; i < total; i++) {
        arr.push({ label: items[i], idx: i, abs: block * total + i, key: `${block}-${i}` });
      }
    }
    return arr;
  }, [items, total]);

  function scrollToAbs(absIndex, behavior) {
    const el = containerRef.current;
    if (!el) return;
    programmaticRef.current = true;
    el.scrollTo({ top: absIndex * ITEM_HEIGHT, behavior });
    window.setTimeout(
      () => {
        programmaticRef.current = false;
      },
      behavior === "smooth" ? 300 : 30
    );
  }

  // первичная установка позиции — без анимации
  useEffect(() => {
    scrollToAbs(MIDDLE_BLOCK * total + selectedIndex, "auto");
    mountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // внешнее изменение значения (например, после смены дня) — доезжаем до ближайшего совпадения
  useEffect(() => {
    if (!mountedRef.current) return;
    const el = containerRef.current;
    if (!el) return;
    const current = Math.round(el.scrollTop / ITEM_HEIGHT);
    const block = Math.floor(current / total);
    const target = block * total + selectedIndex;
    if (target !== current) scrollToAbs(target, "smooth");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex]);

  function handleScroll() {
    if (disabled) return;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      const el = containerRef.current;
      if (!el) return;
      const absIndex = Math.round(el.scrollTop / ITEM_HEIGHT);
      const idx = ((absIndex % total) + total) % total;
      const block = Math.floor(absIndex / total);

      // ушли слишком близко к краю буфера — незаметно переносим в средний блок
      if (block <= 1 || block >= REPEAT - 2) {
        scrollToAbs(MIDDLE_BLOCK * total + idx, "auto");
      }
      if (!programmaticRef.current && idx !== selectedIndex) {
        onSelect(idx);
      }
    }, 120);
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      style={{ height: ITEM_HEIGHT * VISIBLE_ROWS }}
      className={
        "relative w-16 shrink-0 overflow-y-scroll [scroll-snap-type:y_mandatory] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden " +
        (disabled ? "pointer-events-none opacity-40" : "")
      }
    >
      <div style={{ height: ITEM_HEIGHT * padCount }} />
      {repeated.map((it) => (
        <div
          key={it.key}
          style={{ height: ITEM_HEIGHT, scrollSnapAlign: "center" }}
          onClick={() => {
            // выбор фиксируем сразу: handleScroll игнорирует программную прокрутку
            if (!disabled && it.idx !== selectedIndex) onSelect(it.idx);
            scrollToAbs(it.abs, "smooth");
          }}
          className={
            "flex cursor-pointer items-center justify-center text-base tabular-nums transition-colors duration-150 " +
            (it.idx === selectedIndex
              ? "font-semibold text-gray-900 dark:text-slate-100"
              : "text-gray-400 dark:text-slate-600")
          }
        >
          {it.label}
        </div>
      ))}
      <div style={{ height: ITEM_HEIGHT * padCount }} />
    </div>
  );
}

const HOUR_LABELS = Array.from({ length: 24 }, (_, i) => String(i + 1).padStart(2, "0")); // "01".."24"
const MINUTE_LABELS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0")); // "00".."59"

export default function TimeWheelPicker({ value, onChange, disabled = false, className = "" }) {
  const hour = value ? value.getHours() : 0;
  const minute = value ? value.getMinutes() : 0;
  // час 0 отображается как "24" последним пунктом колеса
  const hourIndex = hour === 0 ? 23 : hour - 1;
  const minuteIndex = minute;

  function handleHourSelect(idx) {
    if (!value || !onChange) return;
    const next = new Date(value);
    next.setHours((idx + 1) % 24);
    onChange(next);
  }

  function handleMinuteSelect(idx) {
    if (!value || !onChange) return;
    const next = new Date(value);
    next.setMinutes(idx);
    onChange(next);
  }

  return (
    <div className={"relative flex items-center justify-center " + className}>
      {/* верхний/нижний градиент затемнения */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-14 bg-gradient-to-b from-slate-50 to-transparent dark:from-slate-950/60" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-14 bg-gradient-to-t from-slate-50 to-transparent dark:from-slate-950/60" />

      {/* центральный селектор */}
      <div
        className="pointer-events-none absolute inset-x-2 top-1/2 z-10 -translate-y-1/2 rounded-lg border-y border-indigo-300/70 bg-indigo-50/50 dark:border-indigo-500/40 dark:bg-indigo-500/10"
        style={{ height: ITEM_HEIGHT }}
      />

      <WheelColumn items={HOUR_LABELS} selectedIndex={hourIndex} onSelect={handleHourSelect} disabled={disabled || !value} />
      <span className="z-10 px-1 text-lg font-semibold text-gray-400 dark:text-slate-500">:</span>
      <WheelColumn items={MINUTE_LABELS} selectedIndex={minuteIndex} onSelect={handleMinuteSelect} disabled={disabled || !value} />
    </div>
  );
}

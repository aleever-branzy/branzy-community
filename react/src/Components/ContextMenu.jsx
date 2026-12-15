import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const EMPTY_CONTEXT_MENU_ITEMS = [];

function clamp(v, min, max) {
  if (max < min) return min;
  return Math.max(min, Math.min(v, max));
}

function overflowScore(left, top, w, h, vw, vh) {
  const right = left + w;
  const bottom = top + h;

  const overLeft = Math.max(0, 0 - left);
  const overTop = Math.max(0, 0 - top);
  const overRight = Math.max(0, right - vw);
  const overBottom = Math.max(0, bottom - vh);

  return overLeft + overTop + overRight + overBottom;
}

function computeBestPlacement(params) {
  const { anchorX, anchorY, menuW, menuH, vw, vh, offset } = params;

  const candidates = [
    {
      name: "br",
      left: anchorX + offset,
      top: anchorY + offset,
      origin: "top left",
    },
    {
      name: "bl",
      left: anchorX - menuW - offset,
      top: anchorY + offset,
      origin: "top right",
    },
    {
      name: "tr",
      left: anchorX + offset,
      top: anchorY - menuH - offset,
      origin: "bottom left",
    },
    {
      name: "tl",
      left: anchorX - menuW - offset,
      top: anchorY - menuH - offset,
      origin: "bottom right",
    },
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (overflowScore(c.left, c.top, menuW, menuH, vw, vh) === 0) return c;
  }

  let best = candidates[0];
  let bestScore = overflowScore(best.left, best.top, menuW, menuH, vw, vh);

  for (let i = 1; i < candidates.length; i += 1) {
    const c = candidates[i];
    const sc = overflowScore(c.left, c.top, menuW, menuH, vw, vh);
    if (sc < bestScore) {
      best = c;
      bestScore = sc;
    }
  }

  return {
    ...best,
    left: clamp(best.left, 0, vw - menuW),
    top: clamp(best.top, 0, vh - menuH),
  };
}

export default function ContextMenu(props) {
  const {
    isOpen,
    anchorPoint,
    items = EMPTY_CONTEXT_MENU_ITEMS,
    onClose,
    className,
    style,
    renderTopSlot,
    renderBottomSlot,
    offset = 6,
    closeOnScroll = true,
    closeOnResize = true,
  } = props;

  const menuRef = useRef(null);

  const [pos, setPos] = useState({
    top: 0,
    left: 0,
    origin: "top left",
  });

  const hasAnythingToShow = useMemo(() => {
    const anyVisibleItem = items.some((it) => it && it.visible !== false);
    return anyVisibleItem || !!renderTopSlot || !!renderBottomSlot;
  }, [items, renderTopSlot, renderBottomSlot]);

  // One layout pass: seed near anchor (so DOM gets reasonable initial coords),
  // then measure and apply best placement (no later effect to overwrite it).
  useLayoutEffect(() => {
    if (!isOpen || !anchorPoint) return;

    const anchorX = typeof anchorPoint.x === "number" ? anchorPoint.x : 0;
    const anchorY = typeof anchorPoint.y === "number" ? anchorPoint.y : 0;

    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;

    // 1) seed close to anchor (clamped point)
    setPos((prev) => {
      const next = {
        left: clamp(anchorX, 0, vw),
        top: clamp(anchorY, 0, vh),
        origin: "top left",
      };
      if (
        prev.left === next.left &&
        prev.top === next.top &&
        prev.origin === next.origin
      )
        return prev;
      return next;
    });

    // 2) measure and place
    const node = menuRef.current;
    if (!node) return;

    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const best = computeBestPlacement({
      anchorX,
      anchorY,
      menuW: rect.width,
      menuH: rect.height,
      vw,
      vh,
      offset,
    });

    setPos((prev) => {
      if (
        prev.left === best.left &&
        prev.top === best.top &&
        prev.origin === best.origin
      )
        return prev;
      return { left: best.left, top: best.top, origin: best.origin };
    });
  }, [isOpen, anchorPoint, items, renderTopSlot, renderBottomSlot, offset]);

  // Smooth appearance: grows out of the anchor corner (transformOrigin is
  // already set to it by the placement above, applied before first paint).
  useEffect(() => {
    if (!isOpen || !anchorPoint) return;
    const node = menuRef.current;
    if (!node || typeof node.animate !== "function") return;
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const animation = node.animate(
      [
        { opacity: 0, transform: "scale(0.8)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    return () => animation.cancel();
  }, [isOpen, anchorPoint]);

  useEffect(() => {
    if (!isOpen) return;

    function onKey(e) {
      if (e.key === "Escape" && typeof onClose === "function") onClose();
    }

    function onWindowChange() {
      if (typeof onClose === "function") onClose();
    }

    function onDocMouseDown(e) {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      if (typeof onClose === "function") onClose();
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDocMouseDown, true);
    if (closeOnResize) window.addEventListener("resize", onWindowChange);
    if (closeOnScroll) window.addEventListener("scroll", onWindowChange, true);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDocMouseDown, true);
      if (closeOnResize) window.removeEventListener("resize", onWindowChange);
      if (closeOnScroll)
        window.removeEventListener("scroll", onWindowChange, true);
    };
  }, [isOpen, onClose, closeOnScroll, closeOnResize]);

  if (!isOpen || !anchorPoint) return null;
  if (!hasAnythingToShow) return null;

  const menu = (
    <>
      <div
        ref={menuRef}
        data-editor-control="true"
        className={[
          "fixed z-[120] w-56 rounded-xl border border-gray-200 bg-white shadow-xl",
          "dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300",
          "max-h-[70vh] overflow-auto",
          className || "",
        ]
          .join(" ")
          .trim()}
        style={{
          ...style,
          top: pos.top,
          left: pos.left,
          transformOrigin: pos.origin,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {typeof renderTopSlot === "function" ? renderTopSlot() : renderTopSlot}

        <div className="p-1">
          {items.map((item) => {
            if (!item || item.visible === false) return null;

            const disabled = !!item.disabled;
            const isDanger = !!item.danger;

            const itemClassName = [
              "cursor-pointer w-full text-left rounded-lg px-2 py-1.5 text-sm",
              isDanger
                ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                : "text-gray-800 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800",
              disabled ? "opacity-50 cursor-not-allowed" : "",
              item.nowrap ? "whitespace-nowrap" : "",
              "transition-colors duration-150",
            ]
              .join(" ")
              .trim();

            return (
              <button
                key={item.id}
                type="button"
                className={itemClassName}
                disabled={disabled}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  if (typeof item.onClick === "function") item.onClick();
                  if (item.closeOnClick === false) return;
                  if (typeof onClose === "function") onClose();
                }}
              >
                <span className="inline-flex items-center gap-2">
                  {item.icon ? <span className="flex h-5 w-5 shrink-0 items-center justify-center">{item.icon}</span> : null}
                  <span>{item.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {typeof renderBottomSlot === "function"
          ? renderBottomSlot()
          : renderBottomSlot}
      </div>
    </>
  );

  if (typeof document === "undefined") return menu;
  return createPortal(menu, document.body);
}

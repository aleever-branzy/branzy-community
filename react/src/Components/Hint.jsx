import React from "react";
import { createPortal } from "react-dom";

const GAP = 8;
const VIEWPORT_PADDING = 12;

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

function ControlledHint({
  isOpen,
  anchorPoint,
  onClose,
  children,
  className = "",
}) {
  const hintRef = React.useRef(null);
  const [position, setPosition] = React.useState({ left: 0, top: 0, measured: false });

  React.useLayoutEffect(() => {
    if (!isOpen || !anchorPoint || !hintRef.current) return undefined;

    const hintRect = hintRef.current.getBoundingClientRect();
    const rightLeft = anchorPoint.x + anchorPoint.width + GAP;
    const leftLeft = anchorPoint.x - hintRect.width - GAP;
    const hasRoomOnRight = rightLeft + hintRect.width <= window.innerWidth - VIEWPORT_PADDING;
    const hasRoomOnLeft = leftLeft >= VIEWPORT_PADDING;
    const preferredLeft = hasRoomOnRight
      ? rightLeft
      : hasRoomOnLeft
        ? leftLeft
        : rightLeft;
    const left = clamp(
      preferredLeft,
      VIEWPORT_PADDING,
      window.innerWidth - VIEWPORT_PADDING - hintRect.width,
    );
    const top = clamp(
      anchorPoint.y + anchorPoint.height / 2 - hintRect.height / 2,
      VIEWPORT_PADDING,
      window.innerHeight - VIEWPORT_PADDING - hintRect.height,
    );

    setPosition({ left, top, measured: true });
  }, [anchorPoint, children, className, isOpen]);

  React.useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!hintRef.current?.contains(event.target)) onClose();
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const handleViewportChange = () => onClose();

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !anchorPoint) return null;

  return createPortal(
    <div
      ref={hintRef}
      role="status"
      className={`fixed z-[120] max-w-[16rem] rounded-lg border border-slate-200 bg-white px-3 py-2 text-center text-xs text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${className}`}
      style={{
        left: position.left,
        top: position.top,
        visibility: position.measured ? "visible" : "hidden",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

function LegacyHint({ content, placement = "top", children }) {
  const anchorRef = React.useRef(null);
  const hintRef = React.useRef(null);
  const [isOpen, setIsOpen] = React.useState(false);
  const [, setLayoutVersion] = React.useState(0);

  React.useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      const target = event?.target;
      if (target && anchorRef.current?.contains(target)) return;
      if (target && hintRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    const refresh = () => setLayoutVersion((value) => value + 1);

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", refresh);
    window.addEventListener("scroll", refresh, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("scroll", refresh, true);
    };
  }, [isOpen]);

  const anchorRect = isOpen && anchorRef.current
    ? anchorRef.current.getBoundingClientRect()
    : null;
  let hintNode = null;

  if (anchorRect) {
    const viewportWidth = window.innerWidth;
    const isMobileViewport = viewportWidth < 640;
    const hintWidth = isMobileViewport
      ? Math.max(viewportWidth - 16, 0)
      : Math.min(384, Math.max(viewportWidth - 16, 0));
    let left = anchorRect.left + anchorRect.width / 2;
    const minLeft = 8 + hintWidth / 2;
    const maxLeft = viewportWidth - 8 - hintWidth / 2;

    if (minLeft > maxLeft) left = viewportWidth / 2;
    else left = Math.min(Math.max(left, minLeft), maxLeft);
    if (isMobileViewport) left = viewportWidth / 2;

    const top = placement === "bottom" ? anchorRect.bottom + 10 : anchorRect.top - 10;
    hintNode = createPortal(
      <div
        style={{
          position: "fixed",
          left,
          top,
          transform: placement === "bottom" ? "translate(-50%, 0)" : "translate(-50%, -100%)",
          zIndex: 120,
          width: `${hintWidth}px`,
          maxWidth: "calc(100vw - 16px)",
        }}
      >
        <div
          ref={hintRef}
          className="relative mx-auto w-full max-w-sm rounded-2xl border border-black/10 bg-white/95 px-3 py-2 text-xs leading-relaxed text-slate-700 shadow-lg ring-1 ring-black/5 backdrop-blur supports-[backdrop-filter]:bg-white/90 dark:border-white/10 dark:bg-gray-900/95 dark:text-slate-200 dark:ring-white/10 dark:supports-[backdrop-filter]:bg-gray-900/90"
        >
          {content}
        </div>
      </div>,
      document.body,
    );
  }

  return (
    <>
      <span
        ref={anchorRef}
        className="inline-flex"
        onClick={() => content && setIsOpen((value) => !value)}
      >
        {children}
      </span>
      {hintNode}
    </>
  );
}

export default function Hint(props) {
  if (Object.prototype.hasOwnProperty.call(props, "anchorPoint")) {
    return <ControlledHint {...props} />;
  }
  return <LegacyHint {...props} />;
}

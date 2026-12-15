import React, { forwardRef, useEffect, useRef } from "react";
import { startRipple } from "./ripple";

/** Foreground ripple without delaying clicks or capturing scrolling gestures. */
const RippleSurface = forwardRef(function RippleSurface({
  children,
  className = "",
  onPointerDown,
  onPointerLeave,
  onContextMenu,
  rippleEnabled = true,
  ...props
}, ref) {
  const layerRef = useRef(null);
  const activeRippleRef = useRef(null);

  useEffect(() => () => {
    activeRippleRef.current?.dispose();
  }, [rippleEnabled]);

  const finishRipple = () => activeRippleRef.current?.finish();

  const handlePointerDown = (event) => {
    onPointerDown?.(event);
    if (!rippleEnabled || event.defaultPrevented || event.button !== 0 || event.isPrimary === false) return;
    const layer = layerRef.current;
    if (!layer) return;
    activeRippleRef.current?.dispose();
    activeRippleRef.current = startRipple(layer, event);
  };

  return (
    <div
      {...props}
      ref={ref}
      className={`relative overflow-hidden ${className}`}
      onPointerDown={handlePointerDown}
      onPointerLeave={(event) => {
        finishRipple();
        onPointerLeave?.(event);
      }}
      onContextMenu={(event) => {
        finishRipple();
        onContextMenu?.(event);
      }}
    >
      {children}
      <span
        ref={layerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[inherit]"
      />
    </div>
  );
});

export default RippleSurface;

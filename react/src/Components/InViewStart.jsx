import React, { useEffect, useRef, useState } from "react";

export default function InViewStart({
  children,
  once = true,
  threshold = 1,
  rootMargin = "0px",
  className = "",
  style,
}) {
  const ref = useRef(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          const fully = e.isIntersecting && e.intersectionRatio >= threshold;

          if (fully) {
            setActive(true);
            if (once) obs.disconnect();
          } else if (!once) {
            setActive(false);
          }
        }
      },
      { threshold, rootMargin }
    );

    obs.observe(el);

    return () => obs.disconnect();
  }, [once, threshold, rootMargin]);

  return (
    <div ref={ref} className={className} style={style}>
      {typeof children === "function" ? children(active) : children}
    </div>
  );
}

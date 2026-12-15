import { useEffect, useRef } from "react";
import rest from "../http/axios";

// Measures the first painted frame with the main server data, not secondary panels.
export default function usePageTiming(page, key, ready) {
  const measurement = useRef(null);
  if (!measurement.current || measurement.current.page !== page || measurement.current.key !== key) {
    measurement.current = { page, key, start: performance.now(), sent: false };
  }
  useEffect(() => {
    const current = measurement.current;
    if (!key || !ready || current.sent || document.visibilityState !== "visible") return;
    let second;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (measurement.current !== current || document.visibilityState !== "visible") return;
        const duration = performance.now() - current.start;
        if (duration > 300000) return;
        current.sent = true;
        rest.post("/performance/page", { page, duration_ms: duration }, { skipAuthRefresh: true }).catch(() => {});
      });
    });
    return () => { cancelAnimationFrame(first); if (second) cancelAnimationFrame(second); };
  }, [page, key, ready]);
}

import React, { lazy, Suspense } from "react";
import { useCall } from "./CallContext";

// LiveKit тяжёлый — грузим его, только когда человек открывает звонок.
const CallOverlayContent = lazy(() => import("./CallOverlayContent"));

/**
 * Монтируется один раз в AppRouter, чтобы звонок жил над навигацией: экран
 * сворачивается в плашку и не рвёт соединение при переходах.
 */
export default function GlobalCallOverlay() {
  const { phase } = useCall();
  if (phase === "idle") return null;
  return (
    <Suspense fallback={null}>
      <CallOverlayContent />
    </Suspense>
  );
}

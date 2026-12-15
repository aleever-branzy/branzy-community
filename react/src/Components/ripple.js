/** Растекание от точки нажатия внутри layer. onDone — после затухания или dispose. */
export function startRipple(layer, event, onDone) {
  if (typeof layer.animate !== "function") return null;
  const rect = layer.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
  const node = document.createElement("span");
  node.className = "absolute rounded-full bg-black/[0.06] dark:bg-white/[0.10]";
  Object.assign(node.style, {
    left: `${x - radius}px`,
    top: `${y - radius}px`,
    width: `${radius * 2}px`,
    height: `${radius * 2}px`,
    transform: "scale(0)",
  });
  layer.appendChild(node);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const grow = node.animate(
    [{ transform: "scale(0)" }, { transform: "scale(1)" }],
    {
      duration: reducedMotion ? 0 : 280,
      easing: "cubic-bezier(0.33, 1, 0.68, 1)",
      fill: "forwards",
    },
  );
  const pointerId = event.pointerId;
  let fade = null;
  let disposed = false;

  function removeListeners() {
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("pointercancel", release, true);
    window.removeEventListener("blur", finish);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    removeListeners();
    grow.cancel();
    fade?.cancel();
    node.remove();
    onDone?.();
  }
  function finish() {
    if (disposed || fade) return;
    removeListeners();
    fade = node.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration: reducedMotion ? 0 : 180, fill: "forwards" },
    );
    fade.onfinish = dispose;
  }
  function release(releaseEvent) {
    if (releaseEvent.pointerId === pointerId) finish();
  }

  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
  window.addEventListener("blur", finish);
  return { finish, dispose };
}

const CONTROLS = "button, a, input, select, textarea, label, [role='button'], [role='checkbox'], [role='presentation']";

/** Нажатие на саму строку, а не на её кнопки и не на всплывающие окна из портала. */
export function isRowPress(event) {
  if (!event.currentTarget.contains(event.target)) return false;
  const control = event.target.closest(CONTROLS);
  return !control || !event.currentTarget.contains(control);
}

/**
 * onPointerDown для строки таблицы. Слой кладётся в host (позиционированный элемент) поверх строки:
 * в <tr> свой слой вставить нельзя, а overflow-hidden на строке обрезал бы всплывающие названия.
 * Кнопка с data-opens-task открывает задачу, поэтому растекание идёт и от неё.
 */
export function rippleRow(event, host = event.currentTarget) {
  if (event.defaultPrevented || event.button !== 0 || event.isPrimary === false || !host) return;
  if (!isRowPress(event) && !event.target.closest("[data-opens-task]")) return;
  const row = event.currentTarget;
  const rowRect = row.getBoundingClientRect();
  const hostRect = host.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.className = "pointer-events-none absolute overflow-hidden";
  Object.assign(layer.style, {
    left: `${rowRect.left - hostRect.left - host.clientLeft}px`,
    top: `${rowRect.top - hostRect.top - host.clientTop}px`,
    width: `${rowRect.width}px`,
    height: `${rowRect.height}px`,
    zIndex: 1,
  });
  host.appendChild(layer);

  const ripple = startRipple(layer, event, () => {
    row.removeEventListener("pointerleave", ripple.finish);
    row.removeEventListener("contextmenu", ripple.finish);
    layer.remove();
  });
  if (!ripple) {
    layer.remove();
    return;
  }
  row.addEventListener("pointerleave", ripple.finish);
  row.addEventListener("contextmenu", ripple.finish);
}

// Orange dot (🟠) prefix on the browser-tab title to signal "there's an unread
// update on the page". Driven as a pure derivation of the unread total (see
// AppRouter), so this util only needs an on/off switch.
//
// The title is also changed by other parts of the app (task views, onboarding),
// so we keep a MutationObserver that re-asserts the prefix after external title
// changes while the badge is on.

const DOT = "🟠 "; // orange dot emoji + space

let shown = false;
let observer = null;
let applying = false; // guards against reacting to our own title writes

function stripPrefix(title) {
  const t = title || "";
  return t.indexOf(DOT) === 0 ? t.slice(DOT.length) : t;
}

function applyTitle() {
  if (typeof document === "undefined") return;
  const current = document.title || "";
  const base = stripPrefix(current);
  const next = shown ? DOT + base : base;
  if (next === current) return;
  applying = true;
  document.title = next;
  applying = false;
}

function ensureObserver() {
  if (observer || typeof document === "undefined") return;
  const titleEl = document.querySelector("title");
  if (!titleEl) return;
  try {
    observer = new MutationObserver(function () {
      if (applying) return;
      // Re-assert (or strip) the prefix after someone else changed the title.
      applyTitle();
    });
    observer.observe(titleEl, { childList: true });
  } catch (e) {
    observer = null;
  }
}

export function setTitleBadge(show) {
  shown = Boolean(show);
  ensureObserver();
  applyTitle();
}

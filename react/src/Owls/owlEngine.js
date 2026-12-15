// Сцена совят: свой слой поверх интерфейса, который не ловит клики и не мешает
// скроллу (pointer-events: none). Площадки — настоящие элементы [data-owl-task];
// их положение читается каждый кадр, поэтому совята едут вместе со списком.
import { STYLES, perchPoint, planRoute } from "./route";
import { OWL_HEIGHT, OWL_WIDTH, PAPER_SVG, PLANE_SVG, owlSvg } from "./sprites";

export const TASK_SELECTOR = "[data-owl-task]";

export function taskIdsOf(element) {
  return String(element.getAttribute("data-owl-task")).split(",").map(Number).filter(Boolean);
}

export function visiblePerches() {
  return Array.from(document.querySelectorAll(TASK_SELECTOR)).filter(function (element) {
    const r = element.getBoundingClientRect();
    return r.width > 40 && r.height > 8 && r.top > 40 && r.top < window.innerHeight - 20 && r.left >= 0 && r.left < window.innerWidth - 40;
  });
}

// Закрытые панели (например, список проектов) остаются в DOM с aria-modal:
// открытой считается только та, что действительно на экране.
function shown(dialog) {
  if (dialog.closest('[aria-hidden="true"]')) return false;
  const r = dialog.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
}

// Модалка или окно задачи: совята замирают и прячутся.
function windowOpen() {
  return document.hidden
    || document.body.style.overflow === "hidden"
    || /[?&]task=/.test(window.location.search)
    || Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some(shown);
}

function node(layer, html, style) {
  const element = document.createElement("div");
  element.innerHTML = html;
  element.style.cssText = "position:absolute;left:0;top:0;will-change:transform;" + (style || "");
  layer.appendChild(element);
  return element;
}

const inOut = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

// hunt раздаёт задачи (см. createHunt), совят всегда трое.
// onDeliver(problem) вызывается, когда самолётик долетел.
export function runOwls({ hunt, onDeliver, onDone }) {
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:40;";
  document.body.appendChild(layer);

  let clock = 0;
  let last = performance.now();
  let frame = 0;
  const tweens = new Set();

  // Один кадровый цикл на всю сцену: пока открыто окно, время стоит.
  function tick(now) {
    const hidden = windowOpen();
    layer.style.visibility = hidden ? "hidden" : "visible";
    if (!hidden) clock += Math.min(64, now - last);
    last = now;
    tweens.forEach(function (tween) {
      const t = Math.min(1, (clock - tween.from) / tween.duration);
      tween.draw(t);
      if (t >= 1) { tweens.delete(tween); tween.resolve(); }
    });
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  function animate(duration, draw) {
    return new Promise(function (resolve) { tweens.add({ from: clock, duration, draw, resolve }); });
  }

  // Точка на площадке; если элемент убрали из DOM, остаётся последняя известная.
  function anchor(element, fraction) {
    let known = perchPoint(element.getBoundingClientRect(), fraction);
    return function () {
      if (element.isConnected) known = perchPoint(element.getBoundingClientRect(), fraction);
      return known;
    };
  }

  // Площадка ушла под шапку или за край списка — совёнка там не видно.
  function covered(element) {
    if (!element.isConnected) return true;
    const r = element.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12));
    return !hit || !element.contains(hit);
  }

  async function patrol(order) {
    const kind = Object.keys(STYLES)[order % 3];
    const style = STYLES[kind];
    const owl = node(layer, owlSvg(kind), "width:" + OWL_WIDTH + "px;height:" + OWL_HEIGHT + "px;");
    const svg = owl.firstChild;
    const pose = function (name) {
      svg.querySelectorAll("[data-pose]").forEach(function (g) { g.style.display = g.dataset.pose === name ? "" : "none"; });
    };
    // sink — насколько совёнок утонул в задаче (0…1).
    const place = function (point, sink, flip, tilt) {
      owl.style.transform = "translate(" + (point.x - OWL_WIDTH / 2) + "px," + (point.y - OWL_HEIGHT + sink * OWL_HEIGHT) + "px) scaleX(" + (flip ? -1 : 1) + ") rotate(" + (tilt || 0) + "deg)";
      owl.style.clipPath = sink ? "inset(0 0 " + sink * 100 + "% 0)" : "";
    };
    const jump = async function (from, to, arc, perch) {
      const a = from();
      const b = to();
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      pose("jump");
      await animate((260 + length * 1.3) / style.speed, function (t) {
        const s = from();
        const e = to();
        const lift = 4 * t * (1 - t) * (arc + Math.max(0, s.y - e.y) * 0.15);
        place({ x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t - lift }, 0, e.x < s.x, (t - 0.5) * 14);
        if (perch) owl.style.opacity = t > 0.8 && covered(perch) ? "0" : "1";
      });
      pose("sit");
      place(to(), 0, b.x < a.x);
    };
    const wait = function (duration, at, perch, sink) {
      return animate(duration, function () {
        if (at) place(at(), sink || 0, false);
        if (perch) owl.style.opacity = covered(perch) ? "0" : "1";
      });
    };

    // Появление из-за края: слева, снизу или справа — у каждого своё.
    const entries = [
      { x: -OWL_WIDTH, y: window.innerHeight * 0.8 },
      { x: window.innerWidth * (0.25 + Math.random() * 0.5), y: window.innerHeight + OWL_HEIGHT },
      { x: window.innerWidth + OWL_WIDTH, y: window.innerHeight * 0.6 },
    ];
    const entry = entries[order % 3];
    let here = function () { return entry; };
    place(entry, 0, false);
    pose("sit");
    await wait(order * 900 + Math.random() * 400);

    let job;
    while (!stopped && (job = hunt.next(order))) {
      await visit(job);
      hunt.release(job);
    }

    async function visit({ element, problem }) {
    owl.style.opacity = "1";
    const perches = visiblePerches();
    if (!perches.includes(element)) perches.push(element);
    const rects = perches.map(function (p) { return p.getBoundingClientRect(); });
    const route = planRoute(here(), perches.indexOf(element), rects, style);
    let target = here;
    for (const step of route) {
      target = anchor(perches[step.index], step.fraction);
      await jump(here, target, style.arc, perches[step.index]);
      here = target;
      await wait(style.pause * (0.5 + Math.random()), here, perches[step.index]);
    }

    // Залезает в задачу и роется: изнутри торчат уши и летят клочки.
    pose("sit");
    await animate(420, function (t) { place(here(), inOut(t) * 0.82, false); });
    pose("sit");
    for (let i = 0; i < (problem ? 3 : 2); i += 1) {
      const bit = node(layer, "", "width:5px;height:5px;background:#fff;border:1px solid #94a3b8;");
      const dx = (Math.random() - 0.5) * 90;
      animate(620, function (t) {
        const p = here();
        bit.style.transform = "translate(" + (p.x + dx * t) + "px," + (p.y - 46 * 4 * t * (1 - t)) + "px) rotate(" + t * 420 + "deg)";
        bit.style.opacity = covered(element) ? 0 : 1 - t * t;
      }).then(function () { bit.remove(); });
      await animate(460, function (t) {
        const wiggle = { x: here().x + Math.sin(t * Math.PI * 4) * 5, y: here().y };
        place(wiggle, 0.82, false, Math.sin(t * Math.PI * 4) * 8);
        owl.style.opacity = covered(element) ? "0" : "1";
      });
    }
    await animate(380, function (t) { place(here(), 0.82 * (1 - inOut(t)), false); });

    if (problem) {
      const paper = node(layer, PAPER_SVG);
      await animate(700, function (t) {
        const p = here();
        const up = Math.min(1, t * 2);
        paper.style.transform = "translate(" + (p.x + 8) + "px," + (p.y - 14 - up * (OWL_HEIGHT - 4)) + "px) scale(" + (0.3 + up * 0.7) + ")";
      });
      paper.innerHTML = PLANE_SVG;
      const from = { x: here().x, y: here().y - OWL_HEIGHT - 10 };
      // Туда, где стоит общая панель уведомлений: правый нижний угол.
      const to = { x: window.innerWidth - 180, y: window.innerHeight - 90 - order * 30 };
      await animate(1100, function (t) {
        const k = inOut(t);
        const x = from.x + (to.x - from.x) * k;
        const y = from.y + (to.y - from.y) * k - Math.sin(t * Math.PI) * 70;
        const tilt = (Math.atan2(to.y - from.y - Math.cos(t * Math.PI) * 220, to.x - from.x || 1) * 180) / Math.PI;
        paper.style.transform = "translate(" + x + "px," + y + "px) rotate(" + tilt + "deg)";
      });
      paper.remove();
      onDeliver({ ...problem, owl: kind });
    } else {
      await nothing(element);
    }
    }

    // Пусто: оглядывается по сторонам со знаком вопроса и бежит дальше.
    async function nothing(element) {
      const mark = node(layer, "?", "font:700 18px/1 ui-monospace,monospace;color:#64748b;text-shadow:0 1px 0 #fff;");
      await animate(900, function (t) {
        const p = here();
        place(p, 0, t > 0.33 && t < 0.66);
        const shown = covered(element) ? "0" : "1";
        owl.style.opacity = shown;
        mark.style.opacity = shown;
        mark.style.transform = "translate(" + (p.x - 5) + "px," + (p.y - OWL_HEIGHT - 18 - Math.sin(t * Math.PI) * 6) + "px)";
      });
      mark.remove();
    }

    // Уходит за ближайший боковой край.
    const exit = { x: here().x < window.innerWidth / 2 ? -OWL_WIDTH * 2 : window.innerWidth + OWL_WIDTH * 2, y: window.innerHeight * 0.85 };
    owl.style.opacity = "1";
    await jump(here, function () { return exit; }, style.arc + 40);
    owl.remove();
  }

  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    tweens.clear();
    layer.remove();
  }
  Promise.all([0, 1, 2].map(patrol)).then(function () { stop(); if (onDone) onDone(); });
  return stop;
}

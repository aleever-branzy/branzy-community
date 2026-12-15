// Маршрут совёнка по строчкам, карточкам и ячейкам. Чистая математика без DOM:
// площадки — прямоугольники { left, top, width, height } в координатах окна.

// У каждого совёнка свой характер: как далеко прыгает, насколько высоко,
// сколько оглядывается и куда приземляется на площадке.
export const STYLES = {
  hopper: { reach: 150, arc: 34, speed: 0.95, pause: 90, spread: 0.7 }, // частые мелкие прыжки
  leaper: { reach: 380, arc: 110, speed: 1.15, pause: 260, spread: 0.3 }, // редкие высокие
  scout: { reach: 240, arc: 56, speed: 0.8, pause: 620, spread: 0.9 }, // петляет и оглядывается
};

export function perchPoint(rect, fraction) {
  return { x: rect.left + rect.width * fraction, y: rect.top };
}

function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// Возвращает [{ index, fraction }] — площадки по порядку, последняя всегда цель.
export function planRoute(start, targetIndex, rects, style, random = Math.random) {
  const landing = function () { return 0.5 + (random() - 0.5) * style.spread; };
  const goal = { index: targetIndex, fraction: landing() };
  const goalPoint = perchPoint(rects[targetIndex], goal.fraction);
  const points = rects.map(function (rect) { return perchPoint(rect, landing()); });
  const fractions = points.map(function (point, i) { return rects[i].width ? (point.x - rects[i].left) / rects[i].width : 0.5; });
  const used = new Set([targetIndex]);
  const route = [];
  let here = start;
  while (route.length < 14 && distance(here, goalPoint) > style.reach) {
    const left = distance(here, goalPoint);
    // Подходят только площадки в пределах прыжка, которые приближают к цели.
    const options = [];
    points.forEach(function (point, index) {
      const hop = distance(here, point);
      if (used.has(index) || hop > style.reach || hop < 24) return;
      const gain = left - distance(point, goalPoint);
      if (gain > 12) options.push({ index, point, gain });
    });
    options.sort(function (a, b) { return b.gain - a.gain; });
    let next = options[Math.floor(random() * Math.min(3, options.length))];
    if (!next) {
      // До ближайшей ступеньки дальше обычного прыжка (например, из-за края экрана):
      // берём самую близкую из тех, что всё-таки ведут к цели.
      points.forEach(function (point, index) {
        const hop = distance(here, point);
        if (used.has(index) || left - distance(point, goalPoint) <= 12) return;
        if (!next || hop < next.hop) next = { index, point, hop };
      });
    }
    if (!next) break;
    used.add(next.index);
    route.push({ index: next.index, fraction: fractions[next.index] });
    here = next.point;
  }
  route.push(goal);
  return route;
}

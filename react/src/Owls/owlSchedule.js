// Кто и когда: частота по проектам, отложенные задачи и раздача целей совятам.
const RUN_KEY = "branzy.owls.runs";
const SNOOZE_KEY = "branzy.owls.snoozed";
const SNOOZE_DAYS = 7;

export function today(now = new Date()) {
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватный режим */ }
}

const HOURS = { hour: 1, "4h": 4 };
const DAYS = { day: 1, "3days": 3, week: 7 };

// Пора ли совятам в этот проект. «Раз в день» и реже считаем по календарным дням.
export function isDue(last, frequency, now = new Date()) {
  if (frequency === "off") return false;
  if (!last) return true;
  if (HOURS[frequency]) return now.getTime() - last >= HOURS[frequency] * 3600000;
  const midnight = function (date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(); };
  return Math.round((midnight(now) - midnight(new Date(last))) / 86400000) >= (DAYS[frequency] || 1);
}

export function lastRun(projectId) {
  return read(RUN_KEY, {})[projectId] || 0;
}

export function rememberRun(projectIds, now = Date.now()) {
  const saved = read(RUN_KEY, {});
  projectIds.forEach(function (id) { saved[id] = now; });
  write(RUN_KEY, saved);
}

export function snooze(taskId) {
  const saved = read(SNOOZE_KEY, {});
  saved[taskId] = Date.now() + SNOOZE_DAYS * 86400000;
  write(SNOOZE_KEY, saved);
}

export function actionable(items) {
  const snoozed = read(SNOOZE_KEY, {});
  return items.filter(function (item) { return !(snoozed[item.taskId] > Date.now()); });
}

// На одну находку два промаха. Порядок внутри тройки случайный.
const ROUND = [false, false, true];

// Охота: пока есть ненайденные проблемы, совята берут следующую задачу, чаще
// всего пустую. next(order) → { element, problem } или null — совёнку пора
// домой; release освобождает задачу для других.
export function createHunt(problems, getPerches, idsOf, random = Math.random) {
  const pending = problems.slice();
  const busy = new Set();
  const searched = new Set();
  const gaveUp = new Set(); // кто уже сделал прощальный заход, когда видимых проблем нет
  let bag = [];

  function take(list) {
    return list[Math.floor(random() * list.length)];
  }

  function next(order) {
    if (!pending.length) return null;
    const perches = getPerches();
    const found = [];
    pending.forEach(function (problem) {
      const element = perches.find(function (p) { return !busy.has(p) && idsOf(p).includes(problem.taskId); });
      if (element) found.push({ problem, element });
    });
    const empty = perches.filter(function (p) {
      return !busy.has(p) && !pending.some(function (problem) { return idsOf(p).includes(problem.taskId); });
    });
    // Сначала те, куда ещё не лазили; кончились — можно и по второму разу.
    const fresh = empty.filter(function (p) { return !searched.has(p); });
    const decoys = fresh.length ? fresh : empty;
    let job = null;
    if (!found.length) {
      if (decoys.length && !gaveUp.has(order)) {
        gaveUp.add(order);
        job = { problem: null, element: take(decoys) };
      }
    } else {
      if (!bag.length) bag = ROUND.slice();
      const lucky = bag.splice(Math.floor(random() * bag.length), 1)[0];
      if (lucky || !decoys.length) {
        job = take(found);
        pending.splice(pending.indexOf(job.problem), 1);
      } else {
        job = { problem: null, element: take(decoys) };
      }
    }
    if (job) { busy.add(job.element); searched.add(job.element); }
    return job;
  }

  return {
    next,
    release: function (job) { busy.delete(job.element); },
    // Что так и не нашли: задачи за пределами экрана.
    rest: function () { return pending.splice(0); },
  };
}

// Правила мини-игры в шапке «Сегодня»: робот бежит, препятствия надо перепрыгивать.
// Здесь только состояние и физика, отрисовка — в GreetingRunner.jsx.
export const GROUND = 174; // линия земли от верха шапки, px
export const ROBOT = { x: 44, width: 30, height: 39 };
export const OBSTACLES = {
  cactus: { width: 21, height: 33 },
  cacti: { width: 39, height: 33 },
  tall: { width: 21, height: 42 },
  giant: { width: 21, height: 69 }, // берётся только долгим прыжком
  bug: { width: 27, height: 18 },
  // alt — высота над землёй. Паук висит на нити: под ним пробегают, прыжок в него проигрывает.
  spider: { width: 27, height: 18, alt: 52 },
};
const GROUND_KINDS = ["cactus", "cacti", "tall", "bug"];
// Паук над кактусом: низкий пропускает только короткий прыжок, под высоким нужен долгий.
const COMBOS = [
  { kinds: ["cactus", "cacti", "tall"], alt: 110 },
  { kinds: ["giant"], alt: 150 },
];
const GRAVITY = 1900;
// Прыжок начинается низким; если кнопку держат дольше HOLD, добирает высоту до полной.
const LOW_PEAK = 64;
const HIGH_PEAK = 120;
const HOLD = 0.12;
const START_SPEED = 280;
const MAX_SPEED = 600;
const ACCELERATION = 12; // px/с за секунду
const SPIDER_SCORE = 100; // с этого счёта появляются пауки
const DOUBLE_SCORE = 200; // с этого счёта — двойные препятствия
const COMBO_SCORE = 150; // с этого счёта — пауки над кактусами
const DOUBLE_GAP = 0.84; // секунды между парой: чуть дольше прыжка
const JUMP_BUFFER = 0.12; // нажатие чуть раньше приземления тоже засчитывается

export function createGame() {
  // Робот выбегает из-за левого края, поэтому первое препятствие не сразу.
  return { time: 0, distance: 0, speed: START_SPEED, robotX: -ROBOT.width, lift: 0, velocity: 0, buffered: 0, held: false, rising: false, airTime: 0, obstacles: [], nextIn: 320, over: false };
}

export function jump(game) {
  if (game.over) return;
  game.buffered = JUMP_BUFFER;
  game.held = true;
}

export function release(game) {
  game.held = false;
  // Отпустили до порога — прыжок остаётся низким, повторное нажатие в воздухе его не поднимет.
  if (game.lift > 0) game.rising = false;
}

export function score(game) {
  return Math.floor(game.distance / 25);
}

export function step(game, dt, width, random = Math.random) {
  if (game.over) return;
  game.time += dt;
  // На узком экране потолок ниже: иначе препятствие не успеть разглядеть.
  const maxSpeed = Math.min(MAX_SPEED, Math.max(420, width * 1.2));
  game.speed = Math.min(maxSpeed, game.speed + ACCELERATION * dt);
  game.distance += game.speed * dt;
  game.robotX = Math.min(ROBOT.x, game.robotX + 180 * dt);

  if (game.buffered > 0 && game.lift === 0) {
    game.velocity = Math.sqrt(2 * GRAVITY * LOW_PEAK);
    game.buffered = 0;
    game.rising = true;
    game.airTime = 0;
  }
  game.buffered = Math.max(0, game.buffered - dt);
  if (game.lift > 0 || game.velocity > 0) {
    game.airTime += dt;
    if (game.rising && game.airTime >= HOLD) {
      if (game.held) game.velocity = Math.sqrt(2 * GRAVITY * (HIGH_PEAK - game.lift));
      game.rising = false;
    }
    game.velocity -= GRAVITY * dt;
    game.lift = Math.max(0, game.lift + game.velocity * dt);
    if (game.lift === 0) game.velocity = 0;
  }

  game.obstacles.forEach(function (item) { item.x -= game.speed * dt; });
  game.obstacles = game.obstacles.filter(function (item) { return item.x + OBSTACLES[item.kind].width > 0; });
  game.nextIn -= game.speed * dt;
  if (game.nextIn <= 0) {
    const pick = function () { return GROUND_KINDS[Math.floor(random() * GROUND_KINDS.length)]; };
    const points = score(game);
    let pairGap = 0;
    if (points >= COMBO_SCORE && random() < 0.3) {
      const combo = COMBOS[Math.floor(random() * COMBOS.length)];
      const kind = combo.kinds[Math.floor(random() * combo.kinds.length)];
      game.obstacles.push({ kind, x: width });
      game.obstacles.push({ kind: "spider", x: width + (OBSTACLES[kind].width - OBSTACLES.spider.width) / 2, alt: combo.alt });
    } else if (points >= SPIDER_SCORE && random() < 0.25) {
      game.obstacles.push({ kind: "spider", x: width });
    } else {
      game.obstacles.push({ kind: pick(), x: width });
      if (points >= DOUBLE_SCORE && random() < 0.25) {
        pairGap = game.speed * DOUBLE_GAP;
        game.obstacles.push({ kind: pick(), x: width + pairGap });
      }
    }
    // Промежуток не меньше длины прыжка: после приземления всегда есть время на следующий.
    game.nextIn = pairGap + game.speed * (0.9 + random() * 0.8);
  }

  // Хитбокс чуть меньше спрайта: касание краем не должно считаться проигрышем.
  const inset = 4;
  game.over = game.obstacles.some(function (item) {
    const size = OBSTACLES[item.kind];
    const across = item.x + inset < game.robotX + ROBOT.width - inset
      && item.x + size.width - inset > game.robotX + inset;
    // Паука нельзя перепрыгнуть: нить тянется до самого верха.
    if (size.alt) return across && game.lift + ROBOT.height - inset > (item.alt || size.alt) + inset;
    return across && game.lift < size.height - inset;
  });
}

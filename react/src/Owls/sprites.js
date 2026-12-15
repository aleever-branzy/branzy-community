// Совята: один символ — один пиксель. # контур, b тело, l грудка, w глаз, e зрачок,
// n клюв и лапы. Три цвета — три совёнка.
const BODY = [
  ".##......##.",
  ".#b######b#.",
  "#bbbbbbbbbb#",
  "#wwwbbbbwww#",
  "#wewbnnbwew#",
  "#wwwbnnbwww#",
];
const BELLY = [
  "#bbllllllbb#",
  "#bbllllllbb#",
  ".#bllllllb#.",
  "..########..",
];
const SIT = BODY.concat(BELLY, ["..nn....nn.."]);
const JUMP = BODY.concat([
  "#bbllllllbb#",
  "#bbllllllbb#",
  ".#bllllllb#.",
  "..########..",
  "...n....n...",
]);
const PALETTES = {
  hopper: { "#": "#5b2a18", b: "#d97757", l: "#f6e3d0", w: "#ffffff", e: "#2b140c", n: "#f2a93b" },
  leaper: { "#": "#1e2a5a", b: "#6b8cf0", l: "#dbe4ff", w: "#ffffff", e: "#101a3d", n: "#f2a93b" },
  scout: { "#": "#12433a", b: "#3fae8f", l: "#d5f3ea", w: "#ffffff", e: "#08251f", n: "#f2a93b" },
};
export const PIXEL = 3;
export const OWL_WIDTH = 12 * PIXEL;
export const OWL_HEIGHT = BODY.length * PIXEL + 5 * PIXEL;

function group(rows, colors, pose) {
  let rects = "";
  rows.forEach(function (row, y) {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== ".") rects += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="' + colors[row[x]] + '"/>';
    }
  });
  return '<g data-pose="' + pose + '">' + rects + "</g>";
}

// Крылья на время полёта: левое в двух положениях, правое — его отражение.
// col — где начинается рисунок относительно тела (левее нулевого столбца).
const WINGS = {
  up: { col: -3, row: 3, rows: ["#..", "b#.", ".b#"] },
  down: { col: -3, row: 6, rows: [".b#", "b#.", "#.."] },
};

function wings(colors, name) {
  const wing = WINGS[name];
  let left = "";
  wing.rows.forEach(function (row, y) {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== ".") left += '<rect x="' + (wing.col + x) + '" y="' + (wing.row + y) + '" width="1" height="1" fill="' + colors[row[x]] + '"/>';
    }
  });
  return '<g class="owl-wing-' + name + '">' + left + '<g transform="matrix(-1 0 0 1 12 0)">' + left + "</g></g>";
}

// Два кадра по очереди; крылья выходят за габарит, поэтому overflow: visible.
const FLAP = "<style>.owl-wing-up,.owl-wing-down{animation:owl-flap .22s steps(1) infinite}.owl-wing-down{animation-delay:-.11s}@keyframes owl-flap{0%{opacity:1}50%{opacity:0}}</style>";

// Сидящий совёнок вместо аватарки в панели уведомлений.
export function owlAvatar(kind) {
  return '<svg width="36" height="33" viewBox="0 0 12 11" shape-rendering="crispEdges">' + group(SIT, PALETTES[kind] || PALETTES.hopper, "sit") + "</svg>";
}

export function owlSvg(kind) {
  const colors = PALETTES[kind];
  return '<svg width="' + OWL_WIDTH + '" height="' + OWL_HEIGHT + '" viewBox="0 0 12 11" overflow="visible" shape-rendering="crispEdges">'
    + FLAP + group(SIT, colors, "sit")
    + '<g data-pose="jump">' + wings(colors, "up") + wings(colors, "down") + "</g>"
    + group(JUMP, colors, "jump") + "</svg>";
}

export const PAPER_SVG = '<svg width="18" height="21" viewBox="0 0 6 7" shape-rendering="crispEdges"><path fill="#fff" stroke="#64748b" stroke-width=".4" d="M0 0h4l2 2v5H0z"/><path fill="#94a3b8" d="M1 2h2v.7H1zM1 3.5h4v.7H1zM1 5h3v.7H1z"/></svg>';
export const PLANE_SVG = '<svg width="34" height="24" viewBox="0 0 34 24"><path d="M2 3L33 12 2 21l6-9z" fill="#fff" stroke="#64748b" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 12h25" stroke="#94a3b8" stroke-width="1.5"/></svg>';

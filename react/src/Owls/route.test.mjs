import test from "node:test";
import assert from "node:assert/strict";
import { STYLES, planRoute } from "./route.js";

const rows = Array.from({ length: 12 }, (_, i) => ({ left: 100, top: 600 - i * 50, width: 600, height: 48 }));
const fixed = () => 0.5;

test("route climbs row by row and ends at the target", () => {
  const route = planRoute({ x: 0, y: 700 }, 11, rows, STYLES.hopper, fixed);
  assert.equal(route.at(-1).index, 11);
  assert.ok(route.length > 3);
});

test("different styles take different routes", () => {
  const start = { x: 0, y: 700 };
  assert.ok(planRoute(start, 11, rows, STYLES.hopper, fixed).length > planRoute(start, 11, rows, STYLES.leaper, fixed).length);
});

test("no stepping stones: jumps straight to the target", () => {
  assert.deepEqual(planRoute({ x: 0, y: 700 }, 0, [rows[11]], STYLES.hopper, fixed), [{ index: 0, fraction: 0.5 }]);
});

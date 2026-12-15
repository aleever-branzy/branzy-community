import test from "node:test";
import assert from "node:assert/strict";
import { createHunt, isDue } from "./owlSchedule.js";

const perches = Array.from({ length: 10 }, (_, i) => ({ ids: [i + 1] }));
const idsOf = (p) => p.ids;
const problems = [1, 2, 3, 4, 5, 6, 7].map((taskId) => ({ taskId }));

function run(hunt) {
  const jobs = [];
  for (let order = 0, idle = 0; idle < 3 && jobs.length < 60; order = (order + 1) % 3) {
    const job = hunt.next(order);
    if (!job) { idle += 1; continue; }
    idle = 0;
    jobs.push(job);
    hunt.release(job);
  }
  return jobs;
}

test("owls keep going until every problem is found, with empty searches in between", () => {
  const jobs = run(createHunt(problems, () => perches, idsOf, () => 0.3));
  assert.deepEqual(jobs.filter((j) => j.problem).map((j) => j.problem.taskId).sort(), [1, 2, 3, 4, 5, 6, 7]);
});

test("two misses for every find", () => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const jobs = run(createHunt(problems, () => perches, idsOf));
    const finds = jobs.filter((j) => j.problem).length;
    const misses = jobs.length - finds;
    assert.equal(finds, 7);
    assert.ok(misses >= 12 && misses <= 14, String(misses));
  }
});

test("off-screen problems stay in the rest", () => {
  const hunt = createHunt(problems, () => perches.slice(0, 2), idsOf, () => 0.9);
  run(hunt);
  assert.deepEqual(hunt.rest().map((p) => p.taskId), [3, 4, 5, 6, 7]);
});

test("one header holding several tasks is searched again for each", () => {
  const header = { ids: [1, 2, 3] };
  const jobs = run(createHunt(problems.slice(0, 3), () => [header], idsOf));
  assert.equal(jobs.filter((j) => j.problem).length, 3);
});

test("each frequency decides when the owls are due again", () => {
  const now = new Date(2026, 11, 14, 9, 0);
  const at = (day, hour) => new Date(2026, 11, day, hour, 0).getTime();
  assert.ok(isDue(0, "week", now));
  assert.ok(!isDue(0, "off", now));
  assert.ok(isDue(at(13, 23), "day", now) && !isDue(at(14, 1), "day", now));
  assert.ok(isDue(at(14, 8), "hour", now) && !isDue(at(14, 8), "4h", now));
  assert.ok(isDue(at(11, 20), "3days", now) && !isDue(at(12, 1), "3days", now));
});

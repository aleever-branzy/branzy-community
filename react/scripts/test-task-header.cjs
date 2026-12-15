const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { buildSync } = require('esbuild');

function loadSource(relativePath) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { outputFiles } = buildSync({ entryPoints: [filename], bundle: true, platform: 'node',
    packages: 'external', format: 'cjs', write: false });
  const module = new Module(filename, moduleParent);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(path.dirname(filename));
  module._compile(outputFiles[0].text, filename);
  return module.exports;
}
const moduleParent = module;
const { normalizeTaskPriority, TASK_PRIORITIES } = loadSource('src/utils/taskPriority.js');
const { getTaskStatusProgress, getTaskTimeProgress, isFinishedTaskColumn } = loadSource('src/Project/Task/taskProgress.js');
const { normalizeTaskColumns, rememberTaskColumns } = loadSource('src/Project/Task/taskColumnsStore.js');
const date = (day) => new Date(2026, 9, day);
const board = [
  { column_id: 40, name: 'Done', order: 70, type: 'finish' },
  { column_id: 10, name: 'Queued', order: 10, type: null },
  { column_id: 90, name: 'Archived', order: 100, type: null },
  { column_id: 30, name: 'Review', order: 60, type: null },
  { column_id: 20, name: 'Doing', order: 25, type: null },
];

test('priority is mandatory, including legacy unset and socket object values', () => {
  assert.deepEqual(TASK_PRIORITIES, [1, 2, 3, 4]);
  for (const value of [undefined, null, 0, 'none', '', 'invalid', 5]) assert.equal(normalizeTaskPriority(value), 1);
  for (const [value, expected] of [[' low ', 1], ['2', 2], ['high', 3], [{ value: 4 }, 4]]) {
    assert.equal(normalizeTaskPriority(value), expected);
  }
});
test('progress follows ordered stages up to finish, decreases on a move back and clamps after finish', () => {
  const columns = normalizeTaskColumns(board);
  assert.deepEqual([10, 20, 30, 40, 90].map((id) => getTaskStatusProgress(columns, id)), [0, 1/3, 2/3, 1, 1]);
  assert.equal(getTaskStatusProgress(columns, '20'), 1/3);
  assert.equal(getTaskStatusProgress(columns, 999), 0);
  assert.equal(getTaskStatusProgress(columns.filter((column) => column.type !== 'finish'), 30), 0);
  assert.equal(getTaskStatusProgress([{ id: 1, order: 0, type: 'finished' }], 1), 1);
  assert.equal(isFinishedTaskColumn(null), false);
});
test('board metadata retains type and ordering without a network request', () => {
  const columns = normalizeTaskColumns(board);
  assert.deepEqual(columns.map((column) => column.id), [10, 20, 30, 40, 90]);
  assert.equal(columns[0].type, null); // known active column, unlike missing metadata
  assert.equal(normalizeTaskColumns([{ id: 1, name: 'Partial metadata' }])[0].type, undefined);
  assert.equal(normalizeTaskColumns([{ id: 1, column_type: 'finish', order_id: 3 }])[0].type, 'finish');
  const oldFetch = global.fetch;
  global.fetch = () => { throw new Error('Additional column request'); };
  try { rememberTaskColumns(5, board); rememberTaskColumns(5, board); } finally { global.fetch = oldFetch; }
});
test('time bar shrinks to zero on the due date and stays empty overdue', () => {
  const progress = [1, 3, 6, 10, 11].map((day) => getTaskTimeProgress(date(1), date(10), date(day)).remainingFraction);
  assert.deepEqual(progress, [1, 7/9, 4/9, 0, 0]);
  assert.equal(getTaskTimeProgress(date(1), date(10), date(11)).daysUntilDue, -1);
  assert.equal(getTaskTimeProgress(date(1), date(10), date(11)).remainingDays, 0);
});
test('time bar handles future starts and zero or reversed intervals', () => {
  assert.equal(getTaskTimeProgress(date(3), date(10), date(1)).remainingFraction, 1);
  assert.equal(getTaskTimeProgress(date(10), date(10), date(10)).remainingFraction, 0);
  assert.equal(getTaskTimeProgress(date(10), date(3), date(1)).remainingFraction, 0);
});
test('calendar days do not depend on hour of day', () => {
  const now = new Date(2026, 9, 3, 23, 59);
  assert.equal(getTaskTimeProgress(date(1), date(6), now).remainingDays, 3);
  assert.equal(getTaskTimeProgress(date(1), date(6), now).remainingFraction, 3/5);
});

'use strict';
// Clearing the task list: by scope, with undo, and the board's Completed column.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AppApi } = require('../src/core/api');

const fresh = async (o = {}) => { const api = await AppApi.create(o); api.setAi({ provider: 'off' }); return api; };
const openKeys = (api) => api.tasks.all({ includeHidden: true }).map((t) => t.key);

test('clear everything empties every tab, survives a reload of the list, and undo brings it all back', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'Mine one' });
  const b = api.taskAdd({ title: 'Waiting one', who: 'Dana' });
  const c = api.taskAdd({ title: 'Snoozed one' });
  const d = api.taskAdd({ title: 'Dismissed one' });
  api.taskSnooze(c, '2999-01-01');
  api.taskDismiss(d);
  const before = openKeys(api);
  assert.ok(before.length >= 4);
  const r = api.tasksClear({ scope: 'all' });
  assert.equal(r.cleared, before.length);
  assert.ok(r.batch);
  const l = api.tasksList();
  assert.equal(l.mine.length + l.waiting.length + l.snoozed.length + l.dismissed.length, 0);
  assert.equal(api.taskBoard().cards.length, 0, 'the board empties too');
  assert.equal(l.lastClear.n, before.length);
  assert.ok(!api.tasks.week().days.some((x) => x.tasks.length));
  // New work still shows up after a clear.
  const e = api.taskAdd({ title: 'Brand new' });
  assert.deepEqual(api.tasksList().mine.map((t) => t.key), [e]);
  const u = api.tasksUndoClear();
  assert.equal(u.restored, before.length);
  const back = api.tasksList();
  assert.ok(back.mine.some((t) => t.key === a));
  assert.ok(back.waiting.some((t) => t.key === b));
  assert.ok(back.snoozed.some((t) => t.key === c), 'snoozed tasks come back snoozed');
  assert.ok(back.dismissed.some((t) => t.key === d), 'dismissed tasks come back dismissed');
  assert.equal(back.lastClear, null, 'an undone clear is not offered again');
  assert.throws(() => api.tasksUndoClear(), /no clear to undo/);
});

test('clear by scope only touches that group', async () => {
  const api = await fresh();
  for (const k of openKeys(api)) api.taskDismiss(k);
  api.tasksClear({ scope: 'dismissed' });
  const a = api.taskAdd({ title: 'Mine' });
  const b = api.taskAdd({ title: 'Theirs', who: 'Sam' });
  assert.equal(api.tasksClear({ scope: 'waiting' }).cleared, 1);
  let l = api.tasksList();
  assert.deepEqual(l.mine.map((t) => t.key), [a]);
  assert.equal(l.waiting.length, 0);
  assert.equal(api.tasksClear({ scope: 'keys', keys: [a] }).cleared, 1);
  l = api.tasksList();
  assert.equal(l.mine.length, 0);
  assert.deepEqual(api.tasksClear({ scope: 'mine' }), { cleared: 0, batch: null, backup: null });
  assert.throws(() => api.tasksClear({ scope: 'bogus' }), /Pick which/);
  api.tasksUndoClear(); // the latest batch: just a
  assert.deepEqual(api.tasksList().mine.map((t) => t.key), [a]);
  assert.equal(api.tasksList().waiting.length, 0, 'older batches stay cleared');
  assert.ok(b);
});

test('clear completed empties the board column and keeps the tasks done', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'Finished thing' });
  api.taskDone(a);
  assert.ok(api.taskBoard().completed.some((x) => x.key === a));
  assert.ok(api.taskCompletedClear().cleared >= 1);
  assert.equal(api.taskBoard().completed.length, 0);
  assert.ok(!api.tasksList().mine.some((t) => t.key === a));
});

test('a backup is saved before clearing when there is a data folder', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-clear-'));
  const api = await fresh({ dataDir: dir });
  api.taskAdd({ title: 'Something' });
  const r = api.tasksClear({ scope: 'all' });
  assert.ok(r.backup && r.backup.endsWith('-before-clear-tasks.db'));
  assert.ok(fs.existsSync(path.join(dir, 'Backups', r.backup)));
});

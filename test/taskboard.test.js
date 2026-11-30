'use strict';
// Task board: buckets, cards with progress, labels, checklist, notes and start
// date, drag and drop, completed cards, and the charts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { AppApi } = require('../src/core/api');
const { addDays, today } = require('../src/core/util');

const fresh = async () => { const api = await AppApi.create({}); api.setAi({ provider: 'off' }); return api; };
const card = (api, key) => { const d = api.taskBoard(); return d.cards.find((c) => c.key === key) || d.completed.find((c) => c.key === key); };

test('task board: default buckets and labels, every open task is a card in the first bucket', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'Prep the Kroger review' });
  const d = api.taskBoard();
  assert.deepEqual(d.buckets.map((b) => b.name), ['To do', 'This week', 'Later']);
  assert.ok(d.labels.length >= 6 && d.labels.some((l) => l.name === 'Customer'));
  assert.equal(d.colors.length, 25);
  const listKeys = new Set(api.tasks.all().map((t) => t.key));
  assert.equal(d.cards.length, listKeys.size, 'the board shows the same tasks as the list');
  const c = d.cards.find((x) => x.key === a);
  assert.equal(c.bucket, d.buckets[0].id);
  assert.equal(c.progress, 'notStarted');
  assert.deepEqual(c.labels, []);
});

test('task board: card fields, labels follow renames, checklist and notes', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'Send revised Omni quote' });
  const d = api.taskBoard();
  const later = d.buckets[2].id;
  const lab = d.labels[0].id;
  let c = api.taskCardUpdate(a, { bucket: later, progress: 'inProgress', labels: [lab, 'nope', lab], notes: 'Use the Q4 price file', start: today(), checklist: [{ text: 'Check prices' }, { text: 'Get approval', done: true }, { text: '  ' }], showChecklist: true });
  assert.equal(c.bucket, later);
  assert.equal(c.progress, 'inProgress');
  assert.deepEqual(c.labels, [lab], 'unknown labels and repeats are dropped');
  assert.equal(c.notes, 'Use the Q4 price file');
  assert.equal(c.start, today());
  assert.equal(c.checklist.length, 2, 'blank checklist items are dropped');
  assert.equal(c.checkDone, 1);
  assert.ok(c.showChecklist);
  api.taskLabelUpdate(lab, { name: 'Key account' });
  assert.equal(api.taskBoard().labels.find((l) => l.id === lab).name, 'Key account');
  api.taskLabelDelete(lab);
  c = card(api, a);
  assert.deepEqual(c.labels, [], 'a deleted label leaves the card');
  const id = api.taskLabelAdd('Pricing');
  assert.ok(api.taskBoard().labels.some((l) => l.id === id && /^#[0-9a-f]{6}$/i.test(l.color)));
  assert.throws(() => api.taskCardUpdate(a, { bucket: 'gone' }), /bucket is gone/);
  // The list keeps working on the same task: date and priority set on the list show on the card.
  api.taskEdit(a, { due: addDays(today(), 1), priority: 'high' });
  c = card(api, a);
  assert.equal(c.due, addDays(today(), 1));
  assert.equal(c.priority, 'high');
});

test('task board: buckets add, rename, reorder, delete moves cards to the first bucket', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'Plan store visits' });
  const id = api.taskBucketAdd('Waiting on legal');
  assert.throws(() => api.taskBucketAdd(' '), /Name the bucket/);
  api.taskBucketRename(id, 'Legal');
  let d = api.taskBoard();
  assert.equal(d.buckets[3].name, 'Legal');
  api.taskCardUpdate(a, { bucket: id });
  api.taskBucketOrder([id, ...d.buckets.filter((b) => b.id !== id).map((b) => b.id)]);
  d = api.taskBoard();
  assert.equal(d.buckets[0].id, id);
  api.taskBucketDelete(id);
  d = api.taskBoard();
  assert.equal(d.buckets.length, 3);
  assert.equal(card(api, a).bucket, d.buckets[0].id);
  for (const b of d.buckets.slice(1)) api.taskBucketDelete(b.id);
  assert.throws(() => api.taskBucketDelete(api.taskBoard().buckets[0].id), /at least one bucket/);
});

test('task board: drag order within and across buckets, new cards go on top', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'A first task' });
  const b = api.taskAdd({ title: 'B second task' });
  const c = api.taskAdd({ title: 'C third task' });
  const d = api.taskBoard();
  const week = d.buckets[1].id;
  api.taskCardMove(c, week, [c]);
  api.taskCardMove(a, week, [c, a]);
  let cards = api.taskBoard().cards.filter((x) => x.bucket === week).map((x) => x.key);
  assert.deepEqual(cards, [c, a]);
  api.taskCardMove(a, null, [a, c]);
  cards = api.taskBoard().cards.filter((x) => x.bucket === week).map((x) => x.key);
  assert.deepEqual(cards, [a, c], 'reordered in place');
  assert.ok(api.db.get("SELECT id FROM task_events WHERE key=? AND action='up'", [a]), 'the drag is logged for learning');
  const n = api.taskCardAdd({ title: 'D typed into This week', bucket: week, labels: [d.labels[1].id] });
  const nc = card(api, n);
  assert.equal(nc.bucket, week);
  assert.deepEqual(nc.labels, [d.labels[1].id]);
  assert.equal(api.taskBoard().cards.filter((x) => x.bucket === week)[0].key, n, 'a new card goes on top');
  assert.ok(card(api, b));
});

test('task board: done anywhere shows under Completed, reopen puts it back with its card', async () => {
  const api = await fresh();
  const a = api.taskAdd({ title: 'File the expense report' });
  const later = api.taskBoard().buckets[2].id;
  api.taskCardUpdate(a, { bucket: later, notes: 'receipts in OneDrive' });
  api.taskDone(a);
  let d = api.taskBoard();
  assert.ok(!d.cards.some((x) => x.key === a));
  const done = d.completed.find((x) => x.key === a);
  assert.equal(done.title, 'File the expense report');
  assert.equal(done.bucket, later);
  assert.equal(done.state, 'done');
  api.taskReopen(a);
  d = api.taskBoard();
  assert.ok(!d.completed.some((x) => x.key === a));
  const back = d.cards.find((x) => x.key === a);
  assert.equal(back.bucket, later);
  assert.equal(back.notes, 'receipts in OneDrive');
});

test('task board: charts count status, buckets, priority and people', async () => {
  const api = await fresh();
  const t = today();
  const keys = api.tasks.all().map((x) => x.key);
  for (const k of keys) api.taskDismiss(k); // start from an empty list
  const late = api.taskAdd({ title: 'Late one', due: addDays(t, -2), priority: 'urgent' });
  const doing = api.taskAdd({ title: 'Doing one' });
  api.taskCardUpdate(doing, { progress: 'inProgress' });
  api.taskAdd({ title: 'Theirs', who: 'Dana Lee' });
  const fin = api.taskAdd({ title: 'Finished' });
  api.taskDone(fin);
  const ch = api.taskCharts();
  assert.deepEqual(ch.total, { notStarted: 1, inProgress: 1, late: 1, completed: 1 });
  assert.equal(ch.count, 4);
  assert.equal(ch.buckets[0].late + ch.buckets[0].inProgress + ch.buckets[0].notStarted + ch.buckets[0].completed, 4);
  assert.equal(ch.priorities.find((p) => p.id === 'urgent').late, 1);
  assert.equal(ch.people[0].name, 'Me');
  assert.ok(ch.people.some((p) => p.name === 'Dana Lee' && p.notStarted === 1));
  // Reassigning one of my own typed tasks.
  api.taskEdit(doing, { who: 'Jordan' });
  assert.equal(card(api, doing).who, 'Jordan');
  assert.ok(!card(api, doing).mine);
  assert.ok(late);
});

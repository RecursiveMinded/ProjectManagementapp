'use strict';
// The task board: the one task list laid out as buckets of cards, with
// progress, labels, a checklist, notes and a start date kept per task. It never
// holds tasks of its own. Every card is a task from Tasks.all(), so ticking a
// card done is the same "done" as in the list, and drags are logged the same way.

const { uid, now, today, addDays, parseJson } = require('./util');

const DEFAULT_BUCKETS = ['To do', 'This week', 'Later'];
// 25 label colors, Boardenda's own palette.
const LABEL_COLORS = ['#e5484d', '#f76b15', '#f5a524', '#46a758', '#12a594', '#0090ff', '#6e56cf', '#d6409f', '#8e8c99', '#a18072',
  '#ff8a8f', '#ffb381', '#ffd770', '#8fd19e', '#6fd6c7', '#7cc4fa', '#b4a7f5', '#f59ac8', '#c2c0cc', '#d0b49f',
  '#a1262a', '#b04d0b', '#9e6a03', '#2a7e3b', '#0b6b5f'];
const DEFAULT_LABELS = ['Customer', 'Internal', 'Follow-up', 'Blocked', 'Quick win', 'Waiting on info'];
const MAX_LABELS = 25;
const DONE_DAYS = 14;
const PROGRESS = ['notStarted', 'inProgress'];

function cleanDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : null; }

class TaskBoard {
  constructor({ db, tasks }) {
    this.db = db;
    this.tasks = tasks;
  }

  buckets() {
    let rows = this.db.all('SELECT id, name, position FROM task_buckets ORDER BY position, created_at');
    if (!rows.length) {
      const t = now();
      DEFAULT_BUCKETS.forEach((name, i) => this.db.run('INSERT INTO task_buckets(id,name,position,created_at) VALUES(?,?,?,?)', [uid('bk'), name, i + 1, t]));
      rows = this.db.all('SELECT id, name, position FROM task_buckets ORDER BY position, created_at');
    }
    return rows;
  }

  labels() {
    let rows = this.db.all('SELECT id, name, color, position FROM task_labels ORDER BY position');
    if (!rows.length && !this.db.get("SELECT key FROM settings WHERE key='task_labels_seeded'")) {
      DEFAULT_LABELS.forEach((name, i) => this.db.run('INSERT INTO task_labels(id,name,color,position) VALUES(?,?,?,?)', [uid('lb'), name, LABEL_COLORS[i], i + 1]));
      this.db.run("INSERT OR REPLACE INTO settings(key,value) VALUES('task_labels_seeded','true')");
      rows = this.db.all('SELECT id, name, color, position FROM task_labels ORDER BY position');
    }
    return rows;
  }

  cardRows() { return Object.fromEntries(this.db.all('SELECT * FROM task_cards').map((r) => [r.key, r])); }

  /** One task with its card fields. */
  withCard(t, row, firstBucket, bucketIds, labelIds) {
    const r = row || {};
    const checklist = parseJson(r.checklist, []) || [];
    return {
      ...t,
      bucket: r.bucket && bucketIds.has(r.bucket) ? r.bucket : firstBucket,
      progress: r.progress === 'inProgress' ? 'inProgress' : 'notStarted',
      labels: (parseJson(r.labels, []) || []).filter((id) => labelIds.has(id)),
      checklist,
      checkDone: checklist.filter((c) => c.done).length,
      showChecklist: !!r.show_checklist,
      notes: r.notes || '',
      start: r.start || null,
      boardRank: r.rank != null ? r.rank : null,
    };
  }

  /** Buckets, labels, open cards (in board order) and cards completed in the last two weeks. */
  get({ at = today() } = {}) {
    const buckets = this.buckets();
    const labels = this.labels();
    const rows = this.cardRows();
    const bucketIds = new Set(buckets.map((b) => b.id));
    const labelIds = new Set(labels.map((l) => l.id));
    const first = buckets[0].id;
    const open = this.tasks.all({ at }).map((t) => this.withCard(t, rows[t.key], first, bucketIds, labelIds));
    const since = addDays(at, -DONE_DAYS);
    const openKeys = new Set(open.map((t) => t.key));
    const completed = Object.values(rows).filter((r) => r.done_at && r.done_at.slice(0, 10) >= since && !openKeys.has(r.key))
      .sort((a, b) => b.done_at.localeCompare(a.done_at))
      .map((r) => this.withCard({ key: r.key, source: r.source || r.key.split(':')[0], title: r.title || 'Task', context: r.context || '', state: 'done', doneAt: r.done_at, mine: true, who: '' }, r, first, bucketIds, labelIds));
    return { buckets, labels, cards: this.order(open), completed, colors: LABEL_COLORS, maxLabels: MAX_LABELS, at };
  }

  /** Cards dragged on the board keep their place; the rest slot in by score. */
  order(list) {
    const ranked = list.filter((t) => t.boardRank != null).sort((a, b) => a.boardRank - b.boardRank);
    if (!ranked.length) return list;
    const rest = list.filter((t) => t.boardRank == null);
    const out = [];
    let i = 0; let j = 0;
    while (i < ranked.length || j < rest.length) {
      if (j < rest.length && (i >= ranked.length || rest[j].score > ranked[i].score)) out.push(rest[j++]);
      else out.push(ranked[i++]);
    }
    return out;
  }

  row(key) { return this.db.get('SELECT * FROM task_cards WHERE key=?', [key]); }

  write(key, patch) {
    const cur = this.row(key) || { key, bucket: null, progress: '', labels: '[]', checklist: '[]', show_checklist: 0, notes: '', start: null, rank: null, title: null, context: null, source: null, done_at: null };
    const n = { ...cur, ...patch, updated_at: now() };
    this.db.run(`INSERT INTO task_cards(key,bucket,progress,labels,checklist,show_checklist,notes,start,rank,title,context,source,done_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET bucket=excluded.bucket, progress=excluded.progress, labels=excluded.labels, checklist=excluded.checklist, show_checklist=excluded.show_checklist,
      notes=excluded.notes, start=excluded.start, rank=excluded.rank, title=excluded.title, context=excluded.context, source=excluded.source, done_at=excluded.done_at, updated_at=excluded.updated_at`,
    [key, n.bucket, n.progress || '', n.labels || '[]', n.checklist || '[]', n.show_checklist ? 1 : 0, n.notes || '', n.start || null, n.rank != null ? n.rank : null, n.title, n.context, n.source, n.done_at, n.updated_at]);
  }

  /** Remember what a finished task looked like, so the board can show it under Completed. Called by Tasks.done. */
  snapshot(t) { this.write(t.key, { title: t.title, context: t.context || '', source: t.source, done_at: now() }); }

  /** A finished task is back on the list. */
  unfinish(key) { if (this.row(key)) this.write(key, { done_at: null }); }

  /** Empty the board's Completed column: forget the done snapshots (the tasks stay done). */
  clearCompleted() {
    const n = this.db.get('SELECT COUNT(*) AS n FROM task_cards WHERE done_at IS NOT NULL').n;
    this.db.run('UPDATE task_cards SET done_at=NULL WHERE done_at IS NOT NULL');
    return { cleared: n };
  }

  card(key) {
    const d = this.get();
    const c = d.cards.find((x) => x.key === key) || d.completed.find((x) => x.key === key);
    if (!c) throw new Error('That task is no longer on the board');
    return c;
  }

  /** Change a card's board fields: bucket, progress, labels, checklist, showChecklist, notes, start. */
  update(key, patch = {}) {
    const t = this.tasks.all({ includeHidden: true }).find((x) => x.key === key) || (this.row(key) && this.row(key).done_at ? { key } : null);
    if (!t) throw new Error('That task is no longer on the board');
    const p = {};
    if (patch.bucket !== undefined) {
      if (!this.db.get('SELECT id FROM task_buckets WHERE id=?', [patch.bucket])) throw new Error('That bucket is gone');
      p.bucket = patch.bucket;
    }
    if (patch.progress !== undefined) p.progress = PROGRESS.includes(patch.progress) ? patch.progress : '';
    if (patch.labels !== undefined) {
      const ok = new Set(this.labels().map((l) => l.id));
      p.labels = JSON.stringify([...new Set((Array.isArray(patch.labels) ? patch.labels : []).filter((id) => ok.has(id)))]);
    }
    if (patch.checklist !== undefined) {
      const list = (Array.isArray(patch.checklist) ? patch.checklist : []).map((c) => ({ id: String(c.id || uid('ck')), text: String(c.text || '').trim().slice(0, 300), done: !!c.done })).filter((c) => c.text).slice(0, 50);
      p.checklist = JSON.stringify(list);
    }
    if (patch.showChecklist !== undefined) p.show_checklist = patch.showChecklist ? 1 : 0;
    if (patch.notes !== undefined) p.notes = String(patch.notes || '').slice(0, 5000);
    if (patch.start !== undefined) p.start = cleanDate(patch.start);
    this.write(key, p);
    if (patch.progress === 'inProgress' && t.source) this.tasks.log(t, 'start');
    return this.card(key);
  }

  /** A card dropped in a bucket: keys = that bucket's cards top to bottom after the drop. */
  move(key, bucket, keys = []) {
    if (bucket) this.update(key, { bucket });
    const ks = (Array.isArray(keys) ? keys : []).map(String).filter(Boolean).slice(0, 500);
    const before = ks.length ? this.get().cards.filter((t) => ks.includes(t.key)).map((t) => t.key) : [];
    this.db.tx(() => { ks.forEach((k, i) => { if (this.row(k)) this.db.run('UPDATE task_cards SET rank=? WHERE key=?', [i + 1, k]); else this.write(k, { rank: i + 1 }); }); });
    const oldAt = before.indexOf(key);
    const newAt = ks.indexOf(key);
    if (!bucket && oldAt >= 0 && newAt >= 0 && oldAt !== newAt) {
      const t = this.tasks.all().find((x) => x.key === key);
      if (t) this.tasks.log(t, newAt < oldAt ? 'up' : 'down');
    }
    return true;
  }

  /** A new task typed into a bucket. */
  add({ title, bucket, due, who, priority, labels } = {}) {
    const key = this.tasks.add({ title, due, who, priority });
    const patch = {};
    if (bucket) patch.bucket = bucket;
    if (labels && labels.length) patch.labels = labels;
    if (Object.keys(patch).length) this.update(key, patch);
    // New cards go to the top of their bucket.
    if (!this.row(key)) this.write(key, {});
    const ranks = this.db.all('SELECT rank FROM task_cards WHERE rank IS NOT NULL AND done_at IS NULL').map((r) => r.rank);
    if (ranks.length) this.db.run('UPDATE task_cards SET rank=? WHERE key=?', [Math.min(...ranks) - 1, key]);
    return key;
  }

  addBucket(name) {
    const n = String(name || '').trim().slice(0, 80);
    if (!n) throw new Error('Name the bucket first');
    const list = this.buckets();
    const id = uid('bk');
    this.db.run('INSERT INTO task_buckets(id,name,position,created_at) VALUES(?,?,?,?)', [id, n, (list.length ? list[list.length - 1].position : 0) + 1, now()]);
    return id;
  }

  renameBucket(id, name) {
    const n = String(name || '').trim().slice(0, 80);
    if (!n) throw new Error('A bucket needs a name');
    this.db.run('UPDATE task_buckets SET name=? WHERE id=?', [n, id]);
    return true;
  }

  /** Delete a bucket; its cards move to the first remaining bucket. */
  deleteBucket(id) {
    const list = this.buckets();
    if (list.length <= 1) throw new Error('The board needs at least one bucket');
    const to = list.find((b) => b.id !== id);
    this.db.tx(() => {
      this.db.run('UPDATE task_cards SET bucket=? WHERE bucket=?', [to.id, id]);
      this.db.run('DELETE FROM task_buckets WHERE id=?', [id]);
    });
    return to.id;
  }

  /** Put the buckets in this order (ids left to right). */
  orderBuckets(ids) {
    const have = new Set(this.buckets().map((b) => b.id));
    const ks = (Array.isArray(ids) ? ids : []).filter((id) => have.has(id));
    this.db.tx(() => ks.forEach((id, i) => this.db.run('UPDATE task_buckets SET position=? WHERE id=?', [i + 1, id])));
    return true;
  }

  addLabel(name, color) {
    const list = this.labels();
    if (list.length >= MAX_LABELS) throw new Error(`A board holds up to ${MAX_LABELS} labels`);
    const n = String(name || '').trim().slice(0, 40);
    if (!n) throw new Error('Name the label first');
    const used = new Set(list.map((l) => l.color));
    const c = /^#[0-9a-f]{6}$/i.test(String(color || '')) ? color : (LABEL_COLORS.find((x) => !used.has(x)) || LABEL_COLORS[list.length % LABEL_COLORS.length]);
    const id = uid('lb');
    this.db.run('INSERT INTO task_labels(id,name,color,position) VALUES(?,?,?,?)', [id, n, c, (list.length ? list[list.length - 1].position : 0) + 1]);
    return id;
  }

  /** Rename or recolor a label; every card that has it follows. */
  updateLabel(id, { name, color } = {}) {
    const l = this.db.get('SELECT * FROM task_labels WHERE id=?', [id]);
    if (!l) throw new Error('That label is gone');
    const n = name !== undefined ? String(name || '').trim().slice(0, 40) || l.name : l.name;
    const c = /^#[0-9a-f]{6}$/i.test(String(color || '')) ? color : l.color;
    this.db.run('UPDATE task_labels SET name=?, color=? WHERE id=?', [n, c, id]);
    return true;
  }

  deleteLabel(id) {
    this.db.run('DELETE FROM task_labels WHERE id=?', [id]);
    return true;
  }

  /** Counts for the Charts view: status, and progress by bucket, priority and person. */
  charts({ at = today() } = {}) {
    const d = this.get({ at });
    const status = (t) => (t.state === 'done' ? 'completed' : t.due && t.due < at ? 'late' : t.progress === 'inProgress' ? 'inProgress' : 'notStarted');
    const blank = () => ({ notStarted: 0, inProgress: 0, late: 0, completed: 0 });
    const all = [...d.cards, ...d.completed];
    const total = blank();
    const by = { bucket: {}, priority: {}, person: {} };
    const bucketName = Object.fromEntries(d.buckets.map((b) => [b.id, b.name]));
    for (const t of all) {
      const s = status(t);
      total[s] += 1;
      const keys = { bucket: t.bucket, priority: t.state === 'done' ? null : t.priority || 'normal', person: t.state === 'done' ? null : t.who || 'Me' };
      for (const [k, v] of Object.entries(keys)) {
        if (v == null) continue;
        if (!by[k][v]) by[k][v] = blank();
        by[k][v][s] += 1;
      }
    }
    return {
      total,
      count: all.length,
      buckets: d.buckets.map((b) => ({ id: b.id, name: bucketName[b.id], ...(by.bucket[b.id] || blank()) })),
      priorities: ['urgent', 'high', 'normal', 'low'].map((p) => ({ id: p, ...(by.priority[p] || blank()) })),
      people: Object.entries(by.person).map(([name, v]) => ({ id: name, name, ...v })).sort((a, b) => (a.name === 'Me' ? -1 : b.name === 'Me' ? 1 : (b.notStarted + b.inProgress + b.late) - (a.notStarted + a.inProgress + a.late))),
    };
  }
}

module.exports = { TaskBoard, LABEL_COLORS, DEFAULT_BUCKETS, DEFAULT_LABELS };

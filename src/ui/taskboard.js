// The task board: every task on the list as cards in buckets you drag between,
// grouped by bucket, progress, due date, priority, person or label, with
// filters, a details panel (notes, checklist, labels, start and due dates) and
// a Charts view. Boardenda's own design.
import { useState, useEffect, useRef } from 'preact/hooks';
import { html, Icon, Spinner, toast, toastError, Menu, Popover, InlineText, useAnchor, shortDate, todayIso, addDaysIso, diffDays, usePersist, Drawer, initials, ask } from './lib.js';
import { call } from './api.js';
import { openTaskSource, askInChat, SRC } from './tasks.js';

const PRI = [['urgent', 'Urgent'], ['high', 'High'], ['normal', 'Normal'], ['low', 'Low']];
const PRI_NAME = Object.fromEntries(PRI);
const PROG = [['notStarted', 'Not started'], ['inProgress', 'In progress'], ['completed', 'Completed']];
const GROUPS = [['bucket', 'Bucket'], ['progress', 'Progress'], ['due', 'Due date'], ['priority', 'Priority'], ['who', 'Assigned to'], ['label', 'Labels']];
const STATUS = [['notStarted', 'Not started', 'var(--tb-ns)'], ['inProgress', 'In progress', 'var(--brand)'], ['late', 'Late', 'var(--bad)'], ['completed', 'Completed', 'var(--good)']];
const BLANK_FILTER = { q: '', due: '', pri: [], labels: [], who: '', source: '', bucket: '' };

// ------------------------------------------------------------------- dates
function weekday(iso) { return new Date(`${iso}T12:00:00`).getDay(); }
function weekBounds(today) {
  const sun = addDaysIso(today, (7 - weekday(today)) % 7);
  return { thisSun: sun, nextSun: addDaysIso(sun, 7) };
}
function dueGroup(due, today) {
  if (!due) return 'none';
  if (due < today) return 'late';
  if (due === today) return 'today';
  if (due === addDaysIso(today, 1)) return 'tomorrow';
  const { thisSun, nextSun } = weekBounds(today);
  if (due <= thisSun) return 'week';
  if (due <= nextSun) return 'next';
  return 'later';
}
/** The date a card gets when dropped in a due-date group. */
function dueFor(group, today) {
  const tomorrow = addDaysIso(today, 1);
  const { thisSun, nextSun } = weekBounds(today);
  if (group === 'today') return today;
  if (group === 'tomorrow') return tomorrow;
  if (group === 'week') { const fri = addDaysIso(thisSun, -2); return fri > tomorrow ? fri : thisSun > tomorrow ? thisSun : null; }
  if (group === 'next') return addDaysIso(thisSun, 1);
  if (group === 'later') return addDaysIso(nextSun, 1);
  if (group === 'none') return '';
  return null;
}
const DUE_GROUPS = [['late', 'Late'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['next', 'Next week'], ['later', 'Later'], ['none', 'No date']];

function dueLabel(due, today) {
  const d = diffDays(today, due);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  return shortDate(due);
}

// ----------------------------------------------------------------- filters
function applyFilter(cards, f, today) {
  const q = f.q.trim().toLowerCase();
  return cards.filter((t) => {
    if (q && !`${t.title} ${t.context || ''} ${t.who || ''} ${t.notes || ''}`.toLowerCase().includes(q)) return false;
    if (f.due) {
      const g = t.state === 'done' ? 'done' : dueGroup(t.due, today);
      if (f.due === 'late' && g !== 'late') return false;
      if (f.due === 'today' && g !== 'today') return false;
      if (f.due === 'week' && !['late', 'today', 'tomorrow', 'week'].includes(g)) return false;
      if (f.due === 'none' && g !== 'none') return false;
    }
    if (f.pri.length && !f.pri.includes(t.priority || 'normal')) return false;
    if (f.labels.length && !f.labels.some((id) => (t.labels || []).includes(id))) return false;
    if (f.who === 'mine' && !t.mine) return false;
    if (f.who === 'waiting' && t.mine) return false;
    if (f.who && !['mine', 'waiting'].includes(f.who) && (t.who || 'Me') !== f.who) return false;
    if (f.source && t.source !== f.source) return false;
    if (f.bucket && t.bucket !== f.bucket) return false;
    return true;
  });
}
function filterCount(f) { return ['q', 'due', 'who', 'source', 'bucket'].filter((k) => f[k]).length + (f.pri.length ? 1 : 0) + (f.labels.length ? 1 : 0); }

// ------------------------------------------------------------------ groups
/** The columns for a grouping: id, title, cards, and what a drop or a new card sets. */
function columns(d, cards, done, by, today) {
  if (by === 'bucket') {
    return d.buckets.map((b) => ({ id: b.id, title: b.name, bucket: b, cards: cards.filter((t) => t.bucket === b.id), done: done.filter((t) => t.bucket === b.id), add: { bucket: b.id } }));
  }
  if (by === 'progress') {
    return PROG.map(([id, title]) => ({ id, title, cards: id === 'completed' ? done : cards.filter((t) => t.progress === id), add: id === 'completed' ? null : {}, progress: id }));
  }
  if (by === 'due') {
    return DUE_GROUPS.map(([id, title]) => ({ id, title, cards: cards.filter((t) => dueGroup(t.due, today) === id), add: id === 'late' ? null : { due: dueFor(id, today) || undefined }, noDrop: id === 'late' || dueFor(id, today) == null }));
  }
  if (by === 'priority') {
    return PRI.map(([id, title]) => ({ id, title, cards: cards.filter((t) => (t.priority || 'normal') === id), add: { priority: id } }));
  }
  if (by === 'who') {
    const names = ['Me', ...[...new Set(cards.filter((t) => !t.mine).map((t) => t.who || 'Someone'))].sort()];
    return names.map((n) => ({ id: n, title: n === 'Me' ? 'Me' : `Waiting on ${n}`, cards: cards.filter((t) => (t.mine ? 'Me' : (t.who || 'Someone')) === n), add: { who: n === 'Me' ? '' : n } }));
  }
  // Labels: a card with two labels shows in both.
  return [...d.labels.map((l) => ({ id: l.id, title: l.name, color: l.color, cards: cards.filter((t) => (t.labels || []).includes(l.id)), add: { labels: [l.id] } })),
    { id: 'none', title: 'No label', cards: cards.filter((t) => !(t.labels || []).length), add: {} }];
}

// -------------------------------------------------------------------- card
function PriMark({ p }) {
  if (p === 'urgent') return html`<span class="tb-pri urgent" title="Urgent">!!</span>`;
  if (p === 'high') return html`<span class="tb-pri high" title="High priority">!</span>`;
  if (p === 'low') return html`<span class="tb-pri low" title="Low priority"><${Icon} name="arrowDown" size="12" /></span>`;
  return null;
}

function ProgressMark({ t, onSet }) {
  if (t.state === 'done') return html`<span class="tb-prog done" title="Completed"><${Icon} name="check" size="12" /></span>`;
  const on = t.progress === 'inProgress';
  return html`<button class=${`tb-prog ${on ? 'on' : ''}`} title=${on ? 'In progress. Click to set Not started.' : 'Not started. Click to start it.'} aria-label=${on ? 'In progress' : 'Not started'}
    onClick=${(e) => { e.stopPropagation(); onSet(on ? 'notStarted' : 'inProgress'); }}><span></span></button>`;
}

function Card({ t, d, today, onOpen, onChanged, onDragStart, onDragEnd, dragging }) {
  const labels = (t.labels || []).map((id) => d.labels.find((l) => l.id === id)).filter(Boolean);
  const done = t.state === 'done';
  const late = !done && t.due && t.due < today;
  const src = SRC[t.source] || SRC.own;
  const finish = async (e) => {
    e.stopPropagation();
    try {
      if (done) { await call('taskReopen', t.key); toast('Back on your list'); } else {
        await call('taskDone', t.key);
        toast('Completed', '', { label: 'Undo', run: () => call('taskReopen', t.key).then(onChanged, toastError) });
      }
      onChanged();
    } catch (err) { toastError(err); }
  };
  const setProgress = (p) => call('taskCardUpdate', t.key, { progress: p }).then(onChanged, toastError);
  return html`<div class=${`tb-card ${done ? 'done' : ''} ${dragging ? 'dragging' : ''} ${t.isNew && !done ? 'new' : ''}`} data-key=${t.key} tabindex="0" role="button"
      draggable=${true} onDragStart=${onDragStart} onDragEnd=${onDragEnd}
      onClick=${() => onOpen(t.key)} onKeyDown=${(e) => { if (e.key === 'Enter') onOpen(t.key); }}>
    ${labels.length ? html`<div class="tb-labels">${labels.map((l) => html`<span key=${l.id} class="tb-label" style=${`--lc:${l.color}`}>${l.name}</span>`)}</div>` : null}
    <div class="tb-title-row">
      <input type="checkbox" class="tk-check" checked=${done} aria-label=${done ? 'Put back on the list' : 'Complete'} title=${done ? 'Put it back on the list' : 'Complete'} onClick=${(e) => e.stopPropagation()} onChange=${finish} />
      <span class="tb-title">${t.title}</span>
    </div>
    ${t.showChecklist && t.checklist.length && !done ? html`<div class="tb-cl">${t.checklist.slice(0, 6).map((c) => html`<label key=${c.id} class=${c.done ? 'on' : ''} onClick=${(e) => e.stopPropagation()}>
      <input type="checkbox" checked=${c.done} onChange=${(e) => call('taskCardUpdate', t.key, { checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)) }).then(onChanged, toastError)} /> <span>${c.text}</span></label>`)}</div>` : null}
    <div class="tb-foot small">
      <${ProgressMark} t=${t} onSet=${setProgress} />
      <${PriMark} p=${done ? null : t.priority} />
      ${done ? html`<span class="faint">Done ${t.doneAt ? shortDate(t.doneAt.slice(0, 10)) : ''}</span>`
        : t.due ? html`<span class=${`tb-due ${late ? 'late' : t.due === today ? 'today' : ''}`} title=${`Due ${t.due}`}><${Icon} name="calendar" size="12" /> ${dueLabel(t.due, today)}</span>` : null}
      ${t.checklist && t.checklist.length ? html`<span class=${`tb-meta ${t.checkDone === t.checklist.length ? 'ok' : ''}`} title="Checklist"><${Icon} name="checkbox" size="12" /> ${t.checkDone}/${t.checklist.length}</span>` : null}
      ${t.notes ? html`<span class="tb-meta" title=${t.notes.slice(0, 200)}><${Icon} name="text" size="12" /></span>` : null}
      <span class="grow"></span>
      <span class="tb-src" title=${`${src[1]}${t.context ? `: ${t.context}` : ''}`}><${Icon} name=${src[0]} size="12" /></span>
      ${!t.mine && t.who ? html`<span class="tb-who" title=${`Waiting on ${t.who}`}>${initials(t.who)}</span>` : null}
    </div>
  </div>`;
}

// ------------------------------------------------------------------ column
function AddCard({ add, onAdded }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  if (!add) return null;
  if (!open) return html`<button class="btn ghost small tb-add" onClick=${() => setOpen(true)}><${Icon} name="plus" size="14" /> Add task</button>`;
  const save = async () => {
    const title = v.trim();
    if (!title) { setOpen(false); return; }
    try { await call('taskCardAdd', { title, ...add }); setV(''); onAdded(); } catch (e) { toastError(e); }
  };
  return html`<div class="tb-addbox"><input class="input" autoFocus placeholder="Task name, then Enter" value=${v} aria-label="New task name"
    onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); setV(''); } }} onBlur=${() => { if (!v.trim()) setOpen(false); }} />
    <div class="row" style="gap:6px;margin-top:6px"><button class="btn primary small" onMouseDown=${(e) => e.preventDefault()} onClick=${save}>Add</button><button class="btn ghost small" onClick=${() => { setOpen(false); setV(''); }}>Cancel</button></div></div>`;
}

function Column({ col, d, by, today, drag, dragRef, setDrag, over, setOver, onDrop, onOpen, reload, bucketDrag, buckets }) {
  const [showDone, setShowDone] = usePersist(`tb.done.${col.id}`, false);
  const [anchor, openMenu, closeMenu] = useAnchor();
  const listRef = useRef(null);
  const isBucket = by === 'bucket';
  const indexAt = (y) => {
    const els = listRef.current ? [...listRef.current.querySelectorAll(':scope > .tb-card:not(.dragging)')] : [];
    const i = els.findIndex((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return i < 0 ? els.length : i;
  };
  const dropOk = () => { const g = dragRef.current; return g && g.kind === 'card' && !col.noDrop; };
  const moveBucket = (dir) => {
    const ids = buckets.map((b) => b.id);
    const i = ids.indexOf(col.id); const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    call('taskBucketOrder', ids).then(reload, toastError);
  };
  const del = async () => {
    const n = col.cards.length + (col.done || []).length;
    if (!(await ask({ title: `Delete the ${col.title} bucket?`, body: n ? `Its ${n} ${n === 1 ? 'task moves' : 'tasks move'} to the first bucket. No task is deleted.` : 'It is empty.', ok: 'Delete bucket' }))) return;
    call('taskBucketDelete', col.id).then(() => { toast('Bucket deleted'); reload(); }, toastError);
  };
  const open = col.cards;
  return html`<section class=${`tb-col ${over && over.col === col.id ? 'over' : ''} ${bucketDrag && bucketDrag.over === col.id ? 'bover' : ''}`} data-col=${col.id}
      onDragOver=${(e) => {
        const g = dragRef.current;
        if (g && g.kind === 'bucket' && isBucket) { e.preventDefault(); if (bucketDrag.over !== col.id) bucketDrag.set(col.id); return; }
        if (!dropOk()) return;
        e.preventDefault();
        const i = indexAt(e.clientY);
        if (!over || over.col !== col.id || over.index !== i) setOver({ col: col.id, index: i });
      }}
      onDrop=${(e) => { e.preventDefault(); const g = dragRef.current; if (g && g.kind === 'bucket') bucketDrag.drop(col.id); else if (dropOk()) onDrop(col, indexAt(e.clientY)); }}>
    <header class="tb-colhead" draggable=${isBucket} onDragStart=${(e) => { if (!isBucket) return; setDrag({ kind: 'bucket', id: col.id }); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', col.id); } catch (_) { /* old */ } }}
      onDragEnd=${() => { setDrag(null); bucketDrag.set(null); }}>
      ${col.color ? html`<span class="tb-dot" style=${`background:${col.color}`}></span>` : null}
      ${isBucket ? html`<b class="grow clip"><${InlineText} value=${col.title} onSave=${(v) => v && call('taskBucketRename', col.id, v).then(reload, toastError)} /></b>` : html`<b class="grow clip">${col.title}</b>`}
      <span class="tb-count">${open.length}</span>
      ${isBucket ? html`<button class="btn ghost small icon" aria-label="Bucket options" title="Bucket options" onClick=${openMenu}><${Icon} name="dots" size="14" /></button>` : null}
    </header>
    <${AddCard} add=${col.add} onAdded=${reload} />
    <div class="tb-cards" ref=${listRef}>
      ${open.flatMap((t, i) => [over && over.col === col.id && over.index === i ? html`<div key="slot" class="tb-slot"></div>` : null, html`<${Card} key=${t.key} t=${t} d=${d} today=${today} onOpen=${onOpen} onChanged=${reload}
        dragging=${drag && drag.key === t.key}
        onDragStart=${(e) => { setDrag({ kind: 'card', key: t.key, from: col.id, done: t.state === 'done' }); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.key); } catch (_) { /* old */ } }}
        onDragEnd=${() => { setDrag(null); setOver(null); }} />`])}
      ${open.length && over && over.col === col.id && over.index >= open.length ? html`<div key="slot" class="tb-slot"></div>` : null}
      ${!open.length ? html`<div class="tb-empty small faint">${col.noDrop && col.id === 'late' ? 'Nothing late' : 'Drop tasks here'}</div>` : null}
    </div>
    ${col.done && col.done.length ? html`<button class="tb-donebar small" onClick=${() => setShowDone(!showDone)}><${Icon} name=${showDone ? 'chev' : 'arrowRight'} size="12" /> Completed tasks <span class="faint">${col.done.length}</span></button>
      ${showDone ? html`<div class="tb-cards">${col.done.map((t) => html`<${Card} key=${t.key} t=${t} d=${d} today=${today} onOpen=${onOpen} onChanged=${reload}
        dragging=${drag && drag.key === t.key} onDragStart=${(e) => { setDrag({ kind: 'card', key: t.key, from: col.id, done: true }); try { e.dataTransfer.setData('text/plain', t.key); } catch (_) { /* old */ } }} onDragEnd=${() => { setDrag(null); setOver(null); }} />`)}</div>` : null}` : null}
    ${anchor ? html`<${Menu} anchor=${anchor} onClose=${closeMenu} align="right" items=${[
      { label: 'Move left', icon: 'arrowLeft', onClick: () => moveBucket(-1), disabled: buckets[0].id === col.id },
      { label: 'Move right', icon: 'arrowRight', onClick: () => moveBucket(1), disabled: buckets[buckets.length - 1].id === col.id },
      { sep: true },
      { label: 'Delete bucket', icon: 'trash', danger: true, onClick: del, disabled: buckets.length <= 1 },
    ]} />` : null}
  </section>`;
}

// ----------------------------------------------------------------- details
function LabelPicker({ d, value, onChange, onManage }) {
  return html`<div class="tb-lpick">${d.labels.map((l) => {
    const on = value.includes(l.id);
    return html`<button key=${l.id} class=${`tb-label pick ${on ? 'on' : ''}`} style=${`--lc:${l.color}`} aria-pressed=${on}
      onClick=${() => onChange(on ? value.filter((x) => x !== l.id) : [...value, l.id])}>${on ? html`<${Icon} name="check" size="11" /> ` : null}${l.name}</button>`;
  })}<button class="btn ghost small" onClick=${onManage}><${Icon} name="tag" size="13" /> Edit labels</button></div>`;
}

function Checklist({ t, save }) {
  const [v, setV] = useState('');
  const list = t.checklist || [];
  const put = (next) => save({ checklist: next });
  const add = () => { const x = v.trim(); if (!x) return; put([...list, { text: x, done: false }]); setV(''); };
  const tick = async (c, on) => {
    const next = list.map((x) => (x.id === c.id ? { ...x, done: on } : x));
    await put(next);
    if (on && next.every((x) => x.done) && t.state !== 'done' && (await ask({ title: 'Every item is ticked', body: `Complete "${t.title}" too?`, ok: 'Complete task', danger: false }))) {
      call('taskDone', t.key).then(() => { toast('Completed'); save(null); }, toastError);
    }
  };
  const move = (i, dir) => { const n = [...list]; const j = i + dir; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; put(n); };
  return html`<div class="tb-check">
    ${list.map((c, i) => html`<div key=${c.id} class=${`tb-ci ${c.done ? 'on' : ''}`}>
      <input type="checkbox" checked=${c.done} aria-label=${c.text} onChange=${(e) => tick(c, e.target.checked)} />
      <span class="grow"><${InlineText} value=${c.text} onSave=${(x) => x && put(list.map((y) => (y.id === c.id ? { ...y, text: x } : y)))} /></span>
      <button class="btn ghost small icon" title="Move up" aria-label="Move up" disabled=${i === 0} onClick=${() => move(i, -1)}><${Icon} name="arrowUp" size="13" /></button>
      <button class="btn ghost small icon" title="Remove" aria-label="Remove item" onClick=${() => put(list.filter((y) => y.id !== c.id))}><${Icon} name="x" size="13" /></button>
    </div>`)}
    <div class="row" style="gap:6px"><input class="input grow" placeholder="Add an item (Enter)" value=${v} aria-label="New checklist item" onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') add(); }} />
      <button class="btn small" disabled=${!v.trim()} onClick=${add}>Add</button></div>
    ${list.length ? html`<label class="small muted row" style="gap:6px;margin-top:6px"><input type="checkbox" checked=${t.showChecklist} onChange=${(e) => save({ showChecklist: e.target.checked })} /> Show on card</label>` : null}
  </div>`;
}

function Details({ k, d, onClose, onChanged, onManageLabels }) {
  const t0 = d.cards.find((x) => x.key === k) || d.completed.find((x) => x.key === k);
  const [t, setT] = useState(t0);
  const [notes, setNotes] = useState(t0 ? t0.notes : '');
  useEffect(() => { if (t0) { setT(t0); setNotes(t0.notes); } }, [t0 && JSON.stringify(t0)]);
  if (!t) return null;
  const done = t.state === 'done';
  const save = async (patch) => {
    if (!patch) { onChanged(); onClose(); return; }
    try { setT(await call('taskCardUpdate', t.key, patch)); onChanged(); } catch (e) { toastError(e); }
  };
  const edit = async (patch) => {
    try { await call('taskEdit', t.key, patch); onChanged(); } catch (e) { toastError(e); }
  };
  const setProgress = async (p) => {
    try {
      if (p === 'completed') { await call('taskDone', t.key); toast('Completed'); onChanged(); onClose(); return; }
      if (done) await call('taskReopen', t.key);
      await save({ progress: p });
    } catch (e) { toastError(e); }
  };
  const src = SRC[t.source] || SRC.own;
  const act = (fn, msg) => fn().then(() => { toast(msg); onChanged(); onClose(); }, toastError);
  return html`<${Drawer} title=${done ? t.title : 'Task'} sub=${t.context ? `${src[1]}: ${t.context}` : src[1]} onClose=${onClose} footer=${html`<div class="row" style="gap:6px;flex-wrap:wrap">
      ${t.link ? html`<button class="btn small" onClick=${() => openTaskSource(t)}><${Icon} name="arrowRight" size="14" /> Open where it came from</button>` : null}
      ${!done ? html`<button class="btn small" onClick=${() => { onClose(); askInChat(`What do I still need to know to finish "${t.title.slice(0, 140)}"${t.context ? ` (from ${t.context.slice(0, 80)})` : ''}? List the open questions, who can answer each, and anything missing.`); }}><${Icon} name="help" size="14" /> Ask what is needed</button>
        <button class="btn small" onClick=${() => act(() => call('taskSnooze', t.key, addDaysIso(todayIso(), 1)), 'Snoozed until tomorrow')}><${Icon} name="snooze" size="14" /> Snooze</button>
        <button class="btn small" onClick=${() => act(() => call('taskDismiss', t.key), 'Dismissed')}><${Icon} name="x" size="14" /> Dismiss</button>` : null}
    </div>`}>
    ${!done ? html`<div class="tb-dtitle"><${InlineText} value=${t.title} onSave=${(v) => v && edit({ title: v })} /></div>` : null}
    <div class="tb-fields">
      <label>Bucket</label><select class="input" value=${t.bucket} onChange=${(e) => save({ bucket: e.target.value })}>${d.buckets.map((b) => html`<option value=${b.id}>${b.name}</option>`)}</select>
      <label>Progress</label><select class="input" value=${done ? 'completed' : t.progress} onChange=${(e) => setProgress(e.target.value)}>${PROG.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
      ${!done ? html`<label>Priority</label><select class="input" value=${t.pinned ? t.priority : 'auto'} onChange=${(e) => edit({ priority: e.target.value })}>
          <option value="auto">Auto${t.pinned ? '' : ` (${PRI_NAME[t.priority] || 'Normal'})`}</option>${PRI.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select>
        <label>Start</label><input class="input" type="date" value=${t.start || ''} aria-label="Start date" onChange=${(e) => save({ start: e.target.value })} />
        <label>Due</label><input class="input" type="date" value=${t.due || ''} aria-label="Due date" onChange=${(e) => edit({ due: e.target.value })} />
        ${t.source === 'own' ? html`<label>Waiting on</label><input class="input" placeholder="Me" value=${t.who || ''} aria-label="Waiting on" onChange=${(e) => edit({ who: e.target.value })} />`
          : t.who ? html`<label>Waiting on</label><span>${t.who}</span>` : null}` : null}
    </div>
    <h4 class="tb-h">Labels</h4>
    <${LabelPicker} d=${d} value=${t.labels} onChange=${(labels) => save({ labels })} onManage=${onManageLabels} />
    <h4 class="tb-h">Notes</h4>
    <textarea class="input tb-notes" rows="4" placeholder="Anything to remember about this task" value=${notes} aria-label="Notes"
      onInput=${(e) => setNotes(e.target.value)} onBlur=${() => notes !== t.notes && save({ notes })}></textarea>
    <h4 class="tb-h">Checklist ${t.checklist.length ? html`<span class="faint small">${t.checkDone}/${t.checklist.length}</span>` : null}</h4>
    <${Checklist} t=${t} save=${save} />
    ${t.reason && !done ? html`<div class="small muted mt"><${Icon} name="spark" size="12" /> ${t.reason}</div>` : null}
  </${Drawer}>`;
}

function LabelManager({ anchor, d, onClose, reload }) {
  const [name, setName] = useState('');
  const [colorFor, setColorFor] = useState(null);
  const add = () => { const n = name.trim(); if (!n) return; call('taskLabelAdd', n).then(() => { setName(''); reload(); }, toastError); };
  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${300} align="right" cls="menu tb-lman">
    <div class="menu-head">Labels (${d.labels.length} of ${d.maxLabels})</div>
    ${d.labels.map((l) => html`<div key=${l.id} class="tb-lrow">
      <button class="tb-swatch" style=${`background:${l.color}`} title="Change color" aria-label=${`Color of ${l.name}`} onClick=${() => setColorFor(colorFor === l.id ? null : l.id)}></button>
      <span class="grow"><${InlineText} value=${l.name} onSave=${(v) => v && call('taskLabelUpdate', l.id, { name: v }).then(reload, toastError)} /></span>
      <button class="btn ghost small icon" aria-label=${`Delete ${l.name}`} title="Delete label" onClick=${() => call('taskLabelDelete', l.id).then(reload, toastError)}><${Icon} name="trash" size="13" /></button>
      ${colorFor === l.id ? html`<div class="tb-swatches">${d.colors.map((c) => html`<button key=${c} class=${`tb-swatch ${c === l.color ? 'on' : ''}`} style=${`background:${c}`} aria-label=${c} onClick=${() => { setColorFor(null); call('taskLabelUpdate', l.id, { color: c }).then(reload, toastError); }}></button>`)}</div>` : null}
    </div>`)}
    ${d.labels.length < d.maxLabels ? html`<div class="row" style="gap:6px;padding:6px 8px"><input class="input grow" placeholder="New label" value=${name} aria-label="New label name" onInput=${(e) => setName(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') add(); }} />
      <button class="btn small" disabled=${!name.trim()} onClick=${add}>Add</button></div>` : null}
  </${Popover}>`;
}

function FilterPop({ anchor, onClose, f, setF, d, people }) {
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const chip = (on, label, onClick, style = '') => html`<button class=${`tb-chip ${on ? 'on' : ''}`} style=${style} aria-pressed=${on} onClick=${onClick}>${label}</button>`;
  return html`<${Popover} anchor=${anchor} onClose=${onClose} width=${320} cls="menu tb-filter">
    <div class="menu-head">Due</div>
    <div class="tb-chips">${[['late', 'Late'], ['today', 'Today'], ['week', 'This week'], ['none', 'No date']].map(([v, l]) => chip(f.due === v, l, () => setF({ ...f, due: f.due === v ? '' : v })))}</div>
    <div class="menu-head">Priority</div>
    <div class="tb-chips">${PRI.map(([v, l]) => chip(f.pri.includes(v), l, () => toggle('pri', v)))}</div>
    <div class="menu-head">Labels</div>
    <div class="tb-chips">${d.labels.map((l) => chip(f.labels.includes(l.id), l.name, () => toggle('labels', l.id), `--lc:${l.color}`))}</div>
    <div class="menu-head">Assigned</div>
    <div class="tb-chips">${[['mine', 'Mine'], ['waiting', 'Waiting on others'], ...people.map((p) => [p, p])].map(([v, l]) => chip(f.who === v, l, () => setF({ ...f, who: f.who === v ? '' : v })))}</div>
    <div class="menu-head">From</div>
    <div class="tb-chips">${Object.entries(SRC).map(([v, [, l]]) => chip(f.source === v, l, () => setF({ ...f, source: f.source === v ? '' : v })))}</div>
    <div class="menu-head">Bucket</div>
    <div class="tb-chips">${d.buckets.map((b) => chip(f.bucket === b.id, b.name, () => setF({ ...f, bucket: f.bucket === b.id ? '' : b.id })))}</div>
    <div class="row" style="justify-content:flex-end;padding:8px"><button class="btn small" onClick=${() => { setF({ ...BLANK_FILTER, q: f.q }); }}>Clear filters</button></div>
  </${Popover}>`;
}

// ------------------------------------------------------------------- board
// A bar clicked on the Charts view opens the board grouped and filtered to it.
let pendingPick = null;
export function pickOnBoard(x) { pendingPick = x; }

export function TaskBoardView({ version }) {
  const [d, setD] = useState(null);
  const [by, setBy] = usePersist('tb.groupBy', 'bucket');
  const [f, setF] = usePersist('tb.filter', BLANK_FILTER);
  const [drag, setDragState] = useState(null);
  const dragRef = useRef(null);
  const setDrag = (v) => { dragRef.current = v; setDragState(v); };
  const [over, setOver] = useState(null);
  const [bover, setBover] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const [newBucket, setNewBucket] = useState(null);
  const [fAt, openF, closeF] = useAnchor();
  const [lAt, openL, closeL] = useAnchor();
  const load = () => call('taskBoard').then(setD, toastError);
  useEffect(load, [version]);
  useEffect(() => {
    if (!pendingPick) return;
    const x = pendingPick; pendingPick = null;
    if (x.groupBy) setBy(x.groupBy);
    setF({ ...BLANK_FILTER, ...(x.filter || {}) });
  }, []);
  if (!d) return html`<${Spinner} />`;
  const today = d.at || todayIso();
  const fil = { ...BLANK_FILTER, ...f };
  const cards = applyFilter(d.cards, fil, today);
  const done = applyFilter(d.completed, { ...fil, due: '' }, today);
  const cols = columns(d, cards, done, by, today);
  const people = [...new Set(d.cards.filter((t) => !t.mine && t.who).map((t) => t.who))].sort();
  const nf = filterCount({ ...fil, q: '' });

  /** A card dropped in a column at a position: set what the column means, then the order. */
  const onDrop = async (col, index) => {
    const g = dragRef.current; setDrag(null); setOver(null);
    if (!g || g.kind !== 'card') return;
    const t = d.cards.find((x) => x.key === g.key) || d.completed.find((x) => x.key === g.key);
    if (!t) return;
    const same = g.from === col.id;
    try {
      if (g.done && !(by === 'progress' && col.id === 'completed')) { await call('taskReopen', t.key); toast('Back on your list'); }
      if (by === 'bucket') {
        const keys = col.cards.map((x) => x.key).filter((k) => k !== t.key);
        keys.splice(Math.min(index, keys.length), 0, t.key);
        // Optimistic: show the move straight away.
        setD({ ...d, cards: d.cards.map((x) => (x.key === t.key ? { ...x, bucket: col.id } : x)) });
        await call('taskCardMove', t.key, same && !g.done ? null : col.id, keys);
      } else if (same && !g.done) {
        return;
      } else if (by === 'progress') {
        if (col.id === 'completed') { await call('taskDone', t.key); toast('Completed', '', { label: 'Undo', run: () => call('taskReopen', t.key).then(load, toastError) }); } else await call('taskCardUpdate', t.key, { progress: col.id });
      } else if (by === 'due') {
        const due = dueFor(col.id, today);
        if (due == null) { toast('Pick a date in the task instead'); return; }
        await call('taskEdit', t.key, { due });
        toast(due ? `Due ${shortDate(due)}` : 'Date cleared');
      } else if (by === 'priority') {
        await call('taskEdit', t.key, { priority: col.id });
        toast(`Marked ${PRI_NAME[col.id].toLowerCase()}`);
      } else if (by === 'who') {
        if (t.source !== 'own') { toast(`This task comes from ${(SRC[t.source] || SRC.own)[1].toLowerCase()}, so who owns it is set there.`); return; }
        await call('taskEdit', t.key, { who: col.id === 'Me' ? '' : col.id });
      } else if (by === 'label') {
        const keep = (t.labels || []).filter((id) => id !== g.from);
        await call('taskCardUpdate', t.key, { labels: col.id === 'none' ? [] : [...new Set([...keep, col.id])] });
      }
    } catch (e) { toastError(e); }
    load();
  };
  const bucketDrag = {
    over: bover,
    set: setBover,
    drop: (target) => {
      const from = dragRef.current && dragRef.current.id; setDrag(null); setBover(null);
      if (!from || from === target) return;
      const ids = d.buckets.map((b) => b.id).filter((id) => id !== from);
      ids.splice(ids.indexOf(target) + (d.buckets.findIndex((b) => b.id === from) < d.buckets.findIndex((b) => b.id === target) ? 1 : 0), 0, from);
      call('taskBucketOrder', ids).then(load, toastError);
    },
  };
  const addBucket = () => {
    const n = (newBucket || '').trim();
    if (!n) { setNewBucket(null); return; }
    call('taskBucketAdd', n).then(() => { setNewBucket(null); load(); }, toastError);
  };
  return html`<div class="tb-wrap">
    <div class="tb-bar">
      <label class="tb-search"><${Icon} name="search" size="14" /><input placeholder="Filter by words" value=${fil.q} aria-label="Filter by words" onInput=${(e) => setF({ ...fil, q: e.target.value })} /></label>
      <button class=${`btn small ${nf ? 'on' : ''}`} onClick=${openF}><${Icon} name="filter" size="14" /> Filter${nf ? html` <span class="tb-badge">${nf}</span>` : null}</button>
      ${nf || fil.q ? html`<button class="btn ghost small" onClick=${() => setF(BLANK_FILTER)}>Clear</button>` : null}
      <span class="grow"></span>
      <label class="small muted row" style="gap:6px;white-space:nowrap">Group by
        <select class="input small" value=${by} aria-label="Group by" onChange=${(e) => setBy(e.target.value)}>${GROUPS.map(([v, l]) => html`<option value=${v}>${l}</option>`)}</select></label>
      <button class="btn small" onClick=${openL}><${Icon} name="tag" size="14" /> Labels</button>
    </div>
    <div class="tb-board" data-group=${by}>
      ${cols.map((c) => html`<${Column} key=${c.id} col=${c} d=${d} by=${by} today=${today} drag=${drag} dragRef=${dragRef} setDrag=${setDrag} over=${over} setOver=${setOver}
        onDrop=${onDrop} onOpen=${setOpenKey} reload=${load} bucketDrag=${bucketDrag} buckets=${d.buckets} />`)}
      ${by === 'bucket' ? html`<div class="tb-newcol">${newBucket == null
        ? html`<button class="btn ghost" onClick=${() => setNewBucket('')}><${Icon} name="plus" size="15" /> Add bucket</button>`
        : html`<input class="input" autoFocus placeholder="Bucket name" value=${newBucket} aria-label="New bucket name" onInput=${(e) => setNewBucket(e.target.value)}
            onKeyDown=${(e) => { if (e.key === 'Enter') addBucket(); if (e.key === 'Escape') { e.stopPropagation(); setNewBucket(null); } }} onBlur=${addBucket} />`}</div>` : null}
    </div>
    ${openKey ? html`<${Details} k=${openKey} d=${d} onClose=${() => setOpenKey(null)} onChanged=${load} onManageLabels=${(e) => openL(e)} />` : null}
    ${fAt ? html`<${FilterPop} anchor=${fAt} onClose=${closeF} f=${fil} setF=${setF} d=${d} people=${people} />` : null}
    ${lAt ? html`<${LabelManager} anchor=${lAt} onClose=${closeL} d=${d} reload=${load} />` : null}
  </div>`;
}

// ------------------------------------------------------------------ charts
function StackBar({ row, max, onPick, label }) {
  const total = STATUS.reduce((n, [k]) => n + (row[k] || 0), 0);
  return html`<button class="tb-brow" onClick=${onPick} title=${`${label}: ${STATUS.map(([k, l]) => `${row[k] || 0} ${l.toLowerCase()}`).join(', ')}`}>
    <span class="tb-blabel clip">${label}</span>
    <span class="tb-btrack">${total ? STATUS.map(([k, l, c]) => (row[k] ? html`<span key=${k} class="tb-seg" style=${`width:${(row[k] / max) * 100}%;background:${c}`} aria-label=${`${row[k]} ${l}`}></span>` : null)) : html`<span class="faint small">None</span>`}</span>
    <span class="tb-bnum">${total}</span>
  </button>`;
}

export function TaskChartsView({ version, onPick }) {
  const [c, setC] = useState(null);
  const [d, setD] = useState(null);
  useEffect(() => { call('taskCharts').then(setC, toastError); call('taskBoard').then(setD, toastError); }, [version]);
  if (!c || !d) return html`<${Spinner} />`;
  const open = c.total.notStarted + c.total.inProgress + c.total.late;
  const pick = (groupBy, filter) => onPick({ groupBy, filter });
  const maxOf = (rows) => Math.max(1, ...rows.map((r) => STATUS.reduce((n, [k]) => n + (r[k] || 0), 0)));
  const ring = () => {
    const r = 52; const C = 2 * Math.PI * r; let off = 0;
    const total = Math.max(1, c.count);
    return html`<svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="Task status">
      <circle cx="70" cy="70" r=${r} fill="none" stroke="var(--line)" stroke-width="16" />
      ${STATUS.map(([k, , col]) => { const len = (c.total[k] / total) * C; const el = len ? html`<circle key=${k} cx="70" cy="70" r=${r} fill="none" stroke=${col} stroke-width="16" stroke-dasharray=${`${Math.max(0, len - 2)} ${C}`} stroke-dashoffset=${-off} transform="rotate(-90 70 70)" />` : null; off += len; return el; })}
      <text x="70" y="68" text-anchor="middle" class="tb-ringnum">${open}</text><text x="70" y="86" text-anchor="middle" class="tb-ringsub">open</text></svg>`;
  };
  return html`<div class="tb-charts">
    <section class="card pad tb-status">
      <h3>Status</h3>
      <div class="row" style="gap:24px;align-items:center;flex-wrap:wrap">${ring()}
        <div class="tb-tiles">${STATUS.map(([k, l, col]) => html`<button key=${k} class="tb-tile" onClick=${() => pick('progress', k === 'late' ? { due: 'late' } : {})}>
          <span class="tb-key" style=${`background:${col}`}></span><span class="small muted">${l}</span><b>${c.total[k]}</b></button>`)}</div></div>
      <div class="small faint mt">Completed counts the last 14 days. Click any number or bar to open the board filtered to it.</div>
    </section>
    <div class="tb-legend small muted">${STATUS.map(([k, l, col]) => html`<span key=${k}><span class="tb-key" style=${`background:${col}`}></span>${l}</span>`)}</div>
    <section class="card pad"><h3>By bucket</h3>${c.buckets.map((b) => html`<${StackBar} key=${b.id} row=${b} max=${maxOf(c.buckets)} label=${b.name} onPick=${() => pick('progress', { bucket: b.id })} />`)}</section>
    <section class="card pad"><h3>By priority</h3><div class="small faint">Open tasks</div>${c.priorities.map((p) => html`<${StackBar} key=${p.id} row=${p} max=${maxOf(c.priorities)} label=${PRI_NAME[p.id]} onPick=${() => pick('bucket', { pri: [p.id] })} />`)}</section>
    <section class="card pad"><h3>By person</h3><div class="small faint">Open tasks: yours and the ones you're waiting on</div>${c.people.length ? c.people.map((p) => html`<${StackBar} key=${p.id} row=${p} max=${maxOf(c.people)} label=${p.name} onPick=${() => pick('bucket', { who: p.name === 'Me' ? 'mine' : p.name })} />`) : html`<div class="small muted">No open tasks.</div>`}</section>
  </div>`;
}

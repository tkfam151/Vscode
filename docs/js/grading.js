// Grading: categories with weights, grading periods and the overall grade; returning many
// pieces of work at once; the student's to-do list and the teacher's to-review list.

import { h, when, letter, statusOf, kindIcon } from './assignments.js';
import { classWork } from './aids.js';
import { icon } from './home.js';
import { featureOn } from './features.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const rid = () => Math.random().toString(36).slice(2, 8);
const round1 = (x) => Math.round(x * 10) / 10;

/** Is a piece of work in a grading period? (by due date, or when it was set) */
export function inPeriod(a, period) {
  if (!period) return true;
  const d = (a.dueAt || a.createdAt || '').slice(0, 10);
  if (!d) return true;
  return (!period.start || d >= period.start) && (!period.end || d <= period.end);
}

/**
 * The overall grade. scoreOf(a) gives the mark that counts (or null).
 * Total mode: all marks over all points. Weighted: each category's percentage times its
 * weight; work with no category shares what is left of 100%. Returns { pct, parts } or { pct: null }.
 */
export function overallGrade(assignments, scoreOf, grading = {}, period = null) {
  const list = assignments.filter((a) => inPeriod(a, period));
  const cats = grading.mode === 'weighted' ? grading.categories || [] : [];
  const sums = new Map(); // bucket -> [got, max]
  for (const a of list) {
    const sc = scoreOf(a);
    if (sc == null) continue;
    const k = cats.length ? (cats.some((c) => c.id === a.settings?.category) ? a.settings.category : '') : 'all';
    const v = sums.get(k) || [0, 0];
    v[0] += Number(sc);
    v[1] += Number(a.points) || 0;
    sums.set(k, v);
  }
  if (!cats.length) {
    const [got, max] = sums.get('all') || [0, 0];
    return { pct: max ? round1((got / max) * 100) : null, parts: [] };
  }
  const left = Math.max(0, 100 - cats.reduce((n, c) => n + (Number(c.weight) || 0), 0));
  const buckets = [...cats.map((c) => ({ id: c.id, name: c.name, weight: Number(c.weight) || 0 })), ...(left ? [{ id: '', name: 'Other', weight: left }] : [])];
  let num = 0;
  let den = 0;
  const parts = [];
  for (const b of buckets) {
    const [got, max] = sums.get(b.id) || [0, 0];
    const pct = max ? (got / max) * 100 : null;
    parts.push({ ...b, pct: pct == null ? null : round1(pct) });
    if (pct != null && b.weight) {
      num += pct * b.weight;
      den += b.weight;
    }
  }
  return { pct: den ? round1(num / den) : null, parts };
}

/** "84.5% A", or "—". */
export const gradeText = (pct) => (pct == null ? '—' : `${pct}% ${letter(pct)}`);

/**
 * A select for the grading period (whole year + each period). onChange(period or null).
 * With no `chosen`, it starts on today's period and tells onChange once; otherwise it shows `chosen`.
 */
export function periodSelect(grading, onChange, chosen) {
  const periods = grading?.periods || [];
  if (!periods.length) return '';
  const sel = h('select', { 'aria-label': 'Grading period' }, h('option', { value: '' }, 'Whole year'), ...periods.map((p) => h('option', { value: p.id }, p.name)));
  const today = new Date().toISOString().slice(0, 10);
  const now = periods.find((p) => (!p.start || p.start <= today) && (!p.end || today <= p.end));
  sel.onchange = () => onChange(periods.find((p) => p.id === sel.value) || null);
  if (chosen !== undefined) sel.value = chosen?.id || '';
  else {
    sel.value = now?.id || '';
    queueMicrotask(() => onChange(now || null));
  }
  return sel;
}

/** Teacher: the class's grading settings. */
export function gradingDialog({ backend, classId, grading = {}, onSave }) {
  const err = errorBox();
  const g = structuredClone({ mode: 'total', categories: [], periods: [], showOverall: false, ...grading });
  const weighted = h('input', { type: 'radio', name: 'gmode', checked: g.mode === 'weighted' });
  const total = h('input', { type: 'radio', name: 'gmode', checked: g.mode !== 'weighted' });
  const show = h('input', { type: 'checkbox', checked: !!g.showOverall });
  const catList = h('div', {});
  const perList = h('div', {});
  const sumNote = h('p', { class: 'muted small' });
  const drawCats = () => {
    drawSum();
    catList.replaceChildren(
      ...g.categories.map((c, i) =>
        h(
          'div',
          { class: 'row' },
          h('input', { value: c.name, maxlength: 40, placeholder: 'e.g. Homework', 'aria-label': 'Category name', class: 'grow', oninput: (e) => (c.name = e.target.value) }),
          h('input', { type: 'number', min: 0, max: 100, value: c.weight, class: 'pts', 'aria-label': 'Weight %', oninput: (e) => ((c.weight = Number(e.target.value) || 0), drawSum()) }),
          h('span', { class: 'muted small' }, '%'),
          h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (g.categories.splice(i, 1), drawCats()) }, '✕'),
        ),
      ),
      g.categories.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (g.categories.push({ id: rid(), name: '', weight: 0 }), drawCats()) }, '＋ Category') : '',
    );
  };
  const drawSum = () => {
    const sum = g.categories.reduce((n, c) => n + (Number(c.weight) || 0), 0);
    sumNote.textContent = `Weights add up to ${sum}%.${sum < 100 ? ` Work with no category counts for the other ${100 - sum}%.` : ''}`;
    sumNote.classList.toggle('error', sum > 100);
  };
  const drawPers = () =>
    perList.replaceChildren(
      ...g.periods.map((p, i) =>
        h(
          'div',
          { class: 'row' },
          h('input', { value: p.name, maxlength: 40, placeholder: 'e.g. Term 1', 'aria-label': 'Period name', class: 'grow', oninput: (e) => (p.name = e.target.value) }),
          h('input', { type: 'date', value: p.start || '', 'aria-label': 'Starts', oninput: (e) => (p.start = e.target.value) }),
          h('span', { class: 'muted small' }, 'to'),
          h('input', { type: 'date', value: p.end || '', 'aria-label': 'Ends', oninput: (e) => (p.end = e.target.value) }),
          h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (g.periods.splice(i, 1), drawPers()) }, '✕'),
        ),
      ),
      g.periods.length < 8 ? h('button', { type: 'button', class: 'btn small', onclick: () => (g.periods.push({ id: rid(), name: '', start: '', end: '' }), drawPers()) }, '＋ Grading period') : '',
    );
  drawCats();
  drawPers();
  const catBox = h('div', {}, catList, sumNote);
  const showCats = () => (catBox.hidden = !weighted.checked);
  weighted.onchange = total.onchange = showCats;
  showCats();
  const close = () => (dlg.close(), dlg.remove());
  const save = h('button', { type: 'button', class: 'btn primary' }, 'Save');
  save.onclick = async () => {
    err.hidden = true;
    try {
      g.mode = weighted.checked ? 'weighted' : 'total';
      g.showOverall = show.checked;
      g.categories = g.categories.filter((c) => c.name.trim()).map((c) => ({ id: c.id, name: c.name.trim().slice(0, 40), weight: Math.max(0, Math.min(100, Math.round(Number(c.weight) || 0))) }));
      g.periods = g.periods.filter((p) => p.name.trim()).map((p) => ({ id: p.id, name: p.name.trim().slice(0, 40), start: p.start || null, end: p.end || null }));
      for (const p of g.periods) if (p.start && p.end && p.start > p.end) throw new Error(`${p.name} ends before it starts`);
      if (g.mode === 'weighted' && !g.categories.length) throw new Error('Add at least one category, or choose "Total points"');
      await backend.setGrading(classId, g);
      close();
      onSave?.(g);
    } catch (e) {
      showError(err, e);
    }
  };
  const dlg = h(
    'dialog',
    { class: 'card grading-dialog', 'aria-label': 'Grading settings' },
    h('h3', {}, 'Grading settings'),
    h('p', { class: 'small' }, 'How the overall grade is worked out'),
    h('label', { class: 'inline' }, total, ' Total points: all marks added up, over all points'),
    h('label', { class: 'inline' }, weighted, ' Weighted categories: e.g. Homework 40%, Tests 60%'),
    catBox,
    h('p', { class: 'small' }, 'Grading periods (terms or semesters), to see the grade for each one'),
    perList,
    h('label', { class: 'inline' }, show, ' Students can see their overall grade'),
    err,
    h('div', { class: 'row' }, save, h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel')),
  );
  dlg.addEventListener('cancel', close);
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

/** Returns many pieces of work: items are [{ assignmentId, studentId }]. */
export async function returnMany(backend, items, onProgress) {
  let n = 0;
  for (const it of items) {
    await backend.gradeSubmission(it.assignmentId, it.studentId, { status: 'returned' });
    onProgress?.(++n, items.length);
  }
  return n;
}

// ------------------------------------------------------------ student to-do --

/** Every class's work for a student, in three lists: to do, missing and done. */
export function todoView({ backend, page, me }) {
  const err = errorBox();
  const pick = h('select', { 'aria-label': 'Class' }, h('option', { value: '' }, 'All classes'));
  const tabs = h('div', { class: 'todo-tabs', role: 'tablist' });
  const list = h('div', { class: 'todo-list' });
  let tab = 'todo';
  let all = [];
  const view = page(h('p', {}, h('a', { href: '#' }, '← My classes')), h('div', { class: 'row spread' }, h('h2', {}, 'To-do'), pick), err, tabs, list);
  const bucket = (k) => (['assigned'].includes(k) ? 'todo' : k === 'missing' ? 'missing' : 'done');
  const draw = () => {
    const rows = all.filter((x) => !pick.value || x.c.id === pick.value);
    const n = { todo: 0, missing: 0, done: 0 };
    for (const x of rows) n[x.b]++;
    tabs.replaceChildren(
      ...[['todo', 'Assigned'], ['missing', 'Missing'], ['done', 'Done']].map(([k, label]) =>
        h('button', { type: 'button', role: 'tab', class: `class-tab${tab === k ? ' active' : ''}`, 'aria-selected': String(tab === k), onclick: () => ((tab = k), draw()) }, `${label} (${n[k]})`),
      ),
    );
    const show = rows.filter((x) => x.b === tab);
    const sorted = tab === 'done' ? show.sort((x, y) => String(y.a.mine?.turnedInAt || '').localeCompare(String(x.a.mine?.turnedInAt || ''))) : show.sort((x, y) => String(x.a.dueAt || '9999').localeCompare(String(y.a.dueAt || '9999')));
    list.replaceChildren(
      ...(sorted.length
        ? sorted.map(({ a, c, st }) =>
            h(
              'a',
              { class: 'card link todo-item', href: `#/assignment/${a.id}` },
              h('span', { class: 'cw-pic', title: a.kind === 'quiz' ? 'Quiz' : 'Code' }, icon(a.kind === 'quiz' ? 'ask' : 'code')),
              h('div', { class: 'assign-name' }, h('strong', {}, a.title), h('div', { class: 'muted small' }, c.name)),
              h('span', { class: `pill ${st.cls}` }, st.label),
              h('div', { class: 'assign-when muted small' }, a.dueAt ? `Due ${when(a.dueAt)}` : 'No due date'),
            ),
          )
        : [h('p', { class: 'muted' }, tab === 'todo' ? '🎉 Nothing to do right now.' : tab === 'missing' ? 'Nothing missing. Well done!' : 'Nothing handed in yet.')]),
    );
  };
  classWork(backend, me.id, true)
    .then((classes) => {
      all = [];
      for (const { c, work } of classes) {
        if (!featureOn(c.features, 'todo')) continue;
        pick.append(h('option', { value: c.id }, c.name));
        for (const a of work) {
          const st = statusOf(a, a.mine);
          all.push({ a, c, st, b: bucket(st.key) });
        }
      }
      draw();
    })
    .catch((e) => showError(err, e));
  pick.onchange = draw;
  return view;
}

// -------------------------------------------------------- teacher to-review --

/** Everything waiting to be marked or returned, across a teacher's classes. */
export function toReviewView({ backend, page, me }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: '#' }, '← My classes')), h('h2', {}, 'To review'), h('p', { class: 'muted' }, 'Work handed in and waiting for a mark, and marked work not yet returned, in all your classes.'), err, list);
  (async () => {
    const classes = (await backend.listClasses()).filter((c) => !c.archivedAt && c.mine !== false && featureOn(c.features, 'assignments'));
    const groups = await Promise.all(classes.map(async (c) => ({ c, work: (await backend.listAssignments(c.id).catch(() => [])).filter((a) => a.toMark || a.toReturn) })));
    const busy = groups.filter((g) => g.work.length);
    list.replaceChildren(
      ...(busy.length
        ? busy.map(({ c, work }) =>
            h(
              'div',
              { class: 'card review-class' },
              h('h3', {}, c.name),
              ...work
                .sort((x, y) => String(x.dueAt || '9999').localeCompare(String(y.dueAt || '9999')))
                .map((a) =>
                  h(
                    'div',
                    { class: 'row spread review-row' },
                    h('span', { class: 'review-name' }, h('span', { class: 'cw-pic', title: a.kind === 'quiz' ? 'Quiz' : 'Code' }, icon(a.kind === 'quiz' ? 'ask' : 'code')), h('strong', {}, a.title), h('span', { class: 'muted small' }, a.dueAt ? ` · due ${when(a.dueAt)}` : '')),
                    h(
                      'span',
                      { class: 'row' },
                      a.toMark ? h('span', { class: 'pill blue' }, `${a.toMark} to mark`) : '',
                      a.toReturn ? h('span', { class: 'pill wait' }, `${a.toReturn} to return`) : '',
                      h('a', { class: 'btn small primary', href: `#/grades/${c.id}?a=${a.id}` }, 'Open'),
                    ),
                  ),
                ),
            ),
          )
        : [h('p', { class: 'muted' }, '🎉 Nothing waiting. Everything handed in has been marked and returned.')]),
    );
  })().catch((e) => showError(err, e));
  return view;
}

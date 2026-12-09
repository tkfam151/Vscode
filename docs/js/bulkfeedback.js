// 💬 Feedback to many: one comment (and, if there is a rubric, one rubric
// mark) for several students at once. 🧩 Common mistakes: the checks that most
// hand-ins fail, each with a one-click comment to everyone who failed it.

import { h } from './assignments.js';

const fmt = (n) => (n == null || n === '' ? '' : String(Math.round(Number(n) * 100) / 100));

/**
 * a: the assignment; students: [{ studentId, displayName }]; subOf(aid, sid): the submission or null.
 * preselect: student ids to tick (default: everyone who handed in); comment: text to start with.
 */
export function bulkFeedbackDialog({ backend, a, students, subOf, preselect = null, comment = '', title = '💬 Feedback to many', onDone }) {
  const handedIn = students.filter((st) => {
    const s = subOf(a.id, st.studentId);
    return s && s.status !== 'working';
  });
  const pool = handedIn.length ? handedIn : students;
  const picked = new Set(preselect || handedIn.map((st) => st.studentId));
  const dlg = h('dialog', { class: 'push-dialog bulk-dialog' });
  const close = () => (dlg.close(), dlg.remove());
  const msg = h('p', { class: 'small', role: 'status' });
  const count = h('strong', {});
  const showCount = () => (count.textContent = `${picked.size} student${picked.size === 1 ? '' : 's'}`);
  const chips = h(
    'div',
    { class: 'chip-row' },
    pool.map((st) => {
      const box = h('input', { type: 'checkbox', checked: picked.has(st.studentId), onchange: (e) => (e.target.checked ? picked.add(st.studentId) : picked.delete(st.studentId), showCount()) });
      return h('label', { class: 'inline chip' }, box, ` ${st.displayName}`);
    }),
  );
  const text = h('textarea', { rows: 4, maxlength: 4000, placeholder: 'Your comment. It is added under any feedback they already have.' }, comment);
  const rubric = a.rubric || [];
  const row = rubric.length ? h('select', { 'aria-label': 'Rubric row' }, h('option', { value: '' }, 'No rubric mark'), rubric.map((r) => h('option', { value: r.id }, `${r.text} (/${fmt(r.points)})`))) : null;
  const pts = rubric.length ? h('input', { type: 'number', min: 0, step: 'any', class: 'pts', 'aria-label': 'Rubric points' }) : null;
  const back = h('input', { type: 'checkbox' });
  const go = h('button', { class: 'btn primary', type: 'button' }, 'Add feedback');
  go.onclick = async () => {
    const add = text.value.trim();
    const r = row?.value ? rubric.find((x) => x.id === row.value) : null;
    if (!add && !r) return (msg.textContent = 'Write a comment or pick a rubric mark.');
    if (r && (pts.value === '' || Number(pts.value) < 0 || Number(pts.value) > Number(r.points))) return (msg.textContent = `Rubric points must be from 0 to ${fmt(r.points)}.`);
    if (!picked.size) return (msg.textContent = 'Tick at least one student.');
    go.disabled = true;
    let n = 0;
    try {
      for (const sid of picked) {
        msg.textContent = `Saving ${++n} / ${picked.size}…`;
        const s = (await backend.getSubmission(a.id, sid)) || {};
        const changes = {};
        if (add) changes.feedback = s.feedback?.trim() ? `${s.feedback.trim()}\n\n${add}` : add;
        if (r) {
          changes.rubricScores = { ...(s.rubricScores || {}), [r.id]: Number(pts.value) };
          changes.score = rubric.reduce((t, x) => t + Number(changes.rubricScores[x.id] || 0), 0);
        }
        if (back.checked) changes.status = 'returned';
        await backend.gradeSubmission(a.id, sid, changes);
      }
      msg.textContent = `✓ Done for ${picked.size} student${picked.size === 1 ? '' : 's'}.`;
      onDone?.();
      setTimeout(close, 900);
    } catch (e) {
      msg.textContent = '⚠ ' + e.message;
      go.disabled = false;
    }
  };
  showCount();
  dlg.append(
    h('div', { class: 'row spread' }, h('h3', {}, title), h('button', { class: 'btn small', type: 'button', onclick: close, 'aria-label': 'Close' }, '✕')),
    h('p', { class: 'small' }, `${a.title} · `, count),
    chips,
    h('label', {}, 'Comment', text),
    row && h('div', { class: 'row' }, h('label', {}, 'Rubric', row), h('label', {}, 'Points', pts)),
    h('label', { class: 'inline small' }, back, ' Also return it, so they see it now'),
    h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancel')),
    msg,
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/** The failed checks across the hand-ins, most common first: [{ name, who: [studentId] }]. */
export function failedChecks(a, students, subOf) {
  const by = new Map();
  for (const st of students) {
    const s = subOf(a.id, st.studentId);
    if (!s || s.status === 'working') continue;
    for (const r of s.checkResults || []) {
      if (r.pass) continue;
      const k = r.name || 'A check';
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(st.studentId);
    }
  }
  return [...by].map(([name, who]) => ({ name, who })).sort((x, y) => y.who.length - x.who.length);
}

/** 🧩 A small fold-out list of common mistakes, each with a comment button. */
export function commonMistakes({ backend, a, students, subOf, onDone }) {
  const list = failedChecks(a, students, subOf);
  if (!list.length) return '';
  return h(
    'details',
    { class: 'mistakes', 'data-feature': 'mistakes' },
    h('summary', {}, `🧩 Common mistakes (${list.length})`),
    h(
      'ul',
      { class: 'mistake-list' },
      list.slice(0, 12).map((m) =>
        h(
          'li',
          {},
          h('span', {}, `✗ ${m.name}`, h('span', { class: 'muted small' }, ` · ${m.who.length} student${m.who.length === 1 ? '' : 's'}`)),
          h(
            'button',
            {
              class: 'btn small',
              type: 'button',
              title: `Comment to everyone who failed "${m.name}"`,
              onclick: () => bulkFeedbackDialog({ backend, a, students, subOf, preselect: m.who, comment: `Your code doesn't pass "${m.name}" yet. `, title: '🧩 Comment on a common mistake', onDone }),
            },
            '💬 Comment',
          ),
        ),
      ),
    ),
  );
}

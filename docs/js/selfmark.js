// 🪞 Mark yourself first: before handing in work that has a rubric, the student
// gives themselves a mark for each criterion (and can say why). It is kept with
// the hand-in as answers.__self, and the teacher sees it next to their own marks.

import { h } from './assignments.js';

const fmt = (n) => String(Math.round(Number(n || 0) * 100) / 100);

/** Asks the student for their own marks. Resolves to { scores, note } or null if they cancel. */
export function askSelfMark(rubric) {
  return new Promise((resolve) => {
    const scores = {};
    const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Why? What went well, and what would you improve? (optional)' });
    const msg = h('p', { class: 'small', role: 'status' });
    const box = h('div', { class: 'builder-back', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mark yourself first' });
    const done = (v) => (box.remove(), resolve(v));
    box.append(
      h(
        'div',
        { class: 'builder card selfmark' },
        h('h3', {}, '🪞 Mark yourself first'),
        h('p', { class: 'muted small' }, 'Before you hand in, give yourself a mark for each part. Your teacher sees your marks next to theirs. It doesn’t change your mark.'),
        ...rubric.map((r) =>
          h(
            'label',
            { class: 'rubric-line' },
            h('span', {}, r.text),
            h('span', { class: 'row' }, h('input', { type: 'number', min: 0, max: r.points, step: 'any', class: 'pts', 'aria-label': `My mark for ${r.text}`, oninput: (e) => (scores[r.id] = e.target.value === '' ? null : Math.max(0, Math.min(Number(r.points), Number(e.target.value)))) }), h('span', { class: 'muted small' }, `/ ${fmt(r.points)}`)),
          ),
        ),
        note,
        msg,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn primary',
              type: 'button',
              onclick: () => {
                if (rubric.some((r) => scores[r.id] == null)) return (msg.textContent = 'Give yourself a mark for every part.');
                done({ scores, note: note.value.trim().slice(0, 500) });
              },
            },
            'Hand in',
          ),
          h('button', { class: 'btn ghost', type: 'button', onclick: () => done(null) }, 'Cancel'),
        ),
      ),
    );
    document.body.append(box);
    box.querySelector('input')?.focus();
  });
}

/** The student's own marks for one submission, or null. */
export const selfOf = (s) => (s?.answers?.__self && typeof s.answers.__self === 'object' ? s.answers.__self : null);

/** For the teacher: what the student gave themselves, against the teacher's marks so far. */
export function selfMarkSummary(rubric, self, teacherScores = {}) {
  if (!self) return '';
  const mine = rubric.reduce((n, r) => n + Number(self.scores?.[r.id] || 0), 0);
  const marked = rubric.every((r) => teacherScores[r.id] != null);
  const theirs = rubric.reduce((n, r) => n + Number(teacherScores[r.id] || 0), 0);
  const max = rubric.reduce((n, r) => n + Number(r.points || 0), 0);
  const gap = marked ? mine - theirs : null;
  return h(
    'div',
    { class: 'selfmark-summary small' },
    h('strong', {}, `🪞 They gave themselves ${fmt(mine)} / ${fmt(max)}`),
    marked ? h('span', { class: Math.abs(gap) >= max * 0.2 ? 'gap big' : 'gap' }, gap === 0 ? ' · the same as you' : ` · ${fmt(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than you`) : '',
    self.note ? h('div', { class: 'muted' }, `“${self.note}”`) : '',
  );
}

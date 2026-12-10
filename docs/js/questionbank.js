// 🙋 Class question bank: students write questions for their classmates (multiple
// choice or a short answer); the teacher approves each one before classmates see it.
// Writing good questions is a way to learn too.

import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const STATUS = { waiting: '⏳ Waiting for your teacher', approved: '✅ In the question bank', rejected: '✗ Not used' };

export function questionBankView({ backend, page, classId, me }) {
  const teacher = me.role !== 'student';
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  let qs = [];

  // ---- a student writes a question ----
  const kind = h('select', { 'aria-label': 'Kind of question' }, h('option', { value: 'choice' }, 'Multiple choice'), h('option', { value: 'short' }, 'Short answer'));
  const text = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Your question, e.g. What does len("cat") give?', 'aria-label': 'Your question' });
  const opts = [0, 1, 2, 3].map((i) => h('input', { maxlength: 200, placeholder: `Choice ${i + 1}${i > 1 ? ' (optional)' : ''}`, 'aria-label': `Choice ${i + 1}` }));
  const rightPick = opts.map((_, i) => h('input', { type: 'radio', name: 'qb-right', value: String(i), 'aria-label': `Choice ${i + 1} is right`, checked: i === 0 }));
  const shortAns = h('input', { maxlength: 200, placeholder: 'The right answer', 'aria-label': 'The right answer' });
  const optBox = h('div', { class: 'qb-opts' }, opts.map((o, i) => h('label', { class: 'inline' }, rightPick[i], o)), h('p', { class: 'muted small' }, 'Tick the right one.'));
  const shortBox = h('div', { hidden: true }, shortAns);
  kind.onchange = () => {
    optBox.hidden = kind.value !== 'choice';
    shortBox.hidden = kind.value === 'choice';
  };
  const werr = errorBox();
  const writeCard = !teacher
    ? h(
        'div',
        { class: 'card' },
        h('h3', {}, '✍ Write a question for the class'),
        h('div', { class: 'row' }, kind),
        text,
        optBox,
        shortBox,
        werr,
        h('button', {
          class: 'btn primary', type: 'button',
          onclick: async () => {
            werr.hidden = true;
            try {
              const options = kind.value === 'choice' ? opts.map((o) => o.value.trim()) : [];
              const answer = kind.value === 'choice' ? opts[rightPick.findIndex((r) => r.checked)].value.trim() : shortAns.value.trim();
              await backend.writeStudentQuestion(classId, kind.value, text.value, options.filter(Boolean), answer);
              text.value = shortAns.value = '';
              opts.forEach((o) => (o.value = ''));
              load();
            } catch (e) {
              showError(werr, e);
            }
          },
        }, 'Send to my teacher'),
      )
    : '';

  const item = (q) => {
    const out = h('div', { class: 'qb-item card' });
    const result = h('span', { class: 'small', role: 'status' });
    const head = h('div', { class: 'row spread' }, h('strong', {}, q.text), h('span', { class: 'muted small' }, teacher || q.mine ? `by ${q.author}` : ''));
    const parts = [head];
    if (teacher || q.mine) {
      parts.push(
        q.kind === 'choice' ? h('ul', { class: 'qb-choices' }, q.options.map((o) => h('li', { class: o === q.answer ? 'right' : '' }, o, o === q.answer ? ' ✓' : ''))) : h('p', { class: 'small' }, 'Answer: ', h('strong', {}, q.answer)),
        h('p', { class: 'muted small' }, `${STATUS[q.status]}${q.status === 'approved' ? ` · ${q.tries} tried, ${q.right} right` : ''}${q.note ? ` · Teacher: ${q.note}` : ''}`),
      );
      const btns = [];
      if (teacher && q.status !== 'approved') btns.push(h('button', { class: 'btn small primary', type: 'button', onclick: () => act(() => backend.reviewStudentQuestion(q.id, true)) }, '✓ Approve'));
      if (teacher && q.status === 'waiting')
        btns.push(h('button', { class: 'btn small', type: 'button', onclick: () => { const note = prompt('Why not? (optional, the student sees this)') ?? null; if (note !== null) act(() => backend.reviewStudentQuestion(q.id, false, note)); } }, '✗ Not this one'));
      if (teacher || (q.mine && q.status !== 'approved')) btns.push(h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Delete this question?') && act(() => backend.deleteStudentQuestion(q.id)) }, '🗑'));
      if (btns.length) parts.push(h('div', { class: 'row' }, btns));
    } else {
      // a classmate answers it
      let pick = '';
      const input =
        q.kind === 'choice'
          ? h('div', { class: 'qb-choices' }, q.options.map((o) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: `qb-${q.id}`, onchange: () => (pick = o) }), ` ${o}`)))
          : h('input', { placeholder: 'Your answer', 'aria-label': 'Your answer', oninput: (e) => (pick = e.target.value) });
      parts.push(
        input,
        h('div', { class: 'row' }, h('button', {
          class: 'btn small', type: 'button',
          onclick: async () => {
            try {
              const ok = await backend.tryStudentQuestion(q.id, pick);
              result.textContent = ok ? '✅ Right!' : '✗ Not quite: try again';
              result.className = `small ${ok ? 'ok-line' : 'error'}`;
            } catch (e) {
              result.textContent = e.message;
            }
          },
        }, 'Check'), result, q.tried === true ? h('span', { class: 'pill on' }, '✓ done') : ''),
        h('p', { class: 'muted small' }, `Written by ${q.author}`),
      );
    }
    out.replaceChildren(...parts);
    return out;
  };
  const act = async (fn) => {
    err.hidden = true;
    try {
      await fn();
      load();
    } catch (e) {
      showError(err, e);
    }
  };
  const load = async () => {
    try {
      qs = await backend.studentQuestions(classId);
      const waiting = qs.filter((q) => q.status === 'waiting' && (teacher || q.mine));
      const mine = qs.filter((q) => !teacher && q.mine && q.status !== 'waiting');
      const bank = qs.filter((q) => q.status === 'approved' && !q.mine);
      list.replaceChildren(
        waiting.length ? h('h3', {}, teacher ? `⏳ To check (${waiting.length})` : '⏳ Waiting for your teacher') : '',
        ...waiting.map(item),
        mine.length ? h('h3', {}, 'My questions') : '',
        ...mine.map(item),
        h('h3', {}, teacher ? `✅ In the bank (${qs.filter((q) => q.status === 'approved').length})` : `🙋 Questions from classmates (${bank.length})`),
        ...(teacher ? qs.filter((q) => q.status === 'approved') : bank).map(item),
        !(teacher ? qs.some((q) => q.status === 'approved') : bank.length) ? h('p', { class: 'muted' }, 'None yet.') : '',
        teacher && qs.some((q) => q.status === 'rejected') ? h('details', {}, h('summary', {}, 'Not used'), ...qs.filter((q) => q.status === 'rejected').map(item)) : '',
      );
    } catch (e) {
      showError(err, e);
    }
  };
  load();
  return page(
    h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : '#' }, '← Back')),
    h('h2', {}, '🙋 Class question bank'),
    h('p', { class: 'muted' }, teacher ? 'Students write questions for each other. Check each one: approved questions go into the bank for the class to answer.' : 'Write questions for your classmates and answer theirs. Your teacher checks each question first.'),
    err,
    writeCard,
    list,
  );
}

// 📚 Class problems: a teacher writes their own short Python problems (read
// with input(), print the answer). They show up next to the built-in ones in
// the contest card and in students' battle challenges. Saved on the class.

import { h } from './assignments.js';

const MAX = 20;

/** The class's own problems, in the same shape as PROBLEMS in contest.js. */
export async function classProblems(backend, classId) {
  const st = await backend.classState?.(classId).catch(() => null);
  return (st?.problems || []).filter((p) => p && p.id && p.title && Array.isArray(p.tests) && p.tests.length);
}

const slug = () => 'c-' + Math.random().toString(36).slice(2, 9);

/** The teacher's editor: add, change and remove the class's problems. */
export async function problemsDialog({ backend, classId }) {
  const { runPython } = await import('./contest.js');
  let list = await classProblems(backend, classId);
  const dlg = h('dialog', { class: 'push-dialog problems-dialog' });
  const close = () => (dlg.close(), dlg.remove());
  const msg = h('p', { class: 'small', role: 'status' });
  const rows = h('div', { class: 'prob-list' });
  const form = h('div', { class: 'prob-form' });

  const save = async (next) => {
    msg.textContent = 'Saving…';
    try {
      await backend.setClassState(classId, { problems: next });
      list = next;
      msg.textContent = '✓ Saved. They show in the contest card and in battles.';
      drawList();
    } catch (e) {
      msg.textContent = '⚠ ' + e.message;
    }
  };

  const drawList = () =>
    rows.replaceChildren(
      ...(list.length
        ? list.map((p) =>
            h(
              'div',
              { class: 'row spread prob-row' },
              h('span', {}, `${'⭐'.repeat(p.level || 1)} ${p.title}`, h('span', { class: 'muted small' }, ` · ${p.tests.length} check${p.tests.length === 1 ? '' : 's'}`)),
              h('span', {}, h('button', { class: 'btn small', type: 'button', onclick: () => edit(p) }, 'Edit'), ' ', h('button', { class: 'btn small', type: 'button', onclick: () => confirm(`Remove "${p.title}"?`) && save(list.filter((x) => x.id !== p.id)) }, 'Remove')),
            ),
          )
        : [h('p', { class: 'muted small' }, 'No class problems yet.')]),
    );

  const edit = (p = null) => {
    const title = h('input', { maxlength: 60, value: p?.title || '', placeholder: 'Title, like Count the sheep' });
    const level = h('select', { 'aria-label': 'Level' }, [1, 2, 3].map((n) => h('option', { value: n }, '⭐'.repeat(n))));
    level.value = String(p?.level || 1);
    const text = h('textarea', { rows: 2, maxlength: 600, placeholder: 'What to read and what to print' }, p?.text || '');
    const starter = h('textarea', { rows: 2, class: 'mono', maxlength: 1000, placeholder: 'Starter code, like n = int(input())' }, p?.starter || '');
    const model = h('textarea', { rows: 3, class: 'mono', maxlength: 3000, placeholder: 'Your answer (optional, not saved): fills in the outputs below' });
    const checks = h('div', { class: 'prob-checks' });
    const addCheck = (input = '', expected = '') => {
      if (checks.children.length >= 6) return;
      checks.append(h('div', { class: 'prob-check' }, h('textarea', { rows: 2, class: 'mono', 'aria-label': 'Input', placeholder: 'Input' }, input), h('textarea', { rows: 2, class: 'mono', 'aria-label': 'Should print', placeholder: 'Should print' }, expected), h('button', { class: 'btn small', type: 'button', title: 'Remove this check', onclick: (e) => e.target.closest('.prob-check').remove() }, '✕')));
    };
    (p?.tests?.length ? p.tests : [{}, {}]).forEach((t) => addCheck(t.input || '', t.expected || ''));
    const read = () => [...checks.children].map((c) => ({ input: c.children[0].value, expected: c.children[1].value.replace(/\s+$/, '') }));
    const fill = async () => {
      if (!model.value.trim()) return (msg.textContent = 'Write your answer first.');
      msg.textContent = 'Running your answer…';
      try {
        for (const c of checks.children) {
          const r = await runPython(model.value, c.children[0].value, 60000);
          if (r.status) throw new Error(String(r.output).trim().split('\n').pop());
          c.children[1].value = String(r.output || '').replace(/\s+$/, '');
        }
        msg.textContent = '✓ Outputs filled in from your answer.';
      } catch (e) {
        msg.textContent = '⚠ Your answer stopped: ' + e.message;
      }
    };
    const done = () => {
      const tests = read().filter((t) => t.expected !== '');
      if (!title.value.trim()) return (msg.textContent = 'Give it a title.');
      if (!tests.length) return (msg.textContent = 'Add at least one check with something it should print.');
      const q = { id: p?.id || slug(), title: title.value.trim(), level: Number(level.value), text: text.value.trim(), starter: starter.value, tests };
      if (!p && list.length >= MAX) return (msg.textContent = `A class can have up to ${MAX} problems.`);
      form.replaceChildren();
      save(p ? list.map((x) => (x.id === p.id ? q : x)) : [...list, q]);
    };
    form.replaceChildren(
      h('h4', {}, p ? `Edit: ${p.title}` : 'New problem'),
      h('div', { class: 'row' }, h('label', { class: 'grow' }, 'Title', title), h('label', {}, 'Level', level)),
      h('label', {}, 'Problem', text),
      h('label', {}, 'Starter code', starter),
      h('details', {}, h('summary', { class: 'small' }, '✨ Fill outputs from your answer'), model, h('button', { class: 'btn small', type: 'button', onclick: fill }, '▶ Run my answer on each input')),
      h('div', { class: 'row spread' }, h('strong', { class: 'small' }, 'Checks (input → should print)'), h('button', { class: 'btn small', type: 'button', onclick: () => addCheck() }, '＋ Check')),
      checks,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: done }, p ? 'Save' : 'Add problem'), h('button', { class: 'btn', type: 'button', onclick: () => form.replaceChildren() }, 'Cancel')),
    );
    title.focus();
  };

  drawList();
  dlg.append(
    h('div', { class: 'row spread' }, h('h3', {}, '📚 Class problems'), h('button', { class: 'btn small', type: 'button', onclick: close, 'aria-label': 'Close' }, '✕')),
    h('p', { class: 'muted small' }, 'Your own short problems for contests and battles. Students read with input() and print the answer; each check gives an input and what it should print.'),
    rows,
    h('button', { class: 'btn small', type: 'button', onclick: () => edit() }, '＋ New problem'),
    form,
    msg,
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

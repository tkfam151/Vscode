// A student's own learning tools: 📓 My errors (every kind of error they met,
// what it means and their own note on fixing it), 🗺 My skills (how they do on
// each skill in a class) and 🔁 practising the quiz questions they got wrong.

import { h } from './assignments.js';
import { answerInput, isNewType } from './quiztypes.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const ago = (iso) => {
  const d = Math.round((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

// What each kind of error usually means, in one line.
export const ERROR_KINDS = {
  SyntaxError: "Python couldn't read how a line is written: look for a missing bracket, colon, comma or quote at the ^ or just before it.",
  IndentationError: 'The spaces at the start of a line are wrong: lines inside an if, for, while or def move right by 4 spaces, and lines in the same block line up.',
  TabError: 'Tabs and spaces are mixed for indenting. Use only spaces (the Tab key in the editor adds spaces).',
  NameError: "Python doesn't know a name: check spelling and capitals, create the variable before using it, and put text in quotes.",
  TypeError: 'Two things of the wrong kind were used together, like text + a number. Use int(...) or str(...) to change one.',
  ValueError: 'The kind is right but the value is not, like int("hello"). Check what was typed in.',
  IndexError: 'A list position that does not exist. Positions start at 0, and the last one is len(list) - 1.',
  KeyError: 'That key is not in the dictionary. Check spelling, or use .get(key).',
  ZeroDivisionError: 'Something was divided by zero. Check the number before dividing.',
  AttributeError: "That kind of thing doesn't have that method or property: check spelling, and what the variable really holds.",
  ModuleNotFoundError: "Python can't find that module: check the spelling of the import.",
  ImportError: 'Something in the import line is wrong: check the names.',
  UnboundLocalError: 'A variable is used inside a function before it gets a value there. Pass it in as a parameter, or give it a value first.',
  RecursionError: 'A function keeps calling itself and never stops. It needs a case that returns without calling itself.',
  EOFError: 'input() found nothing to read. Type something in the terminal when the program asks.',
  FileNotFoundError: 'That file is not there. Check its name and folder.',
  ReferenceError: 'JavaScript does not know that name: check spelling, and declare it with let or const first.',
};

/** 📓 My errors (#/my-errors) */
export function errorJournalView({ backend, page }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: '#' }, '← My classes')), h('h2', {}, '📓 My errors'), h('p', { class: 'muted small' }, 'Every kind of error your programs stopped with, how often, and your own note on how you fix it. Only you can see this.'), err, body);
  backend
    .myErrors()
    .then((list) => {
      if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No errors yet. When a program stops with an error, it shows up here.'));
      body.replaceChildren(
        h(
          'div',
          { class: 'err-journal' },
          list.map((e) => {
            const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'How I fix it, in my own words…', 'aria-label': `How I fix ${e.kind}` }, e.note || '');
            const saved = h('span', { class: 'muted small', role: 'status' });
            let t = null;
            note.oninput = () => {
              clearTimeout(t);
              saved.textContent = '';
              t = setTimeout(() => backend.setErrorNote(e.kind, note.value).then(() => (saved.textContent = '✓ Saved'), (x) => showError(err, x)), 700);
            };
            return h(
              'div',
              { class: 'card err-item' },
              h('div', { class: 'row spread' }, h('strong', {}, e.kind), h('span', { class: 'muted small' }, `${e.n}× · last ${ago(e.lastAt)}`)),
              h('p', { class: 'small' }, ERROR_KINDS[e.kind] || 'Read the last line of the error: it says what went wrong and on which line.'),
              note,
              saved,
            );
          }),
        ),
      );
    })
    .catch((e) => showError(err, e));
  return view;
}

/** 🗺 My skills (#/my-skills/<classId>): marks on returned work, grouped by the skills the teacher tagged. */
export function mySkillsView({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, '🗺 My skills');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: `#/work/${classId}` }, '← Assignments')), title, err, body);
  backend
    .listAssignments(classId)
    .then((items) => {
      const by = new Map();
      for (const a of items) for (const k of a.settings?.skills || []) by.has(k) ? by.get(k).push(a) : by.set(k, [a]);
      if (!by.size) return body.replaceChildren(h('p', { class: 'muted' }, "Your teacher hasn't tagged any work with skills yet."));
      const rows = [...by].map(([skill, work]) => {
        const marked = work.filter((a) => a.mine?.status === 'returned' && a.mine.score != null && a.points > 0);
        const pct = marked.length ? Math.round((marked.reduce((t, a) => t + a.mine.score / a.points, 0) / marked.length) * 100) : null;
        const todo = work.filter((a) => !['turned_in', 'returned'].includes(a.mine?.status));
        const again = marked.filter((a) => a.mine.score / a.points < 0.7);
        return { skill, pct, todo, again, n: marked.length };
      });
      rows.sort((x, y) => (x.pct ?? 101) - (y.pct ?? 101));
      body.replaceChildren(
        h('p', { class: 'muted small' }, 'From marks on returned work. Weakest first, with what to look at next.'),
        h(
          'div',
          { class: 'skill-rows' },
          rows.map((r) =>
            h(
              'div',
              { class: 'card skill-row' },
              h('div', { class: 'row spread' }, h('strong', {}, r.skill), h('span', { class: `pill ${r.pct == null ? '' : r.pct >= 80 ? 'on' : r.pct >= 50 ? 'wait' : 'bad'}` }, r.pct == null ? 'No marks yet' : `${r.pct}%`)),
              r.pct != null && h('div', { class: 'skill-bar', role: 'img', 'aria-label': `${r.pct}%` }, h('span', { style: `width:${r.pct}%` })),
              (r.again.length || r.todo.length) > 0 &&
                h(
                  'p',
                  { class: 'small' },
                  r.again.length ? ['Look again: ', ...r.again.slice(0, 3).flatMap((a, i) => [i ? ', ' : '', h('a', { href: `#/assignment/${a.id}` }, a.title)])] : '',
                  r.again.length && r.todo.length ? ' · ' : '',
                  r.todo.length ? ['To do: ', ...r.todo.slice(0, 3).flatMap((a, i) => [i ? ', ' : '', h('a', { href: `#/assignment/${a.id}` }, a.title)])] : '',
                ),
            ),
          ),
        ),
      );
    })
    .catch((e) => showError(err, e));
  return view;
}

/** 🔁 On a returned quiz: answer the questions you got wrong again, and check them (nothing changes your mark). */
/** An answer box for one quiz question, writing into answers[q.id]. */
export function practiceInput(q, answers, tag = 'practice') {
  return isNewType(q.type)
    ? answerInput(q, undefined, (v) => (answers[q.id] = v), false, `${tag}:${q.id}`)
    : q.type === 'short'
      ? h('input', { placeholder: 'Your answer', oninput: (e) => (answers[q.id] = e.target.value) })
      : h(
          'div',
          {},
          (q.options || []).map((o, j) =>
            h(
              'label',
              { class: 'opt' },
              h('input', {
                type: q.type === 'multi' ? 'checkbox' : 'radio',
                name: `${tag}-${q.id}`,
                onchange: (e) => {
                  if (q.type === 'multi') {
                    const cur = new Set(answers[q.id] || []);
                    e.target.checked ? cur.add(j) : cur.delete(j);
                    answers[q.id] = [...cur].sort();
                  } else answers[q.id] = j;
                },
              }),
              ` ${o}`,
            ),
          ),
        );
}

export function practiceCard({ backend, a, s }) {
  const card = h('details', { class: 'card practice' }, h('summary', {}, '🔁 Practise the ones I got wrong'));
  const inner = h('div', {}, h('p', { class: 'muted small' }, 'Checking…'));
  card.append(inner);
  let started = false;
  card.addEventListener('toggle', async () => {
    if (!card.open || started) return;
    started = true;
    try {
      const first = await backend.quizPractice(a.id, s.answers || {});
      const wrong = (a.quiz || []).filter((q) => !first[q.id] || first[q.id].got < first[q.id].max);
      if (!wrong.length) return inner.replaceChildren(h('p', {}, '🎉 You got every question right. Nothing to practise.'));
      const answers = {};
      const marks = {};
      const qs = wrong.map((q) => {
        marks[q.id] = h('span', { class: 'pill' }, 'Not checked');
        const input = practiceInput(q, answers);
        return h('div', { class: 'practice-q' }, h('div', { class: 'row spread' }, h('div', { class: 'q-text' }, q.text), marks[q.id]), input);
      });
      const msg = h('p', { class: 'small', role: 'status' });
      const check = h('button', { class: 'btn primary', type: 'button' }, 'Check my answers');
      check.onclick = async () => {
        try {
          const res = await backend.quizPractice(a.id, answers);
          let right = 0;
          for (const q of wrong) {
            const r = res[q.id];
            const ok = r && r.got >= r.max;
            right += ok ? 1 : 0;
            marks[q.id].className = `pill ${ok ? 'on' : r?.got > 0 ? 'wait' : 'bad'}`;
            marks[q.id].textContent = ok ? '✓ Right' : r?.got > 0 ? '◐ Part right' : r ? '✗ Not yet' : 'No answer';
          }
          msg.textContent = right === wrong.length ? '🎉 All right now!' : `${right} of ${wrong.length} right. Try the others again.`;
        } catch (e) {
          msg.textContent = '⚠ ' + e.message;
        }
      };
      inner.replaceChildren(h('p', { class: 'muted small' }, `${wrong.length} question${wrong.length === 1 ? '' : 's'} to try again. This is only practice: your mark doesn't change.`), ...qs, h('div', { class: 'row' }, check), msg);
    } catch (e) {
      inner.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  });
  return card;
}

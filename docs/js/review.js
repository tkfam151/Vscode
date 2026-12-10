// 🔁 Spaced review: the quiz questions a student got wrong come back after growing gaps
// (1, 3, 7, 14, 30 days). A right answer moves a question on; a wrong one brings it back tomorrow.
// Marks never change. Answers are checked on the server and never shown.
import { h } from './assignments.js';
import { featureOn } from './features.js';
import { practiceInput } from './mylearning.js';

export const GAPS = [1, 3, 7, 14, 30]; // days after a right answer in box 0..4; box 5 = learnt
const day = (n = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** The next box and due date after an answer. */
export const nextCard = (box, right) => (right ? (box >= 4 ? { box: 5, due: day(365) } : { box: box + 1, due: day(GAPS[box]) }) : { box: 0, due: day(1) });

/** Every question the student got wrong on returned quizzes, with its card (newest quizzes first). */
async function gather(backend) {
  const classes = (await backend.listClasses()).filter((c) => !c.archivedAt && featureOn(c.features, 'spacedreview') && featureOn(c.features, 'assignments'));
  const lists = await Promise.all(classes.map((c) => backend.listAssignments(c.id).then((l) => l.map((a) => ({ ...a, className: c.name })), () => [])));
  const quizzes = lists
    .flat()
    .filter((a) => a.kind === 'quiz' && a.mine?.status === 'returned')
    .sort((x, y) => String(y.mine.returnedAt || '').localeCompare(String(x.mine.returnedAt || '')))
    .slice(0, 20);
  const cards = new Map((await backend.reviewCards()).map((r) => [`${r.assignmentId}:${r.questionId}`, r]));
  const out = [];
  await Promise.all(
    quizzes.map(async (q) => {
      try {
        const a = await backend.getAssignment(q.id);
        const first = await backend.quizPractice(a.id, a.mine?.answers || {});
        for (const x of a.quiz || []) {
          const r = first[x.id];
          if (r && r.got >= r.max) continue;
          const card = cards.get(`${a.id}:${x.id}`) || { box: 0, due: day(), fresh: true };
          out.push({ a, q: x, title: a.title, className: q.className, ...card });
        }
      } catch {}
    }),
  );
  return out;
}

export function reviewView({ backend, page }) {
  const body = h('div', {}, h('p', { class: 'muted' }, 'Finding your questions…'));
  const head = h('div', { class: 'review-stats row' });
  let items = [];

  const stats = () => {
    const today = day();
    const due = items.filter((x) => x.due <= today && x.box < 5).length;
    const learnt = items.filter((x) => x.box >= 5).length;
    head.replaceChildren(
      h('span', { class: 'pill' }, `📌 ${due} to review today`),
      h('span', { class: 'pill' }, `⏳ ${items.length - due - learnt} later`),
      h('span', { class: 'pill ok' }, `✅ ${learnt} learnt`),
    );
  };

  const boxes = () =>
    h(
      'div',
      { class: 'review-boxes', 'aria-label': 'How well you know each question' },
      [0, 1, 2, 3, 4, 5].map((b) => h('div', { class: 'review-box' }, h('b', {}, String(items.filter((x) => x.box === b).length)), h('span', { class: 'small muted' }, b === 5 ? 'learnt' : b === 0 ? 'new / again' : `next in ${GAPS[b - 1]}+ days`))),
    );

  const session = () => {
    const today = day();
    const queue = items.filter((x) => x.due <= today && x.box < 5).sort((x, y) => x.box - y.box || x.due.localeCompare(y.due)).slice(0, 10);
    stats();
    if (!queue.length) {
      const next = items.filter((x) => x.box < 5).map((x) => x.due).sort()[0];
      return body.replaceChildren(
        h('div', { class: 'card' }, h('h3', {}, items.length ? '🎉 All done for today' : 'Nothing to review yet'), h('p', { class: 'muted' }, items.length ? (next ? `Next review: ${new Date(next + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}.` : 'You have learnt every question. Well done!') : 'When a quiz comes back and you got a question wrong, it shows up here to practise.')),
        boxes(),
      );
    }
    let i = 0;
    let right = 0;
    const show = () => {
      if (i >= queue.length) {
        stats();
        return body.replaceChildren(h('div', { class: 'card' }, h('h3', {}, `Done: ${right} of ${queue.length} right`), h('p', { class: 'muted' }, 'Right answers come back later; wrong ones come back tomorrow.'), h('button', { class: 'btn primary', type: 'button', onclick: session }, 'Keep going')), boxes());
      }
      const it = queue[i];
      const answers = {};
      const msg = h('p', { role: 'status', class: 'small' });
      const check = h('button', { class: 'btn primary', type: 'button' }, 'Check');
      const next = h('button', { class: 'btn', type: 'button', hidden: true, onclick: () => (i++, show()) }, i + 1 < queue.length ? 'Next ›' : 'Finish');
      check.onclick = async () => {
        if (answers[it.q.id] == null || answers[it.q.id] === '') return (msg.textContent = 'Answer first.');
        check.disabled = true;
        try {
          const r = (await backend.quizPractice(it.a.id, { [it.q.id]: answers[it.q.id] }))[it.q.id];
          const ok = !!r && r.got >= r.max;
          const n = nextCard(it.box, ok);
          await backend.saveReviewCard(it.a.id, it.q.id, n.box, n.due);
          Object.assign(it, n, { fresh: false });
          if (ok) right++;
          msg.className = `small ${ok ? 'ok-line' : 'error'}`;
          msg.textContent = ok ? (n.box >= 5 ? '✓ Right! You have learnt this one.' : `✓ Right! It comes back in ${GAPS[n.box - 1]} day${GAPS[n.box - 1] === 1 ? '' : 's'}.`) : '✗ Not yet. It comes back tomorrow. Look at your teacher\'s feedback on the quiz.';
          check.hidden = true;
          next.hidden = false;
          next.focus();
        } catch (e) {
          msg.className = 'small error';
          msg.textContent = e.message;
          check.disabled = false;
        }
      };
      body.replaceChildren(
        h(
          'div',
          { class: 'card review-card' },
          h('div', { class: 'row spread' }, h('span', { class: 'muted small' }, `${it.className} · `, h('a', { href: `#/assignment/${it.a.id}` }, it.title)), h('span', { class: 'pill' }, `${i + 1} of ${queue.length}`)),
          h('div', { class: 'q-text' }, it.q.text),
          practiceInput(it.q, answers, `review${i}`),
          h('div', { class: 'row' }, check, next),
          msg,
        ),
      );
    };
    show();
  };

  gather(backend)
    .then((list) => {
      items = list;
      session();
    })
    .catch((e) => body.replaceChildren(h('p', { class: 'error' }, e.message)));

  return page(h('h2', {}, '🔁 Review'), h('p', { class: 'muted' }, 'Questions you got wrong on quizzes come back after 1, 3, 7, 14 and 30 days until you know them. Your marks do not change.'), head, body);
}

// ▶ Lesson starter: one slide for the board as students come in. The class
// name and date, what we will do today, a "do now" coding question, the join
// code and a countdown. The plan is kept on this device, per class.
import { h } from './assignments.js';
import { puzzleFor } from './puzzle-days.js';

const KEY = (cid) => `classcode_starter_${cid}`;
const loadPlan = (cid) => {
  try {
    return JSON.parse(localStorage.getItem(KEY(cid)) || '{}');
  } catch {
    return {};
  }
};
const savePlan = (cid, p) => {
  try {
    localStorage.setItem(KEY(cid), JSON.stringify(p));
  } catch {}
};
const iso = (d) => d.toLocaleDateString('en-CA');

// a "do now" question from the puzzle maker, from last year so it never
// gives away a puzzle calendar door students can still score on
export function doNowFor(today, n = 0) {
  const d = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate() - n * 3);
  return puzzleFor(iso(d));
}

export function starterView({ backend, page, classId }) {
  const plan = loadPlan(classId);
  const slide = h('div', { class: 'ls-slide' }, h('p', { class: 'muted' }, 'Loading…'));
  const today = new Date();
  let n = 0;
  let timer = null;
  let ends = 0;

  const clock = h('span', { class: 'ls-clock' });
  const tickClock = () => (clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  tickClock();
  const clockTimer = setInterval(() => (document.body.contains(slide) ? tickClock() : clearInterval(clockTimer)), 10000);

  const count = h('span', { class: 'ls-count', 'aria-live': 'polite' }, '');
  const runCount = () => {
    const left = Math.max(0, ends - Date.now());
    const s = Math.ceil(left / 1000);
    count.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    count.classList.toggle('done', left <= 0);
    if (left <= 0 || !document.body.contains(slide)) (clearInterval(timer), (timer = null), left <= 0 && (count.textContent = "Time's up"));
  };
  const startCount = (min) => {
    ends = Date.now() + min * 60000;
    clearInterval(timer);
    timer = setInterval(runCount, 250);
    runCount();
  };

  const field = (key, label, rows) => {
    const t = h('textarea', { class: 'ls-edit', rows, placeholder: label, 'aria-label': label, maxlength: 400 });
    t.value = plan[key] || '';
    t.oninput = () => ((plan[key] = t.value), savePlan(classId, plan));
    return t;
  };
  const goal = field('goal', 'Today we will… (one line per point)', 3);
  const bring = field('bring', 'Get ready: e.g. open your workspace, open last lesson’s file', 2);

  const doNowBox = h('div', { class: 'ls-donow' });
  const showDoNow = () => {
    const p = doNowFor(today, n);
    const ans = h('p', { class: 'ls-answer', hidden: true }, h('b', {}, 'Answer: '), h('code', {}, p.answer), h('span', { class: 'muted' }, ` · ${p.explain}`));
    doNowBox.replaceChildren(
      h('div', { class: 'ls-label' }, '🧠 Do now'),
      h('p', { class: 'ls-q' }, p.question),
      p.code ? h('pre', { class: 'ls-code' }, p.code) : '',
      p.options ? h('div', { class: 'ls-opts' }, p.options.map((o, i) => h('span', {}, `${'ABCD'[i]}  ${o}`))) : '',
      ans,
      h(
        'div',
        { class: 'row ls-ctl' },
        h('button', { type: 'button', class: 'btn small', onclick: (e) => ((ans.hidden = !ans.hidden), (e.target.textContent = ans.hidden ? 'Show answer' : 'Hide answer')) }, 'Show answer'),
        h('button', { type: 'button', class: 'btn small', onclick: () => (n++, showDoNow()) }, '↻ Another question'),
      ),
    );
  };

  const full = () => {
    const el = slide.closest('.ls-wrap');
    (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.())?.catch?.(() => {});
  };

  backend
    .getRoster(classId)
    .then((data) => {
      const c = data.class;
      showDoNow();
      slide.replaceChildren(
        h('div', { class: 'ls-top' }, h('div', {}, h('h1', {}, c.name), h('p', {}, today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))), clock),
        h('div', { class: 'ls-grid' }, h('div', { class: 'ls-box ls-goal' }, h('div', { class: 'ls-label' }, '🎯 Today we will'), goal, h('div', { class: 'ls-label' }, '✅ Get ready'), bring), doNowBox),
        h(
          'div',
          { class: 'ls-bottom' },
          c.joinCode && !c.archivedAt ? h('div', { class: 'ls-join' }, 'New? Join with code ', h('b', {}, c.joinCode), ' at ', h('b', {}, location.host || 'classcode.net')) : h('span', {}),
          h('div', { class: 'ls-timer' }, count, [3, 5, 10].map((m) => h('button', { type: 'button', class: 'btn small', onclick: () => startCount(m) }, `${m} min`))),
        ),
      );
    })
    .catch((e) => slide.replaceChildren(h('p', { class: 'error' }, e.message || String(e))));

  return page(
    h('div', { class: 'row spread ls-bar' }, h('a', { class: 'btn small', href: `#/class/${classId}` }, '← Back to the class'), h('span', { class: 'muted small' }, 'Type into the boxes; they are kept on this computer for next lesson.'), h('button', { type: 'button', class: 'btn small primary', onclick: full }, '⛶ Full screen')),
    h('div', { class: 'ls-wrap' }, slide),
  );
}

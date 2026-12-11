// 🗓 Puzzle calendar: a door for every day of the month. Today's door opens a new coding puzzle;
// missed days this month can still be opened for fewer points; older months are for practice.
// The banner is the month's theme picture, and the puzzles use the month's words.
import { h } from './assignments.js';
import { puzzleFor, checkAnswer, pointsFor } from './puzzle-days.js';
import { THEMES } from './themes.js';
import { sceneSvg } from './theme-scenes.js';
import { featureOn } from './features.js';

const LEVELS = ['Easy', 'Medium', 'Hard'];
const iso = (d) => d.toLocaleDateString('en-CA');
const monthName = (y, m) => new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const pad = (n) => String(n).padStart(2, '0');

/** May this day still earn points? Today, any missed day this month, or the last week. */
export function canScore(day, today = iso(new Date())) {
  if (day > today) return false;
  if (day.slice(0, 7) === today.slice(0, 7)) return true;
  return day >= iso(new Date(new Date(today + 'T12:00:00').getTime() - 7 * 86400000));
}

/** Days in a row solved, counting back from today (or yesterday, if today isn't done yet). */
export function streak(solvedDays, today = iso(new Date())) {
  const set = new Set(solvedDays);
  const d = new Date(today + 'T12:00:00');
  if (!set.has(today)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(iso(d))) n++, d.setDate(d.getDate() - 1);
  return n;
}

export function puzzleCalendarView({ backend, page, me, classId = null }) {
  const teacher = me?.role !== 'student';
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  let open = null;
  let solves = new Map();
  let showAnswers = false;
  const today = iso(now);
  const tryKey = (day) => `classcode_puzzle_${me?.id || 'x'}_${day}`;
  const tries = (day) => {
    try {
      return JSON.parse(localStorage.getItem(tryKey(day)) || '{}');
    } catch {
      return {};
    }
  };
  const setTries = (day, v) => {
    try {
      localStorage.setItem(tryKey(day), JSON.stringify(v));
    } catch {}
  };

  const banner = h('div', { class: 'pz-banner' });
  const stats = h('div', { class: 'pz-stats' });
  const grid = h('div', { class: 'pz-grid' });
  const panel = h('div', { class: 'pz-panel', hidden: true });
  const board = h('div', { class: 'card pz-board', hidden: true });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  let classes = [];
  let boardClass = classId;

  const drawBanner = () => {
    const t = THEMES[m - 1];
    banner.innerHTML = sceneSvg(t.id); // a fixed drawing, no user text
    banner.append(
      h('div', { class: 'pz-title' }, h('small', {}, `${t.name} puzzles`), h('b', {}, monthName(y, m))),
      h('div', { class: 'pz-nav' },
        h('button', { class: 'btn small', type: 'button', 'aria-label': 'Previous month', onclick: () => go(-1) }, '◀'),
        (y !== now.getFullYear() || m !== now.getMonth() + 1) && h('button', { class: 'btn small', type: 'button', onclick: () => ((y = now.getFullYear()), (m = now.getMonth() + 1), (open = today), load()) }, 'Today'),
        h('button', { class: 'btn small', type: 'button', 'aria-label': 'Next month', disabled: y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth() + 1), onclick: () => go(1) }, '▶')),
    );
  };
  const go = (d) => {
    m += d;
    if (m < 1) (m = 12), y--;
    if (m > 12) (m = 1), y++;
    open = null;
    load();
  };

  const drawStats = () => {
    const month = [...solves.values()].filter((s) => s.day.startsWith(`${y}-${pad(m)}`));
    const pts = month.reduce((a, s) => a + s.points, 0);
    const days = new Date(y, m, 0).getDate();
    stats.replaceChildren(
      h('div', {}, h('b', {}, String(pts)), h('span', {}, 'points this month')),
      h('div', {}, h('b', {}, `${month.length}/${days}`), h('span', {}, 'doors opened')),
      h('div', {}, h('b', {}, `${streak([...solves.keys()], today)}🔥`), h('span', {}, 'days in a row')),
      teacher ? h('label', { class: 'small inline pz-answers' }, h('input', { type: 'checkbox', checked: showAnswers, onchange: (e) => ((showAnswers = e.target.checked), drawPanel()) }), ' Show answers (teachers)') : '',
    );
  };

  const drawGrid = () => {
    const days = new Date(y, m, 0).getDate();
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
    const deco = THEMES[m - 1].deco.split(/\s+/);
    grid.replaceChildren(
      ...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('div', { class: 'pz-wd' }, d)),
      ...Array.from({ length: lead }, () => h('div', { class: 'pz-blank' })),
      ...Array.from({ length: days }, (_, i) => {
        const day = `${y}-${pad(m)}-${pad(i + 1)}`;
        const s = solves.get(day);
        const future = day > today;
        const state = s ? 'done' : future ? 'locked' : day === today ? 'today' : canScore(day, today) ? 'missed' : 'practice';
        return h(
          'button',
          { type: 'button', class: `pz-door ${state}${open === day ? ' open' : ''}`, disabled: future && !teacher, 'aria-label': `${i + 1} ${monthName(y, m)}${s ? `, solved, ${s.points} points` : future ? ', not open yet' : ''}`, onclick: () => ((open = day), drawGrid(), drawPanel(), panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) },
          h('span', { class: 'pz-num' }, String(i + 1)),
          h('span', { class: 'pz-mark' }, s ? `✓ ${s.points}` : future ? (teacher ? '👀' : '🔒') : day === today ? deco[i % deco.length] : state === 'missed' ? '5 pts' : '·'),
        );
      }),
    );
  };

  const drawPanel = () => {
    if (!open) return (panel.hidden = true);
    const p = puzzleFor(open);
    const s = solves.get(open);
    const t = tries(open);
    const scoring = !teacher && canScore(open, today) && !s;
    const fb = h('p', { class: 'pz-fb', role: 'status' });
    const solvedView = (pts, revealed) => [
      h('p', { class: revealed ? 'pz-reveal' : 'ok-line' }, revealed ? `The answer is ${p.answer}.` : `✓ Right! ${scoring || pts != null ? `+${pts ?? s?.points ?? 0} points` : ''}`),
      h('p', { class: 'small' }, p.explain),
    ];
    const done = s || t.solved || t.revealed;
    let input;
    const submit = async (given) => {
      const n = (t.n || 0) + 1;
      if (checkAnswer(p, given)) {
        const pts = pointsFor({ late: open !== today, tries: n, revealed: false });
        setTries(open, { ...t, n, solved: true });
        if (scoring) {
          try {
            await backend.puzzleCalSolve(open, pts, n);
            solves.set(open, { day: open, points: pts, tries: n });
          } catch (e) {
            err.textContent = e.message;
            err.hidden = false;
          }
        }
        drawStats();
        drawGrid();
        body.replaceChildren(...solvedView(scoring ? pts : null, false));
        boardDraw();
        return;
      }
      setTries(open, { ...t, n });
      t.n = n;
      fb.className = 'pz-fb error';
      fb.textContent = n >= 3 ? `Not quite. ${n} tries so far: read the code once more, line by line, or show the answer (no points).` : 'Not quite. Try again!';
      reveal.hidden = n < 3;
    };
    const reveal = h('button', { class: 'btn small', type: 'button', hidden: (t.n || 0) < 3, onclick: async () => {
      setTries(open, { ...t, revealed: true });
      if (scoring) await backend.puzzleCalSolve(open, 0, t.n || 1).then(() => solves.set(open, { day: open, points: 0, tries: t.n || 1 }), () => {});
      drawStats();
      drawGrid();
      body.replaceChildren(...solvedView(0, true));
    } }, 'Show the answer');
    const answerArea = p.options
      ? h('div', { class: 'row' }, p.options.map((o) => h('button', { class: 'btn', type: 'button', onclick: () => submit(o) }, o)))
      : h('form', { class: 'row', onsubmit: (e) => (e.preventDefault(), input.value.trim() && submit(input.value)) }, (input = h('input', { 'aria-label': 'Your answer', placeholder: 'Your answer', autocomplete: 'off', class: 'pz-input' })), h('button', { class: 'btn primary', type: 'submit' }, 'Check'));
    const body = h('div', {}, ...(done ? solvedView(s?.points ?? null, !!t.revealed && !t.solved) : [answerArea, fb, reveal]));
    panel.hidden = false;
    panel.replaceChildren(
      h('div', { class: 'row spread' }, h('h3', {}, `${new Date(open + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · ${p.title}`), h('span', { class: `pill pz-lv${p.level}` }, LEVELS[p.level])),
      h('p', {}, p.question),
      p.code ? h('pre', { class: 'pz-code' }, p.code) : '',
      teacher && showAnswers ? h('p', { class: 'small pz-reveal' }, `Answer: ${p.answer} · ${p.explain}`) : '',
      body,
      !teacher && !s && !canScore(open, today) ? h('p', { class: 'small muted' }, 'Practice: this door is from an earlier month, so it doesn’t score points.') : '',
      !teacher && !s && canScore(open, today) && open !== today ? h('p', { class: 'small muted' }, 'A missed day: worth 5 points.') : '',
    );
    if (input && !done) setTimeout(() => input.focus(), 50);
  };

  const boardDraw = async () => {
    const usable = classes.filter((c) => featureOn(c.features, 'puzzlecal') && !c.archivedAt);
    if (!usable.length) return (board.hidden = true);
    if (!boardClass || !usable.some((c) => c.id === boardClass)) boardClass = usable[0].id;
    const month = `${y}-${pad(m)}`;
    const rows = await backend.puzzleCalBoard(boardClass, month).catch(() => null);
    if (!rows) return (board.hidden = true);
    board.hidden = false;
    const pick = usable.length > 1 ? h('select', { 'aria-label': 'Class', onchange: (e) => ((boardClass = e.target.value), boardDraw()) }, usable.map((c) => h('option', { value: c.id, selected: c.id === boardClass }, c.name))) : h('span', { class: 'muted small' }, usable[0].name);
    const shown = teacher ? rows : rows.slice(0, 10);
    const meRow = rows.findIndex((r) => r.me);
    board.replaceChildren(
      h('div', { class: 'row spread' }, h('h3', {}, '🏆 Class board'), pick),
      rows.some((r) => r.points > 0)
        ? h('ol', { class: 'pz-rank' }, shown.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('span', { class: 'pz-pos' }, ['🥇', '🥈', '🥉'][i] || String(i + 1)), h('span', { class: 'pz-name' }, r.name), h('span', { class: 'muted small' }, `${r.solved} day${r.solved === 1 ? '' : 's'}`), h('b', {}, String(r.points)))))
        : h('p', { class: 'muted small' }, 'No one has opened a door this month yet. Be the first!'),
      !teacher && meRow >= 10 ? h('p', { class: 'small' }, `You're number ${meRow + 1} with ${rows[meRow].points} points.`) : '',
    );
  };

  const load = async () => {
    err.hidden = true;
    const from = `${y}-${pad(m)}-01`;
    const to = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
    // last month too, for the streak
    const prevFrom = iso(new Date(y, m - 2, 1));
    const list = teacher ? [] : await backend.puzzleCalMine(prevFrom < from ? prevFrom : from, to < today ? today : to).catch((e) => ((err.textContent = e.message), (err.hidden = false), []));
    solves = new Map(list.map((s) => [s.day, s]));
    if (!open && y === now.getFullYear() && m === now.getMonth() + 1) open = today;
    drawBanner();
    drawStats();
    drawGrid();
    drawPanel();
    boardDraw();
  };
  backend
    .listClasses()
    .then((c) => (classes = c))
    .catch(() => [])
    .then(load);
  const back = classId ? h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')) : '';
  return page(back, h('h2', {}, '🗓 Puzzle calendar'), h('p', { class: 'muted small' }, 'A new coding puzzle behind every door, one a day. Today’s door is worth 10 points (7 after a wrong try); a missed day this month is worth 5. Puzzles get harder through the month.'), err, h('div', { class: 'pz-layout' }, h('div', {}, banner, stats, grid, panel), board));
}

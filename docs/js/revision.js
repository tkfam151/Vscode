// 🗓 Revision planner: a student adds their exams (date and topics) and the days they can study.
// The plan spreads short sessions over the days left, bringing each topic back a few days later
// (spaced practice) and more often as its exam gets close. Each session links to a CS lab that
// fits the topic, the class flashcards and spaced review. Kept on this device only.
import { h } from './assignments.js';
import { featureOn } from './features.js';

const DAY = 86400000;
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const parse = (s) => new Date(`${s}T00:00:00`);
const rid = () => Math.random().toString(36).slice(2, 9);
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// topic words → the CS lab that helps with it
export const LAB_FOR = [
  [/binary|denary|hex|bases?\b|two'?s complement|overflow/i, 'bases', '🔢 Number bases'],
  [/image|pixel|sound|sampl|character|ascii|unicode|file size/i, 'data', '🖼 Pictures, sound and text'],
  [/boolean|karnaugh|k-?map|simplif/i, 'kmap', '🧮 Boolean algebra'],
  [/logic|gate|truth table/i, 'logic', '⚡ Logic gates'],
  [/sort|search/i, 'sort', '📶 Sorting and searching'],
  [/dijkstra|a\*|bfs|dfs|graph|shortest path|traversal/i, 'graph', '🗺 Graph algorithms'],
  [/big.?o|complexity|efficien/i, 'speed', '⏱ Algorithm speed'],
  [/cipher|encrypt|secur|hash|password|malware/i, 'cipher', '🔐 Ciphers and security'],
  [/network|protocol|tcp|\bip\b|packet|internet|layer/i, 'network', '🌐 Network simulator'],
  [/compress|huffman|run.?length|rle/i, 'compress', '🗜 Compression'],
  [/pseudo|algorithm|trace|flowchart/i, 'pseudo', '📝 Pseudocode runner'],
  [/cpu|processor|fetch|register|assembly|von neumann|memory/i, 'cpu', '🖥 Tiny CPU'],
  [/stack|queue|linked list|tree|data structure/i, 'structures', '🧱 Data structures'],
  [/recursi/i, 'recursion', '🌀 Recursion'],
  [/sql|database|query|table/i, 'sql', '🗃 SQL playground'],
  [/regex|regular expression|validation/i, 'regex', '🔣 Regex tester'],
  [/probabilit|simulat|random/i, 'sim', '🎲 Simulations'],
  [/css|html|web|layout/i, 'layout', '🎨 CSS layout playground'],
  [/data|csv|chart|statistic|spreadsheet/i, 'datalab', '📊 Data lab'],
];
export const labFor = (topic) => LAB_FOR.find(([re]) => re.test(topic)) || null;

/**
 * The plan: [{date, exam, topic, examId}], `perDay` sessions on each study day from `from` up to
 * the day before each exam. A topic scores higher the longer since it was last planned and the
 * closer its exam; the same topic is not planned two days running while others are waiting.
 */
export function makePlan(exams, { days = [1, 2, 3, 4, 5, 0], perDay = 2, from = iso(new Date()) } = {}) {
  const items = exams.flatMap((e) => e.topics.map((t) => ({ exam: e.name, examId: e.id, topic: t, date: e.date, last: null, count: 0 })));
  const end = exams.reduce((m, e) => (e.date > m ? e.date : m), from);
  const out = [];
  for (let d = parse(from); iso(d) < end; d = new Date(d.getTime() + DAY)) {
    const day = iso(d);
    if (!days.includes(d.getDay())) continue;
    const live = items.filter((it) => it.date > day);
    if (!live.length) continue;
    const scored = live
      .map((it) => {
        const left = Math.max(1, (parse(it.date) - d) / DAY);
        const since = it.last ? (d - parse(it.last)) / DAY : 30;
        return { it, score: (it.last && since < 2 && live.length > perDay ? -100 : 0) + Math.min(since, 30) + 40 / left - it.count * 2 };
      })
      .sort((a, b) => b.score - a.score || a.it.date.localeCompare(b.it.date));
    for (const { it } of scored.slice(0, perDay)) {
      it.last = day;
      it.count++;
      out.push({ date: day, exam: it.exam, examId: it.examId, topic: it.topic });
    }
  }
  return out;
}

export function revisionView({ backend, page, me }) {
  const KEY = `classcode_revision_${me.id}`;
  let st = { exams: [], days: [1, 2, 3, 4, 5, 0], perDay: 2, minutes: 30, done: {} };
  try {
    st = { ...st, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {}
  };
  let flashClasses = [];
  let reviewOn = false;
  const err = h('p', { class: 'error small', hidden: true });
  const examsBox = h('div', {});
  const planBox = h('div', {});

  // ---- the add-an-exam form ----
  const name = h('input', { placeholder: 'e.g. Computer Science Paper 1', maxlength: 80, 'aria-label': 'Exam name' });
  const date = h('input', { type: 'date', min: iso(new Date()), 'aria-label': 'Exam date' });
  const topics = h('textarea', { rows: 3, placeholder: 'Topics, one per line or separated by commas\ne.g. binary, logic gates, sorting, networks', 'aria-label': 'Topics' });
  const add = () => {
    err.hidden = true;
    const list = [...new Set(topics.value.split(/[\n,]+/).map((t) => t.trim().slice(0, 60)).filter(Boolean))].slice(0, 30);
    const problem = !name.value.trim() ? 'Give the exam a name.' : !date.value || date.value <= iso(new Date()) ? 'Pick an exam date after today.' : !list.length ? 'Add at least one topic.' : st.exams.length >= 12 ? 'You can plan up to 12 exams.' : '';
    if (problem) return ((err.textContent = problem), (err.hidden = false));
    st.exams.push({ id: rid(), name: name.value.trim().slice(0, 80), date: date.value, topics: list });
    st.exams.sort((a, b) => a.date.localeCompare(b.date));
    name.value = topics.value = date.value = '';
    keep();
    draw();
  };

  const dayBoxes = h('span', { class: 'row rv-days' }, [1, 2, 3, 4, 5, 6, 0].map((d) => h('label', { class: 'inline small' }, h('input', { type: 'checkbox', checked: st.days.includes(d), onchange: (e) => ((st.days = e.target.checked ? [...st.days, d] : st.days.filter((x) => x !== d)), keep(), draw()) }), WEEK[d])));
  const perDay = h('select', { 'aria-label': 'Sessions a day', onchange: () => ((st.perDay = Number(perDay.value)), keep(), draw()) }, [1, 2, 3, 4].map((n) => h('option', { value: n, selected: n === st.perDay }, `${n} a day`)));
  const minutes = h('select', { 'aria-label': 'Minutes a session', onchange: () => ((st.minutes = Number(minutes.value)), keep(), draw()) }, [15, 20, 25, 30, 45].map((n) => h('option', { value: n, selected: n === st.minutes }, `${n} min`)));

  const sessionKey = (s) => `${s.date}|${s.examId}|${s.topic}`;
  const links = (topic) => {
    const lab = labFor(topic);
    return [
      lab && h('a', { href: `#/labs/${lab[1]}`, class: 'small' }, lab[2]),
      ...flashClasses.map((c) => h('a', { href: `#/flashcards/${c.id}`, class: 'small' }, `🃏 ${flashClasses.length > 1 ? c.name : 'Flashcards'}`)),
      reviewOn && h('a', { href: '#/review', class: 'small' }, '🔁 Review'),
    ].filter(Boolean);
  };

  function draw() {
    const today = iso(new Date());
    st.exams = st.exams.filter((e) => e.date >= today);
    examsBox.replaceChildren(
      ...st.exams.map((e) =>
        h('div', { class: 'rv-exam' }, h('b', {}, e.name), h('span', { class: 'muted small' }, ` ${new Date(`${e.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${Math.ceil((parse(e.date) - parse(iso(new Date()))) / DAY)} days`), h('span', { class: 'small' }, ' · ', e.topics.join(', ')), h('button', { type: 'button', class: 'icon', title: 'Remove this exam', 'aria-label': `Remove ${e.name}`, onclick: () => ((st.exams = st.exams.filter((x) => x.id !== e.id)), keep(), draw()) }, '✕')),
      ),
    );
    if (!st.exams.length) return planBox.replaceChildren(h('p', { class: 'muted' }, 'Add an exam to see your plan.'));
    if (!st.days.length) return planBox.replaceChildren(h('p', { class: 'muted' }, 'Tick at least one day you can study.'));
    const plan = makePlan(st.exams, { days: st.days, perDay: st.perDay, from: today });
    const done = plan.filter((s) => st.done[sessionKey(s)]).length;
    const byDay = new Map();
    for (const s of plan) byDay.set(s.date, [...(byDay.get(s.date) || []), s]);
    const examOn = new Map(st.exams.map((e) => [e.date, e]));
    const allDays = [...new Set([...byDay.keys(), ...examOn.keys()])].sort();
    planBox.replaceChildren(
      h('div', { class: 'row spread no-print' }, h('span', { class: 'small' }, `${plan.length} sessions of ${st.minutes} minutes · ${done} done`), h('span', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: ics }, '⬇ Calendar (.ics)'), h('button', { type: 'button', class: 'btn small', onclick: () => print() }, '🖨 Print'))),
      h('progress', { max: plan.length || 1, value: done, class: 'rv-bar' }),
      h(
        'div',
        { class: 'rv-plan' },
        allDays.map((day) => {
          const d = parse(day);
          const label = `${WEEK[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
          const exam = examOn.get(day);
          return h(
            'div',
            { class: `rv-day${day === today ? ' today' : ''}${exam ? ' exam' : ''}` },
            h('div', { class: 'rv-date' }, day === today ? 'Today' : label),
            exam ? h('div', { class: 'rv-s' }, h('b', {}, `📝 ${exam.name}`), h('span', { class: 'small muted' }, ' Good luck!')) : '',
            (byDay.get(day) || []).map((s) =>
              h(
                'div',
                { class: `rv-s${st.done[sessionKey(s)] ? ' done' : ''}` },
                h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !!st.done[sessionKey(s)], onchange: (e) => (e.target.checked ? (st.done[sessionKey(s)] = 1) : delete st.done[sessionKey(s)], keep(), draw()) }), h('b', {}, s.topic)),
                h('span', { class: 'small muted' }, ` ${s.exam}`),
                h('span', { class: 'rv-links no-print' }, links(s.topic)),
              ),
            ),
          );
        }),
      ),
    );
  }

  function ics() {
    const plan = makePlan(st.exams, { days: st.days, perDay: st.perDay, from: iso(new Date()) });
    const n = {};
    import('./live.js').then((m) =>
      m.downloadIcs(
        'Revision',
        plan.map((s) => {
          const k = (n[s.date] = (n[s.date] || 0) + 1) - 1;
          const start = new Date(`${s.date}T17:00:00`);
          start.setMinutes(start.getMinutes() + k * (st.minutes + 10));
          return { id: `${s.date}-${k}`, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + st.minutes * 60000).toISOString(), title: `Revise ${s.topic} (${s.exam})`, location: '' };
        }),
      ),
    );
  }

  backend
    .listClasses()
    .then((cs) => {
      const live = cs.filter((c) => !c.archivedAt);
      flashClasses = live.filter((c) => featureOn(c.features, 'flashcards'));
      reviewOn = live.some((c) => featureOn(c.features, 'spacedreview') && featureOn(c.features, 'assignments'));
      draw();
    })
    .catch(() => draw());
  draw();

  return page(
    h('p', { class: 'no-print' }, h('a', { href: '#/' }, '← My classes')),
    h('h2', {}, '🗓 Revision plan'),
    h('p', { class: 'muted small no-print' }, 'Short sessions spread out beat one long cram: each topic comes back every few days, more often as its exam gets close. Your plan is kept on this device only.'),
    h(
      'details',
      { class: 'card no-print', open: !st.exams.length },
      h('summary', {}, '＋ Add an exam'),
      h('div', { class: 'rv-form' }, name, date),
      topics,
      err,
      h('button', { type: 'button', class: 'btn primary small', onclick: add }, 'Add exam'),
    ),
    examsBox,
    h('div', { class: 'row no-print rv-opts' }, h('span', { class: 'small' }, 'I can study on'), dayBoxes, perDay, minutes),
    planBox,
  );
}

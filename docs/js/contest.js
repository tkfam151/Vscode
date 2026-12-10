// Live coding contest: the teacher starts a timed contest with a few short
// Python problems; students solve them on one page, their code is checked in
// their own browser (Python runs in a worker), and a live board ranks the class.

import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

const t = (input, expected) => ({ input, expected });
// Each problem reads with input() and prints the answer. Every check below is
// tested against a model answer (see tools or the contest test).
export const PROBLEMS = [
  { id: 'hello', title: 'Say hello', level: 1, text: 'Read a name and print `Hello, NAME!`', starter: 'name = input()\n', tests: [t('Mai', 'Hello, Mai!'), t('Tonkla', 'Hello, Tonkla!')] },
  { id: 'add', title: 'Add two numbers', level: 1, text: 'Read two whole numbers, one per line, and print their sum.', starter: 'a = int(input())\nb = int(input())\n', tests: [t('2\n3', '5'), t('-4\n10', '6'), t('100\n250', '350')] },
  { id: 'evenodd', title: 'Even or odd', level: 1, text: 'Read a whole number and print `even` or `odd`.', starter: 'n = int(input())\n', tests: [t('4', 'even'), t('7', 'odd'), t('0', 'even')] },
  { id: 'grade', title: 'Grade it', level: 1, text: 'Read a score from 0 to 100 and print the grade: 80 and up `A`, 70 and up `B`, 60 and up `C`, 50 and up `D`, otherwise `F`.', starter: 'score = int(input())\n', tests: [t('85', 'A'), t('70', 'B'), t('64', 'C'), t('50', 'D'), t('12', 'F')] },
  { id: 'biggest', title: 'The biggest', level: 1, text: 'Read three numbers, one per line, and print the biggest.', starter: 'a = int(input())\nb = int(input())\nc = int(input())\n', tests: [t('3\n9\n4', '9'), t('-1\n-5\n-2', '-1'), t('7\n7\n2', '7')] },
  { id: 'sumto', title: 'Add up to n', level: 2, text: 'Read n and print 1 + 2 + … + n.', starter: 'n = int(input())\n', tests: [t('5', '15'), t('1', '1'), t('100', '5050')] },
  { id: 'times', title: 'Times table', level: 2, text: 'Read n and print its times table from 1 to 10, like `3 x 1 = 3` on each line.', starter: 'n = int(input())\n', tests: [t('3', Array.from({ length: 10 }, (_, i) => `3 x ${i + 1} = ${3 * (i + 1)}`).join('\n')), t('7', Array.from({ length: 10 }, (_, i) => `7 x ${i + 1} = ${7 * (i + 1)}`).join('\n'))] },
  { id: 'reverse', title: 'Backwards', level: 2, text: 'Read a word and print it backwards.', starter: 'word = input()\n', tests: [t('python', 'nohtyp'), t('level', 'level'), t('ClassCode', 'edoCssalC')] },
  { id: 'vowels', title: 'Count the vowels', level: 2, text: 'Read a line of text and print how many vowels (a, e, i, o, u, capital or not) it has.', starter: 'text = input()\n', tests: [t('hello world', '3'), t('PYTHON', '1'), t('Education', '5')] },
  { id: 'words', title: 'Count the words', level: 2, text: 'Read a sentence and print how many words it has (words are split by spaces).', starter: 'sentence = input()\n', tests: [t('I like to code', '4'), t('hello', '1'), t('  lots   of   spaces  ', '3')] },
  { id: 'palindrome', title: 'Palindrome?', level: 2, text: 'Read a word and print `yes` if it reads the same backwards (ignore capitals), otherwise `no`.', starter: 'word = input()\n', tests: [t('Racecar', 'yes'), t('python', 'no'), t('noon', 'yes')] },
  { id: 'fizzbuzz', title: 'FizzBuzz', level: 3, text: 'Read n. For each number from 1 to n print `Fizz` if it divides by 3, `Buzz` if by 5, `FizzBuzz` if by both, otherwise the number.', starter: 'n = int(input())\n', tests: [t('5', '1\n2\nFizz\n4\nBuzz'), t('15', '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz')] },
  { id: 'average', title: 'Average mark', level: 3, text: 'Read marks on one line separated by spaces and print the average rounded to 1 decimal place, like `72.5`.', starter: 'marks = input().split()\n', tests: [t('70 75', '72.5'), t('100 90 80', '90.0'), t('33 34 34', '33.7')] },
  { id: 'primes', title: 'Prime?', level: 3, text: 'Read a whole number (2 or more) and print `prime` or `not prime`.', starter: 'n = int(input())\n', tests: [t('7', 'prime'), t('9', 'not prime'), t('2', 'prime'), t('97', 'prime')] },
];

/** ⛳ Golf score: characters, not counting spaces, new lines or whole-line comments. */
export const golfChars = (code) =>
  String(code ?? '')
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('')
    .replace(/\s+/g, '').length;

const norm = (s) => String(s ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

// ------------------------------------------------------- python checker --

let worker = null;
const pyWorker = () => (worker ||= new Worker(new URL('./py-worker.js', import.meta.url), { type: 'module' }));
/** ⚡ Starts Python early (for checks and contests), so the first check doesn't wait for it. */
export const warmPython = () => pyWorker().postMessage({ type: 'warm' });

/** Run `code` with `input` and return { output, status }; stops after `ms`. */
export function runPython(code, input, ms = 20000) {
  return runFiles([['main.py', code]], 'main.py', input, ms);
}

/** Run `entry` from a set of [path, content] files; returns { output, status } (124: too long). */
export function runFiles(files, entry, input = '', ms = 20000) {
  return new Promise((resolve) => {
    const w = pyWorker();
    let output = '';
    const timer = setTimeout(() => {
      w.terminate();
      worker = null;
      resolve({ output: output + '\n(stopped: it ran for too long, is there a loop that never ends?)', status: 124 });
    }, ms);
    w.onmessage = ({ data }) => {
      if (data.type === 'out') output += data.data;
      else if (data.type === 'done') {
        clearTimeout(timer);
        resolve({ output, status: data.status ?? 0 });
      }
    };
    w.postMessage({ type: 'run', files, dirs: [], entry, argv: [] });
    for (const line of String(input).split('\n')) w.postMessage({ type: 'stdin', line });
    w.postMessage({ type: 'eof' });
  });
}

/** Run every check; returns [{ pass, input, expected, got }]. */
export async function checkProblem(problem, code) {
  const results = [];
  for (const test of problem.tests) {
    const { output, status } = await runPython(code, test.input);
    results.push({ pass: status === 0 && norm(output) === norm(test.expected), input: test.input, expected: test.expected, got: output });
  }
  return results;
}

// ---------------------------------------------------------------- board --

const until = (iso) => {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return '0:00';
  const m = Math.floor(ms / 60000);
  return `${m}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
};

function boardTable(c) {
  if (!c.board.length) return h('p', { class: 'muted small' }, 'No students yet.');
  let rank = 0;
  return h(
    'table',
    { class: 'contest-board' },
    h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Name'), h('th', {}, 'Solved'), c.mode === 'golf' ? h('th', { title: 'Characters in your shortest passing code, added up: fewer is better' }, '⛳ Characters') : h('th', { title: 'Minutes to solve, plus 5 for each wrong try: lower is better' }, 'Time'))),
    h(
      'tbody',
      {},
      c.board.map((r, i) => {
        const score = (x) => (c.mode === 'golf' ? x.chars : x.penalty);
        if (i === 0 || r.solved !== c.board[i - 1].solved || score(r) !== score(c.board[i - 1])) rank = i + 1;
        return h('tr', { class: r.me ? 'me' : '' }, h('td', {}, rank === 1 && r.solved ? '🥇' : rank === 2 && r.solved ? '🥈' : rank === 3 && r.solved ? '🥉' : String(rank)), h('td', {}, r.name), h('td', {}, `${r.solved} / ${c.problems.length}`), h('td', {}, r.solved ? (c.mode === 'golf' ? String(r.chars) : `${r.penalty} min`) : '–'));
      }),
    ),
  );
}

// -------------------------------------------------------------- teacher --

/** The teacher's card (Work tab): start a contest, watch the board, end it. */
export function contestCard({ backend, classId }) {
  const err = errorBox();
  const live = h('div', {});
  const title = h('input', { value: 'Coding contest', maxlength: 120 });
  const minutes = h('input', { type: 'number', min: 5, max: 180, value: 30, class: 'pts' });
  const mode = h('select', { 'aria-label': 'Kind of contest' }, h('option', { value: 'race' }, '🏁 Race: fastest wins'), h('option', { value: 'golf', 'data-feature': 'golf' }, '⛳ Code golf: shortest code wins'));
  const picks = new Set(['hello', 'evenodd', 'sumto', 'reverse', 'fizzbuzz']);
  let all = PROBLEMS;
  const pickBox = (p, mine) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: picks.has(p.id), onchange: (e) => (e.target.checked ? picks.add(p.id) : picks.delete(p.id)) }), ` ${mine ? '📚 ' : ''}${'⭐'.repeat(p.level || 1)} ${p.title}`);
  const list = h('div', { class: 'contest-picks' }, PROBLEMS.map((p) => pickBox(p)));
  // 📚 the class's own problems go at the end of the list
  import('./classproblems.js')
    .then((m) => m.classProblems(backend, classId))
    .then((mine) => {
      if (!mine.length) return;
      all = [...PROBLEMS, ...mine];
      list.append(...mine.map((p) => pickBox(p, true)));
    })
    .catch(() => {});
  let timer = null;
  const draw = async () => {
    const c = await backend.currentContest(classId).catch(() => null);
    if (!c) return live.replaceChildren();
    live.replaceChildren(
      h('div', { class: 'row spread' }, h('strong', {}, `${c.mode === 'golf' ? '⛳' : '🏆'} ${c.title}`), h('span', { class: 'muted small' }, c.running ? `⏱ ${until(c.endsAt)} left` : 'Finished')),
      boardTable(c),
      c.running &&
        h(
          'button',
          {
            class: 'btn small',
            type: 'button',
            onclick: async () => {
              if (!confirm('End the contest now? The board stays up for a week.')) return;
              try {
                await backend.endContest(c.id);
                await draw();
              } catch (e) {
                showError(err, e);
              }
            },
          },
          '⏹ End now',
        ),
    );
  };
  const start = async (ev) => {
    ev.preventDefault();
    err.hidden = true;
    const chosen = all.filter((p) => picks.has(p.id));
    if (!chosen.length) return showError(err, new Error('Pick at least one problem'));
    try {
      await backend.startContest(classId, { title: title.value.trim() || (mode.value === 'golf' ? 'Code golf' : 'Coding contest'), minutes: Number(minutes.value) || 30, problems: chosen, mode: mode.value });
      await draw();
    } catch (e) {
      showError(err, e);
    }
  };
  draw();
  timer = setInterval(() => !document.hidden && live.isConnected && draw(), 5000);
  const el = h(
    'div',
    { class: 'card', 'data-feature': 'contest' },
    h('h3', {}, '🏆 Coding contest'),
    h('p', { class: 'muted small' }, 'A timed race: students solve short Python problems on their class page and a live board ranks them by problems solved, then time (+5 minutes per wrong try). In ⛳ code golf the shortest passing code wins instead (spaces, new lines and comment lines don\'t count), and students can keep making it shorter. Code is checked in each student\'s browser, so keep it a friendly game, not a test.'),
    h('form', { class: 'contest-form', onsubmit: start }, h('div', { class: 'row' }, h('label', {}, 'Title', title), h('label', {}, 'Minutes', minutes), h('label', {}, 'Kind', mode)), h('p', { class: 'small' }, 'Problems (⭐ easy, ⭐⭐ medium, ⭐⭐⭐ harder):'), list, h('button', { class: 'btn primary' }, '▶ Start the contest')),
    err,
    live,
  );
  return { el, stop: () => clearInterval(timer) };
}

// -------------------------------------------------------------- student --

/** The contest page for students: problems, a code box each, checks and the board. */
export function contestView({ backend, page, classId }) {
  const err = errorBox();
  const heading = h('h2', {}, '🏆 Coding contest');
  const clock = h('span', { class: 'contest-clock' });
  const boardBox = h('div', { class: 'card' });
  const probs = h('div', {});
  let c = null;
  const codes = {};
  const key = (id) => `classcode_contest_${c?.id}_${id}`;

  const drawBoard = () => boardBox.replaceChildren(h('h3', {}, 'Live board'), boardTable(c));
  const drawProblems = () =>
    probs.replaceChildren(
      ...c.problems.map((p, i) => {
        const mine = c.mine?.[p.id];
        const solved = !!mine?.solvedAt;
        const golf = c.mode === 'golf';
        const locked = (solved && !golf) || !c.running;
        let saved = null;
        try {
          saved = localStorage.getItem(key(p.id));
        } catch {}
        const box = h('textarea', { class: 'contest-code', rows: 8, spellcheck: 'false', disabled: locked, value: codes[p.id] ?? saved ?? p.starter ?? '' });
        const count = h('span', { class: 'muted small golf-count', hidden: !golf });
        const paintCount = () => (count.textContent = `⛳ ${golfChars(box.value)} characters${mine?.chars ? ` · your shortest: ${mine.chars}` : ''}`);
        paintCount();
        box.addEventListener('input', () => {
          paintCount();
          codes[p.id] = box.value;
          try {
            localStorage.setItem(key(p.id), box.value);
          } catch {}
        });
        box.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            box.setRangeText('    ', box.selectionStart, box.selectionEnd, 'end');
          }
        });
        const result = h('div', { class: 'contest-result' });
        const btn = h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            disabled: locked,
            onclick: async () => {
              btn.disabled = true;
              btn.textContent = 'Checking…';
              result.replaceChildren(h('p', { class: 'muted small' }, 'Running your code (the first run starts Python, which takes a few seconds)…'));
              try {
                const res = await checkProblem(p, box.value);
                const pass = res.every((r) => r.pass);
                const firstBad = res.find((r) => !r.pass);
                const chars = golfChars(box.value);
                const before = c.mine?.[p.id]?.chars;
                c = (await backend.contestAttempt(c.id, p.id, pass, golf && pass ? chars : null)) || c;
                result.replaceChildren(
                  h('p', { class: pass ? 'ok-line' : 'error' }, pass ? `✅ All ${res.length} checks passed!${golf ? ` ⛳ ${chars} characters${before && chars < before ? ` (${before - chars} shorter than before!)` : ''}. Can you make it shorter?` : ''}` : `❌ ${res.filter((r) => r.pass).length} of ${res.length} checks passed.`),
                  firstBad ? h('div', { class: 'contest-diff small' }, h('div', {}, h('strong', {}, 'Input'), h('pre', {}, firstBad.input)), h('div', {}, h('strong', {}, 'Expected'), h('pre', {}, firstBad.expected)), h('div', {}, h('strong', {}, 'Your program printed'), h('pre', {}, firstBad.got.trim() || '(nothing)'))) : '',
                );
                drawBoard();
                if (pass && !golf) setTimeout(drawProblems, 1200);
              } catch (e) {
                showError(err, e);
              }
              btn.disabled = false;
              btn.textContent = '▶ Check my answer';
            },
          },
          '▶ Check my answer',
        );
        return h(
          'details',
          { class: `card contest-problem${solved ? ' solved' : ''}`, open: !solved && i === c.problems.findIndex((x) => !c.mine?.[x.id]?.solvedAt) },
          h('summary', {}, h('strong', {}, `${solved ? '✅' : '⬜'} ${i + 1}. ${p.title}`), h('span', { class: 'muted small' }, ` ${'⭐'.repeat(p.level || 1)}${golf && mine?.chars ? ` · ⛳ ${mine.chars}` : mine?.tries ? ` · ${mine.tries} tr${mine.tries === 1 ? 'y' : 'ies'}` : ''}`)),
          h('p', {}, p.text.replace(/`/g, '')),
          p.tests[0] ? h('div', { class: 'contest-diff small' }, h('div', {}, h('strong', {}, 'Example input'), h('pre', {}, p.tests[0].input)), h('div', {}, h('strong', {}, 'Should print'), h('pre', {}, p.tests[0].expected))) : '',
          box,
          h('div', { class: 'row' }, btn, count),
          result,
        );
      }),
    );

  const load = async (full) => {
    const [classes, cur] = await Promise.all([full ? backend.listClasses() : null, backend.currentContest(classId)]);
    const cls = classes?.find((x) => x.id === classId);
    if (cls) heading.textContent = `🏆 ${cls.name} · Coding contest`;
    if (!cur) {
      probs.replaceChildren(h('p', { class: 'muted' }, 'No contest right now. Your teacher starts one from the class page.'));
      boardBox.hidden = true;
      return;
    }
    const changed = !c || c.id !== cur.id || c.running !== cur.running;
    c = cur;
    boardBox.hidden = false;
    heading.textContent = `${c.mode === 'golf' ? '⛳' : '🏆'} ${c.title}`;
    clock.textContent = c.running ? `⏱ ${until(c.endsAt)} left` : '🏁 Finished';
    drawBoard();
    if (changed) drawProblems();
  };
  load(true).catch((e) => showError(err, e));
  const tick = setInterval(() => {
    if (!clock.isConnected) return clearInterval(tick);
    if (c) {
      const before = c.running;
      clock.textContent = c.running ? `⏱ ${until(c.endsAt)} left` : '🏁 Finished';
      if (before && new Date(c.endsAt) <= Date.now()) load().catch(() => {});
    }
  }, 1000);
  const poll = setInterval(() => (!boardBox.isConnected ? clearInterval(poll) : !document.hidden && load().catch(() => {})), 6000);
  return page(h('p', {}, h('a', { href: '#' }, '← My classes')), h('div', { class: 'row spread' }, heading, clock), err, h('div', { class: 'contest-layout' }, probs, boardBox));
}

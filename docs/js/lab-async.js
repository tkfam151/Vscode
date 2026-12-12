// ⏳ Async JavaScript lab: why setTimeout(…, 0) waits, why promises come before timers, and
// what await really does. Guess the order a program prints, then step through the event loop
// with the call stack, the microtask queue, the task queue and the console drawn side by side.
// Students can also run their own code for real in a separate worker (no page access, 3 s limit).
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { runEventLoop, ASYNC_EXAMPLES, sameOrder } from './async-sim.js';

/** Runs JavaScript in a throwaway worker and reports each console line with its time. */
function runInWorker(code, onLine, onDone) {
  const src = `const t0 = performance.now();
const send = (k, a) => postMessage({ k, t: Math.round(performance.now() - t0), a });
const show = (...a) => a.map((x) => (typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).join(' ');
self.console = { log: (...a) => send('log', show(...a)), info: (...a) => send('log', show(...a)), warn: (...a) => send('err', show(...a)), error: (...a) => send('err', show(...a)) };
self.onunhandledrejection = (e) => send('err', 'A promise failed and nothing caught it: ' + (e.reason && e.reason.message || e.reason));
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
try { new AsyncFunction(${JSON.stringify(code)})().catch((e) => send('err', e.message)); } catch (e) { send('err', e.message); }`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const w = new Worker(url);
  let lines = 0;
  const stop = (why) => {
    w.terminate();
    URL.revokeObjectURL(url);
    onDone(why);
  };
  const timer = setTimeout(() => stop('time'), 3000);
  w.onmessage = (e) => {
    onLine(e.data);
    if (++lines >= 200) clearTimeout(timer), stop('lines');
  };
  w.onerror = (e) => {
    e.preventDefault();
    onLine({ k: 'err', t: 0, a: e.message });
  };
  return () => (clearTimeout(timer), stop('stopped'));
}

export function lab() {
  let ex = 0;
  let run = runEventLoop(ASYNC_EXAMPLES[0][2]);
  let at = 0;
  const solved = new Set();
  const pick = h('select', { 'aria-label': 'Example', onchange: () => load(Number(pick.value)) }, ASYNC_EXAMPLES.map(([name], i) => h('option', { value: i }, `${i + 1}. ${name}`)));
  const code = h('pre', { class: 'mono al-code' });
  const guess = h('input', { class: 'mono', placeholder: 'e.g. A C B', 'aria-label': 'Your guess at the order', autocapitalize: 'off', spellcheck: 'false' });
  const verdict = h('div', { role: 'status', class: 'small' });
  const what = h('p', { class: 'al-what', 'aria-live': 'polite' });
  const count = h('span', { class: 'muted small' });
  const boxes = h('div', { class: 'al-boxes' });
  const box = (title, items, cls, empty) => h('div', { class: `al-box ${cls}` }, h('b', {}, title), items.length ? h('ol', {}, items.map((x) => h('li', {}, x))) : h('div', { class: 'muted small' }, empty));
  const draw = () => {
    const s = run.steps[at];
    what.textContent = s.what;
    count.textContent = `Step ${at + 1} of ${run.steps.length}`;
    boxes.replaceChildren(
      box('📚 Call stack', [...s.stack].reverse(), 'stack', 'Empty'),
      box('⚡ Microtask queue', s.micro, 'micro', 'Empty'),
      box('⏰ Task queue', s.tasks, 'tasks', 'Empty'),
      box('🖨 Console', s.out, 'out', 'Nothing yet'),
    );
  };
  const go = (n) => ((at = Math.max(0, Math.min(run.steps.length - 1, n))), draw());
  const load = (i) => {
    ex = i;
    run = runEventLoop(ASYNC_EXAMPLES[i][2]);
    code.textContent = ASYNC_EXAMPLES[i][1];
    mine.value = ASYNC_EXAMPLES[i][1];
    guess.value = '';
    verdict.replaceChildren(h('span', { class: 'muted' }, 'Guess the order it prints, then check, or just step through.'));
    go(0);
  };
  const check = () => {
    if (!guess.value.trim()) return;
    const ok = sameOrder(guess.value, run.out);
    if (ok) solved.add(ex), best('async', solved.size);
    verdict.replaceChildren(ok
      ? h('span', { class: 'ok-line' }, `✓ Right: ${run.out.join(', ')}. Step through to see why.`)
      : h('span', { class: 'error' }, `✗ Not quite. It prints ${run.out.join(', ')}. Step through to see where the order changes.`));
  };
  guess.onkeydown = (e) => e.key === 'Enter' && check();

  // ▶ your own code, run for real
  const mine = h('textarea', { class: 'code-input', rows: 8, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Your JavaScript' });
  const printed = h('ol', { class: 'al-printed mono small' });
  const runNote = h('p', { class: 'small muted', role: 'status' });
  let stop = null;
  const runBtn = h('button', { class: 'btn primary', type: 'button' }, '▶ Run');
  runBtn.onclick = () => {
    if (stop) return stop();
    printed.replaceChildren();
    runNote.textContent = 'Running…';
    runBtn.textContent = '■ Stop';
    stop = runInWorker(mine.value, ({ k, t, a }) => printed.append(h('li', { class: k === 'err' ? 'error' : '' }, h('span', { class: 'muted' }, `${t} ms `), a)), (why) => {
      stop = null;
      runBtn.textContent = '▶ Run';
      runNote.textContent = { time: 'Stopped after 3 seconds. Timers still waiting were dropped.', lines: 'Stopped after 200 lines.', stopped: 'Stopped.' }[why];
    });
  };
  mine.onkeydown = (e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), runBtn.click());

  load(0);
  return h('div', {},
    panel('⏳ The event loop',
      h('p', { class: 'small muted' }, 'JavaScript runs one thing at a time. Timers and promises wait in queues until the call stack is empty. Pick a program, guess the order it prints, then step through.'),
      h('div', { class: 'row' }, pick),
      code,
      h('div', { class: 'row' }, h('label', { class: 'small' }, 'It prints: ', guess), h('button', { class: 'btn', type: 'button', onclick: check }, 'Check'), h('span', { class: 'muted small' }, `Best: ${best('async')} of ${ASYNC_EXAMPLES.length}`)),
      verdict,
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: () => go(0), 'aria-label': 'First step' }, '⏮'),
        h('button', { class: 'btn small', type: 'button', onclick: () => go(at - 1) }, '◀ Back'),
        h('button', { class: 'btn small primary', type: 'button', onclick: () => go(at + 1) }, 'Next ▶'),
        h('button', { class: 'btn small', type: 'button', onclick: () => go(run.steps.length - 1), 'aria-label': 'Last step' }, '⏭'),
        count),
      what,
      boxes),
    panel('▶ Run it for real',
      h('p', { class: 'small muted' }, 'Change the code or write your own, then run it. It runs in a separate worker with no access to this page, for up to 3 seconds. Each line shows how many milliseconds after the start it printed.'),
      mine,
      h('div', { class: 'row' }, runBtn, h('span', { class: 'muted small' }, 'Ctrl+Enter')),
      printed,
      runNote),
    h('details', { class: 'card' }, h('summary', {}, '📖 The rules'), h('ol', { class: 'small' },
      h('li', {}, 'All the normal code runs first, top to bottom.'),
      h('li', {}, 'Then every waiting microtask runs: .then functions and the rest of async functions after await.'),
      h('li', {}, 'Then one task runs (like a setTimeout function, shortest time first), then the microtasks again, and so on.'),
      h('li', {}, 'setTimeout(f, 0) means "as soon as possible after everything else", not "now".'),
      h('li', {}, 'await pauses only its own async function. The code that called it carries on straight away.'),
      h('li', {}, 'fetch() works the same way: the request goes out, and its .then or await carries on when the reply comes back.'))),
  );
}

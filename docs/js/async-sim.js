// ⏳ Async JavaScript: a small event loop model for the async lab. A program is a list of
// statements: { log }, { timeout: ms, body }, { then: body } (Promise.resolve().then),
// { call: name, body } (an async function; { await: true } inside it pauses it).
// runEventLoop returns what console.log prints and every step, with the call stack,
// the microtask queue and the task queue, so a student can watch the order happen.

export function runEventLoop(program) {
  const out = [];
  const steps = [];
  const micro = [];
  let tasks = [];
  let time = 0;
  let seq = 0;
  const snap = (what, stack) => steps.push({ what, stack: [...stack], micro: micro.map((m) => m.label), tasks: tasks.map((t) => t.label), out: [...out], time });
  const run = (body, stack, fn = null) => {
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if (s.log != null) {
        out.push(String(s.log));
        snap(`console.log prints ${s.log}`, stack);
      } else if (s.timeout != null) {
        tasks.push({ at: time + s.timeout, seq: seq++, body: s.body || [], label: `setTimeout ${s.timeout} ms` });
        tasks = tasks.sort((a, b) => a.at - b.at || a.seq - b.seq);
        snap(`setTimeout hands its function to the timer. It joins the task queue after ${s.timeout} ms, never straight away.`, stack);
      } else if (s.then) {
        micro.push({ body: s.then, label: '.then function' });
        snap('The promise is already done, so its .then function joins the microtask queue.', stack);
      } else if (s.call) {
        const inner = [...stack, `${s.call}()`];
        snap(`Call ${s.call}(): it goes on top of the call stack and starts running straight away.`, inner);
        run(s.body || [], inner, s.call);
        snap(`${s.call}() is off the stack, so the code after the call carries on.`, stack);
      } else if (s.await) {
        if (!fn) throw new Error('await only works inside an async function');
        micro.push({ body: body.slice(i + 1), label: `rest of ${fn}()`, fn });
        snap(`await pauses ${fn}(). The rest of it waits in the microtask queue, and the caller carries on.`, stack);
        return;
      }
      if (steps.length > 400) throw new Error('This program takes too many steps.');
    }
  };
  snap('The script starts. It runs from top to bottom on the call stack.', ['script']);
  run(program, ['script']);
  snap('The script has finished and the call stack is empty. Now the event loop takes over.', []);
  while (micro.length || tasks.length) {
    while (micro.length) {
      const m = micro.shift();
      snap(`The stack is empty, so the event loop runs the next microtask: ${m.label}.`, [m.label]);
      run(m.body, [m.label], m.fn || null);
    }
    if (tasks.length) {
      const t = tasks.shift();
      time = Math.max(time, t.at);
      snap(`No microtasks are left, so the event loop takes the next task: ${t.label}.`, [t.label]);
      run(t.body, [t.label]);
    }
  }
  snap('Nothing is left to run.', []);
  return { out, steps };
}

/** Ready-made programs: [name, code, program]. The code is real JavaScript that prints the same. */
export const ASYNC_EXAMPLES = [
  ['setTimeout 0 still waits', `console.log('A');
setTimeout(() => console.log('B'), 0);
console.log('C');`, [{ log: 'A' }, { timeout: 0, body: [{ log: 'B' }] }, { log: 'C' }]],
  ['Promises before timers', `console.log('1');
setTimeout(() => console.log('2'), 0);
Promise.resolve().then(() => console.log('3'));
console.log('4');`, [{ log: '1' }, { timeout: 0, body: [{ log: '2' }] }, { then: [{ log: '3' }] }, { log: '4' }]],
  ['async and await', `async function load() {
  console.log('B');
  await null;
  console.log('D');
}
console.log('A');
load();
console.log('C');`, [{ log: 'A' }, { call: 'load', body: [{ log: 'B' }, { await: true }, { log: 'D' }] }, { log: 'C' }]],
  ['Shorter timers first', `setTimeout(() => console.log('slow'), 100);
setTimeout(() => console.log('fast'), 10);
console.log('start');`, [{ timeout: 100, body: [{ log: 'slow' }] }, { timeout: 10, body: [{ log: 'fast' }] }, { log: 'start' }]],
  ['A promise inside a timer', `console.log('start');
setTimeout(() => {
  console.log('timer');
  Promise.resolve().then(() => console.log('then in timer'));
}, 0);
Promise.resolve().then(() => console.log('then'));
console.log('end');`, [{ log: 'start' }, { timeout: 0, body: [{ log: 'timer' }, { then: [{ log: 'then in timer' }] }] }, { then: [{ log: 'then' }] }, { log: 'end' }]],
  ['Two awaits', `async function a() {
  console.log('a1');
  await null;
  console.log('a2');
  await null;
  console.log('a3');
}
async function b() {
  console.log('b1');
  await null;
  console.log('b2');
}
a();
b();
console.log('sync');`, [{ call: 'a', body: [{ log: 'a1' }, { await: true }, { log: 'a2' }, { await: true }, { log: 'a3' }] }, { call: 'b', body: [{ log: 'b1' }, { await: true }, { log: 'b2' }] }, { log: 'sync' }]],
];

/** How a guess like "A, C B" compares with the real order: true when every line matches. */
export const sameOrder = (guess, out) => {
  const g = String(guess).split(/[\s,]+/).filter(Boolean);
  return g.length === out.length && g.every((w, i) => w.toLowerCase() === out[i].toLowerCase());
};

// 🌀 Recursion view: run a Python function and watch each call stack up and unwind, as a stack of
// frames and as a call tree with the value each call returns.
import { h } from './assignments.js';
import { panel, svg } from './labs.js';
import { recLoopTab } from './lab-pytabs.js';

const EXAMPLES = {
  Factorial: 'def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\n\nprint(factorial(5))',
  Fibonacci: 'def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n\nprint(fib(5))',
  'Count down': 'def countdown(n):\n    if n == 0:\n        print("Lift off!")\n        return\n    print(n)\n    countdown(n - 1)\n\ncountdown(4)',
  'Sum a list': 'def total(items):\n    if not items:\n        return 0\n    return items[0] + total(items[1:])\n\nprint(total([4, 7, 1, 9]))',
  Power: 'def power(base, exp):\n    if exp == 0:\n        return 1\n    half = power(base, exp // 2)\n    if exp % 2 == 0:\n        return half * half\n    return base * half * half\n\nprint(power(2, 10))',
};

async function traceCalls(code) {
  const wrap = `import sys as _sys, json as _json
_ev = []
_depth = [0]
def _short(v):
    try:
        s = repr(v)
    except Exception:
        s = '?'
    return s if len(s) <= 24 else s[:21] + '...'
def _t(f, e, a):
    if f.f_code.co_filename != '<rec>' or f.f_code.co_name == '<module>':
        return _t if f.f_code.co_filename == '<rec>' else None
    if len(_ev) >= 400:
        raise RecursionError('too many calls to show (over 200)')
    if e == 'call':
        args = ', '.join(_short(f.f_locals[k]) for k in f.f_code.co_varnames[:f.f_code.co_argcount] if k in f.f_locals)
        _ev.append({'t': 'call', 'f': f.f_code.co_name, 'a': args, 'd': _depth[0]})
        _depth[0] += 1
    elif e == 'return':
        _depth[0] -= 1
        _ev.append({'t': 'ret', 'f': f.f_code.co_name, 'v': _short(a), 'd': _depth[0]})
    return _t
_code = compile(${JSON.stringify(code)}, '<rec>', 'exec')
_sys.setrecursionlimit(300)
_sys.settrace(_t)
try:
    exec(_code, {'__name__': '__main__'})
except Exception as _e:
    print('Error:', type(_e).__name__, _e)
finally:
    _sys.settrace(None)
    print('\\n@@REC@@' + _json.dumps(_ev))
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(wrap, '', 15000);
  const at = r.output.lastIndexOf('@@REC@@');
  if (at < 0) throw new Error(r.status === 124 ? 'It ran for too long.' : 'It could not be run.');
  return { events: JSON.parse(r.output.slice(at + 7).trim().split('\n')[0]), printed: r.output.slice(0, at).trim() };
}

/** Pairs calls with their returns: a tree of { f, a, v, kids, start, end }. */
export function callTree(events) {
  const root = { kids: [] };
  const stack = [root];
  events.forEach((e, i) => {
    if (e.t === 'call') {
      const n = { f: e.f, a: e.a, v: null, kids: [], start: i, end: null };
      stack[stack.length - 1].kids.push(n);
      stack.push(n);
    } else if (stack.length > 1) {
      const n = stack.pop();
      n.v = e.v;
      n.end = i;
    }
  });
  return root.kids;
}

export function lab() {
  const code = h('textarea', { class: 'code-input', rows: 9, spellcheck: 'false', 'aria-label': 'Python code' }, EXAMPLES.Factorial);
  const ex = h('select', { 'aria-label': 'Examples', onchange: () => ex.value && ((code.value = EXAMPLES[ex.value]), (ex.value = '')) }, h('option', { value: '' }, '📚 Examples…'), Object.keys(EXAMPLES).map((k) => h('option', { value: k }, k)));
  const stackBox = h('div', { class: 'rec-stack' });
  const treeBox = h('div', { class: 'table-wrap' });
  const note = h('p', { class: 'rec-note', role: 'status' });
  const printed = h('pre', { class: 'pseudo-out' });
  const controls = h('div', { class: 'row', hidden: true });
  let events = [];
  let roots = [];
  let at = -1;
  let timer = null;

  const drawTree = () => {
    if (!roots.length) return treeBox.replaceChildren(h('p', { class: 'muted small' }, 'No function calls to show.'));
    let x = 0;
    const pos = new Map();
    const place = (n, d) => {
      if (!n.kids.length) pos.set(n, [x++, d]);
      else {
        n.kids.forEach((k) => place(k, d + 1));
        pos.set(n, [(pos.get(n.kids[0])[0] + pos.get(n.kids[n.kids.length - 1])[0]) / 2, d]);
      }
    };
    roots.forEach((r) => place(r, 0));
    const depth = Math.max(...[...pos.values()].map(([, d]) => d));
    const P = (n) => [60 + pos.get(n)[0] * 110, 30 + pos.get(n)[1] * 70];
    const parts = [];
    for (const [n] of pos) {
      if (n.start > at) continue;
      for (const k of n.kids) if (k.start <= at) parts.push(svg('line', { x1: P(n)[0], y1: P(n)[1], x2: P(k)[0], y2: P(k)[1], class: 'hf-edge' }));
    }
    for (const [n] of pos) {
      if (n.start > at) continue;
      const done = n.end != null && n.end <= at;
      const active = !done;
      const [cx, cy] = P(n);
      parts.push(
        svg('rect', { x: cx - 50, y: cy - 16, width: 100, height: 32, rx: 8, class: done ? 'rec-done' : active ? 'rec-active' : '' }),
        svg('text', { x: cx, y: cy - 1, 'text-anchor': 'middle', class: 'rec-t' }, `${n.f}(${n.a})`.slice(0, 18)),
        done ? svg('text', { x: cx, y: cy + 12, 'text-anchor': 'middle', class: 'rec-v' }, `→ ${n.v}`.slice(0, 18)) : null,
      );
    }
    const W = x * 110 + 20;
    treeBox.replaceChildren(svg('svg', { viewBox: `0 0 ${W} ${depth * 70 + 60}`, class: 'hf-tree', style: `max-width:${W}px` }, parts));
  };
  const draw = () => {
    // the stack at this moment
    const frames = [];
    for (let i = 0; i <= at; i++) {
      const e = events[i];
      if (e.t === 'call') frames.push(e);
      else frames.pop();
    }
    const e = events[at];
    stackBox.replaceChildren(
      ...[...frames].reverse().map((f, i) => h('div', { class: `rec-frame${i === 0 ? ' top' : ''}` }, `${f.f}(${f.a})`, i === 0 ? h('span', { class: 'muted small' }, ' ← running') : h('span', { class: 'muted small' }, ' waiting'))),
      h('div', { class: 'rec-base' }, 'main program'),
    );
    note.textContent = !e ? 'Press Step to make the first call.' : e.t === 'call' ? `Call ${e.f}(${e.a}): a new frame goes on top of the stack (depth ${e.d + 1}).` : `${e.f} returns ${e.v}: its frame comes off the stack and the value goes back to ${frames.length ? `${frames[frames.length - 1].f}(${frames[frames.length - 1].a})` : 'the main program'}.`;
    drawTree();
    stepInfo.textContent = `${Math.max(0, at + 1)} of ${events.length} · deepest stack: ${Math.max(0, ...events.map((x) => x.d + 1))} · calls: ${events.filter((x) => x.t === 'call').length}`;
  };
  const stepInfo = h('span', { class: 'muted small' });
  const go = async () => {
    stop();
    note.textContent = 'Running… (Python starts the first time)';
    try {
      const r = await traceCalls(code.value);
      events = r.events;
      roots = callTree(events);
      printed.textContent = r.printed || '(nothing printed)';
      at = -1;
      controls.hidden = !events.length;
      if (!events.length) note.textContent = 'No function was called. Write a function and call it.';
      else draw();
    } catch (e) {
      note.textContent = e.message;
    }
  };
  const move = (d) => {
    at = Math.max(-1, Math.min(events.length - 1, at + d));
    draw();
    if (at === events.length - 1) stop();
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    playBtn.textContent = '▶ Play';
  };
  const playBtn = h('button', { class: 'btn', type: 'button', onclick: () => (timer ? stop() : ((at >= events.length - 1 && (at = -1)), (playBtn.textContent = '⏸ Pause'), (timer = setInterval(() => (stackBox.isConnected ? move(1) : stop()), 700)))) }, '▶ Play');
  controls.append(h('button', { class: 'btn', type: 'button', onclick: () => move(-1) }, '‹ Back'), h('button', { class: 'btn primary', type: 'button', onclick: () => move(1) }, 'Step ›'), playBtn, h('button', { class: 'btn', type: 'button', onclick: () => ((at = events.length - 1), draw()) }, 'End'), stepInfo);
  return h(
    'div',
    {},
    panel('🌀 Recursion', h('div', { class: 'row' }, ex, h('button', { class: 'btn primary', type: 'button', onclick: go }, '▶ Run and show the calls')), code, controls, note, h('div', { class: 'rec-grid' }, h('div', {}, h('p', { class: 'small' }, h('b', {}, 'Call stack')), stackBox, h('p', { class: 'small' }, h('b', {}, 'Printed')), printed), h('div', {}, h('p', { class: 'small' }, h('b', {}, 'Call tree')), treeBox))),
    h('p', { class: 'muted small' }, 'A recursive function calls itself with a smaller problem until it reaches the base case, which returns without calling again. Without a base case the stack grows until it overflows.'),
    recLoopTab(),
  );
}

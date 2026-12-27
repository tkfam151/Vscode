// 🔁 Loops lab: range() drawn as a number line, nested loops as a grid that fills in order,
// and a "how many times does it run?" quiz. Everything is worked out here, so it is instant.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { rangeValues } from './lab-kit.js';
import { randomTab, enumerateTab, whileTab } from './lab-pytabs.js';

function rangeTab() {
  const box = (label, v) => h('input', { type: 'number', class: 'st-num', value: v, 'aria-label': label });
  const [a, b, c] = [box('Start', 0), box('Stop', 10), box('Step', 2)];
  const out = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const [x, y, z] = [a, b, c].map((e) => Math.trunc(Number(e.value) || 0));
    let vals;
    try {
      vals = rangeValues(x, y, z || 0, 60);
    } catch (e) {
      return out.replaceChildren(h('p', { class: 'error' }, `ValueError: ${e.message}`));
    }
    const lo = Math.min(x, y);
    const hi = Math.max(x, y);
    const nums = hi - lo <= 40 ? rangeValues(lo, hi + 1) : null;
    out.replaceChildren(
      h('p', { class: 'mono' }, `for i in range(${x}, ${y}, ${z}):`),
      nums ? h('div', { class: 'lp-line' }, nums.map((n) => h('div', { class: `lp-n${vals.includes(n) ? ' on' : ''}${n === y ? ' stop' : ''}`, title: n === y ? 'stop: never reached' : '' }, String(n)))) : '',
      h('p', {}, vals.length ? `i takes ${vals.length === 60 ? 'at least 60' : vals.length} value${vals.length === 1 ? '' : 's'}: ` : 'The loop never runs: ', h('span', { class: 'mono' }, vals.length ? vals.join(', ') : (z > 0 ? 'start is not below stop' : 'start is not above stop'))),
      h('p', { class: 'small muted' }, 'Stop is never included (the red outline). A negative step counts down, and start must then be bigger than stop.'),
    );
  };
  [a, b, c].forEach((e) => (e.oninput = draw));
  draw();
  return panel('🔢 range(start, stop, step)', h('div', { class: 'row st-boxes' }, h('label', { class: 'small' }, 'start ', a), h('label', { class: 'small' }, 'stop ', b), h('label', { class: 'small' }, 'step ', c)),
    h('div', { class: 'row git-chips' }, [[0, 5, 1], [1, 11, 1], [0, 20, 5], [10, 0, -1], [5, 5, 1], [2, 30, 3]].map(([x, y, z]) => h('button', { type: 'button', class: 'chip mono', onclick: () => (([a.value, b.value, c.value] = [x, y, z]), draw()) }, `range(${x}, ${y}, ${z})`))),
    out);
}

function nestedTab() {
  const rows = h('input', { type: 'range', min: 1, max: 6, value: 3, 'aria-label': 'Outer loop size' });
  const cols = h('input', { type: 'range', min: 1, max: 8, value: 4, 'aria-label': 'Inner loop size' });
  const grid = h('div', { class: 'lp-grid' });
  const info = h('p', { 'aria-live': 'polite' });
  const code = h('pre', { class: 'output small' });
  let timer = null;
  const draw = (upto = Infinity) => {
    const [r, c] = [Number(rows.value), Number(cols.value)];
    grid.style.gridTemplateColumns = `repeat(${c}, 1fr)`;
    grid.replaceChildren(...rangeValues(0, r * c).map((k) => h('div', { class: `lp-cell${k < upto ? ' on' : ''}${k === upto - 1 ? ' now' : ''}` }, `(${Math.floor(k / c)}, ${k % c})`, h('span', { class: 'lp-k' }, String(k + 1)))));
    info.textContent = upto === Infinity || upto >= r * c ? `The inner line runs ${r} × ${c} = ${r * c} times.` : `Step ${upto}: i = ${Math.floor((upto - 1) / c)}, j = ${(upto - 1) % c}`;
    code.textContent = `for i in range(${r}):        # outer loop: ${r} times\n    for j in range(${c}):    # inner loop: ${c} times for each i\n        print(i, j)`;
  };
  const play = () => {
    clearInterval(timer);
    let k = 0;
    timer = setInterval(() => {
      k++;
      draw(k);
      if (k >= Number(rows.value) * Number(cols.value) || !grid.isConnected) clearInterval(timer);
    }, 350);
  };
  rows.oninput = cols.oninput = () => (clearInterval(timer), draw());
  draw();
  return panel('▦ Loops inside loops', h('p', { class: 'small muted' }, 'The inner loop runs all the way through for every turn of the outer loop. Press Play to watch the order.'),
    h('div', { class: 'row' }, h('label', { class: 'small' }, 'outer i ', rows), h('label', { class: 'small' }, 'inner j ', cols), h('button', { class: 'btn small', type: 'button', onclick: play }, '▶ Play')), grid, info, code);
}

/** A random loop as [code, times it runs]. */
export function loopQuestion(r = rand) {
  const kinds = [
    () => { const a = r(0, 5); const b = a + r(1, 12); return [`for i in range(${a}, ${b}):\n    print(i)`, b - a]; },
    () => { const s = r(2, 5); const b = r(8, 30); return [`for i in range(0, ${b}, ${s}):\n    print(i)`, rangeValues(0, b, s).length]; },
    () => { const a = r(5, 15); return [`for i in range(${a}, 0, -1):\n    print(i)`, a]; },
    () => { const x = r(2, 4); const y = r(2, 5); return [`for i in range(${x}):\n    for j in range(${y}):\n        print(i, j)`, x * y]; },
    () => { const n = r(10, 70); let k = 0; for (let m = n; m > 1; m = Math.floor(m / 2)) k++; return [`n = ${n}\nwhile n > 1:\n    n = n // 2\n    print(n)`, k]; },
    () => { const n = r(3, 9); return [`total = 0\nwhile total < ${n * 3}:\n    total += 3\n    print(total)`, n]; },
    () => { const w = ['cat', 'python', 'loop', 'ClassCode'][r(0, 3)]; return [`for letter in '${w}':\n    print(letter)`, w.length]; },
  ];
  return kinds[r(0, kinds.length - 1)]();
}
function quizTab() {
  const out = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    const [code, n] = loopQuestion();
    const ans = h('input', { type: 'number', class: 'st-num', 'aria-label': 'How many lines are printed?' });
    const fb = h('p', { 'aria-live': 'polite' });
    const check = () => {
      tries++;
      const ok = Number(ans.value) === n;
      if (ok) score++;
      best('loops', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = `${ok ? '✓ Right' : `✗ It prints ${n} line${n === 1 ? '' : 's'}`}. Score ${score} / ${tries}.`;
      setTimeout(ask, 1800);
    };
    ans.onkeydown = (e) => e.key === 'Enter' && check();
    out.replaceChildren(h('p', {}, 'How many lines does this print?'), h('pre', { class: 'output' }, code), h('div', { class: 'row' }, ans, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check')), fb);
  };
  ask();
  return panel('🤔 How many times?', out);
}

export function lab() {
  return labTabs([
    ['🔢 range()', rangeTab],
    ['▦ Nested', nestedTab],
    ['🤔 Quiz', quizTab],
    ['🎲 random', randomTab],
    ['🔢 enumerate and zip', enumerateTab],
    ['🔁 while', whileTab],
  ]);
}

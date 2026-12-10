// ⏱ Algorithm speed: count the steps algorithms take as the input grows, plot the curves and
// match each to its Big-O. Steps are counted (not timed), so the result is the same on any computer.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { chartSvg } from './lab-datalab.js';

const arr = (n) => Array.from({ length: n }, (_, i) => (i * 7919) % (n * 3));
export const ALGOS = {
  first: ['Get the first item', 'O(1)', (n) => (arr(n), 1)],
  binary: ['Binary search', 'O(log n)', (n) => {
    const a = arr(n).sort((x, y) => x - y);
    let lo = 0, hi = n - 1, c = 0;
    const t = -1;
    while (lo <= hi) {
      c++;
      const m = (lo + hi) >> 1;
      if (a[m] < t) lo = m + 1;
      else hi = m - 1;
    }
    return c;
  }],
  linear: ['Linear search (not found)', 'O(n)', (n) => arr(n).filter(() => true).length],
  merge: ['Merge sort', 'O(n log n)', (n) => {
    let c = 0;
    const ms = (a) => {
      if (a.length < 2) return a;
      const m = a.length >> 1;
      const l = ms(a.slice(0, m));
      const r = ms(a.slice(m));
      const o = [];
      while (l.length && r.length) c++, o.push(l[0] <= r[0] ? l.shift() : r.shift());
      return [...o, ...l, ...r];
    };
    ms(arr(n));
    return c;
  }],
  bubble: ['Bubble sort', 'O(n²)', (n) => {
    const a = arr(n);
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n - 1 - i; j++) (c++, a[j] > a[j + 1] && ([a[j], a[j + 1]] = [a[j + 1], a[j]]));
    return c;
  }],
  pairs: ['Every pair (nested loops)', 'O(n²)', (n) => n * n],
  subsets: ['Every subset', 'O(2ⁿ)', (n) => 2 ** Math.min(n, 30)],
};
const SIZES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
const BIGO = ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'O(n²)', 'O(2ⁿ)'];
const PY = {
  first: 'def first(items):\n    return items[0]',
  binary: 'def binary_search(items, target):\n    lo, hi = 0, len(items) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if items[mid] == target:\n            return mid\n        if items[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1',
  linear: 'def linear_search(items, target):\n    for i in range(len(items)):\n        if items[i] == target:\n            return i\n    return -1',
  merge: '# splits the list in half again and again (log n levels),\n# and each level merges n items',
  bubble: 'for i in range(n):\n    for j in range(n - 1 - i):\n        if a[j] > a[j + 1]:\n            a[j], a[j + 1] = a[j + 1], a[j]',
  pairs: 'for a in items:\n    for b in items:\n        print(a, b)',
  subsets: '# each item is either in or out: 2 × 2 × 2 … = 2ⁿ subsets',
};

export function lab() {
  const on = new Set(['linear', 'binary', 'bubble']);
  const maxN = h('select', { 'aria-label': 'Biggest input', onchange: () => draw() }, [16, 64, 256, 512].map((n) => h('option', { value: n, selected: n === 64 }, `n up to ${n}`)));
  const chart = h('div', {});
  const table = h('div', {});
  const code = h('pre', { class: 'output small' });
  const draw = () => {
    const sizes = SIZES.filter((n) => n <= Number(maxN.value));
    const keys = Object.keys(ALGOS).filter((k) => on.has(k));
    const data = keys.map((k) => ({ name: `${ALGOS[k][0]} ${ALGOS[k][1]}`, values: sizes.map((n) => (k === 'subsets' && n > 20 ? NaN : ALGOS[k][2](n))) }));
    chart.replaceChildren(keys.length ? chartSvg({ kind: 'line', labels: sizes, series: data, xTitle: 'n (input size)', yTitle: 'steps' }) : h('p', { class: 'muted' }, 'Tick an algorithm.'));
    table.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'n'), keys.map((k) => h('th', {}, ALGOS[k][0]))), sizes.map((n, r) => h('tr', {}, h('td', {}, String(n)), data.map((d) => h('td', { class: 'num' }, Number.isNaN(d.values[r]) ? 'too many' : d.values[r].toLocaleString())))))));
  };
  const picks = h('div', { class: 'row' }, Object.entries(ALGOS).map(([k, [name, big]]) => h('label', { class: 'small inline' }, h('input', { type: 'checkbox', checked: on.has(k), onchange: (e) => (e.target.checked ? on.add(k) : on.delete(k), draw()) }), ` ${name} `, h('span', { class: 'muted' }, big), h('button', { class: 'icon', type: 'button', title: 'Show the code', 'aria-label': `Code for ${name}`, onclick: () => (code.textContent = PY[k]) }, '📄'))));

  // 🤔 guess the Big-O from a mystery table
  const quiz = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    const keys = Object.keys(ALGOS);
    const k = keys[Math.floor(Math.random() * keys.length)];
    const ns = [4, 8, 16, 32];
    const fb = h('p', { 'aria-live': 'polite' });
    quiz.replaceChildren(
      h('p', {}, 'A mystery algorithm takes these steps. What is its Big-O?'),
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'n'), ns.map((n) => h('td', {}, String(n)))), h('tr', {}, h('th', {}, 'steps'), ns.map((n) => h('td', {}, String(ALGOS[k][2](n)))))),
      h('div', { class: 'row' }, BIGO.map((b) => h('button', { class: 'btn small', type: 'button', onclick: () => {
        tries++;
        const ok = b === ALGOS[k][1];
        if (ok) score++;
        fb.className = ok ? 'ok-line' : 'error';
        fb.textContent = `${ok ? '✓ Right' : `✗ It was ${ALGOS[k][1]}`}: ${ALGOS[k][0]}. Score ${score} / ${tries}.`;
        setTimeout(ask, 1600);
      } }, b))),
      fb,
    );
  };
  ask();
  draw();
  return h('div', {}, panel('⏱ How the steps grow', h('div', { class: 'row' }, maxN), picks, chart, table, code), panel('🤔 Guess the Big-O', quiz));
}

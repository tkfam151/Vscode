// 🎲 Simulation lab: roll dice, toss coins, take random walks and estimate π by throwing darts,
// thousands of times, and watch the results settle towards what probability predicts. Each
// simulation shows the Python that does the same, which can be run here too.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';
import { chartSvg } from './lab-datalab.js';

const r6 = () => 1 + Math.floor(Math.random() * 6);
const num = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || d));

/** Exact chance of each total for `dice` six-sided dice. */
export function diceOdds(dice) {
  let dist = { 0: 1 };
  for (let d = 0; d < dice; d++) {
    const next = {};
    for (const [s, c] of Object.entries(dist)) for (let f = 1; f <= 6; f++) next[+s + f] = (next[+s + f] || 0) + c;
    dist = next;
  }
  const all = 6 ** dice;
  return Object.fromEntries(Object.entries(dist).map(([s, c]) => [s, c / all]));
}

const pyBox = (code) => {
  const out = h('pre', { class: 'output small', hidden: true });
  return h('details', { class: 'small' }, h('summary', {}, '🐍 The same in Python'), h('pre', { class: 'output small' }, code), h('button', { class: 'btn small', type: 'button', onclick: async () => {
    out.hidden = false;
    out.textContent = 'Running… (the first run takes a few seconds)';
    const { runPython } = await import('./contest.js');
    const r = await runPython(code, '', 20000);
    out.textContent = r.output || '(no output)';
  } }, '▶ Run it'), out);
};

function dice() {
  const n = h('input', { type: 'number', min: 1, max: 4, value: 2, 'aria-label': 'Dice' });
  const rolls = h('select', { 'aria-label': 'Rolls' }, [10, 100, 1000, 10000, 100000].map((k) => h('option', { value: k, selected: k === 1000 }, `${k.toLocaleString()} rolls`)));
  const box = h('div', {});
  const go = () => {
    const d = num(n.value, 1, 4, 2);
    const k = Number(rolls.value);
    const counts = {};
    for (let i = 0; i < k; i++) {
      let s = 0;
      for (let j = 0; j < d; j++) s += r6();
      counts[s] = (counts[s] || 0) + 1;
    }
    const odds = diceOdds(d);
    const labels = Object.keys(odds);
    box.replaceChildren(
      chartSvg({ kind: 'bar', labels, series: [{ name: 'Your rolls (%)', values: labels.map((s) => Math.round(((counts[s] || 0) / k) * 1000) / 10) }, { name: 'Expected (%)', values: labels.map((s) => Math.round(odds[s] * 1000) / 10) }], xTitle: 'total', yTitle: '%' }),
      h('p', { class: 'small muted' }, `With more rolls, your bars get closer to the expected ones (the law of large numbers). Most likely total: ${labels.reduce((a, b) => (odds[b] > odds[a] ? b : a))}.`),
    );
  };
  go();
  return h('div', {}, h('div', { class: 'row' }, h('label', { class: 'small' }, 'Dice ', n), rolls, h('button', { class: 'btn primary small', type: 'button', onclick: go }, '🎲 Roll')), box, pyBox('import random\n\ncounts = {}\nfor i in range(1000):\n    total = random.randint(1, 6) + random.randint(1, 6)\n    counts[total] = counts.get(total, 0) + 1\n\nfor total in sorted(counts):\n    print(total, "#" * (counts[total] // 10))'));
}

function coins() {
  const k = h('select', { 'aria-label': 'Tosses' }, [20, 100, 1000, 10000].map((x) => h('option', { value: x, selected: x === 100 }, `${x.toLocaleString()} tosses`)));
  const box = h('div', {});
  const go = () => {
    const n = Number(k.value);
    let heads = 0;
    let run = 0;
    let longest = 0;
    let last = null;
    const share = [];
    const seq = [];
    for (let i = 1; i <= n; i++) {
      const hd = Math.random() < 0.5;
      if (hd) heads++;
      run = hd === last ? run + 1 : 1;
      last = hd;
      longest = Math.max(longest, run);
      if (i <= 60) seq.push(hd ? 'H' : 'T');
      if (i % Math.max(1, Math.floor(n / 50)) === 0) share.push([i, Math.round((heads / i) * 1000) / 10]);
    }
    box.replaceChildren(
      h('p', { class: 'mono small' }, seq.join(''), n > 60 ? '…' : ''),
      h('p', {}, `Heads ${heads} (${Math.round((heads / n) * 1000) / 10}%) · tails ${n - heads} · longest streak ${longest}`),
      chartSvg({ kind: 'line', labels: share.map((s) => s[0]), series: [{ name: '% heads so far', values: share.map((s) => s[1]) }, { name: '50%', values: share.map(() => 50) }], xTitle: 'tosses', yTitle: '% heads' }),
      h('p', { class: 'small muted' }, 'Streaks are longer than most people guess: in 100 tosses a run of 6 or more is common.'),
    );
  };
  go();
  return h('div', {}, h('div', { class: 'row' }, k, h('button', { class: 'btn primary small', type: 'button', onclick: go }, '🪙 Toss')), box, pyBox('import random\n\nheads = 0\nfor i in range(1000):\n    if random.choice(["H", "T"]) == "H":\n        heads += 1\nprint("Heads:", heads, "out of 1000")'));
}

function walk() {
  const steps = h('select', { 'aria-label': 'Steps' }, [100, 500, 2000].map((x) => h('option', { value: x, selected: x === 500 }, `${x} steps`)));
  const box = h('div', {});
  const go = () => {
    const n = Number(steps.value);
    const ns = 'http://www.w3.org/2000/svg';
    const svgEl = document.createElementNS(ns, 'svg');
    svgEl.setAttribute('viewBox', '-100 -100 200 200');
    svgEl.setAttribute('class', 'sim-walk');
    const colours = ['#2563eb', '#dc2626', '#16a34a'];
    const ends = [];
    colours.forEach((c) => {
      let x = 0;
      let y = 0;
      const pts = ['0,0'];
      for (let i = 0; i < n; i++) {
        const d = Math.floor(Math.random() * 4);
        x += [1, -1, 0, 0][d];
        y += [0, 0, 1, -1][d];
        pts.push(`${x * (180 / Math.sqrt(n) / 3)},${y * (180 / Math.sqrt(n) / 3)}`);
      }
      ends.push(Math.round(Math.hypot(x, y)));
      const pl = document.createElementNS(ns, 'polyline');
      pl.setAttribute('points', pts.join(' '));
      pl.setAttribute('fill', 'none');
      pl.setAttribute('stroke', c);
      pl.setAttribute('stroke-width', '0.8');
      svgEl.append(pl);
    });
    box.replaceChildren(svgEl, h('p', { class: 'small' }, `Distance from the start after ${n} steps: ${ends.join(', ')}. On average it grows like √n ≈ ${Math.round(Math.sqrt(n))}, not n.`));
  };
  go();
  return h('div', {}, h('div', { class: 'row' }, steps, h('button', { class: 'btn primary small', type: 'button', onclick: go }, '🚶 Walk')), box, pyBox('import random\n\nx, y = 0, 0\nfor i in range(500):\n    dx, dy = random.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])\n    x, y = x + dx, y + dy\nprint("Ended at", x, y)'));
}

function darts() {
  const k = h('select', { 'aria-label': 'Darts' }, [100, 1000, 10000, 100000].map((x) => h('option', { value: x, selected: x === 1000 }, `${x.toLocaleString()} darts`)));
  const canvas = h('canvas', { width: 220, height: 220, class: 'sim-darts', 'aria-label': 'Darts on a square with a quarter circle' });
  const res = h('p', {});
  const go = () => {
    const n = Number(k.value);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 220, 220);
    g.strokeStyle = '#334155';
    g.beginPath();
    g.arc(0, 220, 220, -Math.PI / 2, 0);
    g.stroke();
    let inside = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random();
      const y = Math.random();
      const hit = x * x + y * y <= 1;
      if (hit) inside++;
      if (i < 5000) (g.fillStyle = hit ? '#2563eb' : '#f97316'), g.fillRect(x * 220, 220 - y * 220, 2, 2);
    }
    const est = (4 * inside) / n;
    res.textContent = `${inside.toLocaleString()} of ${n.toLocaleString()} darts landed inside, so π ≈ 4 × ${inside} ÷ ${n} = ${est.toFixed(4)} (really 3.1416, off by ${Math.abs(est - Math.PI).toFixed(4)}).`;
  };
  go();
  return h('div', {}, h('div', { class: 'row' }, k, h('button', { class: 'btn primary small', type: 'button', onclick: go }, '🎯 Throw')), h('div', { class: 'row' }, canvas, res), pyBox('import random\n\ninside = 0\nn = 10000\nfor i in range(n):\n    x, y = random.random(), random.random()\n    if x * x + y * y <= 1:\n        inside += 1\nprint("pi is about", 4 * inside / n)'));
}

export function lab() {
  return panel('🎲 Simulations', labTabs([['🎲 Dice', dice], ['🪙 Coins', coins], ['🚶 Random walk', walk], ['🎯 Estimate π', darts]]));
}

// 🗂 CPU scheduling: processes arrive needing CPU time; first come first served, shortest job first,
// shortest remaining time and round robin share the CPU differently. See the timeline and the waits.
import { h } from './assignments.js';
import { panel } from './labs.js';

const COLOURS = ['#2563eb', '#0f766e', '#c2410c', '#7c3aed', '#be185d', '#15803d', '#b45309', '#0369a1'];
export const ALGOS = { fcfs: 'First come, first served', sjf: 'Shortest job first', srtf: 'Shortest remaining time', rr: 'Round robin' };
const PRESETS = {
  'Mixed jobs': [['A', 0, 6], ['B', 1, 3], ['C', 2, 8], ['D', 3, 2]],
  'One long job first': [['A', 0, 10], ['B', 1, 1], ['C', 1, 1], ['D', 2, 1]],
  'All at once': [['A', 0, 5], ['B', 0, 3], ['C', 0, 1], ['D', 0, 4]],
};

/**
 * Runs the processes [[name, arrival, burst], …] and returns
 * { slices: [[name|null, from, to]], stats: { name: { finish, turnaround, waiting } } }.
 */
export function schedule(procs, algo, quantum = 2) {
  const ps = procs.map(([name, arrive, burst]) => ({ name, arrive: Math.max(0, +arrive || 0), burst: Math.max(1, +burst || 1), left: Math.max(1, +burst || 1) }));
  const slices = [];
  const push = (name, from, to) => {
    const last = slices.at(-1);
    if (last && last[0] === name && last[2] === from) last[2] = to;
    else slices.push([name, from, to]);
  };
  let t = 0;
  const done = {};
  const queue = []; // round robin's ready queue
  const arrived = new Set();
  const admit = (upTo) => ps.filter((p) => p.arrive <= upTo && !arrived.has(p.name)).sort((a, b) => a.arrive - b.arrive).forEach((p) => (arrived.add(p.name), queue.push(p)));
  let guard = 0;
  while (Object.keys(done).length < ps.length && guard++ < 1000) {
    const ready = ps.filter((p) => p.arrive <= t && p.left > 0);
    if (!ready.length) {
      const next = Math.min(...ps.filter((p) => p.left > 0).map((p) => p.arrive));
      push(null, t, next);
      t = next;
      continue;
    }
    let p;
    let run;
    if (algo === 'rr') {
      admit(t);
      p = queue.shift();
      run = Math.min(quantum, p.left);
    } else if (algo === 'srtf') {
      p = ready.reduce((a, b) => (b.left < a.left ? b : a));
      run = 1;
    } else {
      p = algo === 'sjf' ? ready.reduce((a, b) => (b.burst < a.burst ? b : a)) : ready.reduce((a, b) => (b.arrive < a.arrive ? b : a));
      run = p.left;
    }
    push(p.name, t, t + run);
    t += run;
    p.left -= run;
    if (algo === 'rr') {
      admit(t); // new arrivals queue before the one that just ran
      if (p.left > 0) queue.push(p);
    }
    if (p.left === 0) done[p.name] = { finish: t, turnaround: t - p.arrive, waiting: t - p.arrive - p.burst };
  }
  return { slices, stats: done };
}

export function lab() {
  let procs = PRESETS['Mixed jobs'].map((r) => [...r]);
  let algo = 'fcfs';
  const quantum = h('input', { type: 'number', min: 1, max: 10, value: 2, 'aria-label': 'Time slice', style: 'width:70px' });
  const table = h('div', {});
  const out = h('div', {});
  const compare = h('div', {});
  const colour = (name) => COLOURS[procs.findIndex((p) => p[0] === name) % COLOURS.length];
  const gantt = (slices) => {
    const end = slices.at(-1)?.[2] || 1;
    return h(
      'div',
      { class: 'gantt' },
      h('div', { class: 'gantt-bar' }, slices.map(([n, a, b]) => h('div', { class: 'gantt-slice' + (n ? '' : ' idle'), style: `flex:${b - a};${n ? `background:${colour(n)}` : ''}`, title: `${n || 'idle'}: ${a} to ${b}` }, n || ''))),
      h('div', { class: 'gantt-ticks' }, [0, ...slices.map((s) => s[2])].map((x) => h('span', { style: `left:${(x / end) * 100}%` }, String(x)))),
    );
  };
  const draw = () => {
    table.replaceChildren(
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Process'), h('th', {}, 'Arrives at'), h('th', {}, 'Needs (CPU time)'), h('th', {}, '')),
        procs.map((p, i) => h('tr', {},
          h('td', {}, h('span', { class: 'gantt-dot', style: `background:${colour(p[0])}` }), ` ${p[0]}`),
          [1, 2].map((k) => h('td', {}, h('input', { type: 'number', min: k === 1 ? 0 : 1, max: 30, value: p[k], style: 'width:70px', 'aria-label': `${p[0]} ${k === 1 ? 'arrives' : 'needs'}`, oninput: (e) => ((p[k] = Math.max(k === 1 ? 0 : 1, Math.min(30, +e.target.value || 0))), run()) }))),
          h('td', {}, procs.length > 1 && h('button', { class: 'icon', type: 'button', 'aria-label': `Remove ${p[0]}`, onclick: () => (procs.splice(i, 1), draw()) }, '✕')),
        ))),
      h('div', { class: 'row' },
        procs.length < 8 && h('button', { class: 'btn small', type: 'button', onclick: () => (procs.push([String.fromCharCode(65 + procs.length), procs.length, 3]), draw()) }, '＋ Add a process'),
        Object.keys(PRESETS).map((k) => h('button', { class: 'btn small', type: 'button', onclick: () => ((procs = PRESETS[k].map((r) => [...r])), draw()) }, k))),
    );
    run();
  };
  const run = () => {
    const q = Math.max(1, +quantum.value || 2);
    const { slices, stats } = schedule(procs, algo, q);
    const avg = (k) => (procs.reduce((a, p) => a + (stats[p[0]]?.[k] || 0), 0) / procs.length).toFixed(2);
    out.replaceChildren(
      gantt(slices),
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Process'), h('th', {}, 'Finishes'), h('th', {}, 'Turnaround (finish − arrive)'), h('th', {}, 'Waiting (turnaround − needs)')),
        procs.map((p) => h('tr', {}, h('td', {}, p[0]), h('td', {}, String(stats[p[0]]?.finish ?? '')), h('td', {}, String(stats[p[0]]?.turnaround ?? '')), h('td', {}, String(stats[p[0]]?.waiting ?? '')))),
        h('tr', {}, h('th', {}, 'Average'), h('td', {}), h('th', {}, avg('turnaround')), h('th', {}, avg('waiting')))),
      h('p', { class: 'small muted' }, {
        fcfs: 'Simple and fair in order, but one long job makes everyone behind it wait (the convoy effect).',
        sjf: 'The lowest average wait when jobs are known, but long jobs can wait for ever if short ones keep coming (starvation). It never interrupts a running job.',
        srtf: 'Like shortest job first, but a new shorter job interrupts the running one (pre-emptive).',
        rr: `Each job gets ${q} unit${q === 1 ? '' : 's'} of time, then goes to the back of the queue. Good for many users sharing a computer; a tiny slice means lots of switching.`,
      }[algo]),
    );
    compare.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Algorithm'), h('th', {}, 'Average waiting'), h('th', {}, 'Average turnaround')),
      Object.entries(ALGOS).map(([k, name]) => {
        const s = schedule(procs, k, q).stats;
        const a = (f) => (procs.reduce((x, p) => x + (s[p[0]]?.[f] || 0), 0) / procs.length).toFixed(2);
        return h('tr', { class: k === algo ? 'sel' : '' }, h('td', {}, name), h('td', {}, a('waiting')), h('td', {}, a('turnaround')));
      })));
  };
  quantum.addEventListener('input', run);
  const picks = h('div', { class: 'row' }, Object.entries(ALGOS).map(([k, name]) => h('button', { type: 'button', class: 'chip sans' + (k === algo ? ' on' : ''), onclick: (e) => ((algo = k), [...picks.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)), run()) }, name)), h('label', { class: 'small inline' }, 'Round robin slice ', quantum));
  draw();
  return h('div', {}, panel('Processes', table), panel('Timeline', picks, out), panel('Compare them all', compare));
}

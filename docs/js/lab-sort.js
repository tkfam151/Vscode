// 📶 Sorting and searching: step through each method, counting comparisons, and guess the next step.
import { h } from './assignments.js';
import { panel, labTabs, rand } from './labs.js';

// Each method returns the frames: { arr, look: [i, j], swap: bool, done: Set, note, range, ask }
function bubble(a) {
  const f = [];
  const arr = [...a];
  const done = new Set();
  let passes = 0;
  for (let end = arr.length - 1; end > 0; end--) {
    let swapped = false;
    passes++;
    for (let i = 0; i < end; i++) {
      const sw = arr[i] > arr[i + 1];
      f.push({ arr: [...arr], look: [i, i + 1], done: new Set(done), note: `Pass ${passes}: compare ${arr[i]} and ${arr[i + 1]}`, ask: { q: `Will ${arr[i]} and ${arr[i + 1]} swap?`, yes: sw } });
      if (sw) {
        [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
        swapped = true;
        f.push({ arr: [...arr], look: [i, i + 1], swap: true, done: new Set(done), note: `Swap them` });
      }
    }
    done.add(end);
    if (!swapped) {
      for (let k = 0; k <= end; k++) done.add(k);
      f.push({ arr: [...arr], look: [], done: new Set(done), note: `No swaps in pass ${passes}, so the list is sorted.` });
      return f;
    }
  }
  done.add(0);
  f.push({ arr: [...arr], look: [], done: new Set(done), note: 'Sorted.' });
  return f;
}
function insertion(a) {
  const f = [];
  const arr = [...a];
  for (let i = 1; i < arr.length; i++) {
    const key = arr[i];
    f.push({ arr: [...arr], look: [i], done: new Set(Array.from({ length: i }, (_, k) => k)), note: `Take ${key} and slot it into the sorted part on the left` });
    let j = i - 1;
    while (j >= 0) {
      const move = arr[j] > key;
      f.push({ arr: [...arr], look: [j, j + 1], done: new Set(), note: `Is ${arr[j]} bigger than ${key}?`, ask: { q: `Does ${arr[j]} move right to make room for ${key}?`, yes: move } });
      if (!move) break;
      arr[j + 1] = arr[j];
      arr[j] = key;
      f.push({ arr: [...arr], look: [j, j + 1], swap: true, done: new Set(), note: `${arr[j + 1]} moves right` });
      j--;
    }
  }
  f.push({ arr: [...arr], look: [], done: new Set(arr.map((_, k) => k)), note: 'Sorted.' });
  return f;
}
function merge(a) {
  const f = [];
  const arr = [...a];
  const sort = (lo, hi) => {
    if (hi - lo < 1) return;
    const mid = Math.floor((lo + hi) / 2);
    f.push({ arr: [...arr], look: [], range: [lo, hi], done: new Set(), note: `Split ${lo + 1}–${hi + 1} into two halves` });
    sort(lo, mid);
    sort(mid + 1, hi);
    const left = arr.slice(lo, mid + 1);
    const right = arr.slice(mid + 1, hi + 1);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
      const takeLeft = left[i] <= right[j];
      f.push({ arr: [...arr], look: [], range: [lo, hi], done: new Set(), note: `Merge: compare ${left[i]} and ${right[j]}`, ask: { q: `Which goes next: ${left[i]} or ${right[j]}? (Yes = ${left[i]})`, yes: takeLeft } });
      arr[k++] = takeLeft ? left[i++] : right[j++];
    }
    while (i < left.length) arr[k++] = left[i++];
    while (j < right.length) arr[k++] = right[j++];
    f.push({ arr: [...arr], look: [], range: [lo, hi], done: new Set(), note: `Merged ${lo + 1}–${hi + 1}: ${arr.slice(lo, hi + 1).join(', ')}` });
  };
  sort(0, arr.length - 1);
  f.push({ arr: [...arr], look: [], done: new Set(arr.map((_, k) => k)), note: 'Sorted.' });
  return f;
}
function linear(a, t) {
  const f = [];
  for (let i = 0; i < a.length; i++) {
    const hit = a[i] === t;
    f.push({ arr: a, look: [i], done: new Set(), note: `Check position ${i + 1}: ${a[i]}`, ask: { q: `Is ${a[i]} the one we want (${t})?`, yes: hit } });
    if (hit) return f.push({ arr: a, look: [], found: i, done: new Set([i]), note: `Found ${t} at position ${i + 1} after ${i + 1} checks.` }), f;
  }
  f.push({ arr: a, look: [], done: new Set(), note: `${t} is not in the list (checked all ${a.length}).` });
  return f;
}
function binary(a, t) {
  const f = [];
  let lo = 0;
  let hi = a.length - 1;
  let n = 0;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    n++;
    const cmp = a[mid] === t ? 'found' : a[mid] < t ? 'right' : 'left';
    f.push({ arr: a, look: [mid], range: [lo, hi], done: new Set(), note: `Look at the middle (position ${mid + 1}): ${a[mid]}`, ask: { q: `Is ${t} bigger than ${a[mid]}? (look to the right)`, yes: a[mid] < t } });
    if (cmp === 'found') return f.push({ arr: a, look: [], found: mid, done: new Set([mid]), note: `Found ${t} after ${n} checks. A linear search would take ${mid + 1}.` }), f;
    if (cmp === 'right') lo = mid + 1;
    else hi = mid - 1;
    f.push({ arr: a, look: [], range: [lo, hi], done: new Set(), note: cmp === 'right' ? `${a[mid]} < ${t}: throw away the left half` : `${a[mid]} > ${t}: throw away the right half` });
  }
  f.push({ arr: a, look: [], done: new Set(), note: `${t} is not in the list (${n} checks).` });
  return f;
}

const SORTS = { bubble: ['Bubble sort', bubble], insertion: ['Insertion sort', insertion], merge: ['Merge sort', merge] };

function player({ search }) {
  let method = search ? 'binary' : 'bubble';
  let frames = [];
  let at = 0;
  let timer = null;
  let guess = false;
  let score = [0, 0];
  let list = [];
  let target = 0;
  const bars = h('div', { class: 'sort-bars' });
  const note = h('p', { class: 'sort-note', role: 'status' });
  const stats = h('p', { class: 'muted small' });
  const askBox = h('div', { class: 'row' });
  const sel = h(
    'select',
    { 'aria-label': 'Method', onchange: () => ((method = sel.value), reset(false)) },
    search ? [h('option', { value: 'binary' }, 'Binary search (sorted list)'), h('option', { value: 'linear' }, 'Linear search')] : Object.entries(SORTS).map(([k, [n]]) => h('option', { value: k }, n)),
  );
  const sizeSel = h('select', { 'aria-label': 'How many', onchange: () => reset(true) }, [6, 8, 10, 12, 16].map((n) => h('option', { value: n, selected: n === (search ? 12 : 8) }, `${n} items`)));
  const guessBox = h('input', { type: 'checkbox', onchange: () => ((guess = guessBox.checked), (score = [0, 0]), draw()) });
  const custom = h('input', { placeholder: 'Your own list, e.g. 5, 2, 9, 1', 'aria-label': 'Your own list' });
  const tIn = h('input', { type: 'number', 'aria-label': 'Look for', style: 'width:6em' });

  const make = () => {
    const own = custom.value.split(/[ ,]+/).map(Number).filter((x) => Number.isFinite(x) && custom.value.trim());
    const n = Number(sizeSel.value);
    list = own.length >= 2 ? own.slice(0, 20) : Array.from({ length: n }, () => rand(1, 99));
    if (search && method === 'binary') list.sort((x, y) => x - y);
    if (search) {
      target = tIn.value !== '' ? Number(tIn.value) : Math.random() < 0.8 ? list[rand(0, list.length - 1)] : rand(1, 99);
      tIn.value = String(target);
    }
  };
  const reset = (fresh) => {
    stop();
    if (fresh || !list.length) make();
    else if (search && method === 'binary') list.sort((x, y) => x - y);
    frames = search ? (method === 'binary' ? binary : linear)([...list], target) : SORTS[method][1](list);
    at = 0;
    score = [0, 0];
    draw();
  };
  const draw = () => {
    const fr = frames[at];
    const max = Math.max(...fr.arr, 1);
    bars.replaceChildren(
      ...fr.arr.map((v, i) => {
        const out = fr.range && (i < fr.range[0] || i > fr.range[1]);
        const cls = ['sort-bar', fr.look.includes(i) ? (fr.swap ? 'swap' : 'look') : '', fr.done.has(i) ? 'done' : '', fr.found === i ? 'found' : '', out ? 'out' : ''].join(' ');
        return h('div', { class: cls, style: `height:${search ? 60 : 20 + (v / max) * 160}px` }, h('span', {}, String(v)));
      }),
    );
    note.textContent = fr.note;
    const checks = frames.slice(0, at + 1).filter((x) => x.ask).length;
    const swaps = frames.slice(0, at + 1).filter((x) => x.swap).length;
    stats.textContent = `Step ${at + 1} of ${frames.length} · ${checks} comparison${checks === 1 ? '' : 's'}${search ? '' : ` · ${swaps} move${swaps === 1 ? '' : 's'}`}${guess ? ` · Your guesses: ${score[0]} of ${score[1]} right` : ''}`;
    askBox.replaceChildren();
    if (guess && fr.ask && at < frames.length - 1) {
      const answer = (yes) => {
        score[1]++;
        if (yes === fr.ask.yes) score[0]++;
        note.textContent = yes === fr.ask.yes ? '✓ Right!' : '✗ Not this time.';
        setTimeout(() => step(1), 600);
        askBox.replaceChildren();
      };
      askBox.replaceChildren(h('b', {}, fr.ask.q, ' '), h('button', { class: 'btn small primary', type: 'button', onclick: () => answer(true) }, 'Yes'), h('button', { class: 'btn small', type: 'button', onclick: () => answer(false) }, 'No'));
    }
  };
  const step = (d) => {
    at = Math.max(0, Math.min(frames.length - 1, at + d));
    draw();
    if (at === frames.length - 1) stop();
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    playBtn.textContent = '▶ Play';
  };
  const playBtn = h('button', {
    class: 'btn',
    type: 'button',
    onclick: () => {
      if (timer) return stop();
      if (at >= frames.length - 1) at = 0;
      playBtn.textContent = '⏸ Pause';
      timer = setInterval(() => (bars.isConnected ? step(1) : stop()), 700);
    },
  }, '▶ Play');
  reset(true);
  return panel(
    search ? '🔍 Searching' : '📶 Sorting',
    h('div', { class: 'row' }, sel, sizeSel, search && h('label', { class: 'inline' }, 'Look for ', tIn), h('button', { class: 'btn small', type: 'button', onclick: () => ((custom.value = ''), search && (tIn.value = ''), reset(true)) }, '🎲 New list')),
    h('div', { class: 'row' }, custom, h('button', { class: 'btn small', type: 'button', onclick: () => reset(true) }, 'Use my list')),
    h('label', { class: 'inline' }, guessBox, ' 🤔 Guess mode: answer each step before it happens'),
    bars,
    note,
    askBox,
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => step(-1) }, '‹ Back'), h('button', { class: 'btn primary', type: 'button', onclick: () => step(1) }, 'Step ›'), playBtn, h('button', { class: 'btn', type: 'button', onclick: () => reset(false) }, '↺ Start again')),
    stats,
  );
}

function compare() {
  const out = h('div', {});
  const n = h('input', { type: 'number', value: 1000, min: 2, 'aria-label': 'Items' });
  const go = () => {
    const N = Math.max(2, Number(n.value) || 2);
    const rows = [
      ['Linear search', `up to ${N.toLocaleString()}`, 'Works on any list'],
      ['Binary search', `up to ${Math.ceil(Math.log2(N + 1))}`, 'List must be sorted'],
      ['Bubble sort', `about ${Math.round((N * (N - 1)) / 2).toLocaleString()}`, 'Simple; fast if almost sorted'],
      ['Insertion sort', `up to ${Math.round((N * (N - 1)) / 2).toLocaleString()}`, 'Good for small or nearly sorted lists'],
      ['Merge sort', `about ${Math.round(N * Math.log2(N)).toLocaleString()}`, 'Fast on big lists; needs extra memory'],
    ];
    out.replaceChildren(h('table', { class: 'grid-table' }, h('tr', {}, h('th', {}, 'Method'), h('th', {}, `Comparisons for ${N.toLocaleString()} items (worst)`), h('th', {}, 'Notes')), rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))));
  };
  n.oninput = go;
  go();
  return panel('⚖ Which is faster?', h('label', { class: 'inline' }, 'Number of items ', n), out);
}

export function lab() {
  return labTabs([
    ['Sorting', () => player({ search: false })],
    ['Searching', () => player({ search: true })],
    ['Compare', compare],
  ]);
}

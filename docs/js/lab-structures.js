// 🧱 Data structures: a stack, a circular queue, a linked list (drawn and as an exam-style table)
// and a binary search tree with traversals.
import { h } from './assignments.js';
import { panel, labTabs, svg } from './labs.js';
import { heapPush, heapPop } from './lab-kit.js';

const SIZE = 8;
const say = (el, text, bad) => ((el.textContent = text), (el.className = `small ${bad ? 'error' : 'ok-line'}`));

function stack() {
  const items = [];
  const box = h('div', { class: 'ds-stack' });
  const val = h('input', { placeholder: 'A value', 'aria-label': 'Value', maxlength: 8 });
  const msg = h('p', { role: 'status', class: 'small' });
  const draw = () =>
    box.replaceChildren(
      ...Array.from({ length: SIZE }, (_, i) => SIZE - 1 - i).map((i) => h('div', { class: `ds-slot${i < items.length ? ' full' : ''}${i === items.length - 1 ? ' top' : ''}` }, h('span', { class: 'ds-i' }, String(i)), items[i] ?? '', i === items.length - 1 ? h('span', { class: 'ds-ptr' }, '← top') : '')),
    );
  const push = () => {
    if (!val.value.trim()) return say(msg, 'Type a value first.', true);
    if (items.length >= SIZE) return say(msg, `Stack overflow: the stack is full (${SIZE} items).`, true);
    items.push(val.value.trim());
    say(msg, `Pushed ${val.value.trim()}. Top pointer = ${items.length - 1}.`);
    val.value = '';
    val.focus();
    draw();
  };
  val.onkeydown = (e) => e.key === 'Enter' && push();
  draw();
  return panel(
    '📚 Stack (last in, first out)',
    h('div', { class: 'row' }, val, h('button', { class: 'btn primary', type: 'button', onclick: push }, 'Push'), h('button', { class: 'btn', type: 'button', onclick: () => (items.length ? (say(msg, `Popped ${items.pop()}.`), draw()) : say(msg, 'Stack underflow: the stack is empty.', true)) }, 'Pop'), h('button', { class: 'btn', type: 'button', onclick: () => say(msg, items.length ? `Peek: the top is ${items[items.length - 1]} (not removed).` : 'The stack is empty.', !items.length) }, 'Peek')),
    msg,
    box,
    h('p', { class: 'muted small' }, 'Used for undo, the back button and keeping track of function calls.'),
  );
}

function queue() {
  const cells = Array(SIZE).fill(null);
  let front = 0;
  let rear = -1;
  let count = 0;
  const box = h('div', { class: 'ds-queue' });
  const val = h('input', { placeholder: 'A value', 'aria-label': 'Value', maxlength: 8 });
  const msg = h('p', { role: 'status', class: 'small' });
  const info = h('p', { class: 'small mono' });
  const draw = () => {
    box.replaceChildren(...cells.map((c, i) => h('div', { class: `ds-slot${c != null ? ' full' : ''}` }, h('span', { class: 'ds-i' }, String(i)), c ?? '', h('div', { class: 'ds-ptrs' }, count && i === front ? h('span', { class: 'ds-ptr f' }, 'front') : '', count && i === rear ? h('span', { class: 'ds-ptr r' }, 'rear') : ''))));
    info.textContent = `front = ${front}, rear = ${rear}, items = ${count}`;
  };
  const enq = () => {
    if (!val.value.trim()) return say(msg, 'Type a value first.', true);
    if (count === SIZE) return say(msg, 'The queue is full.', true);
    rear = (rear + 1) % SIZE;
    cells[rear] = val.value.trim();
    count++;
    say(msg, `Added ${val.value.trim()} at the rear (position ${rear}${rear === 0 && count > 1 ? ', wrapped round to the start' : ''}).`);
    val.value = '';
    val.focus();
    draw();
  };
  const deq = () => {
    if (!count) return say(msg, 'The queue is empty.', true);
    const v = cells[front];
    cells[front] = null;
    front = (front + 1) % SIZE;
    count--;
    say(msg, `Removed ${v} from the front.`);
    draw();
  };
  val.onkeydown = (e) => e.key === 'Enter' && enq();
  draw();
  return panel('🚶 Circular queue (first in, first out)', h('div', { class: 'row' }, val, h('button', { class: 'btn primary', type: 'button', onclick: enq }, 'Enqueue'), h('button', { class: 'btn', type: 'button', onclick: deq }, 'Dequeue')), msg, box, info, h('p', { class: 'muted small' }, 'Pointers move along and wrap round to 0, so space freed at the front is used again. Used for printer jobs and keyboard buffers.'));
}

function linked() {
  // nodes in an array, with a pointer to the next node; -1 means "none"; a free list holds empty nodes
  const nodes = Array.from({ length: SIZE }, (_, i) => ({ data: '', next: i + 1 < SIZE ? i + 1 : -1 }));
  let head = -1;
  let free = 0;
  const val = h('input', { placeholder: 'A name', 'aria-label': 'Value', maxlength: 10 });
  const msg = h('p', { role: 'status', class: 'small' });
  const chain = h('div', { class: 'ds-chain' });
  const table = h('div', { class: 'table-wrap' });
  const draw = () => {
    const order = [];
    for (let p = head, n = 0; p !== -1 && n < SIZE; p = nodes[p].next, n++) order.push(p);
    chain.replaceChildren(h('span', { class: 'ds-head' }, `head → ${head}`), ...order.flatMap((p) => [h('span', { class: 'ds-arrow' }, '→'), h('div', { class: 'ds-node' }, h('b', {}, nodes[p].data), h('span', { class: 'ds-i' }, `[${p}] next ${nodes[p].next}`))]), h('span', { class: 'ds-arrow' }, '→ ∅'));
    table.replaceChildren(h('p', { class: 'small mono' }, `head = ${head}   free = ${free}`), h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Index'), h('th', {}, 'Data'), h('th', {}, 'Pointer')), nodes.map((nd, i) => h('tr', { class: order.includes(i) ? '' : 'muted' }, h('td', {}, String(i)), h('td', {}, nd.data), h('td', {}, String(nd.next))))));
  };
  const add = () => {
    const v = val.value.trim();
    if (!v) return say(msg, 'Type a value first.', true);
    if (free === -1) return say(msg, 'No free nodes left.', true);
    const n = free;
    free = nodes[n].next;
    nodes[n].data = v;
    // insert in order: find the node before
    let prev = -1;
    let p = head;
    while (p !== -1 && nodes[p].data.localeCompare(v) < 0) (prev = p), (p = nodes[p].next);
    nodes[n].next = p;
    if (prev === -1) head = n;
    else nodes[prev].next = n;
    say(msg, `Put ${v} in node ${n} and ${prev === -1 ? 'pointed head at it' : `changed node ${prev}'s pointer to ${n}`}. Nothing else moved.`);
    val.value = '';
    val.focus();
    draw();
  };
  const del = () => {
    const v = val.value.trim();
    let prev = -1;
    let p = head;
    while (p !== -1 && nodes[p].data !== v) (prev = p), (p = nodes[p].next);
    if (p === -1) return say(msg, `${v || 'That'} is not in the list.`, true);
    if (prev === -1) head = nodes[p].next;
    else nodes[prev].next = nodes[p].next;
    nodes[p].data = '';
    nodes[p].next = free;
    free = p;
    say(msg, `Removed ${v}: ${prev === -1 ? 'head' : `node ${prev}`} now points past it, and node ${p} goes back on the free list.`);
    val.value = '';
    draw();
  };
  val.onkeydown = (e) => e.key === 'Enter' && add();
  draw();
  return panel('🔗 Linked list (kept in alphabetical order)', h('div', { class: 'row' }, val, h('button', { class: 'btn primary', type: 'button', onclick: add }, 'Add'), h('button', { class: 'btn', type: 'button', onclick: del }, 'Delete')), msg, chain, table, h('p', { class: 'muted small' }, 'Adding or deleting only changes pointers: no data has to move, unlike in an array.'));
}

function tree() {
  let root = null;
  const val = h('input', { type: 'number', placeholder: 'A number', 'aria-label': 'Value' });
  const msg = h('p', { role: 'status', class: 'small' });
  const pic = h('div', { class: 'table-wrap' });
  const out = h('p', { class: 'mono' });
  let lit = new Set();
  let path = new Set();
  let timer = null;
  const insert = (v) => {
    const node = { v, l: null, r: null };
    if (!root) return (root = node), 0;
    let p = root;
    let d = 1;
    for (;;) {
      if (v === p.v) return -1;
      const side = v < p.v ? 'l' : 'r';
      if (!p[side]) return (p[side] = node), d;
      p = p[side];
      d++;
    }
  };
  const draw = () => {
    if (!root) return pic.replaceChildren(h('p', { class: 'muted small' }, 'Add some numbers. Try 50, 30, 70, 20, 40, 60, 80.'));
    let x = 0;
    const pos = new Map();
    const place = (n, d) => {
      if (!n) return;
      place(n.l, d + 1);
      pos.set(n, [x++, d]);
      place(n.r, d + 1);
    };
    place(root, 0);
    const depth = Math.max(...[...pos.values()].map(([, d]) => d));
    const P = (n) => [30 + pos.get(n)[0] * 50, 30 + pos.get(n)[1] * 64];
    const parts = [];
    for (const [n] of pos) for (const k of [n.l, n.r]) if (k) parts.push(svg('line', { x1: P(n)[0], y1: P(n)[1], x2: P(k)[0], y2: P(k)[1], class: 'hf-edge' }));
    for (const [n] of pos) parts.push(svg('circle', { cx: P(n)[0], cy: P(n)[1], r: 18, class: lit.has(n) ? 'ds-tlit' : path.has(n) ? 'ds-tpath' : 'hf-node' }), svg('text', { x: P(n)[0], y: P(n)[1] + 5, 'text-anchor': 'middle', class: 'hf-t' }, String(n.v)));
    const W = x * 50 + 20;
    pic.replaceChildren(svg('svg', { viewBox: `0 0 ${W} ${depth * 64 + 60}`, class: 'hf-tree', style: `max-width:${W}px` }, parts));
  };
  const add = () => {
    const v = Number(val.value);
    if (val.value === '' || !Number.isFinite(v)) return say(msg, 'Type a number.', true);
    const d = insert(v);
    path = new Set();
    lit = new Set();
    say(msg, d < 0 ? `${v} is already in the tree.` : `Added ${v}: smaller goes left, bigger goes right${d ? ` (depth ${d})` : ' (the root)'}.`, d < 0);
    val.value = '';
    val.focus();
    draw();
  };
  const walk = (kind) => {
    clearInterval(timer);
    const order = [];
    const go = (n) => {
      if (!n) return;
      if (kind === 'pre') order.push(n);
      go(n.l);
      if (kind === 'in') order.push(n);
      go(n.r);
      if (kind === 'post') order.push(n);
    };
    go(root);
    lit = new Set();
    path = new Set();
    let i = 0;
    out.textContent = '';
    timer = setInterval(() => {
      if (!pic.isConnected || i >= order.length) return clearInterval(timer);
      lit.add(order[i]);
      out.textContent = order.slice(0, ++i).map((n) => n.v).join(', ');
      draw();
    }, 500);
  };
  const find = () => {
    const v = Number(val.value);
    path = new Set();
    lit = new Set();
    let p = root;
    let n = 0;
    while (p) {
      path.add(p);
      n++;
      if (p.v === v) {
        lit.add(p);
        break;
      }
      p = v < p.v ? p.l : p.r;
    }
    say(msg, p ? `Found ${v} after ${n} comparisons.` : `${v} is not in the tree (${n} comparisons).`, !p);
    draw();
  };
  val.onkeydown = (e) => e.key === 'Enter' && add();
  draw();
  return panel(
    '🌳 Binary search tree',
    h('div', { class: 'row' }, val, h('button', { class: 'btn primary', type: 'button', onclick: add }, 'Add'), h('button', { class: 'btn', type: 'button', onclick: find }, 'Find'), h('button', { class: 'btn small', type: 'button', onclick: () => ((root = null), (out.textContent = ''), draw()) }, 'Clear')),
    msg,
    pic,
    h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => walk('in') }, 'In-order'), h('button', { class: 'btn small', type: 'button', onclick: () => walk('pre') }, 'Pre-order'), h('button', { class: 'btn small', type: 'button', onclick: () => walk('post') }, 'Post-order')),
    out,
    h('p', { class: 'muted small' }, 'In-order (left, node, right) visits the numbers smallest to biggest. Pre-order: node, left, right. Post-order: left, right, node.'),
  );
}

// ⛰ A binary heap kept in a list: the smallest (or biggest) item is always at the top, which
// makes it a priority queue. Each add or take shows the swaps.
function heap() {
  let items = [];
  let max = false;
  const val = h('input', { type: 'number', placeholder: 'A number', 'aria-label': 'Value' });
  const steps = h('ol', { class: 'small ds-steps' });
  const pic = h('div', { class: 'table-wrap' });
  const arr = h('div', { class: 'ds-queue ds-heaparr' });
  const kind = h('select', { 'aria-label': 'Heap kind', onchange: () => ((max = kind.value === 'max'), (items = []), (steps.innerHTML = ''), draw()) }, h('option', { value: 'min' }, 'Min-heap (smallest on top)'), h('option', { value: 'max' }, 'Max-heap (biggest on top)'));
  const draw = () => {
    arr.replaceChildren(...Array.from({ length: Math.max(8, items.length) }, (_, i) => h('div', { class: `ds-slot${i < items.length ? ' full' : ''}${i === 0 && items.length ? ' top' : ''}` }, h('span', { class: 'ds-i' }, String(i)), items[i] ?? '')));
    if (!items.length) return pic.replaceChildren(h('p', { class: 'muted small' }, 'Add some numbers. Try 40, 15, 30, 5, 50, 10.'));
    const depth = Math.floor(Math.log2(items.length)) + 1;
    const W = Math.max(320, 2 ** (depth - 1) * 56);
    const at = (i) => {
      const d = Math.floor(Math.log2(i + 1));
      const k = i + 1 - 2 ** d;
      return [((k + 0.5) * W) / 2 ** d, 30 + d * 60];
    };
    const g = svg('svg', { viewBox: `0 0 ${W} ${depth * 60 + 10}`, width: W, class: 'ds-tree', role: 'img', 'aria-label': 'The heap as a tree' });
    items.forEach((_, i) => i && g.append(svg('line', { x1: at(i)[0], y1: at(i)[1], x2: at((i - 1) >> 1)[0], y2: at((i - 1) >> 1)[1], stroke: '#adb5bd' })));
    items.forEach((v, i) => g.append(svg('circle', { cx: at(i)[0], cy: at(i)[1], r: 18, class: i ? '' : 'ds-tlit', fill: '#e7f5ff', stroke: '#74c0fc', 'stroke-width': 2 }), svg('text', { x: at(i)[0], y: at(i)[1] + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700 }, String(v))));
    pic.replaceChildren(g);
  };
  const show = (lines) => steps.replaceChildren(...lines.map((t) => h('li', {}, t)));
  const add = () => {
    if (val.value === '') return show(['Type a number first.']);
    if (items.length >= 15) return show(['This heap is full (15 items) so the drawing fits.']);
    const r = heapPush(items, Number(val.value), max);
    items = r.heap;
    show(r.steps);
    val.value = '';
    val.focus();
    draw();
  };
  val.onkeydown = (e) => e.key === 'Enter' && add();
  draw();
  return panel(
    '⛰ Heap (priority queue)',
    h('div', { class: 'row' }, kind, val, h('button', { class: 'btn primary', type: 'button', onclick: add }, 'Add'), h('button', { class: 'btn', type: 'button', onclick: () => { const r = heapPop(items, max); items = r.heap; show(r.steps); draw(); } }, max ? 'Take the biggest' : 'Take the smallest')),
    steps,
    pic,
    h('div', { class: 'small muted' }, 'The same heap as a list: the children of position i are at 2i + 1 and 2i + 2, and its parent is at (i − 1) // 2.'),
    arr,
    h('p', { class: 'muted small' }, 'Used for priority queues, such as the next-closest place in Dijkstra’s algorithm, and in heap sort. In Python: import heapq, heapq.heappush(h, x), heapq.heappop(h).'),
  );
}

export function lab() {
  return labTabs([
    ['Stack', stack],
    ['Queue', queue],
    ['Linked list', linked],
    ['Binary tree', tree],
    ['Heap', heap],
  ]);
}

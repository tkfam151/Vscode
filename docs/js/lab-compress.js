// 🗜 Compression: run-length encoding and Huffman coding, step by step, with the bits saved.
import { h } from './assignments.js';
import { panel, labTabs, svg } from './labs.js';
import { press } from './keys.js';

export function rle(text) {
  const runs = [];
  for (const c of text) runs.length && runs[runs.length - 1][0] === c ? runs[runs.length - 1][1]++ : runs.push([c, 1]);
  return runs;
}

function rlePanel() {
  const inp = h('input', { value: 'WWWWWWBBBWWWWWWWWBBBBB', class: 'mono', 'aria-label': 'Data' });
  const out = h('div', {});
  const grid = h('div', { class: 'rle-grid' });
  let rows = ['00011000', '00111100', '01111110', '11011011', '11111111', '00100100', '01011010', '10100101'];
  const drawGrid = () => {
    grid.replaceChildren(...rows.flatMap((r, ri) => [...r].map((b, ci) => h('div', { class: `px${b === '1' ? ' on' : ''}`, ...press(`${ri}-${ci}`, `Row ${ri + 1}, column ${ci + 1}: ${b}`), onclick: () => ((rows[ri] = r.slice(0, ci) + (b === '1' ? '0' : '1') + r.slice(ci + 1)), drawGrid(), drawPic()) }))));
  };
  const pic = h('div', { class: 'small mono' });
  const drawPic = () => {
    const enc = rows.map((r) => rle(r).map(([c, n]) => `${n}${c === '1' ? 'B' : 'W'}`).join(' '));
    const pairs = rows.reduce((s, r) => s + rle(r).length, 0);
    pic.replaceChildren(...enc.map((e) => h('div', {}, e)), h('p', {}, `Raw: 64 pixels × 1 bit = 64 bits. RLE: ${pairs} pairs × (3 bits for the count + 1 bit for the colour) = ${pairs * 4} bits. `, pairs * 4 < 64 ? h('b', { class: 'ok-line' }, `${Math.round((1 - (pairs * 4) / 64) * 100)}% smaller`) : h('b', { class: 'error' }, 'bigger! RLE only helps with long runs')));
  };
  const draw = () => {
    const runs = rle(inp.value);
    const raw = inp.value.length * 8;
    const enc = runs.length * 16;
    out.replaceChildren(
      h('p', { class: 'mono' }, runs.map(([c, n]) => `${n}${c}`).join(' ')),
      h('p', {}, `Raw: ${inp.value.length} characters × 8 bits = ${raw} bits. RLE: ${runs.length} pairs × (8-bit count + 8-bit character) = ${enc} bits. `, enc < raw ? h('b', { class: 'ok-line' }, `Saves ${raw - enc} bits.`) : h('b', { class: 'error' }, 'No saving: there are not enough repeats.')),
    );
  };
  inp.oninput = draw;
  draw();
  drawGrid();
  drawPic();
  return h('div', {}, panel('🔁 Run-length encoding (text)', inp, out), panel('🖼 Run-length encoding (a picture)', h('p', { class: 'muted small' }, 'Click pixels to change them.'), h('div', { class: 'px-wrap' }, grid, pic)), h('p', { class: 'muted small' }, 'RLE is lossless: you get back exactly what you started with.'));
}

/** Builds the Huffman tree, recording each merge. */
export function huffman(text) {
  const freq = new Map();
  for (const c of text) freq.set(c, (freq.get(c) || 0) + 1);
  let queue = [...freq].map(([c, n]) => ({ c, n }));
  const steps = [];
  let id = 0;
  queue.forEach((x) => (x.id = id++));
  const sort = () => queue.sort((a, b) => a.n - b.n || (a.c ? 0 : 1) - (b.c ? 0 : 1) || a.id - b.id);
  sort();
  steps.push(queue.map((x) => ({ ...x })));
  while (queue.length > 1) {
    const [a, b] = queue.splice(0, 2);
    queue.push({ n: a.n + b.n, l: a, r: b, id: id++ });
    sort();
    steps.push(queue.map((x) => ({ ...x })));
  }
  const codes = new Map();
  const walk = (node, code) => (node.c != null ? codes.set(node.c, code || '0') : (walk(node.l, code + '0'), walk(node.r, code + '1')));
  if (queue[0]) walk(queue[0], '');
  return { freq, steps, root: queue[0], codes };
}
const show = (c) => (c === ' ' ? '␣' : c === '\n' ? '⏎' : c);

function treeSvg(root) {
  // place leaves left to right, parents above the middle of their children
  let x = 0;
  const pos = new Map();
  const place = (n, d) => {
    if (n.c != null) pos.set(n, [x++, d]);
    else {
      place(n.l, d + 1);
      place(n.r, d + 1);
      pos.set(n, [(pos.get(n.l)[0] + pos.get(n.r)[0]) / 2, d]);
    }
  };
  place(root, 0);
  const depth = Math.max(...[...pos.values()].map(([, d]) => d));
  const W = Math.max(1, x) * 48 + 20;
  const H = depth * 64 + 60;
  const P = (n) => [20 + pos.get(n)[0] * 48 + 4, 26 + pos.get(n)[1] * 64];
  const parts = [];
  const edges = (n) => {
    if (n.c != null) return;
    for (const [k, bit] of [[n.l, '0'], [n.r, '1']]) {
      const [x1, y1] = P(n);
      const [x2, y2] = P(k);
      parts.push(svg('line', { x1, y1, x2, y2, class: 'hf-edge' }), svg('text', { x: (x1 + x2) / 2 + (bit === '0' ? -8 : 8), y: (y1 + y2) / 2, class: 'hf-bit' }, bit));
      edges(k);
    }
  };
  edges(root);
  for (const [n] of pos) {
    const [cx, cy] = P(n);
    parts.push(svg('circle', { cx, cy, r: 16, class: n.c != null ? 'hf-leaf' : 'hf-node' }), svg('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'hf-t' }, n.c != null ? `${show(n.c)}` : String(n.n)));
    if (n.c != null) parts.push(svg('text', { x: cx, y: cy + 30, 'text-anchor': 'middle', class: 'hf-n' }, String(n.n)));
  }
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'hf-tree', style: `max-width:${W}px` }, parts);
}

function huffPanel() {
  const inp = h('input', { value: 'MISSISSIPPI RIVER', 'aria-label': 'Text' });
  const stepsBox = h('div', {});
  const tree = h('div', { class: 'table-wrap' });
  const table = h('div', {});
  const result = h('div', {});
  let at = 0;
  let H = null;
  const drawStep = () => {
    const q = H.steps[at];
    stepsBox.replaceChildren(
      h('p', { class: 'small' }, at === 0 ? 'Start: every character with how often it appears, smallest first.' : `Step ${at}: join the two smallest into one (${q.find((x) => x.id === Math.max(...q.map((y) => y.id)))?.n ?? ''}).`),
      h('div', { class: 'hf-queue' }, q.map((x) => h('span', { class: `pill${x.c == null ? ' ok' : ''}` }, x.c != null ? `${show(x.c)}:${x.n}` : `(${x.n})`))),
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', disabled: at === 0, onclick: () => (at--, drawStep()) }, '‹ Back'), h('button', { class: 'btn small primary', type: 'button', disabled: at === H.steps.length - 1, onclick: () => (at++, drawStep()) }, 'Next join ›'), h('button', { class: 'btn small', type: 'button', onclick: () => ((at = H.steps.length - 1), drawStep()) }, 'Finish')),
    );
    tree.replaceChildren(at === H.steps.length - 1 && H.root ? treeSvg(H.root) : h('p', { class: 'muted small' }, 'The tree appears when every character is joined.'));
  };
  const draw = () => {
    const text = inp.value;
    if (!text) return;
    H = huffman(text);
    at = 0;
    drawStep();
    const rows = [...H.freq].sort((a, b) => b[1] - a[1]);
    table.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Char'), h('th', {}, 'Count'), h('th', {}, 'Code'), h('th', {}, 'Bits')), rows.map(([c, n]) => h('tr', {}, h('td', {}, show(c)), h('td', {}, String(n)), h('td', { class: 'mono' }, H.codes.get(c)), h('td', {}, String(n * H.codes.get(c).length))))));
    const bits = [...text].reduce((s, c) => s + H.codes.get(c).length, 0);
    const raw = text.length * 8;
    result.replaceChildren(h('p', { class: 'mono small hf-bits' }, [...text].map((c) => H.codes.get(c)).join(' ')), h('p', {}, `ASCII: ${text.length} × 8 = ${raw} bits. Huffman: ${bits} bits (plus the tree, to decode it). `, h('b', { class: 'ok-line' }, `${Math.round((1 - bits / raw) * 100)}% smaller.`)));
  };
  inp.oninput = draw;
  draw();
  return panel('🌳 Huffman coding', inp, stepsBox, tree, h('div', { class: 'two' }, table, result), h('p', { class: 'muted small' }, 'Common characters get short codes, rare ones long codes. No code is the start of another, so the bits can be read back without gaps. Lossless.'));
}

export function lab() {
  return labTabs([
    ['Run-length', rlePanel],
    ['Huffman', huffPanel],
  ]);
}

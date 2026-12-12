// 🔧 Bitwise lab: AND, OR, XOR, NOT and shifts on the bits of two numbers, flags and masks
// (set, clear, toggle and check one bit), and a quick drill. Click a bit to flip it.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { BIT_OPS, bitOp, toBits } from './lab-kit.js';

const bitRow = (n, onFlip, cls = '') =>
  h('div', { class: `bw-row ${cls}` }, [...toBits(n)].map((b, i) => h('button', { type: 'button', class: `bw-bit${b === '1' ? ' on' : ''}`, disabled: !onFlip, title: `Bit worth ${2 ** (7 - i)}`, onclick: () => onFlip?.(7 - i) }, b)));
const num = (n) => h('span', { class: 'bw-num mono' }, `${n} = 0x${n.toString(16).toUpperCase().padStart(2, '0')}`);

function opsTab() {
  let a = 0b11001010;
  let b = 0b01011100;
  let op = 'AND';
  const out = h('div', {});
  const ops = h('div', { class: 'row git-chips' });
  const draw = () => {
    const shift = op === 'SHL' || op === 'SHR';
    const one = op === 'NOT';
    const bb = shift ? Math.min(b, 7) : b;
    const r = bitOp(op, a, bb);
    const s = BIT_OPS[op].sym;
    const expr = one ? `~a & 0xFF` : shift ? `(a ${s} ${bb}) & 0xFF` : `a ${s} b`;
    ops.replaceChildren(...Object.keys(BIT_OPS).map((k) => h('button', { type: 'button', class: `chip${k === op ? ' on' : ''}`, 'aria-pressed': String(k === op), onclick: () => ((op = k), draw()) }, `${BIT_OPS[k].sym} ${k}`)));
    out.replaceChildren(
      h('div', { class: 'bw-grid' },
        h('b', {}, 'A'), bitRow(a, (i) => ((a ^= 1 << i), draw())), num(a),
        one ? '' : h('b', {}, shift ? 'Shift' : 'B'),
        one ? '' : shift ? h('input', { type: 'number', min: 0, max: 7, value: bb, 'aria-label': 'Shift by', class: 'bw-shift', oninput: (e) => ((b = Math.max(0, Math.min(7, Number(e.target.value) || 0))), draw()) }) : bitRow(b, (i) => ((b ^= 1 << i), draw())),
        one ? '' : shift ? h('span', { class: 'muted small' }, `places`) : num(b),
        h('b', {}, '='), bitRow(r, null, 'res'), num(r)),
      h('p', { class: 'small' }, `${op}: ${BIT_OPS[op].text}.`),
      h('p', { class: 'small mono bw-code' }, `Python and JavaScript: ${expr}  →  ${r}`),
    );
  };
  draw();
  return panel('🔧 Bit by bit', h('p', { class: 'small muted' }, 'Click any bit of A or B to flip it, then pick an operation.'), ops, out);
}

const FLAGS = ['Sound', 'Music', 'Subtitles', 'Dark mode', 'Hints', 'Timer', 'Big text', 'Hard mode'];
function flagsTab() {
  let flags = 0b00000101;
  const out = h('div', {});
  const log = h('ol', { class: 'small mono bw-log' });
  const act = (i, kind) => {
    const mask = 1 << i;
    const line = { set: `flags = flags | ${mask}`, clear: `flags = flags & ~${mask}`, toggle: `flags = flags ^ ${mask}`, check: `(flags & ${mask}) != 0` }[kind];
    if (kind === 'set') flags |= mask;
    if (kind === 'clear') flags &= ~mask & 0xff;
    if (kind === 'toggle') flags ^= mask;
    log.prepend(h('li', {}, `${line}${kind === 'check' ? `  →  ${(flags & mask) !== 0 ? 'True' : 'False'} (${FLAGS[i]} is ${(flags & mask) ? 'on' : 'off'})` : `  →  ${toBits(flags)}`}`));
    while (log.children.length > 6) log.lastChild.remove();
    draw();
  };
  const draw = () =>
    out.replaceChildren(
      h('p', { class: 'mono' }, `flags = ${toBits(flags)} (${flags})`),
      h('table', { class: 'grid-table small' },
        h('tr', {}, h('th', {}, 'Bit'), h('th', {}, 'Mask'), h('th', {}, 'Setting'), h('th', {}, 'On?'), h('th', {}, '')),
        FLAGS.map((name, i) => h('tr', {}, h('td', {}, String(i)), h('td', { class: 'mono' }, `${1 << i} = ${toBits(1 << i)}`), h('td', {}, name), h('td', {}, flags & (1 << i) ? '✅' : '⬜'),
          h('td', {}, ['set', 'clear', 'toggle', 'check'].map((k) => h('button', { type: 'button', class: 'btn small', onclick: () => act(i, k) }, k)))))),
    );
  draw();
  return panel('🚩 Flags and masks', h('p', { class: 'small muted' }, 'Programs often keep 8 on/off settings in one number. A mask picks out one bit: | sets it, & ~ clears it, ^ flips it and & checks it.'), out, h('h4', {}, 'Code that ran'), log);
}

function drillTab() {
  let score = 0;
  let q;
  const box = h('div', {});
  const msg = h('p', { role: 'status', class: 'small' });
  const next = () => {
    const op = ['AND', 'OR', 'XOR', 'SHL', 'SHR'][rand(0, 4)];
    const a = rand(0, 15);
    const b = op === 'SHL' || op === 'SHR' ? rand(1, 3) : rand(0, 15);
    q = { op, a, b, ans: bitOp(op, a, b, 8) };
    const ans = h('input', { inputmode: 'numeric', 'aria-label': 'Answer', class: 'bw-ans', onkeydown: (e) => e.key === 'Enter' && check(ans.value) });
    box.replaceChildren(h('p', { class: 'mono bw-q' }, `${a} ${BIT_OPS[op].sym} ${b} = ?`), h('p', { class: 'small muted mono' }, `${toBits(a, 4)} ${BIT_OPS[op].sym} ${op.startsWith('SH') ? b : toBits(b, 4)}`), h('div', { class: 'row' }, ans, h('button', { class: 'btn primary', type: 'button', onclick: () => check(ans.value) }, 'Check')));
    ans.focus();
  };
  const check = (v) => {
    if (Number(v) === q.ans) {
      score++;
      msg.className = 'small ok-line';
      msg.textContent = `✓ Yes, ${q.ans}. Score ${score} (best ${best('bitwise', score)}).`;
    } else {
      msg.className = 'small error';
      msg.textContent = `✗ It was ${q.ans} (${toBits(q.ans)}). Score back to 0.`;
      score = 0;
    }
    next();
  };
  next();
  return panel('⏱ Quick drill', h('p', { class: 'small muted' }, `Work out the answer in denary. Best so far: ${best('bitwise')}.`), box, msg);
}

export function lab() {
  return labTabs([
    ['🔧 Operations', opsTab],
    ['🚩 Flags', flagsTab],
    ['⏱ Drill', drillTab],
  ]);
}

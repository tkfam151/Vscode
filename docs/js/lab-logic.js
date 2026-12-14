// ⚡ Logic gates: build a circuit from gates, switch the inputs, and see the truth table and the
// Boolean expression. Challenges check the circuit's truth table. Plus a truth-table quiz.
import { h } from './assignments.js';
import { panel, labTabs, svg, rand, best } from './labs.js';
import { press } from './keys.js';

export const GATES = {
  AND: [2, (a, b) => a && b],
  OR: [2, (a, b) => a || b],
  NOT: [1, (a) => !a],
  XOR: [2, (a, b) => a !== b],
  NAND: [2, (a, b) => !(a && b)],
  NOR: [2, (a, b) => !(a || b)],
};
const W = 820;
const Hh = 420;
const INY = { A: 90, B: 210, C: 330 };
const OUT = [770, 210];

/** Evaluates a circuit for one set of inputs; null if Q is not connected all the way back. */
export function evaluate(c, inputs) {
  const memo = new Map();
  const val = (id, seen = new Set()) => {
    if (id in inputs) return inputs[id];
    if (memo.has(id)) return memo.get(id);
    if (seen.has(id)) return null; // a loop
    seen.add(id);
    const g = c.gates.find((x) => x.id === id);
    if (!g) return null;
    const ins = Array.from({ length: GATES[g.type][0] }, (_, p) => {
      const w = c.wires.find((x) => x.to === id && x.port === p);
      return w ? val(w.from, seen) : null;
    });
    const out = ins.some((x) => x == null) ? null : GATES[g.type][1](...ins);
    memo.set(id, out);
    return out;
  };
  const w = c.wires.find((x) => x.to === 'Q');
  return w ? val(w.from) : null;
}
/** The Boolean expression for Q. */
export function expression(c) {
  const ex = (id, depth = 0) => {
    if (['A', 'B', 'C'].includes(id)) return id;
    const g = c.gates.find((x) => x.id === id);
    if (!g || depth > 20) return '?';
    const ins = Array.from({ length: GATES[g.type][0] }, (_, p) => {
      const w = c.wires.find((x) => x.to === id && x.port === p);
      return w ? ex(w.from, depth + 1) : '?';
    });
    if (g.type === 'NOT') return `NOT ${/^\w+$/.test(ins[0]) ? ins[0] : `(${ins[0]})`}`;
    return `(${ins[0]} ${g.type} ${ins[1]})`;
  };
  const w = c.wires.find((x) => x.to === 'Q');
  const s = w ? ex(w.from) : '?';
  return s.startsWith('(') && s.endsWith(')') ? s.slice(1, -1) : s;
}
const combos = (names) => Array.from({ length: 2 ** names.length }, (_, i) => Object.fromEntries(names.map((n, j) => [n, !!((i >> (names.length - 1 - j)) & 1)])));

export const CHALLENGES = [
  { name: 'Both buttons', text: 'The lamp is on only when A and B are both on.', ins: 2, f: (x) => x.A && x.B },
  { name: 'Either button', text: 'The lamp is on when A or B (or both) is on.', ins: 2, f: (x) => x.A || x.B },
  { name: 'Make NAND', text: 'Make NAND using only AND and NOT.', ins: 2, f: (x) => !(x.A && x.B), only: ['AND', 'NOT'] },
  { name: 'Different', text: 'On when A and B are different (XOR), using only AND, OR and NOT.', ins: 2, f: (x) => x.A !== x.B, only: ['AND', 'OR', 'NOT'] },
  { name: 'Burglar alarm', text: 'Ring (Q) when the alarm is set (A) and a door is open (B), or when the panic button (C) is pressed.', ins: 3, f: (x) => (x.A && x.B) || x.C },
  { name: 'Majority vote', text: 'On when at least two of A, B and C are on.', ins: 3, f: (x) => [x.A, x.B, x.C].filter(Boolean).length >= 2 },
  { name: 'Everything from NAND', text: 'Make OR using only NAND gates.', ins: 2, f: (x) => x.A || x.B, only: ['NAND'] },
  { name: 'Odd one', text: 'On when an odd number of A, B and C are on.', ins: 3, f: (x) => [x.A, x.B, x.C].filter(Boolean).length % 2 === 1 },
];

function builder() {
  let c = { gates: [], wires: [] };
  let nIn = 2;
  let inputs = { A: false, B: false, C: false };
  let picked = null; // the output we are wiring from
  let drag = null;
  let challenge = null;
  let nextId = 1;
  const board = svg('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'lg-board', role: 'img', 'aria-label': 'Circuit' });
  const exprOut = h('p', { class: 'mono lg-expr' });
  const tableBox = h('div', { class: 'table-wrap' });
  const help = h('p', { class: 'small muted', role: 'status' }, 'Add gates, then click an output (●) and then an input (○) to join them with a wire.');
  const challengeBox = h('div', {});
  const palette = h('div', { class: 'row' });
  const names = () => ['A', 'B', 'C'].slice(0, nIn);
  const outPos = (id) => (id in INY ? [70, INY[id]] : (([g]) => [g.x + 46, g.y])(c.gates.filter((x) => x.id === id)));
  const inPos = (g, p) => [g.x - 46, GATES[g.type][0] === 1 ? g.y : g.y + (p ? 14 : -14)];
  const save = () => {
    try {
      localStorage.setItem('classcode_lab_logic', JSON.stringify({ c, nIn }));
    } catch {}
  };

  const gateShape = (t) => {
    const base = {
      AND: 'M-30,-26 L4,-26 A26,26 0 0 1 4,26 L-30,26 Z',
      NAND: 'M-30,-26 L0,-26 A26,26 0 0 1 0,26 L-30,26 Z',
      OR: 'M-34,-26 Q-14,0 -34,26 Q10,26 30,0 Q10,-26 -34,-26 Z',
      NOR: 'M-34,-26 Q-14,0 -34,26 Q6,26 24,0 Q6,-26 -34,-26 Z',
      XOR: 'M-28,-26 Q-8,0 -28,26 Q14,26 30,0 Q14,-26 -28,-26 Z',
      NOT: 'M-28,-22 L22,0 L-28,22 Z',
    }[t];
    const extra = [];
    if (t === 'XOR') extra.push(svg('path', { d: 'M-38,-26 Q-18,0 -38,26', class: 'lg-gate-line' }));
    if (['NAND', 'NOR', 'NOT'].includes(t)) extra.push(svg('circle', { cx: t === 'NOT' ? 28 : 32, cy: 0, r: 6, class: 'lg-gate' }));
    return [svg('path', { d: base, class: 'lg-gate' }), ...extra];
  };

  const draw = () => {
    const kids = [];
    // wires first, under everything
    const memo = {};
    const vOf = (id) => (id in memo ? memo[id] : (memo[id] = id in inputs ? inputs[id] : evaluate({ gates: c.gates, wires: [...c.wires.filter((w) => w.to !== 'Q'), { from: id, to: 'Q', port: 0 }] }, inputs)));
    for (const w of c.wires) {
      const [x1, y1] = outPos(w.from);
      const g = c.gates.find((x) => x.id === w.to);
      const [x2, y2] = w.to === 'Q' ? [OUT[0] - 30, OUT[1]] : inPos(g, w.port);
      const mx = (x1 + x2) / 2;
      const on = vOf(w.from);
      kids.push(svg('path', { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: `lg-wire${on ? ' on' : on === false ? ' off' : ''}`, ...press(null, `Wire from ${w.from} to ${w.to}: press to remove`), onclick: () => ((c.wires = c.wires.filter((x) => x !== w)), save(), draw()) }, svg('title', {}, 'Click to remove this wire')));
    }
    // inputs
    for (const n of names()) {
      kids.push(
        svg(
          'g',
          { class: 'lg-in', transform: `translate(30,${INY[n]})` },
          svg('rect', { x: -22, y: -18, width: 44, height: 36, rx: 8, class: `lg-switch${inputs[n] ? ' on' : ''}`, ...press(`sw${n}`, `Switch ${n}, now ${inputs[n] ? 1 : 0}`), onclick: () => ((inputs[n] = !inputs[n]), draw()) }, svg('title', {}, `Switch ${n} ${inputs[n] ? 'off' : 'on'}`)),
          svg('text', { x: 0, y: 6, 'text-anchor': 'middle', class: 'lg-label' }, `${n}=${inputs[n] ? 1 : 0}`),
          svg('circle', { cx: 40, cy: 0, r: 7, class: `lg-port out${picked === n ? ' picked' : ''}`, ...press(`o${n}`, `Output of ${n}`), onclick: () => pick(n) }),
        ),
      );
    }
    // gates
    for (const g of c.gates) {
      const n = GATES[g.type][0];
      kids.push(
        svg(
          'g',
          { class: 'lg-g', transform: `translate(${g.x},${g.y})` },
          svg('g', { class: 'lg-body', tabindex: '0', 'aria-label': `${g.type} gate: press Delete to remove`, onkeydown: (e) => (e.key === 'Delete' || e.key === 'Backspace') && (e.preventDefault(), remove(g)), onpointerdown: (e) => startDrag(e, g), ondblclick: () => remove(g) }, ...gateShape(g.type), svg('text', { x: -4, y: 4, 'text-anchor': 'middle', class: 'lg-gname' }, g.type), svg('title', {}, 'Drag to move · double-click to delete')),
          ...Array.from({ length: n }, (_, p) => {
            const [px, py] = inPos({ ...g, x: 0, y: 0 }, p);
            return svg('g', {}, svg('line', { x1: px, y1: py, x2: px + 16, y2: py, class: 'lg-stub' }), svg('circle', { cx: px, cy: py, r: 7, class: 'lg-port in', ...press(`i${g.id}-${p}`, `${g.type} gate input ${p + 1}`), onclick: () => join(g.id, p) }));
          }),
          svg('line', { x1: 32, y1: 0, x2: 46, y2: 0, class: 'lg-stub' }),
          svg('circle', { cx: 46, cy: 0, r: 7, class: `lg-port out${picked === g.id ? ' picked' : ''}`, ...press(`o${g.id}`, `${g.type} gate output`), onclick: () => pick(g.id) }),
        ),
      );
    }
    // the lamp
    const q = evaluate(c, inputs);
    kids.push(svg('g', { transform: `translate(${OUT[0]},${OUT[1]})` }, svg('circle', { cx: -30, cy: 0, r: 7, class: 'lg-port in', ...press('iQ', 'Lamp input'), onclick: () => join('Q', 0) }), svg('circle', { cx: 0, cy: 0, r: 22, class: `lg-lamp${q ? ' on' : ''}` }), svg('text', { x: 0, y: 44, 'text-anchor': 'middle', class: 'lg-label' }, q == null ? 'Q = ?' : `Q=${q ? 1 : 0}`)));
    board.replaceChildren(...kids);
    exprOut.textContent = `Q = ${expression(c)}`;
    drawTable();
  };
  const drawTable = () => {
    const rows = combos(names());
    tableBox.replaceChildren(
      h(
        'table',
        { class: 'grid-table lg-table' },
        h('tr', {}, names().map((n) => h('th', {}, n)), h('th', {}, 'Q'), challenge && h('th', {}, 'Wanted')),
        rows.map((r) => {
          const q = evaluate(c, r);
          const want = challenge ? !!challenge.f(r) : null;
          const now = names().every((n) => r[n] === inputs[n]);
          return h('tr', { class: now ? 'lg-now' : '' }, names().map((n) => h('td', {}, r[n] ? '1' : '0')), h('td', { class: challenge && q != null ? (q === want ? 'right' : 'wrong') : '' }, q == null ? '?' : q ? '1' : '0'), challenge && h('td', {}, want ? '1' : '0'));
        }),
      ),
    );
  };
  const pick = (id) => {
    picked = picked === id ? null : id;
    help.textContent = picked ? `Now click an input (○) to connect ${picked in INY ? picked : 'that gate'} to it.` : 'Click an output (●) and then an input (○).';
    draw();
  };
  const join = (to, port) => {
    if (!picked) return (help.textContent = 'First click an output (●), then this input.');
    if (picked === to) return;
    c.wires = c.wires.filter((w) => !(w.to === to && w.port === port));
    c.wires.push({ from: picked, to, port });
    picked = null;
    help.textContent = 'Joined. Click a wire to remove it.';
    save();
    draw();
  };
  const remove = (g) => {
    c.gates = c.gates.filter((x) => x !== g);
    c.wires = c.wires.filter((w) => w.from !== g.id && w.to !== g.id);
    save();
    draw();
  };
  const startDrag = (e, g) => {
    e.preventDefault();
    const pt = board.createSVGPoint();
    const at = (ev) => {
      pt.x = ev.clientX;
      pt.y = ev.clientY;
      return pt.matrixTransform(board.getScreenCTM().inverse());
    };
    const p0 = at(e);
    drag = { g, dx: g.x - p0.x, dy: g.y - p0.y };
    const move = (ev) => {
      const p = at(ev);
      g.x = Math.max(150, Math.min(W - 130, p.x + drag.dx));
      g.y = Math.max(40, Math.min(Hh - 40, p.y + drag.dy));
      draw();
    };
    const up = () => {
      drag = null;
      save();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const add = (type) => {
    const k = c.gates.length;
    c.gates.push({ id: `g${nextId++}`, type, x: 220 + (k % 4) * 130, y: 70 + (Math.floor(k / 4) % 4) * 90 + (k % 2) * 30 });
    save();
    draw();
  };
  const drawPalette = () => palette.replaceChildren(...Object.keys(GATES).filter((t) => !challenge?.only || challenge.only.includes(t)).map((t) => h('button', { class: 'btn small', type: 'button', onclick: () => add(t) }, `＋ ${t}`)), h('button', { class: 'btn small', type: 'button', onclick: () => ((c = { gates: [], wires: [] }), save(), draw()) }, '🗑 Clear'));
  const setInputs = (n) => {
    nIn = n;
    if (n < 3) c.wires = c.wires.filter((w) => w.from !== 'C');
    draw();
  };
  const inSel = h('select', { 'aria-label': 'Inputs', onchange: () => setInputs(Number(inSel.value)) }, h('option', { value: 2 }, 'Inputs A, B'), h('option', { value: 3 }, 'Inputs A, B, C'));
  const chSel = h(
    'select',
    {
      'aria-label': 'Challenge',
      onchange: () => {
        challenge = CHALLENGES[Number(chSel.value)] || null;
        if (challenge) {
          inSel.value = String(challenge.ins);
          setInputs(challenge.ins);
        }
        drawPalette();
        challengeBox.replaceChildren(challenge ? h('div', { class: 'lg-challenge' }, h('b', {}, `🎯 ${challenge.name}: `), challenge.text, challenge.only ? h('div', { class: 'small muted' }, `Only these gates: ${challenge.only.join(', ')}`) : '', h('div', { class: 'row' }, h('button', { class: 'btn small primary', type: 'button', onclick: check }, '✓ Check my circuit'), h('span', { class: 'lg-result', role: 'status' }))) : '');
        draw();
      },
    },
    h('option', { value: '' }, 'Free build'),
    CHALLENGES.map((ch, i) => h('option', { value: i }, `🎯 ${i + 1}. ${ch.name}`)),
  );
  const check = () => {
    const res = challengeBox.querySelector('.lg-result');
    const wrongType = challenge.only && c.gates.find((g) => !challenge.only.includes(g.type));
    if (wrongType) return (res.textContent = `✗ ${wrongType.type} is not allowed in this challenge.`);
    const ok = combos(names()).every((r) => evaluate(c, r) === !!challenge.f(r));
    if (ok) {
      const done = new Set(JSON.parse((() => { try { return localStorage.getItem('classcode_lab_logic_done') || '[]'; } catch { return '[]'; } })()));
      done.add(challenge.name);
      try {
        localStorage.setItem('classcode_lab_logic_done', JSON.stringify([...done]));
      } catch {}
    }
    res.textContent = ok ? `✓ Correct, with ${c.gates.length} gate${c.gates.length === 1 ? '' : 's'}!` : '✗ Not yet: compare Q with "Wanted" in the truth table.';
    res.className = `lg-result ${ok ? 'ok-line' : 'error'}`;
  };
  try {
    const s = JSON.parse(localStorage.getItem('classcode_lab_logic') || 'null');
    if (s?.c?.gates) {
      c = s.c;
      nIn = s.nIn || 2;
      inSel.value = String(nIn);
      nextId = Math.max(0, ...c.gates.map((g) => Number(String(g.id).slice(1)) || 0)) + 1;
    }
  } catch {}
  drawPalette();
  draw();
  return h('div', {}, panel('🔌 Build a circuit', h('div', { class: 'row' }, inSel, chSel), challengeBox, palette, board, help, exprOut), panel('📋 Truth table', tableBox, h('p', { class: 'muted small' }, 'The highlighted row is the inputs you have switched on now.')));
}

function quiz() {
  const box = h('div', {});
  const ops = ['AND', 'OR', 'XOR', 'NAND', 'NOR'];
  let score = 0;
  let total = 0;
  const make = () => {
    const vars = Math.random() < 0.5 ? ['A', 'B'] : ['A', 'B', 'C'];
    const leaf = () => (Math.random() < 0.25 ? `NOT ${vars[rand(0, vars.length - 1)]}` : vars[rand(0, vars.length - 1)]);
    const op1 = ops[rand(0, ops.length - 1)];
    const op2 = ops[rand(0, 1)];
    const text = vars.length === 2 ? `${leaf()} ${op1} ${leaf()}` : `(${leaf()} ${op1} ${leaf()}) ${op2} ${leaf()}`;
    return { vars, text };
  };
  const evalText = (t, r) => {
    // tiny parser: NOT binds tightest, then the binary operators left to right, brackets first
    const toks = t.replace(/\(/g, ' ( ').replace(/\)/g, ' ) ').trim().split(/\s+/);
    let i = 0;
    const atom = () => {
      const k = toks[i++];
      if (k === 'NOT') return !atom();
      if (k === '(') {
        const v = expr();
        i++;
        return v;
      }
      return r[k];
    };
    const expr = () => {
      let v = atom();
      while (i < toks.length && toks[i] !== ')') {
        const op = toks[i++];
        v = GATES[op][1](v, atom());
      }
      return v;
    };
    return expr();
  };
  const next = () => {
    const q = make();
    const rows = combos(q.vars);
    const ans = rows.map(() => null);
    const res = h('p', { role: 'status' });
    box.replaceChildren(
      h('p', {}, 'Fill in Q for: ', h('b', { class: 'mono' }, `Q = ${q.text}`)),
      h(
        'table',
        { class: 'grid-table lg-table' },
        h('tr', {}, q.vars.map((v) => h('th', {}, v)), h('th', {}, 'Q')),
        rows.map((r, i) => h('tr', {}, q.vars.map((v) => h('td', {}, r[v] ? '1' : '0')), h('td', {}, h('button', { class: 'btn small lg-bit', type: 'button', onclick: (e) => ((ans[i] = ans[i] ? 0 : 1), (e.currentTarget.textContent = String(ans[i]))) }, '–')))),
      ),
      h(
        'div',
        { class: 'row' },
        h('button', {
          class: 'btn primary',
          type: 'button',
          onclick: () => {
            const right = rows.map((r) => (evalText(q.text, r) ? 1 : 0));
            const ok = right.every((x, i) => (ans[i] ?? 0) === x);
            total++;
            if (ok) score++;
            best('logic_quiz', score);
            res.textContent = ok ? `✓ Right! (${score} of ${total})` : `✗ The right column is ${right.join(', ')} (${score} of ${total})`;
            res.className = ok ? 'ok-line' : 'error';
          },
        }, 'Check'),
        h('button', { class: 'btn', type: 'button', onclick: next }, 'Next ›'),
      ),
      res,
    );
  };
  next();
  return panel('📝 Truth table quiz', h('p', { class: 'muted small' }, 'Click each Q cell to set it to 1 or 0.'), box);
}

export function lab() {
  return labTabs([
    ['Build', builder],
    ['Quiz', quiz],
  ]);
}

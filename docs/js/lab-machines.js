// 🔁 State machines: a finite state machine that accepts or rejects an input, drawn as a diagram you
// step through, and a Turing machine with a tape and a read/write head.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

// ---- finite state machines: rules are "state,symbol>next", one per line; * marks accepting states
const FSMS = {
  'Ends in 01': { start: 'S0', accept: ['S2'], rules: 'S0,0>S1\nS0,1>S0\nS1,0>S1\nS1,1>S2\nS2,0>S1\nS2,1>S0', sample: '1101' },
  'Even number of 1s': { start: 'Even', accept: ['Even'], rules: 'Even,0>Even\nEven,1>Odd\nOdd,0>Odd\nOdd,1>Even', sample: '10110' },
  'Binary divisible by 3': { start: 'R0', accept: ['R0'], rules: 'R0,0>R0\nR0,1>R1\nR1,0>R2\nR1,1>R0\nR2,0>R1\nR2,1>R2', sample: '1001' },
  'Turnstile (c=coin, p=push)': { start: 'Locked', accept: ['Unlocked'], rules: 'Locked,c>Unlocked\nLocked,p>Locked\nUnlocked,c>Unlocked\nUnlocked,p>Locked', sample: 'cpc' },
};

/** Parses rules into { states, symbols, next: { 'S,x': 'T' }, errors }. */
export function parseFsm(text) {
  const next = {};
  const states = [];
  const symbols = [];
  const errors = [];
  const add = (list, x) => list.includes(x) || list.push(x);
  String(text).split('\n').forEach((line, i) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    const m = /^([\w-]+)\s*,\s*(\S)\s*>\s*([\w-]+)$/.exec(t);
    if (!m) return errors.push(`Line ${i + 1}: write it like S0,1>S1`);
    add(states, m[1]);
    add(states, m[3]);
    add(symbols, m[2]);
    if (next[`${m[1]},${m[2]}`] && next[`${m[1]},${m[2]}`] !== m[3]) errors.push(`Line ${i + 1}: ${m[1]} already has a rule for ${m[2]}`);
    next[`${m[1]},${m[2]}`] = m[3];
  });
  return { states, symbols, next, errors };
}

/** Runs an input: { path: [states], accepted, stuck }. */
export function runFsm(m, start, accept, input) {
  const path = [start];
  let s = start;
  for (const ch of String(input)) {
    const n = m.next[`${s},${ch}`];
    if (!n) return { path, accepted: false, stuck: ch };
    path.push((s = n));
  }
  return { path, accepted: accept.includes(s), stuck: null };
}

function diagram(m, accept, start, current, lastEdge) {
  const n = m.states.length || 1;
  const W = 520;
  const H = 300;
  const R = 26;
  const pos = Object.fromEntries(m.states.map((s, i) => [s, [W / 2 + Math.cos((i / n) * 2 * Math.PI - Math.PI / 2) * (n > 1 ? 105 : 0), H / 2 + Math.sin((i / n) * 2 * Math.PI - Math.PI / 2) * (n > 1 ? 86 : 0) + 8]]));
  const groups = {};
  for (const [k, to] of Object.entries(m.next)) {
    const [from, sym] = k.split(',');
    (groups[`${from}>${to}`] ||= []).push(sym);
  }
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="fsm-svg" role="img" aria-label="State diagram"><defs><marker id="fsm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill="#475569"/></marker><marker id="fsm-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill="#ea580c"/></marker></defs>`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  for (const [k, syms] of Object.entries(groups)) {
    const [from, to] = k.split('>');
    const [x1, y1] = pos[from];
    const [x2, y2] = pos[to];
    const on = lastEdge && lastEdge[0] === from && lastEdge[1] === to;
    const stroke = on ? '#ea580c' : '#475569';
    const marker = on ? 'fsm-arrow-on' : 'fsm-arrow';
    if (from === to) {
      const ang = Math.atan2(y1 - H / 2, x1 - W / 2) || -Math.PI / 2;
      const cx = x1 + Math.cos(ang) * (R + 16);
      const cy = y1 + Math.sin(ang) * (R + 16);
      svg += `<circle cx="${cx}" cy="${cy}" r="15" fill="none" stroke="${stroke}" stroke-width="${on ? 2.5 : 1.5}"/><text x="${cx + Math.cos(ang) * 24}" y="${cy + Math.sin(ang) * 24 + 4}" text-anchor="middle" class="fsm-sym">${esc(syms.join(','))}</text>`;
      continue;
    }
    const back = groups[`${to}>${from}`];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const bend = back ? 22 : 0;
    const mx = (x1 + x2) / 2 - uy * bend;
    const my = (y1 + y2) / 2 + ux * bend;
    const sx = x1 + ux * R;
    const sy = y1 + uy * R;
    const ex = x2 - ux * (R + 2);
    const ey = y2 - uy * (R + 2);
    svg += `<path d="M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}" fill="none" stroke="${stroke}" stroke-width="${on ? 2.5 : 1.5}" marker-end="url(#${marker})"/><text x="${mx - uy * 10}" y="${my + ux * 10 + 4}" text-anchor="middle" class="fsm-sym">${esc(syms.join(','))}</text>`;
  }
  for (const s of m.states) {
    const [x, y] = pos[s];
    const cur = s === current;
    svg += `<circle cx="${x}" cy="${y}" r="${R}" fill="${cur ? '#fed7aa' : '#fff'}" stroke="${cur ? '#ea580c' : '#334155'}" stroke-width="2"/>`;
    if (accept.includes(s)) svg += `<circle cx="${x}" cy="${y}" r="${R - 5}" fill="none" stroke="${cur ? '#ea580c' : '#334155'}" stroke-width="1.5"/>`;
    if (s === start) svg += `<path d="M${x - R - 22} ${y} L${x - R - 2} ${y}" stroke="#334155" stroke-width="1.5" marker-end="url(#fsm-arrow)"/>`;
    svg += `<text x="${x}" y="${y + 4}" text-anchor="middle" class="fsm-state">${esc(s.slice(0, 8))}</text>`;
  }
  const box = h('div', { class: 'fsm-wrap' });
  box.innerHTML = svg + '</svg>'; // labels are escaped above
  return box;
}

function fsmTab() {
  let name = Object.keys(FSMS)[0];
  const rules = h('textarea', { rows: 8, class: 'code-area', 'aria-label': 'Rules', spellcheck: 'false' });
  const start = h('input', { 'aria-label': 'Start state', style: 'width:110px' });
  const accept = h('input', { 'aria-label': 'Accepting states', style: 'width:160px' });
  const input = h('input', { 'aria-label': 'Input', style: 'width:180px' });
  const view = h('div', {});
  const result = h('div', {});
  let step = 0;
  const load = (n) => {
    name = n;
    const f = FSMS[n];
    rules.value = f.rules;
    start.value = f.start;
    accept.value = f.accept.join(', ');
    input.value = f.sample;
    step = 0;
    draw();
  };
  const draw = () => {
    const m = parseFsm(rules.value);
    const acc = accept.value.split(/[\s,]+/).filter(Boolean);
    const r = runFsm(m, start.value.trim(), acc, input.value);
    step = Math.min(step, r.path.length - 1);
    const cur = r.path[step];
    view.replaceChildren(diagram(m, acc, start.value.trim(), cur, step > 0 ? [r.path[step - 1], cur] : null));
    const done = step === r.path.length - 1;
    result.replaceChildren(
      m.errors.length ? h('p', { class: 'error small' }, m.errors.join(' · ')) : '',
      h('div', { class: 'fsm-tape' }, [...input.value].map((c, i) => h('span', { class: i === step - 1 ? 'on' : i < step ? 'used' : '' }, c))),
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => ((step = 0), draw()) }, '⏮ Start'), h('button', { class: 'btn small', type: 'button', onclick: () => ((step = Math.max(0, step - 1)), draw()) }, '◀ Back'), h('button', { class: 'btn primary small', type: 'button', onclick: () => ((step += 1), draw()) }, 'Step ▶'), h('button', { class: 'btn small', type: 'button', onclick: () => ((step = r.path.length - 1), draw()) }, 'Run to the end ⏭')),
      h('p', { class: 'small' }, `Path: ${r.path.slice(0, step + 1).join(' → ')}`),
      done && h('p', { class: r.accepted ? 'ok-line' : 'error' }, r.stuck ? `✗ Stuck: ${cur} has no rule for "${r.stuck}", so the input is rejected.` : r.accepted ? `✓ Accepted: it ends in ${cur}, an accepting state (double circle).` : `✗ Rejected: it ends in ${cur}, which is not an accepting state.`),
    );
  };
  [rules, start, accept].forEach((x) => x.addEventListener('input', draw));
  input.addEventListener('input', () => ((step = 0), draw()));
  const presets = h('div', { class: 'row' }, Object.keys(FSMS).map((n) => h('button', { class: 'btn small', type: 'button', onclick: () => load(n) }, n)));
  load(name);
  return h('div', {}, panel('Finite state machine', presets, h('div', { class: 'fsm-grid' }, view, h('div', {}, h('label', {}, 'Rules (state,symbol>next) ', rules), h('div', { class: 'row' }, h('label', { class: 'small' }, 'Start ', start), h('label', { class: 'small' }, 'Accepting ', accept)))), h('label', { class: 'small' }, 'Input ', input), result));
}

// ---- Turing machine: rules "state,read>write,move,next" with _ as blank, L or R moves, halt ends
const TMS = {
  'Add 1 to a binary number': { start: 'right', tape: '1011', rules: 'right,0>0,R,right\nright,1>1,R,right\nright,_>_,L,carry\ncarry,1>0,L,carry\ncarry,0>1,L,halt\ncarry,_>1,L,halt' },
  'Flip every bit': { start: 'flip', tape: '110010', rules: 'flip,0>1,R,flip\nflip,1>0,R,flip\nflip,_>_,L,halt' },
  'Add in unary (11+111)': { start: 'find', tape: '11+111', rules: 'find,1>1,R,find\nfind,+>1,R,end\nend,1>1,R,end\nend,_>_,L,trim\ntrim,1>_,L,halt' },
};

export function parseTm(text) {
  const rules = {};
  const errors = [];
  String(text).split('\n').forEach((line, i) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    const m = /^([\w-]+)\s*,\s*(\S)\s*>\s*(\S)\s*,\s*([LRS])\s*,\s*([\w-]+)$/i.exec(t);
    if (!m) return errors.push(`Line ${i + 1}: write it like q0,1>0,R,q1`);
    rules[`${m[1]},${m[2]}`] = [m[3], m[4].toUpperCase(), m[5]];
  });
  return { rules, errors };
}

/** One step: returns the new { tape: Map, head, state, halted, note }. */
export function tmStep(rules, { tape, head, state }) {
  if (state === 'halt') return { tape, head, state, halted: true, note: 'Halted.' };
  const read = tape.get(head) ?? '_';
  const r = rules[`${state},${read}`];
  if (!r) return { tape, head, state, halted: true, note: `No rule for ${state} reading "${read}", so it stops.` };
  const t = new Map(tape);
  if (r[0] === '_') t.delete(head);
  else t.set(head, r[0]);
  return { tape: t, head: head + (r[1] === 'L' ? -1 : r[1] === 'R' ? 1 : 0), state: r[2], halted: r[2] === 'halt', note: `In ${state}, read ${read}: write ${r[0]}, move ${r[1]}, go to ${r[2]}.` };
}

function tmTab() {
  const rules = h('textarea', { rows: 7, class: 'code-area', 'aria-label': 'Rules', spellcheck: 'false' });
  const tapeIn = h('input', { 'aria-label': 'Starting tape', style: 'width:160px' });
  const startIn = h('input', { 'aria-label': 'Start state', style: 'width:110px' });
  const view = h('div', {});
  let st;
  let steps = 0;
  let timer = null;
  const reset = () => {
    clearInterval(timer);
    timer = null;
    const tape = new Map();
    [...tapeIn.value].forEach((c, i) => c !== '_' && tape.set(i, c));
    st = { tape, head: 0, state: startIn.value.trim() || 'q0', halted: false, note: 'Ready. The head starts on the left.' };
    steps = 0;
    draw();
  };
  const step = () => {
    const p = parseTm(rules.value);
    if (st.halted) return;
    st = tmStep(p.rules, st);
    steps++;
    if (st.halted || steps > 500) clearInterval(timer), (timer = null), steps > 500 && (st.note = 'Stopped after 500 steps: it may never halt.');
    draw();
  };
  const draw = () => {
    const p = parseTm(rules.value);
    const keys = [...st.tape.keys(), st.head];
    const lo = Math.min(...keys) - 2;
    const hi = Math.max(...keys) + 2;
    const cells = [];
    for (let i = lo; i <= hi; i++) cells.push(h('span', { class: 'tm-cell' + (i === st.head ? ' head' : '') }, st.tape.get(i) ?? '_'));
    view.replaceChildren(
      p.errors.length ? h('p', { class: 'error small' }, p.errors.join(' · ')) : '',
      h('div', { class: 'tm-tape' }, cells),
      h('p', { class: 'small' }, h('b', {}, `State: ${st.state}`), ` · step ${steps} · ${st.note}`),
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: reset }, '⏮ Reset'), h('button', { class: 'btn primary small', type: 'button', disabled: st.halted, onclick: step }, 'Step ▶'), h('button', { class: 'btn small', type: 'button', disabled: st.halted, onclick: () => (timer ? (clearInterval(timer), (timer = null)) : (timer = setInterval(step, 350)), draw()) }, timer ? '⏸ Pause' : '▶▶ Run')),
      st.halted && st.state === 'halt' && h('p', { class: 'ok-line' }, `✓ Halted. The tape now reads ${[...Array(hi - lo + 1)].map((_, i) => st.tape.get(lo + i) ?? '_').join('').replace(/^_+|_+$/g, '')}.`),
    );
  };
  const load = (n) => {
    const t = TMS[n];
    rules.value = t.rules;
    tapeIn.value = t.tape;
    startIn.value = t.start;
    reset();
  };
  [tapeIn, startIn].forEach((x) => x.addEventListener('input', reset));
  rules.addEventListener('input', reset);
  load(Object.keys(TMS)[0]);
  return panel('Turing machine', h('div', { class: 'row' }, Object.keys(TMS).map((n) => h('button', { class: 'btn small', type: 'button', onclick: () => load(n) }, n))), view, h('div', { class: 'row' }, h('label', { class: 'small' }, 'Starting tape ', tapeIn), h('label', { class: 'small' }, 'Start state ', startIn)), h('label', {}, 'Rules (state,read>write,move,next; _ is blank; next "halt" stops) ', rules));
}

export function lab() {
  return labTabs([
    ['Finite state machine', fsmTab],
    ['Turing machine', tmTab],
  ]);
}

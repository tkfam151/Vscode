// 🖥 Tiny CPU: a small made-up computer to watch the fetch–decode–execute cycle. Programs are
// written in a short assembly language with labels; memory, PC, MAR, MDR, CIR and ACC are shown.
import { h } from './assignments.js';
import { panel } from './labs.js';

export const OPS = {
  HALT: [0, false, 'Stop the program'],
  LOAD: [1, true, 'ACC ← memory[address]'],
  STORE: [2, true, 'memory[address] ← ACC'],
  ADD: [3, true, 'ACC ← ACC + memory[address]'],
  SUB: [4, true, 'ACC ← ACC − memory[address]'],
  SET: [5, true, 'ACC ← the number itself'],
  JUMP: [6, true, 'PC ← address (go there next)'],
  JUMPZ: [7, true, 'If ACC = 0, PC ← address'],
  JUMPN: [8, true, 'If ACC < 0, PC ← address'],
  INPUT: [9, false, 'ACC ← a number typed in'],
  OUTPUT: [10, false, 'Show ACC'],
};
const SIZE = 32;

/** Assembly text → memory cells [{ op, arg, text, data }]. Throws with the line number. */
export function assemble(src) {
  const lines = src.replace(/\r/g, '').split('\n');
  const rows = [];
  const labels = {};
  lines.forEach((raw, i) => {
    const t = raw.replace(/(;|\/\/|#).*$/, '').trim();
    if (!t) return;
    const m = /^(?:([A-Za-z_]\w*)\s*:)?\s*(.*)$/.exec(t);
    if (m[1]) {
      if (m[1].toUpperCase() in labels) throw new Error(`Line ${i + 1}: the label ${m[1]} is used twice`);
      labels[m[1].toUpperCase()] = rows.length;
    }
    if (m[2]) rows.push({ parts: m[2].split(/\s+/), line: i + 1 });
  });
  if (rows.length > SIZE) throw new Error(`The program is too long: memory has ${SIZE} cells`);
  return rows.map(({ parts, line }) => {
    const op = parts[0].toUpperCase();
    if (op === 'DATA') {
      const n = Number(parts[1] ?? 0);
      if (!Number.isInteger(n)) throw new Error(`Line ${line}: DATA needs a whole number`);
      return { data: true, value: n, text: `DATA ${n}`, line };
    }
    if (!(op in OPS)) throw new Error(`Line ${line}: I don't know the instruction ${parts[0]} (use ${Object.keys(OPS).join(', ')} or DATA)`);
    const [code, needsArg] = OPS[op];
    let arg = null;
    if (needsArg) {
      const a = parts[1];
      if (a == null) throw new Error(`Line ${line}: ${op} needs ${op === 'SET' ? 'a number' : 'an address or label'}`);
      arg = /^-?\d+$/.test(a) ? Number(a) : labels[a.toUpperCase()];
      if (arg == null) throw new Error(`Line ${line}: there is no label called ${a}`);
      if (op !== 'SET' && (arg < 0 || arg >= SIZE)) throw new Error(`Line ${line}: address ${arg} is outside memory (0 to ${SIZE - 1})`);
    } else if (parts[1] != null) throw new Error(`Line ${line}: ${op} does not take anything after it`);
    return { op, code, arg, text: `${op}${arg != null ? ` ${parts[1]}` : ''}`, line };
  });
}

const EXAMPLES = {
  'Add two numbers': `; Read two numbers and output their total
        INPUT
        STORE first
        INPUT
        ADD first
        OUTPUT
        HALT
first:  DATA 0`,
  'Count down': `; Output 5, 4, 3, 2, 1
        LOAD start
loop:   OUTPUT
        SUB one
        JUMPZ done
        JUMP loop
done:   HALT
start:  DATA 5
one:    DATA 1`,
  'Multiply (repeated adding)': `; total = a × b by adding a, b times
loop:   LOAD b
        JUMPZ done
        SUB one
        STORE b
        LOAD total
        ADD a
        STORE total
        JUMP loop
done:   LOAD total
        OUTPUT
        HALT
a:      DATA 6
b:      DATA 4
total:  DATA 0
one:    DATA 1`,
  'Bigger of two': `        INPUT
        STORE x
        INPUT
        STORE y
        SUB x          ; ACC = y - x
        JUMPN xbig
        LOAD y
        OUTPUT
        HALT
xbig:   LOAD x
        OUTPUT
        HALT
x:      DATA 0
y:      DATA 0`,
};

export function lab() {
  const src = h('textarea', { class: 'code-input', rows: 14, spellcheck: 'false', 'aria-label': 'Assembly program' }, EXAMPLES['Count down']);
  const ex = h('select', { 'aria-label': 'Examples', onchange: () => ex.value && ((src.value = EXAMPLES[ex.value]), (ex.value = ''), load()) }, h('option', { value: '' }, '📚 Examples…'), Object.keys(EXAMPLES).map((k) => h('option', { value: k }, k)));
  const inputs = h('input', { placeholder: 'Inputs, e.g. 7, 5', 'aria-label': 'Inputs', value: '7, 5' });
  const memBox = h('div', { class: 'cpu-mem' });
  const regBox = h('div', { class: 'cpu-regs' });
  const stageBox = h('div', { class: 'cpu-stages' });
  const explain = h('p', { class: 'cpu-explain', role: 'status' });
  const out = h('pre', { class: 'pseudo-out' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const speed = h('input', { type: 'range', min: 1, max: 10, value: 5, 'aria-label': 'Speed' });
  let mem = [];
  let prog = [];
  let r = {};
  let stage = 'fetch';
  let halted = false;
  let inQ = [];
  let timer = null;
  let touched = { reg: null, cell: null };
  const word = (c) => (c == null ? 0 : c.data ? c.value : c);

  const load = () => {
    stop();
    err.hidden = true;
    try {
      prog = assemble(src.value);
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      return false;
    }
    mem = Array.from({ length: SIZE }, (_, i) => (prog[i] ? { ...prog[i] } : { data: true, value: 0, text: '0', empty: true }));
    r = { PC: 0, MAR: 0, MDR: '', CIR: '', ACC: 0 };
    stage = 'fetch';
    halted = false;
    inQ = inputs.value.split(/[ ,]+/).filter(Boolean).map(Number);
    out.textContent = '';
    explain.textContent = 'Press Step to start the fetch–decode–execute cycle.';
    touched = {};
    draw();
    return true;
  };
  const draw = () => {
    memBox.replaceChildren(
      ...mem.map((c, i) =>
        h(
          'div',
          { class: `cpu-cell${i === r.PC ? ' pc' : ''}${i === touched.cell ? ' hot' : ''}${c.empty ? ' empty' : ''}`, title: c.line ? `Line ${c.line}` : '' },
          h('span', { class: 'cpu-addr' }, String(i)),
          h('span', { class: 'cpu-val' }, c.data ? String(c.value) : c.text),
        ),
      ),
    );
    regBox.replaceChildren(
      ...[
        ['PC', 'Program counter: address of the next instruction'],
        ['MAR', 'Memory address register: the address being used'],
        ['MDR', 'Memory data register: what came from (or goes to) memory'],
        ['CIR', 'Current instruction register: the instruction being run'],
        ['ACC', 'Accumulator: the result of sums'],
      ].map(([k, t]) => h('div', { class: `cpu-reg${touched.reg?.includes(k) ? ' hot' : ''}`, title: t }, h('b', {}, k), h('span', { class: 'mono' }, String(r[k] ?? '')))),
    );
    stageBox.replaceChildren(...['fetch', 'decode', 'execute'].map((s) => h('span', { class: `cpu-stage${s === stage && !halted ? ' on' : ''}` }, s[0].toUpperCase() + s.slice(1))));
  };
  const step = () => {
    if (!mem.length && !load()) return;
    if (halted) return stop();
    try {
      if (stage === 'fetch') {
        if (r.PC >= SIZE) throw new Error('The program ran off the end of memory (missing HALT?)');
        r.MAR = r.PC;
        const c = mem[r.MAR];
        r.MDR = c.data ? c.value : c.text;
        r.CIR = r.MDR;
        r.PC++;
        touched = { reg: ['MAR', 'MDR', 'CIR', 'PC'], cell: r.MAR };
        explain.textContent = `FETCH: MAR ← PC (${r.MAR}); MDR ← memory[${r.MAR}] (${r.MDR}); CIR ← MDR; PC goes up to ${r.PC}.`;
        stage = 'decode';
      } else if (stage === 'decode') {
        const c = mem[r.MAR];
        if (c.data) throw new Error(`Memory ${r.MAR} holds data (${c.value}), not an instruction (missing HALT?)`);
        touched = { reg: ['CIR'] };
        explain.textContent = `DECODE: ${c.op} ${c.arg ?? ''} means "${OPS[c.op][2]}".`;
        stage = 'execute';
      } else {
        const c = mem[r.MAR];
        const a = c.arg;
        touched = { reg: ['ACC'] };
        switch (c.op) {
          case 'HALT':
            halted = true;
            explain.textContent = 'EXECUTE: HALT. The program has finished.';
            break;
          case 'LOAD':
            r.MAR = a;
            r.MDR = word(mem[a]);
            r.ACC = r.MDR;
            touched = { reg: ['MAR', 'MDR', 'ACC'], cell: a };
            explain.textContent = `EXECUTE: MAR ← ${a}; MDR ← memory[${a}] (${r.MDR}); ACC ← MDR.`;
            break;
          case 'STORE':
            r.MAR = a;
            r.MDR = r.ACC;
            mem[a] = { data: true, value: r.ACC, text: String(r.ACC) };
            touched = { reg: ['MAR', 'MDR'], cell: a };
            explain.textContent = `EXECUTE: MAR ← ${a}; MDR ← ACC (${r.ACC}); memory[${a}] ← MDR.`;
            break;
          case 'ADD':
          case 'SUB':
            r.MAR = a;
            r.MDR = word(mem[a]);
            r.ACC = c.op === 'ADD' ? r.ACC + r.MDR : r.ACC - r.MDR;
            touched = { reg: ['MAR', 'MDR', 'ACC'], cell: a };
            explain.textContent = `EXECUTE: MDR ← memory[${a}] (${r.MDR}); ACC ← ACC ${c.op === 'ADD' ? '+' : '−'} MDR = ${r.ACC}.`;
            break;
          case 'SET':
            r.ACC = a;
            explain.textContent = `EXECUTE: ACC ← ${a}.`;
            break;
          case 'JUMP':
            r.PC = a;
            touched = { reg: ['PC'] };
            explain.textContent = `EXECUTE: PC ← ${a}, so the next instruction comes from there.`;
            break;
          case 'JUMPZ':
          case 'JUMPN': {
            const go = c.op === 'JUMPZ' ? r.ACC === 0 : r.ACC < 0;
            if (go) r.PC = a;
            touched = { reg: ['PC', 'ACC'] };
            explain.textContent = `EXECUTE: ACC is ${r.ACC}, ${go ? `so PC ← ${a} (jump)` : 'so no jump'}.`;
            break;
          }
          case 'INPUT': {
            let v = inQ.shift();
            if (v == null) {
              const t = prompt('INPUT: type a whole number');
              if (t === null) throw new Error('Stopped (no input).');
              v = Number(t);
            }
            if (!Number.isFinite(v)) throw new Error('INPUT needs a number');
            r.ACC = Math.trunc(v);
            explain.textContent = `EXECUTE: ACC ← ${r.ACC} (typed in).`;
            break;
          }
          case 'OUTPUT':
            out.textContent += `${r.ACC}\n`;
            explain.textContent = `EXECUTE: output ACC (${r.ACC}).`;
            break;
        }
        stage = 'fetch';
      }
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      halted = true;
    }
    draw();
    if (halted) stop();
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    runBtn.textContent = '▶ Run';
  };
  const runBtn = h('button', {
    class: 'btn',
    type: 'button',
    onclick: () => {
      if (timer) return stop();
      if (halted || !mem.length) load();
      runBtn.textContent = '⏸ Pause';
      timer = setInterval(() => (memBox.isConnected ? step() : stop()), 1100 - Number(speed.value) * 100);
    },
  }, '▶ Run');
  src.oninput = () => ((mem = []), stop());
  queueMicrotask(load);
  return h(
    'div',
    {},
    panel(
      '🖥 Tiny CPU',
      h('div', { class: 'row' }, ex, h('button', { class: 'btn', type: 'button', onclick: load }, '⚙ Load into memory'), h('button', { class: 'btn primary', type: 'button', onclick: step }, '⏭ Step'), runBtn, h('label', { class: 'inline small' }, 'Speed ', speed)),
      err,
      h('div', { class: 'cpu-grid' }, h('div', {}, src, h('label', {}, 'Inputs', inputs), h('p', { class: 'small' }, h('b', {}, 'Output')), out), h('div', {}, stageBox, explain, regBox, h('p', { class: 'small muted' }, 'Memory (the yellow cell is where PC points):'), memBox)),
    ),
    h('details', { class: 'card' }, h('summary', {}, '📖 Instructions'), h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Instruction'), h('th', {}, 'What it does')), Object.entries(OPS).map(([k, [, arg, t]]) => h('tr', {}, h('td', { class: 'mono' }, `${k}${arg ? (k === 'SET' ? ' n' : ' address') : ''}`), h('td', {}, t))), h('tr', {}, h('td', { class: 'mono' }, 'label: DATA n'), h('td', {}, 'A memory cell holding a number, with a name'))), h('p', { class: 'small muted' }, 'Write "name:" before a line to give it a label, and use the label instead of an address. ; starts a comment.')),
  );
}

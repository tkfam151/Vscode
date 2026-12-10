// 🔢 Number bases lab: binary, hex and denary; adding in binary; negative numbers (two's complement); a drill.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';

const bin = (n, bits = 8) => (n >>> 0).toString(2).padStart(bits, '0').slice(-bits);
const hex = (n, bits = 8) => n.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0');
const signed = (n, bits) => (n >= 2 ** (bits - 1) ? n - 2 ** bits : n);

function converter() {
  let bits = 8;
  let value = 0;
  let twos = false;
  const row = h('div', { class: 'bit-row' });
  const den = h('input', { inputmode: 'numeric', 'aria-label': 'Denary' });
  const bi = h('input', { inputmode: 'numeric', class: 'mono', 'aria-label': 'Binary' });
  const hx = h('input', { class: 'mono', 'aria-label': 'Hexadecimal', autocapitalize: 'characters' });
  const note = h('p', { class: 'small', role: 'status' });
  const sizeSel = h('select', { 'aria-label': 'Number of bits', onchange: () => ((bits = Number(sizeSel.value)), (value &= 2 ** bits - 1), draw()) }, [4, 8, 16].map((b) => h('option', { value: b, selected: b === 8 }, `${b} bits`)));
  const twosBox = h('input', { type: 'checkbox', onchange: () => ((twos = twosBox.checked), draw()) });
  const draw = (from) => {
    row.replaceChildren(
      ...Array.from({ length: bits }, (_, i) => {
        const place = bits - 1 - i;
        const on = (value >> place) & 1;
        const weight = twos && place === bits - 1 ? -(2 ** place) : 2 ** place;
        return h('button', { type: 'button', class: `bit${on ? ' on' : ''}`, 'aria-pressed': String(!!on), title: `Worth ${weight}`, onclick: () => ((value ^= 1 << place), draw()) }, h('span', { class: 'bit-place' }, String(weight)), h('b', {}, String(on)));
      }),
    );
    const d = twos ? signed(value, bits) : value;
    if (from !== 'den') den.value = String(d);
    if (from !== 'bin') bi.value = bin(value, bits);
    if (from !== 'hex') hx.value = hex(value, bits);
    const parts = Array.from({ length: bits }, (_, i) => bits - 1 - i).filter((p) => (value >> p) & 1).map((p) => (twos && p === bits - 1 ? `(−${2 ** p})` : String(2 ** p)));
    note.textContent = `${parts.length ? parts.join(' + ') : '0'} = ${d}. Range with ${bits} bits: ${twos ? `${-(2 ** (bits - 1))} to ${2 ** (bits - 1) - 1}` : `0 to ${2 ** bits - 1}`}.`;
  };
  den.oninput = () => {
    const n = Number(den.value);
    const lo = twos ? -(2 ** (bits - 1)) : 0;
    const hi = twos ? 2 ** (bits - 1) - 1 : 2 ** bits - 1;
    if (!/^-?\d+$/.test(den.value.trim()) || n < lo || n > hi) return (note.textContent = `Type a whole number from ${lo} to ${hi}.`);
    value = (n + 2 ** bits) % 2 ** bits;
    draw('den');
  };
  bi.oninput = () => {
    const t = bi.value.replace(/\s/g, '');
    if (!/^[01]+$/.test(t) || t.length > bits) return (note.textContent = `Only 0s and 1s, up to ${bits} of them.`);
    value = parseInt(t, 2);
    draw('bin');
  };
  hx.oninput = () => {
    const t = hx.value.trim();
    if (!/^[0-9a-f]+$/i.test(t) || parseInt(t, 16) >= 2 ** bits) return (note.textContent = `Hex digits 0-9 and A-F, up to ${hex(2 ** bits - 1, bits)}.`);
    value = parseInt(t, 16);
    draw('hex');
  };
  draw();
  return panel(
    '🔁 Convert and flip bits',
    h('div', { class: 'row' }, sizeSel, h('label', { class: 'inline' }, twosBox, " Negative numbers (two's complement)")),
    row,
    h('div', { class: 'three' }, h('label', {}, 'Denary', den), h('label', {}, 'Binary', bi), h('label', {}, 'Hex', hx)),
    note,
    h('p', { class: 'muted small' }, "Each hex digit is 4 bits: 1111 = F, 1010 = A. In two's complement the left bit is worth a negative amount."),
  );
}

function adder() {
  const a = h('input', { class: 'mono', value: '01101101', 'aria-label': 'First binary number' });
  const b = h('input', { class: 'mono', value: '01011011', 'aria-label': 'Second binary number' });
  const out = h('div', {});
  const draw = () => {
    const x = a.value.replace(/\s/g, '');
    const y = b.value.replace(/\s/g, '');
    if (!/^[01]{1,8}$/.test(x) || !/^[01]{1,8}$/.test(y)) return out.replaceChildren(h('p', { class: 'error small' }, 'Type two binary numbers of up to 8 bits.'));
    const A = parseInt(x, 2);
    const B = parseInt(y, 2);
    let carry = 0;
    const carries = [];
    for (let i = 0; i < 8; i++) {
      carries[7 - i] = carry;
      const s = ((A >> i) & 1) + ((B >> i) & 1) + carry;
      carry = s >> 1;
    }
    const sum = A + B;
    const cell = (t, cls = '') => h('td', { class: cls }, t);
    out.replaceChildren(
      h(
        'table',
        { class: 'add-table mono' },
        h('tr', { class: 'muted small' }, cell(carry ? '1' : ''), carries.map((c) => cell(c ? '1' : ''))),
        h('tr', {}, cell(''), [...bin(A)].map((d) => cell(d))),
        h('tr', {}, cell('+'), [...bin(B)].map((d) => cell(d))),
        h('tr', { class: 'sum' }, cell(sum > 255 ? '1' : '', sum > 255 ? 'overflow' : ''), [...bin(sum & 255)].map((d) => cell(d))),
      ),
      h('p', {}, `${A} + ${B} = ${sum}`, sum > 255 ? h('span', { class: 'error' }, ` ⚠ Overflow: ${sum} needs 9 bits, so an 8-bit answer shows ${sum & 255}.`) : ''),
      h('p', { class: 'muted small' }, 'Rules: 0+0=0 · 0+1=1 · 1+1=0 carry 1 · 1+1+1=1 carry 1. The small row shows the carries.'),
    );
  };
  a.oninput = b.oninput = draw;
  draw();
  return panel('➕ Binary addition', h('div', { class: 'two' }, a, b), out);
}

function shifter() {
  const n = h('input', { class: 'mono', value: '00010110', 'aria-label': 'Binary number' });
  const out = h('div', {});
  const draw = () => {
    const t = n.value.replace(/\s/g, '');
    if (!/^[01]{1,8}$/.test(t)) return out.replaceChildren(h('p', { class: 'error small' }, 'Up to 8 bits.'));
    const v = parseInt(t, 2);
    out.replaceChildren(
      h('p', { class: 'mono' }, `${bin(v)} = ${v}`),
      h('p', { class: 'mono' }, `Left shift 1:  ${bin(v << 1)} = ${(v << 1) & 255}`, (v << 1) > 255 ? h('span', { class: 'error' }, '  (a 1 fell off: wrong answer)') : '  (× 2)'),
      h('p', { class: 'mono' }, `Right shift 1: ${bin(v >> 1)} = ${v >> 1}`, v & 1 ? h('span', { class: 'muted' }, '  (÷ 2, the remainder is lost)') : '  (÷ 2)'),
      h('p', { class: 'mono' }, `Left shift 2:  ${bin(v << 2)} = ${(v << 2) & 255}`, (v << 2) > 255 ? h('span', { class: 'error' }, '  (bits lost)') : '  (× 4)'),
    );
  };
  n.oninput = draw;
  draw();
  return panel('↔ Binary shifts', n, out);
}

const DRILLS = [
  ['Binary → denary', () => { const v = rand(1, 255); return [bin(v), String(v)]; }],
  ['Denary → binary', () => { const v = rand(1, 255); return [String(v), bin(v)]; }],
  ['Hex → denary', () => { const v = rand(1, 255); return [hex(v), String(v)]; }],
  ['Denary → hex', () => { const v = rand(1, 255); return [String(v), hex(v)]; }],
  ['Binary → hex', () => { const v = rand(1, 255); return [bin(v), hex(v)]; }],
];

function drill() {
  const kinds = DRILLS.map(([name]) => h('label', { class: 'inline chip' }, h('input', { type: 'checkbox', checked: true }), ' ', name));
  const box = h('div', {});
  const start = () => {
    const on = DRILLS.filter((_, i) => kinds[i].querySelector('input').checked);
    if (!on.length) return;
    let score = 0;
    let left = 60;
    let ans = '';
    const q = h('p', { class: 'drill-q mono' });
    const label = h('p', { class: 'muted small' });
    const inp = h('input', { class: 'mono', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': 'Your answer' });
    const status = h('p', { role: 'status' });
    const next = () => {
      const [name, make] = on[rand(0, on.length - 1)];
      const [shown, right] = make();
      ans = right;
      label.textContent = name;
      q.textContent = shown;
      inp.value = '';
      inp.focus();
    };
    const norm = (s) => s.trim().toUpperCase().replace(/^0+(?=.)/, '');
    inp.oninput = () => {
      if (norm(inp.value) === norm(ans)) {
        score++;
        status.textContent = `✓ ${score}`;
        next();
      }
    };
    const timer = h('b', {}, '60');
    box.replaceChildren(h('div', { class: 'row spread' }, h('span', {}, '⏱ ', timer, ' s'), h('span', {}, 'Score: ', status)), label, q, inp, h('button', { class: 'btn small', type: 'button', onclick: next }, 'Skip'));
    next();
    const t = setInterval(() => {
      if (!box.isConnected) return clearInterval(t);
      timer.textContent = String(--left);
      if (left <= 0) {
        clearInterval(t);
        const b = best('bases_drill', score);
        box.replaceChildren(h('h3', {}, `⏱ Time! ${score} right`), h('p', {}, `Your best on this device: ${b}`), h('button', { class: 'btn primary', type: 'button', onclick: start }, 'Again'));
      }
    }, 1000);
  };
  box.replaceChildren(h('p', { class: 'muted' }, `60 seconds: as many as you can. Your best: ${best('bases_drill')}`), h('button', { class: 'btn primary', type: 'button', onclick: start }, '▶ Start'));
  return panel('⏱ Drill', h('div', { class: 'chip-row' }, kinds), box);
}

export function lab() {
  return labTabs([
    ['Convert', converter],
    ['Add', adder],
    ['Shift', shifter],
    ['Drill', drill],
  ]);
}

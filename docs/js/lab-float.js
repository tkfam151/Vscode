// 🔬 Floating point: see a number's sign, exponent and mantissa bits, find out why 0.1 + 0.2 isn't
// 0.3, and work with the exam-style mantissa and exponent in two's complement.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

/** The exact decimal value a double holds (e.g. 0.1 → 0.1000000000000000055511151231257827…). */
export function exactDecimal(x) {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const dv = new DataView(new ArrayBuffer(8));
  dv.setFloat64(0, x);
  const hi = dv.getUint32(0);
  const lo = dv.getUint32(4);
  const sign = hi >>> 31 ? '-' : '';
  const expBits = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let e;
  if (expBits === 0) e = -1074;
  else (mant |= 1n << 52n), (e = expBits - 1075);
  if (e >= 0) return sign + (mant << BigInt(e)).toString();
  const digits = (mant * 5n ** BigInt(-e)).toString().padStart(-e + 1, '0');
  const int = digits.slice(0, digits.length + e) || '0';
  const frac = digits.slice(digits.length + e).replace(/0+$/, '');
  return sign + int + (frac ? '.' + frac : '');
}

/** A float32's bits as { sign, exponent, mantissa } strings. */
export function float32Bits(x) {
  const dv = new DataView(new ArrayBuffer(4));
  dv.setFloat32(0, x);
  const b = dv.getUint32(0).toString(2).padStart(32, '0');
  return { sign: b[0], exponent: b.slice(1, 9), mantissa: b.slice(9) };
}
const fromBits = (bits) => {
  const dv = new DataView(new ArrayBuffer(4));
  dv.setUint32(0, parseInt(bits, 2) >>> 0);
  return dv.getFloat32(0);
};

/** Exam style: mantissa and exponent as two's complement bit strings; the binary point follows the mantissa's first bit. */
export function examValue(mBits, eBits) {
  const twos = (s) => parseInt(s, 2) - (s[0] === '1' ? 2 ** s.length : 0);
  const m = twos(mBits) / 2 ** (mBits.length - 1);
  const e = twos(eBits);
  return { m, e, value: m * 2 ** e, normalised: mBits[0] !== mBits[1] };
}

function ieeeTab() {
  const input = h('input', { value: '6.75', 'aria-label': 'A number', style: 'width:160px' });
  const out = h('div', {});
  let bits = '';
  const draw = (fromInput = true) => {
    if (fromInput) {
      const x = Number(input.value);
      const f = float32Bits(Number.isNaN(x) ? 0 : x);
      bits = f.sign + f.exponent + f.mantissa;
    }
    const v = fromBits(bits);
    const expV = parseInt(bits.slice(1, 9), 2);
    const cell = (i, kind) => h('button', { type: 'button', class: `fbit ${kind}${bits[i] === '1' ? ' on' : ''}`, title: `Bit ${31 - i}`, onclick: () => ((bits = bits.slice(0, i) + (bits[i] === '1' ? '0' : '1') + bits.slice(i + 1)), (input.value = String(fromBits(bits))), draw(false)) }, bits[i]);
    out.replaceChildren(
      h('div', { class: 'fbits' }, cell(0, 'sign'), h('span', { class: 'fgap' }), [...Array(8)].map((_, i) => cell(1 + i, 'exp')), h('span', { class: 'fgap' }), [...Array(23)].map((_, i) => cell(9 + i, 'man'))),
      h('div', { class: 'fkey small' }, h('span', { class: 'sign' }, 'sign'), h('span', { class: 'exp' }, `exponent ${expV} − 127 = ${expV - 127}`), h('span', { class: 'man' }, 'mantissa (fraction after an invisible 1.)')),
      h('p', {}, h('b', {}, `${bits[0] === '1' ? '−' : '+'} 1.${bits.slice(9).replace(/0+$/, '') || '0'} × 2^${expV - 127}`), ` = ${v}`),
      h('p', { class: 'small muted' }, `Stored exactly as ${exactDecimal(v)}. Click any bit to flip it.`),
      Number(input.value) !== v && h('p', { class: 'small error' }, `You typed ${input.value}, but 32 bits can only get as close as ${v}.`),
    );
  };
  input.addEventListener('input', () => draw());
  draw();
  return panel('A 32-bit float (IEEE 754)', h('label', {}, 'Number ', input), out, h('div', { class: 'row' }, ['6.75', '0.1', '-2.5', '1e-40', '16777217', '3.14159'].map((n) => h('button', { class: 'btn small', type: 'button', onclick: () => ((input.value = n), draw()) }, n))));
}

function sumTab() {
  const a = h('input', { value: '0.1', 'aria-label': 'First number', style: 'width:110px' });
  const b = h('input', { value: '0.2', 'aria-label': 'Second number', style: 'width:110px' });
  const out = h('div', {});
  const draw = () => {
    const x = Number(a.value);
    const y = Number(b.value);
    const s = x + y;
    const exp = Number((x + y).toPrecision(12));
    out.replaceChildren(
      h('table', { class: 'grid-table small' },
        h('tr', {}, h('th', {}, a.value), h('td', { class: 'mono' }, exactDecimal(x))),
        h('tr', {}, h('th', {}, b.value), h('td', { class: 'mono' }, exactDecimal(y))),
        h('tr', {}, h('th', {}, 'Sum'), h('td', { class: 'mono' }, exactDecimal(s))),
        h('tr', {}, h('th', {}, String(exp)), h('td', { class: 'mono' }, exactDecimal(exp)))),
      h('p', { class: s === exp ? 'ok-line' : 'error' }, s === exp ? `✓ In Python, ${a.value} + ${b.value} == ${exp} is True.` : `✗ Python prints ${s}, so ${a.value} + ${b.value} == ${exp} is False. Numbers like 0.1 never end in binary (like ⅓ in decimal), so a tiny bit is lost.`),
      h('p', { class: 'small muted' }, 'So never test floats with ==. Use round(x, 2) == 0.3, math.isclose(x, 0.3), or count money in whole pennies.'),
    );
  };
  [a, b].forEach((x) => x.addEventListener('input', draw));
  draw();
  return panel('Why 0.1 + 0.2 ≠ 0.3', h('div', { class: 'row' }, a, h('span', {}, '+'), b), out);
}

function examTab() {
  let m = '01101000';
  let e = '0011';
  const out = h('div', {});
  const draw = () => {
    const r = examValue(m, e);
    const cell = (s, i, set) => h('button', { type: 'button', class: `fbit${s[i] === '1' ? ' on' : ''}`, onclick: () => set(s.slice(0, i) + (s[i] === '1' ? '0' : '1') + s.slice(i + 1)) }, s[i]);
    const place = (i) => (i === 0 ? '−1' : `1/${2 ** i}`);
    out.replaceChildren(
      h('div', { class: 'row' },
        h('div', {}, h('p', { class: 'small' }, 'Mantissa (8 bits)'), h('div', { class: 'fbits' }, [...m].map((_, i) => h('span', { class: 'bit-col' }, h('span', { class: 'muted small' }, place(i)), cell(m, i, (v) => ((m = v), draw()))))), h('span', { class: 'small muted' }, 'binary point after the first bit')),
        h('div', {}, h('p', { class: 'small' }, 'Exponent (4 bits)'), h('div', { class: 'fbits' }, [...e].map((_, i) => h('span', { class: 'bit-col' }, h('span', { class: 'muted small' }, i === 0 ? '−8' : String(2 ** (3 - i))), cell(e, i, (v) => ((e = v), draw()))))))),
      h('p', {}, `Mantissa = ${r.m}, exponent = ${r.e}, so the value is ${r.m} × 2^${r.e} = `, h('b', {}, String(r.value))),
      h('p', { class: r.normalised ? 'ok-line' : 'error' }, r.normalised ? '✓ Normalised: the first two mantissa bits are different, so no precision is wasted.' : '✗ Not normalised: the first two bits are the same. Shift the mantissa left and take 1 off the exponent.'),
      !r.normalised && /[01]/.test(m) && m !== '00000000' && h('button', { class: 'btn small', type: 'button', onclick: () => {
        const ex = parseInt(e, 2) - (e[0] === '1' ? 16 : 0);
        if (ex <= -8) return;
        m = m.slice(1) + '0';
        e = ((ex - 1) & 15).toString(2).padStart(4, '0');
        draw();
      } }, 'Normalise one step'),
    );
  };
  draw();
  return panel('Exam style: mantissa and exponent', out, h('p', { class: 'small muted' }, 'A longer mantissa gives more precision; a longer exponent gives a bigger range.'));
}

export function lab() {
  return labTabs([
    ['32-bit float', ieeeTab],
    ['0.1 + 0.2', sumTab],
    ['Mantissa & exponent', examTab],
  ]);
}

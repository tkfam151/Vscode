// 🛡 Error detection: parity bits, checksums and check digits, and a Hamming (7,4) code that finds
// and fixes a flipped bit. Flip bits "on the wire" and see what the receiver can tell.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

const bitBtn = (b, onclick, extra = '') => h('button', { type: 'button', class: `bit${b ? ' on' : ''}${extra ? ' ' + extra : ''}`, onclick, 'aria-pressed': String(!!b) }, String(b));

/** The parity bit for some bits: even parity makes the count of 1s even. */
export const parityBit = (bits, even = true) => (bits.reduce((a, b) => a + b, 0) % 2) ^ (even ? 0 : 1);

/** Hamming (7,4): data d1..d4 -> [p1, p2, d1, p4, d2, d3, d4]. */
export function hammingEncode([d1, d2, d3, d4]) {
  const p1 = d1 ^ d2 ^ d4;
  const p2 = d1 ^ d3 ^ d4;
  const p4 = d2 ^ d3 ^ d4;
  return [p1, p2, d1, p4, d2, d3, d4];
}
/** The position (1 to 7) of a single flipped bit, or 0 when the checks all pass. */
export function hammingSyndrome(c) {
  const s1 = c[0] ^ c[2] ^ c[4] ^ c[6];
  const s2 = c[1] ^ c[2] ^ c[5] ^ c[6];
  const s4 = c[3] ^ c[4] ^ c[5] ^ c[6];
  return s1 + s2 * 2 + s4 * 4;
}
/** ISBN-13 check digit for the first 12 digits. */
export function isbnCheck(twelve) {
  const d = String(twelve).replace(/\D/g, '').slice(0, 12).split('').map(Number);
  if (d.length < 12) return null;
  const sum = d.reduce((a, x, i) => a + x * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

function parityTab() {
  let data = [1, 0, 1, 1, 0, 0, 1];
  let even = true;
  let wire = null;
  const out = h('div', {});
  const draw = () => {
    const p = parityBit(data, even);
    const sent = [...data, p];
    const got = wire || sent;
    const flips = got.filter((b, i) => b !== sent[i]).length;
    const ok = parityBit(got.slice(0, 7), even) === got[7];
    out.replaceChildren(
      h('div', { class: 'row' }, h('label', { class: 'small inline' }, h('input', { type: 'radio', name: 'par', checked: even, onchange: () => ((even = true), (wire = null), draw()) }), ' Even parity'), h('label', { class: 'small inline' }, h('input', { type: 'radio', name: 'par', checked: !even, onchange: () => ((even = false), (wire = null), draw()) }), ' Odd parity')),
      h('p', { class: 'small' }, '1. The data (click to change):'),
      h('div', { class: 'bits' }, data.map((b, i) => bitBtn(b, () => ((data[i] ^= 1), (wire = null), draw()))), h('span', { class: 'bit-plus' }, '+'), bitBtn(p, null, 'parity')),
      h('p', { class: 'small muted' }, `${data.filter(Boolean).length} ones in the data, so the parity bit is ${p} to make the total ${even ? 'even' : 'odd'}.`),
      h('p', { class: 'small' }, '2. On the wire, noise can flip bits. Click a bit to flip it:'),
      h('div', { class: 'bits' }, got.map((b, i) => bitBtn(b, () => ((wire = [...got]), (wire[i] ^= 1), draw()), (b !== sent[i] ? 'flipped' : '') + (i === 7 ? ' parity' : '')))),
      h('p', { class: ok ? 'ok-line' : 'error' }, ok ? (flips ? `✓ The receiver thinks it's fine, but ${flips} bits flipped. Parity can't see an even number of flips.` : '✓ Parity checks out. Nothing flipped.') : `✗ Parity is wrong: the receiver knows something flipped (${flips} bit${flips === 1 ? '' : 's'}) and asks for it again. It can't tell which bit.`),
      wire && h('button', { class: 'btn small', type: 'button', onclick: () => ((wire = null), draw()) }, 'Send again'),
    );
  };
  draw();
  return panel('Parity bits', out);
}

function checksumTab() {
  const msg = h('input', { value: 'HELLO', maxlength: 24, 'aria-label': 'Message' });
  const recv = h('input', { value: 'HELLO', maxlength: 24, 'aria-label': 'Received message' });
  const out = h('div', {});
  const sum = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 256;
  const isbn = h('input', { value: '978014300723', maxlength: 17, 'aria-label': 'First 12 digits of an ISBN' });
  const isbnOut = h('p', { class: 'small' });
  const draw = () => {
    const a = sum(msg.value);
    const b = sum(recv.value);
    out.replaceChildren(
      h('p', { class: 'small' }, 'Codes: ', [...msg.value].map((c) => `${c}=${c.charCodeAt(0)}`).join(' + '), ` = ${[...msg.value].reduce((x, c) => x + c.charCodeAt(0), 0)}, and mod 256 the checksum is `, h('b', {}, String(a))),
      h('p', { class: b === a ? 'ok-line' : 'error' }, b === a ? (recv.value === msg.value ? '✓ The checksums match.' : '✓ The checksums match, but the message changed! Swapped or balancing changes can slip through.') : `✗ The receiver works out ${b}, not ${a}, so the message was damaged.`),
    );
    const d = isbnCheck(isbn.value);
    isbnOut.textContent = d == null ? 'Type the first 12 digits.' : `Check digit: ${d}, so the full ISBN is ${isbn.value.replace(/\D/g, '').slice(0, 12)}${d}. Each digit is times 1 or 3, then 10 minus the last digit of the total.`;
  };
  [msg, recv, isbn].forEach((x) => x.addEventListener('input', draw));
  msg.addEventListener('input', () => ((recv.value = msg.value), draw()));
  draw();
  return h('div', {}, panel('Checksum', h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Sent ', msg), h('label', { class: 'grow' }, 'Received (change a letter) ', recv)), out), panel('Check digits (ISBN-13)', h('label', {}, 'First 12 digits ', isbn), isbnOut));
}

function hammingTab() {
  let data = [1, 0, 1, 1];
  let wire = null;
  const out = h('div', {});
  const names = ['p1', 'p2', 'd1', 'p4', 'd2', 'd3', 'd4'];
  const draw = () => {
    const code = hammingEncode(data);
    const got = wire || code;
    const s = hammingSyndrome(got);
    const fixed = [...got];
    if (s) fixed[s - 1] ^= 1;
    const flips = got.filter((b, i) => b !== code[i]).length;
    out.replaceChildren(
      h('p', { class: 'small' }, '1. Four data bits (click to change):'),
      h('div', { class: 'bits' }, data.map((b, i) => bitBtn(b, () => ((data[i] ^= 1), (wire = null), draw())))),
      h('p', { class: 'small' }, '2. Sent as 7 bits. Parity bits sit at positions 1, 2 and 4. Click one to flip it on the wire:'),
      h('div', { class: 'bits' }, got.map((b, i) => h('span', { class: 'bit-col' }, h('span', { class: 'muted small' }, `${i + 1} ${names[i]}`), bitBtn(b, () => ((wire = [...got]), (wire[i] ^= 1), draw()), (b !== code[i] ? 'flipped' : '') + (names[i][0] === 'p' ? ' parity' : ''))))),
      h('p', { class: 'small muted' }, 'p1 checks 1,3,5,7 · p2 checks 2,3,6,7 · p4 checks 4,5,6,7. The checks that fail add up to the flipped position.'),
      h('p', { class: s ? (flips === 1 ? 'ok-line' : 'error') : 'ok-line' }, !s ? (flips ? `The checks pass, but ${flips} bits flipped: too many for Hamming (7,4).` : '✓ All three checks pass.') : flips === 1 ? `Checks failing add up to ${s}: bit ${s} (${names[s - 1]}) flipped. Fixed: ${fixed.join('')}, data ${[fixed[2], fixed[4], fixed[5], fixed[6]].join('')}. ✓` : `The checks point at bit ${s}, but ${flips} bits flipped, so the "fix" is wrong. Hamming (7,4) fixes one flip only.`),
      wire && h('button', { class: 'btn small', type: 'button', onclick: () => ((wire = null), draw()) }, 'Send again'),
    );
  };
  draw();
  return panel('Hamming code: find and fix', out);
}

export function lab() {
  return labTabs([
    ['Parity', parityTab],
    ['Checksums & check digits', checksumTab],
    ['Hamming code', hammingTab],
  ]);
}

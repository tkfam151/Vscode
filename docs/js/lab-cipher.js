// 🔐 Ciphers and security: Caesar and Vigenère, cracking by letter counts, password strength and hashing.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const shiftChar = (c, k) => {
  const up = c.toUpperCase();
  const i = A.indexOf(up);
  if (i < 0) return c;
  const out = A[(i + k + 26 * 10) % 26];
  return c === up ? out : out.toLowerCase();
};
export const caesar = (t, k) => [...t].map((c) => shiftChar(c, k)).join('');
export function vigenere(t, key, dir = 1) {
  const ks = [...key.toUpperCase()].filter((c) => A.includes(c)).map((c) => A.indexOf(c));
  if (!ks.length) return t;
  let j = 0;
  return [...t].map((c) => (A.includes(c.toUpperCase()) ? shiftChar(c, dir * ks[j++ % ks.length]) : c)).join('');
}
// how often each letter is used in English, in %
const EN = [8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.77, 4.0, 2.4, 6.7, 7.5, 1.9, 0.095, 6.0, 6.3, 9.1, 2.8, 0.98, 2.4, 0.15, 2.0, 0.074];
const counts = (t) => {
  const c = Array(26).fill(0);
  for (const ch of t.toUpperCase()) if (A.includes(ch)) c[A.indexOf(ch)]++;
  return c;
};
/** Lower = more like English. */
const chi = (t) => {
  const c = counts(t);
  const n = c.reduce((a, b) => a + b, 0) || 1;
  return c.reduce((s, x, i) => s + (x - (n * EN[i]) / 100) ** 2 / ((n * EN[i]) / 100), 0);
};

function caesarPanel() {
  const text = h('textarea', { rows: 3, 'aria-label': 'Message' }, 'Meet me by the computer lab at lunch');
  const key = h('input', { type: 'range', min: 0, max: 25, value: 3, 'aria-label': 'Shift' });
  const keyN = h('b', {}, '3');
  const strips = h('div', { class: 'ci-strips mono' });
  const out = h('textarea', { rows: 3, readonly: true, 'aria-label': 'Result' });
  let dir = 1;
  const draw = () => {
    const k = Number(key.value);
    keyN.textContent = String(k);
    strips.replaceChildren(h('div', {}, A), h('div', { class: 'ci-to' }, caesar(A, k)));
    out.value = caesar(text.value, dir * k);
  };
  text.oninput = key.oninput = draw;
  const mode = h('div', { class: 'row' }, h('label', { class: 'inline' }, h('input', { type: 'radio', name: 'cdir', checked: true, onchange: () => ((dir = 1), draw()) }), ' Encrypt'), h('label', { class: 'inline' }, h('input', { type: 'radio', name: 'cdir', onchange: () => ((dir = -1), draw()) }), ' Decrypt'));
  draw();
  return panel('🔄 Caesar cipher', mode, text, h('label', {}, 'Shift: ', keyN, key), strips, out, h('p', { class: 'muted small' }, 'Each letter moves the same number of places along the alphabet. There are only 25 keys, so it is easy to crack: try the Crack tab.'));
}

function vigPanel() {
  const text = h('textarea', { rows: 3, 'aria-label': 'Message' }, 'Attack at dawn');
  const key = h('input', { value: 'LEMON', 'aria-label': 'Keyword' });
  const out = h('textarea', { rows: 3, readonly: true, 'aria-label': 'Result' });
  const steps = h('div', { class: 'table-wrap' });
  let dir = 1;
  const draw = () => {
    out.value = vigenere(text.value, key.value, dir);
    const ks = [...key.value.toUpperCase()].filter((c) => A.includes(c));
    let j = 0;
    const letters = [...text.value].filter((c) => A.includes(c.toUpperCase())).slice(0, 16);
    steps.replaceChildren(
      ks.length
        ? h(
            'table',
            { class: 'grid-table small mono' },
            h('tr', {}, h('th', {}, 'Letter'), letters.map((c) => h('td', {}, c.toUpperCase()))),
            h('tr', {}, h('th', {}, 'Key'), letters.map(() => h('td', {}, ks[j++ % ks.length]))),
            h('tr', {}, h('th', {}, 'Shift'), letters.map((_, i) => h('td', {}, String(A.indexOf(ks[i % ks.length]))))),
            h('tr', {}, h('th', {}, 'Result'), [...vigenere(letters.join(''), key.value, dir)].map((c) => h('td', {}, h('b', {}, c.toUpperCase())))),
          )
        : h('p', { class: 'muted small' }, 'Type a keyword of letters.'),
    );
  };
  text.oninput = key.oninput = draw;
  draw();
  return panel(
    '🔑 Vigenère cipher',
    h('div', { class: 'row' }, h('label', { class: 'inline' }, h('input', { type: 'radio', name: 'vdir', checked: true, onchange: () => ((dir = 1), draw()) }), ' Encrypt'), h('label', { class: 'inline' }, h('input', { type: 'radio', name: 'vdir', onchange: () => ((dir = -1), draw()) }), ' Decrypt')),
    text,
    h('label', {}, 'Keyword', key),
    out,
    steps,
    h('p', { class: 'muted small' }, 'Each letter of the keyword gives a different shift (A = 0, B = 1 …), so the same letter can become different letters. Much harder to crack by counting letters.'),
  );
}

function crackPanel() {
  const text = h('textarea', { rows: 4, 'aria-label': 'Secret message' }, caesar('The quick brown fox jumps over the lazy dog while the students write their first program in Python', 7));
  const chart = h('div', { class: 'ci-chart' });
  const tries = h('div', { class: 'table-wrap' });
  const draw = () => {
    const c = counts(text.value);
    const n = c.reduce((a, b) => a + b, 0) || 1;
    chart.replaceChildren(...A.split('').map((L, i) => h('div', { class: 'ci-col', title: `${L}: ${c[i]}` }, h('div', { class: 'ci-bar', style: `height:${(c[i] / n) * 400}px` }), h('div', { class: 'ci-en', style: `height:${EN[i] * 4}px` }), h('span', {}, L))));
    const all = Array.from({ length: 26 }, (_, k) => ({ k, t: caesar(text.value, -k), s: chi(caesar(text.value, -k)) })).sort((x, y) => x.s - y.s);
    tries.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Shift'), h('th', {}, 'Message'), h('th', {}, 'English score')), all.slice(0, 8).map((r, i) => h('tr', { class: i === 0 ? 'ci-best' : '' }, h('td', {}, String(r.k)), h('td', {}, r.t.slice(0, 80)), h('td', {}, i === 0 ? '⭐ best' : Math.round(r.s).toString())))));
  };
  text.oninput = draw;
  draw();
  return panel('🕵 Crack a Caesar cipher', text, h('p', { class: 'muted small' }, 'Blue: letters in the message. Grey: how often each letter is used in English. The most common letter is often E, so the shift lines them up.'), chart, h('p', {}, 'All 26 shifts, most English-looking first (brute force):'), tries);
}

const COMMON = ['123456', 'password', '123456789', 'qwerty', '12345678', '111111', '123123', 'abc123', 'password1', 'iloveyou', 'admin', 'welcome', 'monkey', 'football', 'letmein', 'dragon', 'sunshine', 'princess', 'qwerty123', '000000'];
function passwordPanel() {
  const pw = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Try a made-up password (never a real one)', 'aria-label': 'Password to test' });
  const out = h('div', {});
  const draw = () => {
    const p = pw.value;
    if (!p) return out.replaceChildren(h('p', { class: 'muted' }, 'Type something to test.'));
    const sets = [[/[a-z]/, 26, 'lower case'], [/[A-Z]/, 26, 'capitals'], [/[0-9]/, 10, 'digits'], [/[^a-zA-Z0-9]/, 33, 'symbols']];
    const pool = sets.filter(([r]) => r.test(p)).reduce((s, [, n]) => s + n, 0);
    const combos = pool ** p.length;
    const secs = combos / 2 / 1e10; // 10 billion guesses a second, found halfway on average
    const human = (s) => (s < 1 ? 'less than a second' : s < 3600 ? `${Math.round(s / 60) || 1} minute(s)` : s < 86400 * 365 ? `${Math.round(s / 86400) || 1} day(s)` : s < 1e9 * 86400 * 365 ? `${Math.round(s / 86400 / 365).toLocaleString()} years` : 'billions of years');
    const common = COMMON.includes(p.toLowerCase());
    const level = common ? 0 : secs < 3600 ? 1 : secs < 86400 * 365 ? 2 : secs < 1e6 * 86400 * 365 ? 3 : 4;
    out.replaceChildren(
      h('div', { class: `pw-meter l${level}` }, h('div', {})),
      h('p', {}, h('b', {}, ['Very weak', 'Weak', 'OK', 'Strong', 'Very strong'][level]), common ? ' – this is one of the most used passwords, guessed instantly from a list.' : ''),
      h('p', { class: 'small' }, `Characters used: ${sets.filter(([r]) => r.test(p)).map(([, , n]) => n).join(', ')} → ${pool} possible characters, ${p.length} long → ${pool}^${p.length} ≈ ${combos.toExponential(2)} passwords to try.`),
      h('p', { class: 'small' }, `A computer trying 10 billion a second would need about ${common ? 'no time' : human(secs)} (brute force).`),
      h('p', { class: 'muted small' }, 'Longer beats complicated: three random words like "cloud-tiger-pencil" are strong and easy to remember.'),
    );
  };
  pw.oninput = draw;
  draw();
  return panel('🔒 Password strength', pw, out);
}

function hashPanel() {
  const a = h('input', { value: 'hello', 'aria-label': 'Text to hash' });
  const b = h('input', { value: 'Hello', 'aria-label': 'Second text' });
  const out = h('div', { class: 'mono small' });
  const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  const draw = async () => {
    try {
      const [x, y] = await Promise.all([hash(a.value), hash(b.value)]);
      const diff = [...x].filter((c, i) => c !== y[i]).length;
      out.replaceChildren(h('p', {}, h('b', {}, 'A: '), x), h('p', {}, h('b', {}, 'B: '), [...y].map((c, i) => (c === x[i] ? c : h('mark', {}, c)))), h('p', { class: 'muted' }, `${diff} of 64 hex digits are different.`));
    } catch {
      out.textContent = 'Hashing needs a secure (https) page.';
    }
  };
  a.oninput = b.oninput = draw;
  draw();
  return panel('#️⃣ Hashing (SHA-256)', h('div', { class: 'two' }, a, b), out, h('p', { class: 'muted small' }, 'A hash is a fingerprint: the same text always gives the same hash, a tiny change gives a completely different one, and you cannot turn a hash back into the text. Websites store the hash of your password, not the password.'));
}

export function lab() {
  return labTabs([
    ['Caesar', caesarPanel],
    ['Vigenère', vigPanel],
    ['Crack', crackPanel],
    ['Passwords', passwordPanel],
    ['Hashing', hashPanel],
  ]);
}

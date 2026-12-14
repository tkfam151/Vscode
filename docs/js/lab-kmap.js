// 🧮 Boolean algebra and Karnaugh maps: type an expression (or click the map), see its truth table,
// the K-map with the groups circled, and the simplest sum of products. Laws on a cheat sheet.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { press } from './keys.js';

/** Parses A.B + NOT C, A AND (B OR C)', A ⊕ B … into a function of the variables. */
export function parseBool(src) {
  const toks = String(src).toUpperCase().replace(/\bAND\b/g, '.').replace(/\bOR\b/g, '+').replace(/\bXOR\b/g, '^').replace(/\bNOT\b/g, '!').replace(/[·∧&*]/g, '.').replace(/[∨|]/g, '+').replace(/[⊕]/g, '^').replace(/[¬~]/g, '!').match(/[A-D01]|[.+^!'()]/g) || [];
  if (/[^A-D01.+^!'()\s]/.test(String(src).toUpperCase().replace(/\b(AND|OR|XOR|NOT)\b/g, '').replace(/[·∧&*∨|⊕¬~]/g, ''))) throw new Error('Use the letters A to D, AND (.), OR (+), NOT (! or \') and brackets.');
  let i = 0;
  const peek = () => toks[i];
  const post = (f) => {
    while (peek() === "'") i++, (f = ((g) => (v) => !g(v))(f));
    return f;
  };
  const atom = () => {
    const t = toks[i++];
    if (t === '!') {
      const f = atom();
      return (v) => !f(v);
    }
    if (t === '(') {
      const f = or();
      if (toks[i++] !== ')') throw new Error('A bracket is missing.');
      return post(f);
    }
    if (t === '0' || t === '1') return post(() => t === '1');
    if (/[A-D]/.test(t || '')) return post((v) => v[t]);
    throw new Error(t ? `Didn't expect “${t}”.` : 'The expression ends too soon.');
  };
  const and = () => {
    let f = atom();
    while (peek() === '.' || /[A-D01(!]/.test(peek() || '')) {
      if (peek() === '.') i++;
      const a = f;
      const b = atom();
      f = (v) => a(v) && b(v);
    }
    return f;
  };
  const xor = () => {
    let f = and();
    while (peek() === '^') {
      i++;
      const a = f;
      const b = and();
      f = (v) => a(v) !== b(v);
    }
    return f;
  };
  const or = () => {
    let f = xor();
    while (peek() === '+') {
      i++;
      const a = f;
      const b = xor();
      f = (v) => a(v) || b(v);
    }
    return f;
  };
  if (!toks.length) throw new Error('Type an expression.');
  const f = or();
  if (i < toks.length) throw new Error(`Didn't expect “${toks[i]}”.`);
  const vars = [...new Set(toks.filter((t) => /[A-D]/.test(t)))].sort();
  return { f, vars };
}

/** Minterm numbers (bit order: first variable is the highest bit) where f is true. */
export const minterms = (f, vars) => Array.from({ length: 2 ** vars.length }, (_, m) => m).filter((m) => f(Object.fromEntries(vars.map((x, j) => [x, !!((m >> (vars.length - 1 - j)) & 1)]))));

/** Quine–McCluskey with a small cover search: the simplest sum of products as implicant strings like "1-0". */
export function simplify(ms, n) {
  if (!ms.length) return [];
  if (ms.length === 2 ** n) return ['-'.repeat(n)];
  let terms = ms.map((m) => m.toString(2).padStart(n, '0'));
  const primes = new Set();
  while (terms.length) {
    const next = new Set();
    const used = new Set();
    for (let a = 0; a < terms.length; a++)
      for (let b = a + 1; b < terms.length; b++) {
        const x = terms[a];
        const y = terms[b];
        let diff = -1;
        let count = 0;
        for (let k = 0; k < n; k++) if (x[k] !== y[k]) (diff = k), count++;
        if (count === 1 && x[diff] !== '-' && y[diff] !== '-') {
          next.add(x.slice(0, diff) + '-' + x.slice(diff + 1));
          used.add(x).add(y);
        }
      }
    terms.forEach((t) => used.has(t) || primes.add(t));
    terms = [...next];
  }
  const P = [...primes];
  const covers = (p, m) => [...m.toString(2).padStart(n, '0')].every((c, k) => p[k] === '-' || p[k] === c);
  // smallest set of primes covering every minterm (fewest terms, then fewest letters)
  let bestSet = null;
  const cost = (s) => s.length * 100 + s.reduce((t, p) => t + [...p].filter((c) => c !== '-').length, 0);
  const search = (left, chosen, from) => {
    if (!left.length) return (!bestSet || cost(chosen) < cost(bestSet)) && (bestSet = [...chosen]);
    if (bestSet && chosen.length >= bestSet.length) return;
    const m = left[0];
    for (const p of P.filter((p) => covers(p, m))) search(left.filter((x) => !covers(p, x)), [...chosen, p], from);
  };
  search(ms, [], 0);
  return bestSet;
}
export const termText = (p, vars) => [...p].map((c, k) => (c === '-' ? '' : c === '1' ? vars[k] : `${vars[k]}'`)).filter(Boolean).join('.') || '1';

const GRAY = [0, 1, 3, 2];
const COLS = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#db2777', '#0891b2', '#ca8a04', '#4b5563'];

export function lab() {
  const expr = h('input', { class: 'mono', value: "A.B + A.B' + A'.B.C", 'aria-label': 'Expression', spellcheck: 'false', autocapitalize: 'characters' });
  const nSel = h('select', { 'aria-label': 'Variables' }, [2, 3, 4].map((n) => h('option', { value: n, selected: n === 3 }, `${n} variables`)));
  const err = h('p', { class: 'error small', hidden: true });
  const out = h('div', { class: 'km-out' });
  let ones = new Set();
  let vars = ['A', 'B', 'C'];
  const fromExpr = () => {
    err.hidden = true;
    try {
      const p = parseBool(expr.value);
      const n = Math.max(2, Number(nSel.value), p.vars.length ? 'ABCD'.indexOf(p.vars.at(-1)) + 1 : 2);
      nSel.value = String(Math.min(4, n));
      vars = 'ABCD'.slice(0, Number(nSel.value)).split('');
      ones = new Set(minterms(p.f, vars));
      draw();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
    }
  };
  const draw = () => {
    const n = vars.length;
    const ms = [...ones].sort((a, b) => a - b);
    const sop = simplify(ms, n);
    const rowsV = vars.slice(0, n >> 1);
    const colsV = vars.slice(n >> 1);
    const rN = 2 ** rowsV.length;
    const cN = 2 ** colsV.length;
    const code = (g, bits) => (bits === 1 ? [0, 1][g] : GRAY[g]);
    const cellM = (r, c) => (code(r, rowsV.length) << colsV.length) | code(c, colsV.length);
    const bin = (x, b) => x.toString(2).padStart(b, '0');
    const inTerm = (p, m) => [...bin(m, n)].every((ch, k) => p[k] === '-' || p[k] === ch);
    const map = h('table', { class: 'km-map' },
      h('tr', {}, h('th', { class: 'km-corner' }, `${rowsV.join('')}\\${colsV.join('')}`), Array.from({ length: cN }, (_, c) => h('th', {}, bin(code(c, colsV.length), colsV.length)))),
      Array.from({ length: rN }, (_, r) =>
        h('tr', {}, h('th', {}, bin(code(r, rowsV.length), rowsV.length)), Array.from({ length: cN }, (_, c) => {
          const m = cellM(r, c);
          const gs = sop.map((p, gi) => [p, gi]).filter(([p]) => inTerm(p, m));
          return h('td', { class: `km-cell${ones.has(m) ? ' one' : ''}`, title: `minterm ${m}`, ...press(m, `Minterm ${m}: ${ones.has(m) ? 1 : 0}`), style: gs.length ? `box-shadow:${gs.map(([, gi], j) => `inset 0 0 0 ${3 + j * 3}px ${COLS[gi % COLS.length]}`).join(',')}` : '', onclick: () => (ones.has(m) ? ones.delete(m) : ones.add(m), (expr.value = ''), draw()) }, ones.has(m) ? '1' : '0');
        })),
      ),
    );
    const tt = h('table', { class: 'grid-table small km-tt' }, h('tr', {}, vars.map((v) => h('th', {}, v)), h('th', {}, 'Q')), Array.from({ length: 2 ** n }, (_, m) => h('tr', { class: ones.has(m) ? 'km-on' : '' }, [...bin(m, n)].map((b) => h('td', {}, b)), h('td', {}, ones.has(m) ? '1' : '0'))));
    out.replaceChildren(
      h('div', {}, h('div', { class: 'small muted' }, 'Karnaugh map (click a square to change it)'), map,
        h('p', { class: 'km-answer' }, h('b', {}, 'Simplest: Q = '), sop.length ? sop.map((p, gi) => h('span', { style: `color:${COLS[gi % COLS.length]}` }, termText(p, vars))).flatMap((x, j) => (j ? [' + ', x] : [x])) : '0'),
        h('p', { class: 'small muted' }, `Minterms: Σm(${ms.join(', ')})`)),
      tt,
    );
  };
  expr.oninput = fromExpr;
  nSel.onchange = () => (expr.value ? fromExpr() : ((vars = 'ABCD'.slice(0, Number(nSel.value)).split('')), (ones = new Set([...ones].filter((m) => m < 2 ** vars.length))), draw()));
  fromExpr();
  const LAWS = [
    ['A.1 = A', 'A + 0 = A', 'Identity'], ['A.0 = 0', 'A + 1 = 1', 'Null'], ['A.A = A', 'A + A = A', 'Idempotent'], ["A.A' = 0", "A + A' = 1", 'Complement'],
    ["(A')' = A", '', 'Double NOT'], ['A.B = B.A', 'A + B = B + A', 'Commutative'], ['A.(B + C) = A.B + A.C', 'A + B.C = (A + B).(A + C)', 'Distributive'],
    ['A + A.B = A', 'A.(A + B) = A', 'Absorption'], ["(A.B)' = A' + B'", "(A + B)' = A'.B'", 'De Morgan'],
  ];
  return h(
    'div',
    {},
    panel('🧮 Boolean algebra and K-maps', h('div', { class: 'row' }, h('label', { class: 'small grow' }, 'Q = ', expr), nSel), h('p', { class: 'small muted' }, "AND: . or AND · OR: + or OR · NOT: ! or NOT before, or ' after · XOR: ^ · brackets ( )"), err, out),
    h('details', { class: 'card' }, h('summary', {}, '📖 Laws of Boolean algebra'), h('table', { class: 'grid-table small mono' }, LAWS.map(([a, b, n]) => h('tr', {}, h('td', {}, a), h('td', {}, b), h('td', { class: 'muted' }, n))))),
  );
}

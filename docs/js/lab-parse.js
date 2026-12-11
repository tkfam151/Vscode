// 🌳 Tokeniser and parser: split a line of code into tokens, build the syntax tree with the right
// precedence, turn it into postfix (reverse Polish) and evaluate it on a stack, step by step.
import { h } from './assignments.js';
import { panel } from './labs.js';

const OPS = { '+': [1, 'L'], '-': [1, 'L'], '*': [2, 'L'], '/': [2, 'L'], '%': [2, 'L'], '**': [3, 'R'] };
const KINDS = { NAME: 'name', NUMBER: 'number', OP: 'operator', LPAREN: 'bracket', RPAREN: 'bracket', ASSIGN: 'assign' };

/** Splits code into [{ type, text, at }], or throws with the position of a character it can't use. */
export function tokenise(src) {
  const out = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\*\*|[-+*/%])|(\()|(\))|(=))/y;
  let i = 0;
  const s = String(src);
  while (i < s.length) {
    if (/^\s*$/.test(s.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) {
      const at = i + (s.slice(i).match(/^\s*/)[0].length);
      throw Object.assign(new Error(`I don't know what "${s[at]}" is (character ${at + 1}).`), { at });
    }
    const at = m.index + m[0].length - m[0].trimStart().length;
    const type = m[1] ? 'NUMBER' : m[2] ? 'NAME' : m[3] ? 'OP' : m[4] ? 'LPAREN' : m[5] ? 'RPAREN' : 'ASSIGN';
    out.push({ type, text: m[0].trim(), at });
    i = re.lastIndex;
  }
  return out;
}

/** Parses tokens into a tree: { op, left, right } | { num } | { name } | { neg }, with an optional assignment target. */
export function parse(tokens) {
  let p = 0;
  let target = null;
  if (tokens[0]?.type === 'NAME' && tokens[1]?.type === 'ASSIGN') (target = tokens[0].text), (p = 2);
  const peek = () => tokens[p];
  const fail = (msg) => {
    throw new Error(msg);
  };
  const atom = () => {
    const t = tokens[p++];
    if (!t) fail('The line ends too early: something is missing at the end.');
    if (t.type === 'NUMBER') return { num: Number(t.text) };
    if (t.type === 'NAME') return { name: t.text };
    if (t.type === 'OP' && t.text === '-') return { neg: expr(3) };
    if (t.type === 'LPAREN') {
      const e = expr(1);
      if (peek()?.type !== 'RPAREN') fail('A "(" is never closed.');
      p++;
      return e;
    }
    fail(`"${t.text}" can't go there.`);
  };
  // precedence climbing
  const expr = (min) => {
    let left = atom();
    for (;;) {
      const t = peek();
      if (!t || t.type !== 'OP' || OPS[t.text][0] < min) break;
      const [prec, assoc] = OPS[t.text];
      p++;
      const right = expr(assoc === 'L' ? prec + 1 : prec);
      left = { op: t.text, left, right };
    }
    return left;
  };
  const tree = expr(1);
  if (p < tokens.length) fail(tokens[p].type === 'RPAREN' ? 'There is a ")" with no "(" before it.' : `Unexpected "${tokens[p].text}": is an operator missing?`);
  return { target, tree };
}

export const postfix = (n) => (n.op ? [...postfix(n.left), ...postfix(n.right), n.op] : n.neg ? [...postfix(n.neg), 'neg'] : [n.num ?? n.name]);

// % works like Python's: the answer takes the sign of the right-hand number
const apply = (op, a, b) => ({ '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': ((a % b) + b) % b, '**': a ** b })[op];

/** Evaluates postfix on a stack, recording each step: [{ token, stack }]. */
export function evalPostfix(items, vars = {}) {
  const stack = [];
  const steps = [];
  for (const t of items) {
    if (t === 'neg') stack.push(-stack.pop());
    else if (OPS[t]) {
      const b = stack.pop();
      const a = stack.pop();
      stack.push(apply(t, a, b));
    } else if (typeof t === 'number') stack.push(t);
    else {
      if (!(t in vars)) throw new Error(`${t} has no value yet.`);
      stack.push(vars[t]);
    }
    steps.push({ token: String(t), stack: [...stack] });
  }
  return { value: stack[0], steps };
}

function treeSvg(tree) {
  // lay out leaves left to right, parents above the middle of their children
  const nodes = [];
  let x = 0;
  const walk = (n, d) => {
    const kids = n.op ? [n.left, n.right] : n.neg ? [n.neg] : [];
    const ks = kids.map((k) => walk(k, d + 1));
    const me = { label: n.op ?? (n.neg ? '−' : String(n.num ?? n.name)), d, x: ks.length ? ks.reduce((a, k) => a + k.x, 0) / ks.length : x++, kids: ks, kind: n.op || n.neg ? 'op' : n.name ? 'name' : 'num' };
    nodes.push(me);
    return me;
  };
  walk(tree, 0);
  const depth = Math.max(...nodes.map((n) => n.d)) + 1;
  const W = Math.max(1, x) * 56 + 20;
  const H = depth * 58 + 10;
  const px = (n) => 30 + n.x * 56;
  const py = (n) => 26 + n.d * 58;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="parse-svg" style="max-width:${W}px" role="img" aria-label="Syntax tree">`;
  for (const n of nodes) for (const k of n.kids) svg += `<line x1="${px(n)}" y1="${py(n)}" x2="${px(k)}" y2="${py(k)}" stroke="#94a3b8" stroke-width="1.5"/>`;
  for (const n of nodes) svg += `<circle cx="${px(n)}" cy="${py(n)}" r="19" class="pn-${n.kind}"/><text x="${px(n)}" y="${py(n) + 5}" text-anchor="middle" class="pn-t">${esc(n.label.slice(0, 6))}</text>`;
  const d = h('div', { class: 'parse-tree' });
  d.innerHTML = svg + '</svg>'; // labels escaped above
  return d;
}

export function lab() {
  const input = h('input', { value: 'total = price * (1 + tax) - 2', 'aria-label': 'A line of code', class: 'code-input-wide' });
  const vars = h('input', { value: 'price=20, tax=0.1', 'aria-label': 'Variable values' });
  const tokOut = h('div', {});
  const treeOut = h('div', {});
  const evalOut = h('div', {});
  let step = 0;
  const draw = () => {
    let toks;
    try {
      toks = tokenise(input.value);
    } catch (e) {
      tokOut.replaceChildren(h('p', { class: 'error' }, '✗ Tokeniser: ' + e.message), h('code', { class: 'parse-src' }, input.value.slice(0, e.at), h('mark', {}, input.value[e.at] || ' '), input.value.slice(e.at + 1)));
      treeOut.replaceChildren();
      evalOut.replaceChildren();
      return;
    }
    tokOut.replaceChildren(h('div', { class: 'tok-row' }, toks.map((t) => h('span', { class: `tok tok-${KINDS[t.type]}` }, h('b', {}, t.text), h('small', {}, KINDS[t.type])))), h('p', { class: 'small muted' }, `${toks.length} tokens. Spaces are thrown away; each token has a type.`));
    let parsed;
    try {
      parsed = parse(toks);
    } catch (e) {
      treeOut.replaceChildren(h('p', { class: 'error' }, '✗ Syntax error: ' + e.message));
      evalOut.replaceChildren();
      return;
    }
    const pf = postfix(parsed.tree);
    treeOut.replaceChildren(treeSvg(parsed.tree), h('p', { class: 'small muted' }, `${parsed.target ? `The answer goes into ${parsed.target}. ` : ''}* and / sit lower in the tree than + and −, so they're worked out first. Brackets change the shape.`), h('p', {}, 'Postfix (reverse Polish): ', h('code', {}, pf.join(' '))));
    const values = Object.fromEntries(vars.value.split(',').map((x) => x.split('=').map((y) => y.trim())).filter(([k, v]) => k && v !== undefined && v !== '' && !Number.isNaN(Number(v))).map(([k, v]) => [k, Number(v)]));
    try {
      const r = evalPostfix(pf, values);
      step = Math.min(step, r.steps.length);
      evalOut.replaceChildren(
        h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Read'), h('th', {}, 'Stack after (top on the right)')), r.steps.slice(0, step).map((s) => h('tr', {}, h('td', { class: 'mono' }, s.token), h('td', { class: 'mono' }, s.stack.map((v) => +v.toFixed(6)).join('  '))))),
        h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => ((step = 0), draw()) }, '⏮'), h('button', { class: 'btn primary small', type: 'button', disabled: step >= r.steps.length, onclick: () => (step++, draw()) }, 'Next token ▶'), h('button', { class: 'btn small', type: 'button', onclick: () => ((step = r.steps.length), draw()) }, 'All ⏭')),
        step >= r.steps.length && h('p', { class: 'ok-line' }, `${parsed.target ? `${parsed.target} = ` : ''}${+r.value.toFixed(10)}`),
      );
    } catch (e) {
      evalOut.replaceChildren(h('p', { class: 'error small' }, e.message + ' Give it a value above.'));
    }
  };
  input.addEventListener('input', () => ((step = 0), draw()));
  vars.addEventListener('input', draw);
  draw();
  return h(
    'div',
    {},
    panel('1. Tokens', h('label', {}, 'A line of code ', input), h('div', { class: 'row' }, ['2 + 3 * 4', '(2 + 3) * 4', 'area = width * height / 2', '2 ** 3 ** 2', 'x = -(a + 1) % 3', '3 + * 4'].map((s) => h('button', { class: 'btn small', type: 'button', onclick: () => ((input.value = s), (step = 0), draw()) }, s))), tokOut),
    panel('2. Syntax tree', treeOut),
    panel('3. Work it out on a stack', h('label', {}, 'Values ', vars), evalOut),
  );
}

// 🔤 Strings lab: try Python string methods on your own text, and slicing drawn on the letters
// with positive and negative indexes, plus a slicing quiz. Methods run in real Python.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { sliceIndexes } from './lab-kit.js';
import { evalPy } from './py-eval.js';
import { docstringTab } from './lab-pytabs.js';

const pyStr = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const METHODS = [
  ['s.upper()', 'All capitals'],
  ['s.lower()', 'All small letters'],
  ['s.title()', 'Capital at the start of each word'],
  ['s.strip()', 'Spaces off both ends'],
  ['len(s)', 'How many characters'],
  ["s.replace('o', '0')", 'Swap one piece for another'],
  ["s.split(',')", 'Cut into a list at each comma'],
  ['s.split()', 'Cut into a list of words'],
  ["s.find('o')", 'Index of the first o (-1 if none)'],
  ["s.count('l')", 'How many times l appears'],
  ["s.strip().startswith('He')", 'Does it start with He?'],
  ["'World' in s", 'Is World somewhere in it?'],
  ['s.isdigit()', 'Is every character a digit?'],
  ["'-'.join(s.split())", 'Join the words with -'],
  ['s[::-1]', 'Backwards'],
  ['s * 2', 'Twice'],
];

function methodsTab() {
  const text = h('input', { class: 'mono st-text', value: '  Hello, World!  ', 'aria-label': 'Your text' });
  const own = h('input', { class: 'mono', placeholder: "Try your own, like s.center(20, '*')", 'aria-label': 'Your own Python' });
  const out = h('div', { class: 'st-results', 'aria-live': 'polite' });
  const run = async (exprs) => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy(`s = ${pyStr(text.value)}`, exprs);
      out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Python'), h('th', {}, 'Gives'), h('th', {}, 'Type')),
        exprs.map((e, i) => h('tr', {}, h('td', { class: 'mono' }, e), res[i].error ? h('td', { class: 'error', colspan: 2 }, res[i].error) : [h('td', { class: 'mono' }, res[i].repr ?? '(ran)'), h('td', { class: 'mono' }, res[i].type || '')]))));
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  const chips = h('div', { class: 'row git-chips' }, METHODS.map(([e, tip]) => h('button', { type: 'button', class: 'chip mono', title: tip, onclick: () => run([e]) }, e)));
  return panel('🔤 String methods',
    h('p', { class: 'small muted' }, 'Type some text, then click a method to see what it gives back. The text itself never changes: strings can’t be changed, so each method makes a new one.'),
    h('label', { class: 'small' }, 's = ', text),
    chips,
    h('div', { class: 'row' }, own, h('button', { class: 'btn small', type: 'button', onclick: () => own.value.trim() && run([own.value.trim()]) }, 'Run'), h('button', { class: 'btn small', type: 'button', onclick: () => run(METHODS.map((m) => m[0])) }, 'Run them all')),
    out);
}

const num = (v) => (v.trim() === '' ? null : Number(v));
function sliceTab() {
  const text = h('input', { class: 'mono st-text', value: 'Python rocks', 'aria-label': 'Text to slice' });
  const box = (label) => h('input', { type: 'number', class: 'st-num', placeholder: '(none)', 'aria-label': label });
  const [a, b, c] = [box('Start'), box('Stop'), box('Step')];
  a.value = '0';
  b.value = '6';
  const strip = h('div', { class: 'st-strip' });
  const res = h('p', { class: 'mono st-res', 'aria-live': 'polite' });
  const draw = () => {
    const s = text.value;
    let picked = [];
    let err = '';
    try {
      if ([a, b, c].some((x) => x.value.trim() !== '' && !Number.isInteger(Number(x.value)))) throw new Error('Use whole numbers.');
      picked = sliceIndexes(s.length, num(a.value), num(b.value), num(c.value));
    } catch (e) {
      err = e.message.includes('zero') ? 'ValueError: slice step cannot be zero' : e.message;
    }
    strip.replaceChildren(...[...s].map((ch, i) => h('div', { class: `st-cell${picked.includes(i) ? ' on' : ''}` }, h('span', { class: 'st-i' }, String(i)), h('span', { class: 'st-ch' }, ch === ' ' ? '␣' : ch), h('span', { class: 'st-i neg' }, String(i - s.length)))));
    const expr = `s[${a.value.trim()}:${b.value.trim()}${c.value.trim() ? `:${c.value.trim()}` : ''}]`;
    res.textContent = err ? `${expr}  →  ${err}` : `${expr}  →  '${picked.map((i) => s[i]).join('')}'`;
    res.className = `mono st-res${err ? ' error' : ''}`;
  };
  [text, a, b, c].forEach((x) => (x.oninput = draw));
  draw();

  // 🤔 slicing quiz
  const quiz = h('div', {});
  let score = 0;
  let tries = 0;
  const WORDS = ['computer', 'keyboard', 'ClassCode', 'variable', 'function', 'bangkok'];
  const ask = () => {
    const w = WORDS[rand(0, WORDS.length - 1)];
    const forms = [
      () => [rand(0, 3), rand(4, w.length), null],
      () => [rand(-5, -2), null, null],
      () => [null, rand(2, 5), null],
      () => [null, null, -1],
      () => [null, null, 2],
      () => [rand(1, 3), rand(-3, -1), null],
    ];
    const [x, y, z] = forms[rand(0, forms.length - 1)]();
    const want = sliceIndexes(w.length, x, y, z).map((i) => w[i]).join('');
    const show = (v) => (v == null ? '' : String(v));
    const expr = `'${w}'[${show(x)}:${show(y)}${z == null ? '' : `:${z}`}]`;
    const ans = h('input', { class: 'mono', 'aria-label': 'Your answer', placeholder: 'What does it give?' });
    const fb = h('p', { 'aria-live': 'polite' });
    const check = () => {
      tries++;
      const ok = ans.value.trim().replace(/^['"]|['"]$/g, '') === want;
      if (ok) score++;
      best('strings', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = `${ok ? '✓ Right' : `✗ It gives '${want}'`}. Score ${score} / ${tries}.`;
      setTimeout(ask, 1800);
    };
    ans.onkeydown = (e) => e.key === 'Enter' && check();
    quiz.replaceChildren(h('p', { class: 'mono' }, expr), h('div', { class: 'row' }, ans, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check')), fb);
  };
  ask();
  return h('div', {},
    panel('✂ Slicing: s[start:stop:step]',
      h('p', { class: 'small muted' }, 'Each letter has an index from the front (top) and from the back (bottom). Start is included, stop is not. Leave a box empty to use the default.'),
      h('label', { class: 'small' }, 's = ', text),
      h('div', { class: 'row st-boxes' }, h('label', { class: 'small' }, 'start ', a), h('label', { class: 'small' }, 'stop ', b), h('label', { class: 'small' }, 'step ', c)),
      strip, res),
    panel('🤔 What does this slice give?', quiz));
}

// 🧵 f-strings: one value with a format spec, run in real Python, drawn on a ruler so the
// width, alignment and padding can be counted.
const SPECS = [
  ['', 'as it is'], [':>10', 'right, 10 wide'], [':<10', 'left, 10 wide'], [':^10', 'centred, 10 wide'], [':*^10', 'centred, filled with *'],
  [':.2f', '2 decimal places'], [':8.1f', '8 wide, 1 decimal place'], [':,', 'commas in thousands'], [':05d', 'zeros in front, 5 wide'],
  [':%', 'as a percentage'], [':.0%', 'percentage, no decimals'], [':b', 'in binary'], [':x', 'in hex'], [':e', 'scientific'],
];
function fstringTab() {
  const val = h('input', { class: 'mono', value: '3.14159', 'aria-label': 'The value x' });
  const spec = h('input', { class: 'mono st-num', value: ':>10', 'aria-label': 'Format spec' });
  const out = h('div', { 'aria-live': 'polite' });
  const run = async () => {
    const sp = spec.value.trim();
    const expr = `f'{x${sp}}'`;
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const [r] = await evalPy(`x = ${val.value.trim() || '0'}`, [expr]);
      if (r.error) return out.replaceChildren(h('p', { class: 'mono' }, expr), h('p', { class: 'error' }, r.error));
      const text = r.repr.slice(1, -1).replace(/\\'/g, "'");
      out.replaceChildren(
        h('p', { class: 'mono' }, `print(${expr})`),
        h('div', { class: 'st-strip' }, [...text].map((ch, i) => h('div', { class: `st-cell${ch === ' ' ? '' : ' on'}` }, h('span', { class: 'st-i' }, String(i + 1)), h('span', { class: 'st-ch' }, ch === ' ' ? '␣' : ch)))),
        h('p', { class: 'small muted' }, `${text.length} character${text.length === 1 ? '' : 's'}. ␣ is a space added for padding.`),
      );
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  val.onkeydown = spec.onkeydown = (e) => e.key === 'Enter' && run();
  run();
  return panel('🧵 f-strings: formatting numbers and text',
    h('p', { class: 'small muted' }, 'Inside the braces, after a colon: fill, alignment (< ^ >), width, then .2f for decimals. Try x = 3.14159, 42, 1234567 or \'Hi\'.'),
    h('div', { class: 'row' }, h('label', { class: 'small' }, 'x = ', val), h('label', { class: 'small mono' }, "f'{x", spec, "}'"), h('button', { class: 'btn small', type: 'button', onclick: run }, 'Show')),
    h('div', { class: 'row git-chips' }, SPECS.map(([sp, tip]) => h('button', { type: 'button', class: 'chip mono', title: tip, onclick: () => ((spec.value = sp), run()) }, sp || '{x}'))),
    out);
}

export function lab() {
  return labTabs([
    ['🔤 Methods', methodsTab],
    ['✂ Slicing', sliceTab],
    ['🧵 f-strings', fstringTab],
    ['📝 Docstrings', docstringTab],
  ]);
}

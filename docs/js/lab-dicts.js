// 📖 Dictionaries lab: a Python dictionary drawn as key → value rows. Click a method to run it in
// real Python and see what it gives back and how the dictionary changed. Plus a quiz.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { evalPy } from './py-eval.js';
import { countTab } from './lab-pytabs.js';

const START = "{'name': 'Ploy', 'age': 12, 'class': '7A'}";
const METHODS = [
  ["d['name']", 'Looks up a key.'],
  ["d['age'] = 13", 'Changes the value of a key that is there.'],
  ["d['pet'] = 'cat'", 'Adds a new key, because pet isn’t there yet.'],
  ["d['phone']", 'A KeyError: that key isn’t there.'],
  ["d.get('phone', 'none')", 'Looks up a key, with a default if it isn’t there.'],
  ["'age' in d", 'Is this key in the dictionary?'],
  ["d.pop('class')", 'Takes a key out and gives back its value.'],
  ["del d['age']", 'Takes a key out.'],
  ['d.keys()', 'All the keys.'],
  ['d.values()', 'All the values.'],
  ['d.items()', 'Every key and value as pairs, ready for a for loop.'],
  ['len(d)', 'How many keys.'],
  ["d.update({'age': 14, 'club': 'coding'})", 'Changes or adds several keys at once.'],
  ['d.clear()', 'Empties it.'],
];

function methodsTab() {
  let state = START;
  let rows = [];
  const table = h('div', {});
  const log = h('ol', { class: 'small li-log', reversed: true });
  const own = h('input', { class: 'mono', placeholder: "Try your own, like d['score'] = 9", 'aria-label': 'Your own Python' });
  const status = h('p', { class: 'small muted', 'aria-live': 'polite' });
  const draw = (lit = '') => table.replaceChildren(rows.length
    ? h('table', { class: 'grid-table dc-table' }, h('tr', {}, h('th', {}, 'key'), h('th', {}, ''), h('th', {}, 'value')), rows.map(([k, v]) => h('tr', { class: k === lit ? 'dc-lit' : '' }, h('td', { class: 'mono' }, k), h('td', {}, '→'), h('td', { class: 'mono' }, v))))
    : h('p', { class: 'mono muted' }, 'd = {}  (empty)'));
  const run = async (code) => {
    status.textContent = 'Running Python…';
    try {
      const [r] = await evalPy(`d = ${state}`, [code], 'd');
      status.textContent = '';
      const changed = r.after && r.after !== state;
      if (r.after) state = r.after;
      const old = new Map(rows);
      if (r.items) rows = r.items;
      const lit = rows.find(([k, v]) => old.get(k) !== v)?.[0] || '';
      const gave = r.error ? h('span', { class: 'error' }, r.error) : r.repr === undefined || r.repr === 'None' ? h('span', {}, 'gives back nothing') : h('span', {}, 'gives back ', h('b', { class: 'mono' }, r.repr));
      log.prepend(h('li', {}, h('span', { class: 'mono' }, code), ' → ', gave, ' · ', changed ? h('b', {}, 'd changed') : h('span', { class: 'muted' }, 'd stayed the same')));
      while (log.children.length > 8) log.lastChild.remove();
      draw(lit);
    } catch (e) {
      status.textContent = e.message;
    }
  };
  rows = [["'name'", "'Ploy'"], ["'age'", '12'], ["'class'", "'7A'"]];
  draw();
  return panel('📖 Dictionary methods',
    h('p', { class: 'small muted' }, 'A dictionary stores values under keys, like a word and its meaning. You look things up by key, not by position.'),
    table,
    h('div', { class: 'row git-chips' }, METHODS.map(([m, tip]) => h('button', { type: 'button', class: 'chip mono', title: tip, onclick: () => run(m) }, m))),
    h('div', { class: 'row' }, own, h('button', { class: 'btn small', type: 'button', onclick: () => own.value.trim() && run(own.value.trim()) }, 'Run'), h('button', { class: 'btn small', type: 'button', onclick: () => ((state = START), (rows = [["'name'", "'Ploy'"], ["'age'", '12'], ["'class'", "'7A'"]]), log.replaceChildren(), draw()) }, 'Start again')),
    status, log,
    h('pre', { class: 'output small' }, "for key, value in d.items():\n    print(key, 'is', value)"));
}

/** [code, what it prints] with d = {'apples': 3, 'pears': 5}. */
export const DICT_QUIZ = [
  ["print(d['pears'])", '5'], ["print(d.get('plums', 0))", '0'], ["print(len(d))", '2'], ["print('apples' in d)", 'True'], ["print(3 in d)", 'False'],
  ["d['apples'] += 1\nprint(d['apples'])", '4'], ["d['plums'] = 7\nprint(len(d))", '3'], ["print(d.pop('apples'))", '3'], ["print(list(d.keys()))", "['apples', 'pears']"], ["print(sum(d.values()))", '8'],
];
function quizTab() {
  const out = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    const [code, want] = DICT_QUIZ[rand(0, DICT_QUIZ.length - 1)];
    const ans = h('input', { class: 'mono', 'aria-label': 'What does it print?' });
    const fb = h('p', { 'aria-live': 'polite' });
    const check = () => {
      tries++;
      const ok = ans.value.trim().replace(/"/g, "'") === want;
      if (ok) score++;
      best('dicts', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = `${ok ? '✓ Right' : `✗ It prints ${want}`}. Score ${score} / ${tries}.`;
      setTimeout(ask, 1800);
    };
    ans.onkeydown = (e) => e.key === 'Enter' && check();
    out.replaceChildren(h('p', {}, 'What does this print?'), h('pre', { class: 'output' }, `d = {'apples': 3, 'pears': 5}\n${code}`), h('div', { class: 'row' }, ans, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check')), fb);
  };
  ask();
  return panel('🤔 What does it print?', out);
}

export function lab() {
  return labTabs([
    ['📖 Methods', methodsTab],
    ['🤔 Quiz', quizTab],
    ['🧮 Counting', countTab],
  ]);
}

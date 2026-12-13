// Small Python tabs shared by the labs: each one is a bit of setup code and a list of lines you can
// click to run in real Python, with what they give back. Used for truthy values (types lab), sorting
// with key= (lists lab), docstrings (strings lab) and the random module (loops lab).
import { h } from './assignments.js';
import { panel } from './labs.js';
import { evalPy } from './py-eval.js';

function pyTable(title, intro, setup, rows, own) {
  const code = h('textarea', { class: 'mono', rows: Math.min(10, setup.split('\n').length + 1), spellcheck: false, 'aria-label': 'Setup code' });
  code.value = setup;
  const mine = h('input', { class: 'mono', placeholder: own, 'aria-label': 'Your own Python' });
  const out = h('div', { 'aria-live': 'polite' });
  const run = async (exprs) => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy(code.value, exprs);
      out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Python'), h('th', {}, 'Gives')),
        exprs.map((e, i) => {
          const r = res[i];
          const shown = r.error ? h('td', { class: 'error' }, r.error) : h('td', { class: 'mono' }, r.printed ? h('pre', { class: 'output small' }, r.printed) : '', r.repr != null && !(r.printed && r.repr === 'None') ? r.repr : r.printed ? '' : '(ran)');
          return h('tr', {}, h('td', { class: 'mono' }, e), shown);
        })));
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  mine.onkeydown = (e) => e.key === 'Enter' && mine.value.trim() && run([mine.value.trim()]);
  return panel(title, h('p', { class: 'small muted' }, intro), code,
    h('div', { class: 'row git-chips' }, rows.map(([e, tip]) => h('button', { type: 'button', class: 'chip mono', title: tip, onclick: () => run([e]) }, e))),
    h('div', { class: 'row' }, mine, h('button', { class: 'btn small', type: 'button', onclick: () => mine.value.trim() && run([mine.value.trim()]) }, 'Run'), h('button', { class: 'btn small', type: 'button', onclick: () => run(rows.map((r) => r[0])) }, 'Run them all')),
    out);
}

export const truthyTab = () => pyTable('🤔 Truthy and falsy', 'if and while treat every value as True or False. Empty things, 0 and None count as False; almost everything else counts as True. Click a line to see what bool() makes of it.',
  "name = ''\nscores = []\nlives = 3",
  [['bool(0)', '0 is falsy'], ['bool(7)', 'any other number is truthy'], ["bool('')", 'empty text is falsy'], ["bool(' ')", 'a space is not empty'], ["bool('False')", 'text that says False is still truthy'], ['bool([])', 'an empty list is falsy'], ['bool([0])', 'a list with something in it is truthy'], ['bool(None)', 'None is falsy'], ['bool(0.0)', '0.0 is falsy'],
    ["'has a name' if name else 'no name yet'", 'if name: checks for empty text'], ["'no scores' if not scores else 'some scores'", 'not turns it around'], ['lives and "still playing"', 'and gives back the first falsy value, or the last'], ["name or 'Guest'", 'or gives back the first truthy value: a default']],
  'Try bool({}) or 0 or "x"');

export const sortKeyTab = () => pyTable('🔀 Sorting with key=', 'sorted() can sort by anything: key= is a function it calls on each item, and it sorts by what that gives back. reverse=True flips the order. The list itself never changes.',
  "words = ['banana', 'Kiwi', 'apple', 'fig']\nmarks = [('Ploy', 72), ('Sam', 91), ('Aiko', 85)]\npeople = [{'name': 'Ploy', 'age': 13}, {'name': 'Sam', 'age': 12}]",
  [['sorted(words)', 'capitals come before small letters'], ['sorted(words, key=str.lower)', 'ignore capitals'], ['sorted(words, key=len)', 'shortest first'], ['sorted(words, key=len, reverse=True)', 'longest first'], ['sorted(marks, key=lambda m: m[1])', 'by the mark, not the name'], ['sorted(marks, key=lambda m: m[1], reverse=True)[0]', 'top of the class'], ["sorted(people, key=lambda p: p['age'])", 'a list of dictionaries by one key'], ['max(marks, key=lambda m: m[1])', 'max and min take key= too'], ['words.sort(key=len)', 'sort() changes the list itself and gives back None'], ['words', 'see the change']],
  'Try sorted(words, key=lambda w: w[-1])');

export const docstringTab = () => pyTable('📝 Comments and docstrings', 'A # comment is for people reading the code and Python ignores it. A docstring is the string on the first line of a function: Python keeps it, and help() shows it.',
  "def area(width, height):\n    \"\"\"Give back the area of a rectangle.\n\n    width and height are in cm.\n    \"\"\"\n    # multiply the two sides\n    return width * height\n\ndef shout(text):\n    return text.upper() + '!'",
  [['area(3, 4)', 'call it'], ['area.__doc__', 'the docstring itself'], ['help(area)', 'what help() prints'], ['shout.__doc__', 'no docstring gives None'], ['help(len)', 'built-in functions have docstrings too'], ['help(str.upper)', 'and so do methods']],
  'Try help(print)');

export const randomTab = () => pyTable('🎲 The random module', 'random picks numbers and items for games and simulations. random.seed() makes it pick the same "random" values every run, which helps when testing. Change the seed and run again.',
  "import random\nrandom.seed(42)\nnames = ['Ploy', 'Sam', 'Aiko', 'Ben']",
  [['random.randint(1, 6)', 'a dice roll: 1 to 6, both included'], ['[random.randint(1, 6) for i in range(10)]', 'ten rolls'], ['random.random()', 'a decimal from 0 up to (not including) 1'], ['random.choice(names)', 'one item'], ['random.sample(names, 2)', 'two different items'], ['random.shuffle(names)', 'mixes the list itself and gives back None'], ['names', 'see the shuffled list'], ['random.randrange(0, 100, 10)', 'like range(), but one value'], ['round(random.uniform(1.5, 2.5), 2)', 'a decimal in a range']],
  'Try random.choices(names, k=5)');

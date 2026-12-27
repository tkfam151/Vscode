// 🐍 Exceptions lab: a try / except / else / finally program run in real Python with different
// inputs, lighting up the lines that ran so you can see where an error jumps to. Plus a table of
// common errors in plain English.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { tracePy, evalPy } from './py-eval.js';

const EXAMPLES = {
  'Divide': ['text', ['5', 'abc', '0'], `try:
    n = int(text)
    print(100 / n)
except ValueError:
    print('That is not a whole number')
except ZeroDivisionError:
    print('You cannot divide by 0')
else:
    print('It worked')
finally:
    print('Done')`],
  'List index': ['pick', ['1', '7', 'x'], `names = ['Ploy', 'Sam', 'Aiko']
try:
    i = int(pick)
    print('You picked', names[i])
except IndexError:
    print('There are only', len(names), 'names')
except ValueError:
    print('Type a number')`],
  'Dictionary': ['pick', ['maths', 'art'], `marks = {'maths': 8, 'science': 9}
try:
    print(marks[pick])
except KeyError as e:
    print('No mark for', e)
finally:
    print('Checked', pick)`],
  'Raise your own': ['age', ['13', '-4', '200'], `def check(age):
    if age < 0 or age > 120:
        raise ValueError('age must be 0 to 120')
    return age
try:
    print('Age', check(int(age)))
except ValueError as e:
    print('Problem:', e)`],
  'Test with assert': ['mark', ['72', '150', '-3'], `def grade(mark):
    assert 0 <= mark <= 100, 'mark must be 0 to 100'
    if mark >= 80:
        return 'A'
    return 'B or below'
assert grade(90) == 'A'
assert grade(50) == 'B or below'
print('Tests passed')
try:
    print(grade(int(mark)))
except AssertionError as e:
    print('Caught:', e)`],
};

const ERRORS = [
  ['SyntaxError', 'Python can’t read the line: a missing colon, bracket or quote.'],
  ['IndentationError', 'The spaces at the start of a line don’t line up with the block.'],
  ['NameError', 'A name is used before it was made, or it is spelt differently.'],
  ['TypeError', 'Two things that don’t go together, like \'3\' + 4.'],
  ['ValueError', 'The right type but a wrong value, like int(\'abc\').'],
  ['ZeroDivisionError', 'Dividing by 0.'],
  ['IndexError', 'A list index past the end, like names[7] in a list of 3.'],
  ['KeyError', 'A dictionary key that isn’t there.'],
  ['FileNotFoundError', 'Opening a file to read that doesn’t exist.'],
  ['AssertionError', 'An assert line was False. Tests use assert to check a function gives the right answer.'],
  ['AttributeError', 'A method the value doesn’t have, like a number’s .upper().'],
];

function runner() {
  let ex = 'Divide';
  const code = h('textarea', { class: 'mono', rows: 11, spellcheck: false, 'aria-label': 'Python program' });
  const val = h('input', { class: 'mono', 'aria-label': 'Input value' });
  const label = h('span', { class: 'mono small' });
  const chips = h('div', { class: 'row git-chips' });
  const out = h('div', { 'aria-live': 'polite' });
  const pick = (k) => {
    ex = k;
    const [name, vals, src] = EXAMPLES[k];
    code.value = src;
    label.textContent = `${name} = `;
    val.value = vals[0];
    chips.replaceChildren(...vals.map((v) => h('button', { type: 'button', class: 'chip mono', onclick: () => ((val.value = v), run()) }, `'${v}'`)));
    out.replaceChildren();
  };
  const run = async () => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    const name = label.textContent.replace(/\s*=\s*$/, '');
    try {
      const r = await tracePy(code.value, { [name]: val.value });
      const ran = new Set(r.lines);
      const order = [];
      for (const l of r.lines) if (order.at(-1) !== l) order.push(l);
      out.replaceChildren(
        h('div', { class: 'ex-code mono' }, code.value.split('\n').map((line, i) => h('div', { class: `ex-line${ran.has(i + 1) ? ' ran' : ''}` }, h('span', { class: 'ex-no' }, String(i + 1)), line || ' '))),
        h('p', { class: 'small' }, `Lines in the order they ran: ${order.join(' → ') || 'none'}`),
        h('h4', {}, 'Printed'),
        h('pre', { class: 'output' }, r.output || '(nothing)'),
        r.error ? h('p', { class: 'error' }, `Not caught, so the program stopped: ${r.error}`) : h('p', { class: 'ok-line small' }, 'The program finished without crashing.'),
      );
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  val.onkeydown = (e) => e.key === 'Enter' && run();
  pick(ex);
  return panel('🐍 Which lines run?',
    h('p', { class: 'small muted' }, 'Pick an example and an input (it stands in for what input() would give), then run it. Green lines ran. When an error happens inside try, Python jumps straight to the except that matches it; else runs only if there was no error, and finally always runs.'),
    h('div', { class: 'row git-chips' }, Object.keys(EXAMPLES).map((k) => h('button', { type: 'button', class: 'chip', onclick: () => pick(k) }, k))),
    code,
    h('div', { class: 'row' }, h('label', { class: 'small' }, label, val), h('button', { class: 'btn small', type: 'button', onclick: run }, '▶ Run')), chips, out);
}

const TEST_FN = `def grade(mark):
    if mark >= 80:
        return 'A'
    if mark >= 60:
        return 'B'
    return 'C'`;
const TESTS = "assert grade(95) == 'A'\nassert grade(80) == 'A'\nassert grade(79) == 'B'\nassert grade(60) == 'B'\nassert grade(59) == 'C'\nassert grade(0) == 'C'\nassert grade(100) == 'A+'";

function unitTests() {
  const code = h('textarea', { class: 'mono', rows: 7, spellcheck: false, 'aria-label': 'Your function' });
  const tests = h('textarea', { class: 'mono', rows: 7, spellcheck: false, 'aria-label': 'Your tests, one assert per line' });
  code.value = TEST_FN;
  tests.value = TESTS;
  const out = h('div', { 'aria-live': 'polite' });
  const run = async () => {
    const lines = tests.value.split('\n').map((s) => s.trim()).filter(Boolean);
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy(code.value, lines);
      const passed = res.filter((r) => !r.error).length;
      out.replaceChildren(
        h('p', { class: passed === lines.length ? 'ok-line' : 'error' }, `${passed} of ${lines.length} tests passed.`),
        h('table', { class: 'grid-table small' }, lines.map((l, i) => h('tr', {}, h('td', {}, res[i].error ? '✗' : '✓'), h('td', { class: 'mono' }, l), h('td', { class: res[i].error ? 'error' : 'ok-line' }, res[i].error ? (res[i].error.startsWith('AssertionError') ? 'Failed: the answer was different' : res[i].error) : 'Passed')))),
      );
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  run();
  return panel('🧪 Test your own function', h('p', { class: 'small muted' }, 'Write a function, then one assert per line to test it. Good tests check normal values and the boundaries (79 and 80 here). The last test fails on purpose: change it, or change the function, and run again.'),
    code, h('label', { class: 'small' }, 'Tests, one per line'), tests, h('button', { class: 'btn small', type: 'button', onclick: run }, '▶ Run the tests'), out);
}

export function lab() {
  return h('div', {}, runner(), unitTests(), panel('📖 Common errors in plain English', h('table', { class: 'grid-table small' }, ERRORS.map(([n, t]) => h('tr', {}, h('td', { class: 'mono' }, n), h('td', {}, t))))));
}

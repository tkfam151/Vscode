// 🔐 Input validation lab: a sign-up form where each box has exam-style checks (presence, type,
// range, length, format). Type into the boxes and see which checks pass, then try the test-data
// table: normal, boundary and erroneous values.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';
import { validateValue } from './lab-kit.js';

const FIELDS = [
  ['Name', { presence: true, minLen: 2, maxLen: 20 }, 'Ploy'],
  ['Age', { presence: true, type: 'integer', min: 11, max: 18 }, '13'],
  ['Email', { presence: true, format: 'email' }, 'ploy@school.ac.th'],
  ['Password', { presence: true, minLen: 8 }, 'sunflower7'],
  ['Postcode', { format: 'postcode' }, '10110'],
  ['Date of trip', { presence: true, format: 'date' }, '14/02/2027'],
];
const ruleText = (r) => [r.presence && 'presence', r.type && `type (${r.type})`, (r.min != null || r.max != null) && `range ${r.min ?? ''} to ${r.max ?? ''}`, (r.minLen != null || r.maxLen != null) && `length ${r.minLen ?? 0} to ${r.maxLen ?? 'any'}`, r.format && `format (${r.format})`].filter(Boolean).join(', ');

function formTab() {
  const rows = FIELDS.map(([name, rules, start]) => {
    const input = h('input', { class: 'mono', value: start, 'aria-label': name });
    const list = h('ul', { class: 'vd-checks', 'aria-live': 'polite' });
    const draw = () => list.replaceChildren(...validateValue(input.value, rules).map((c) => h('li', { class: c.ok ? 'ok' : 'bad' }, `${c.ok ? '✓' : '✗'} ${c.check}: ${c.why}`)));
    input.oninput = () => (draw(), summary());
    draw();
    return { name, rules, input, el: h('div', { class: 'vd-row' }, h('label', { class: 'small' }, h('b', {}, name), h('div', { class: 'muted small' }, ruleText(rules))), h('div', {}, input, list)) };
  });
  const sum = h('p', { 'aria-live': 'polite' });
  const summary = () => {
    const bad = rows.filter((r) => validateValue(r.input.value, r.rules).some((c) => !c.ok)).map((r) => r.name);
    sum.className = bad.length ? 'error' : 'ok-line';
    sum.textContent = bad.length ? `The form would be sent back: fix ${bad.join(', ')}.` : 'Every check passes, so the form can be sent.';
  };
  summary();
  return panel('🔐 Validation checks on a form',
    h('p', { class: 'small muted' }, 'Validation checks that data is sensible before it is used. It can’t check that data is true: a valid age can still be the wrong age (that needs verification, like typing a password twice).'),
    rows.map((r) => r.el), sum,
    h('details', {}, h('summary', {}, 'The same checks in Python'), h('pre', { class: 'output small' }, `age = input('Age: ')\nwhile not age.isdigit() or not 11 <= int(age) <= 18:   # type and range\n    age = input('Age must be 11 to 18: ')\n\nname = input('Name: ')\nwhile len(name) < 2 or len(name) > 20:                     # presence and length\n    name = input('Name must be 2 to 20 characters: ')`)));
}

function testDataTab() {
  const min = h('input', { type: 'number', class: 'st-num', value: 11, 'aria-label': 'Lowest allowed' });
  const max = h('input', { type: 'number', class: 'st-num', value: 18, 'aria-label': 'Highest allowed' });
  const out = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const [a, b] = [Number(min.value), Number(max.value)];
    const rules = { presence: true, type: 'integer', min: a, max: b };
    const tests = [[String(Math.round((a + b) / 2)), 'Normal'], [String(a), 'Boundary'], [String(b), 'Boundary'], [String(a - 1), 'Boundary (just outside)'], [String(b + 1), 'Boundary (just outside)'], ['abc', 'Erroneous'], ['12.5', 'Erroneous'], ['', 'Erroneous (empty)']];
    out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Test data'), h('th', {}, 'Kind'), h('th', {}, 'Expected')),
      tests.map(([v, kind]) => {
        const ok = validateValue(v, rules).every((c) => c.ok);
        return h('tr', {}, h('td', { class: 'mono' }, v === '' ? '(nothing)' : v), h('td', {}, kind), h('td', { class: ok ? 'ok-line' : 'error' }, ok ? 'Accepted' : 'Rejected'));
      })));
  };
  min.oninput = max.oninput = draw;
  draw();
  return panel('🧪 Normal, boundary and erroneous test data', h('p', { class: 'small muted' }, 'Exams ask for test data to check a validation rule. Set the range and the table fills in itself: normal data is accepted, boundary data sits on the edges, and erroneous data should be rejected.'),
    h('div', { class: 'row' }, h('label', { class: 'small' }, 'From ', min), h('label', { class: 'small' }, ' to ', max)), out);
}

export function lab() {
  return labTabs([['🔐 Form', formTab], ['🧪 Test data', testDataTab]]);
}

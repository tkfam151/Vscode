// 🏷 Types and casting lab: the type of any Python value, what int(), float(), str(), bool() and
// list() turn a value into (or the error they give), and a quick "what type is it?" quiz.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { evalPy } from './py-eval.js';
import { truthyTab, mathTab } from './lab-pytabs.js';

const EXAMPLES = ['7', '7.0', "'7'", 'True', 'None', '[1, 2]', '(1, 2)', "{'a': 1}", '{1, 2}', '3 / 2', '3 // 2', "'3' + '4'", "3 * 'ab'", "int('12') + 1", '2 ** 0.5'];
const TYPE_TEXT = {
  int: 'a whole number',
  float: 'a number with a decimal point',
  str: 'text (a string)',
  bool: 'True or False',
  NoneType: 'nothing (None)',
  list: 'a list you can change',
  tuple: 'a tuple that can’t be changed',
  dict: 'a dictionary of keys and values',
  set: 'a set: no repeats, no order',
};

function typeTab() {
  const val = h('input', { class: 'mono', value: "'42'", 'aria-label': 'A Python value or expression' });
  const out = h('div', { 'aria-live': 'polite' });
  const run = async (exprs) => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy('', exprs);
      out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Value'), h('th', {}, 'type()'), h('th', {}, 'What it is')),
        exprs.map((e, i) => h('tr', {}, h('td', { class: 'mono' }, e), res[i].error ? h('td', { class: 'error', colspan: 2 }, res[i].error) : [h('td', { class: 'mono ty-type' }, res[i].type), h('td', {}, `${TYPE_TEXT[res[i].type] || 'another type'} = ${res[i].repr}`)]))));
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  return panel('🏷 What type is it?',
    h('p', { class: 'small muted' }, 'Type any Python value or sum and see its type. Quotes make text, a decimal point makes a float, and / always gives a float.'),
    h('div', { class: 'row' }, val, h('button', { class: 'btn small', type: 'button', onclick: () => val.value.trim() && run([val.value.trim()]) }, 'Show the type')),
    h('div', { class: 'row git-chips' }, EXAMPLES.map((e) => h('button', { type: 'button', class: 'chip mono', onclick: () => ((val.value = e), run([e])) }, e))),
    out);
}

const CASTS = ['int(x)', 'float(x)', 'str(x)', 'bool(x)', 'list(x)'];
function castTab() {
  const val = h('input', { class: 'mono', value: "'12'", 'aria-label': 'The value x' });
  const out = h('div', { 'aria-live': 'polite' });
  const run = async () => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy(`x = ${val.value.trim() || 'None'}`, CASTS);
      out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Cast'), h('th', {}, 'Gives'), h('th', {}, 'Type')),
        CASTS.map((c, i) => h('tr', {}, h('td', { class: 'mono' }, c), res[i].error ? h('td', { class: 'error', colspan: 2 }, res[i].error) : [h('td', { class: 'mono' }, res[i].repr), h('td', { class: 'mono' }, res[i].type)]))));
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, `x couldn’t be made: ${e.message}`));
    }
  };
  val.onkeydown = (e) => e.key === 'Enter' && run();
  run();
  return panel('🔄 Casting: turning one type into another',
    h('p', { class: 'small muted' }, 'input() always gives a string, so numbers typed in need int() or float(). Try x = \'12\', \'3.5\', \'hello\', 0, \'\' or 3.9.'),
    h('div', { class: 'row' }, h('label', { class: 'small' }, 'x = ', val), h('button', { class: 'btn small', type: 'button', onclick: run }, 'Cast it')),
    h('div', { class: 'row git-chips' }, ["'12'", "'3.5'", "'hello'", '3.9', '0', "''", "'False'", '[]'].map((e) => h('button', { type: 'button', class: 'chip mono', onclick: () => ((val.value = e), run()) }, e))),
    out,
    h('p', { class: 'small muted' }, 'bool() is False only for empty or zero things: 0, 0.0, \'\', [], None. Even the text \'False\' is True!'));
}

/** [expression, its type], checked in Python. */
export const TYPE_QUIZ = [
  ['42', 'int'], ['4.2', 'float'], ["'42'", 'str'], ['42 / 2', 'float'], ['42 // 2', 'int'], ['42 > 7', 'bool'],
  ["'4' + '2'", 'str'], ['int(4.9)', 'int'], ["float('3')", 'float'], ['len("hi")', 'int'], ['[4, 2]', 'list'], ['(4, 2)', 'tuple'],
  ["{'x': 4}", 'dict'], ['None', 'NoneType'], ['str(4) * 2', 'str'], ["'7' == 7", 'bool'], ['round(2.5)', 'int'], ['2 ** -1', 'float'], ['abs(-3)', 'int'],
];
function quizTab() {
  const out = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    const [e, t] = TYPE_QUIZ[rand(0, TYPE_QUIZ.length - 1)];
    const fb = h('p', { 'aria-live': 'polite' });
    const pick = (k) => {
      tries++;
      const ok = k === t;
      if (ok) score++;
      best('types', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = `${ok ? '✓ Right' : `✗ It's ${t}`}. Score ${score} / ${tries}.`;
      setTimeout(ask, 1600);
    };
    out.replaceChildren(h('p', {}, 'What type does this give?'), h('p', { class: 'mono li-q' }, e), h('div', { class: 'row' }, ['int', 'float', 'str', 'bool', 'list', 'tuple', 'dict', 'NoneType'].map((k) => h('button', { class: 'btn small mono', type: 'button', onclick: () => pick(k) }, k))), fb);
  };
  ask();
  return panel('🤔 Guess the type', out);
}

export function lab() {
  return labTabs([
    ['🏷 Types', typeTab],
    ['🔄 Casting', castTab],
    ['🤔 Quiz', quizTab],
    ['🤔 Truthy', truthyTab],
    ['🧮 math', mathTab],
  ]);
}

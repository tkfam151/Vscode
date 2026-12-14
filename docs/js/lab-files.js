// 🗂 Files lab: open, write, append and read a pretend file in real Python, one step at a time,
// with what the file holds after each step. Files live only in this page's Python, never on disk.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { evalPy } from './py-eval.js';
import { jsonCsvTab } from './lab-pytabs.js';
import { press } from './keys.js';

const EXAMPLES = {
  'Write then read': "f = open('notes.txt', 'w')\nf.write('Hello\\n')\nf.write('Second line\\n')\nf.close()\nf = open('notes.txt', 'r')\nprint(f.read())\nf.close()",
  'Append': "with open('notes.txt', 'w') as f:\n    f.write('Monday\\n')\nwith open('notes.txt', 'a') as f:\n    f.write('Tuesday\\n')\nwith open('notes.txt', 'w') as f:\n    f.write('Oops, w wipes it\\n')",
  'Read line by line': "with open('notes.txt', 'w') as f:\n    f.write('Ploy,9\\nSam,7\\nAiko,8\\n')\nwith open('notes.txt') as f:\n    lines = f.readlines()\nlines\nfor line in lines:\n    name, mark = line.strip().split(',')\n    print(name, int(mark) * 10)",
  'Numbers need str()': "f = open('notes.txt', 'w')\nf.write(42)\nf.write(str(42))\nf.close()",
  'File not there': "f = open('missing.txt', 'r')",
};
const LOOK = "open('notes.txt').read() if __import__('os').path.exists('notes.txt') else None";

/** Splits a program into steps: each line, with any indented lines under it. */
export const splitSteps = (code) => code.split('\n').reduce((out, line) => {
  if (!line.trim()) return out;
  if (/^\s/.test(line) && out.length) out[out.length - 1] += `\n${line}`;
  else out.push(line);
  return out;
}, []);

export function lab() {
  const code = h('textarea', { class: 'mono', rows: 9, spellcheck: false, 'aria-label': 'Python program' }, EXAMPLES['Write then read']);
  const out = h('div', { 'aria-live': 'polite' });
  let res = [];
  let steps = [];
  let at = 0;
  const show = () => {
    const r = res[at];
    const file = r.after === undefined || r.after === 'None' ? null : r.after;
    out.replaceChildren(
      h('div', { class: 'fl-steps mono' }, steps.map((s, i) => h('div', { class: `fl-step${i === at ? ' now' : i < at ? ' done' : ''}`, ...press(i), onclick: () => ((at = i), show()) }, s))),
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', disabled: at === 0, onclick: () => (at--, show()) }, '◀ Back'), h('span', { class: 'small' }, `Step ${at + 1} of ${steps.length}`), h('button', { class: 'btn small', type: 'button', disabled: at >= steps.length - 1, onclick: () => (at++, show()) }, 'Next ▶')),
      r.printed ? h('pre', { class: 'output small' }, `Printed:\n${r.printed}`) : '',
      r.error ? h('p', { class: 'error' }, r.error) : r.repr !== undefined && r.repr !== 'None' ? h('p', { class: 'small' }, 'Gives back ', h('b', { class: 'mono' }, r.repr)) : '',
      h('h4', {}, '📄 notes.txt now holds'),
      file === null ? h('p', { class: 'muted small' }, 'There is no notes.txt yet.') : h('pre', { class: 'output fl-file' }, file ? file.replace(/\n/g, '↵\n') : '(empty)'),
    );
  };
  const run = async () => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    steps = splitSteps(code.value);
    try {
      const r = await evalPy("import os\nfor _f in ('notes.txt', 'missing.txt'):\n    if os.path.exists(_f): os.remove(_f)", steps, LOOK, true);
      res = r;
      at = 0;
      show();
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  return h('div', {},
    panel('🗂 Files: open, write, append, read',
      h('p', { class: 'small muted' }, 'Run a program, then step through it to see what the file holds after each line. Mode w makes the file empty first, a adds to the end, and r reads. ↵ marks each new line (\\n).'),
      h('div', { class: 'row git-chips' }, Object.keys(EXAMPLES).map((k) => h('button', { type: 'button', class: 'chip', onclick: () => ((code.value = EXAMPLES[k]), run()) }, k))),
      code, h('button', { class: 'btn small', type: 'button', onclick: run }, '▶ Run and step through'), out),
    panel('📖 Modes', h('table', { class: 'grid-table small' }, [['r', 'read (the file must already exist)'], ['w', 'write: makes a new empty file, wiping what was there'], ['a', 'append: adds to the end'], ['with open(…) as f:', 'closes the file for you at the end of the block']].map(([a, b]) => h('tr', {}, h('td', { class: 'mono' }, a), h('td', {}, b))))),
    jsonCsvTab());
}

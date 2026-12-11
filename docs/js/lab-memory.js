// 🧠 Memory diagrams: run a short Python program and step through it, with each variable drawn
// as an arrow to the object it names. Two names for one list, objects made from classes and the
// variables inside a function call become easy to see.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { memWrap } from './lab-kit.js';

const EXAMPLES = {
  'Two names, one list': 'a = [1, 2, 3]\nb = a\nb.append(4)\nprint(a)\nc = a.copy()\nc.append(5)\nprint(a, c)',
  'A class': 'class Pet:\n    def __init__(self, name, age):\n        self.name = name\n        self.age = age\n\nrex = Pet("Rex", 3)\ntom = Pet("Tom", 5)\nfriend = rex\nfriend.age = 4\nprint(rex.age)',
  'A function call': 'def double_all(nums):\n    out = []\n    for n in nums:\n        out.append(n * 2)\n    return out\n\nmarks = [3, 5, 8]\nbig = double_all(marks)\nprint(big)',
  'A dictionary': 'scores = {"Ploy": 9, "Sam": 7}\nscores["Aiko"] = 8\nnames = list(scores)\nprint(names)',
  'Numbers and text': 'x = 5\ny = x\nx = x + 1\nword = "hi"\nshout = word.upper()\nprint(x, y, shout)',
};
const COLORS = ['#2563eb', '#16a34a', '#db2777', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626'];
const col = (r) => COLORS[(r - 1) % COLORS.length];

const val = (ref) => (ref.r ? h('span', { class: 'mem-ref', style: `--c:${col(ref.r)}` }, `→ #${ref.r}`) : h('span', { class: 'mem-prim mono' }, ref.v));

function picture(step) {
  const frames = h('div', { class: 'mem-col' }, h('h4', {}, 'Names (frames)'), step.frames.map((f) =>
    h('div', { class: 'mem-frame' }, h('b', { class: 'small' }, f.name), Object.keys(f.vars).length
      ? h('table', { class: 'mem-vars' }, Object.entries(f.vars).map(([k, v]) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', {}, val(v)))))
      : h('p', { class: 'small muted' }, '(no variables yet)'))));
  const objs = Object.entries(step.heap);
  const obj = ([id, o]) =>
    h('div', { class: 'mem-obj', style: `--c:${col(Number(id))}` }, h('span', { class: 'mem-id small' }, `#${id} ${o.t}`),
      o.pairs
        ? h('table', { class: 'mem-vars' }, o.pairs.map(([k, v]) => h('tr', {}, h('td', { class: 'mono' }, k), h('td', {}, val(v)))))
        : h('div', { class: 'mem-items' }, (o.items || []).map((v, i) => h('div', { class: 'mem-cell' }, h('span', { class: 'muted small' }, String(i)), val(v)))));
  const heap = h('div', { class: 'mem-col' }, h('h4', {}, 'Objects'), objs.length ? objs.map(obj) : h('p', { class: 'small muted' }, 'Lists, dictionaries and objects from classes appear here.'));
  return h('div', { class: 'mem-two' }, frames, heap);
}

export function lab() {
  const code = h('textarea', { class: 'code-input mono', rows: 10, spellcheck: 'false', 'aria-label': 'Python code' }, EXAMPLES['Two names, one list']);
  const ex = h('select', { 'aria-label': 'Examples', onchange: () => ex.value && ((code.value = EXAMPLES[ex.value]), (ex.value = '')) }, h('option', { value: '' }, '📚 Examples…'), Object.keys(EXAMPLES).map((k) => h('option', { value: k }, k)));
  const lines = h('pre', { class: 'mem-code mono' });
  const view = h('div', { 'aria-live': 'polite' });
  const out = h('pre', { class: 'pseudo-out', hidden: true });
  const slider = h('input', { type: 'range', min: 0, max: 0, value: 0, 'aria-label': 'Step' });
  const info = h('span', { class: 'small muted' });
  const controls = h('div', { class: 'row cl-row', hidden: true },
    h('button', { type: 'button', class: 'btn small', onclick: () => go(Number(slider.value) - 1) }, '◀'), slider,
    h('button', { type: 'button', class: 'btn small', onclick: () => go(Number(slider.value) + 1) }, '▶'), info);
  let steps = [];
  const go = (i) => {
    if (!steps.length) return;
    i = Math.max(0, Math.min(steps.length - 1, i));
    slider.value = i;
    const s = steps[i];
    info.textContent = `Step ${i + 1} of ${steps.length}`;
    lines.replaceChildren(...code.value.split('\n').map((l, n) => h('div', { class: n + 1 === s.line ? 'mem-now' : '' }, h('span', { class: 'muted' }, String(n + 1).padStart(2, ' ') + '  '), l || ' ')));
    view.replaceChildren(picture(s));
    out.textContent = s.out || '';
    out.hidden = !s.out;
  };
  slider.oninput = () => go(Number(slider.value));
  const runBtn = h('button', { type: 'button', class: 'btn primary', onclick: async () => {
    runBtn.disabled = true;
    view.replaceChildren(h('p', { class: 'muted small' }, 'Running…'));
    try {
      const { runPython } = await import('./contest.js');
      const r = await runPython(memWrap(code.value), '', 20000);
      const at = r.output.lastIndexOf('@@MEM@@');
      if (at < 0) throw new Error(r.status === 124 ? 'It ran for too long.' : 'It could not be run.');
      const d = JSON.parse(r.output.slice(at + 7).trim().split('\n')[0]);
      steps = d.steps;
      slider.max = Math.max(0, steps.length - 1);
      controls.hidden = !steps.length;
      if (steps.length) go(0);
      else view.replaceChildren();
      if (d.error) view.append(h('p', { class: 'ht-status bad small' }, `Stopped with ${d.error}`));
    } catch (e) {
      view.replaceChildren(h('p', { class: 'error' }, e.message));
    }
    runBtn.disabled = false;
  } }, '▶ Run and draw');
  return h('div', {},
    panel('🧠 Memory diagrams',
      h('p', { class: 'small muted' }, 'Each name points at an object. Two names can point at the same list, so changing one changes both.'),
      h('div', { class: 'row cl-row' }, ex, runBtn), code, controls, lines, view, out),
    panel('📖 Names and objects', h('p', { class: 'small' }, 'Numbers and text are shown inside the box. Lists, dictionaries and objects made from a class live on their own, with a # number; a name holding ', h('b', {}, '→ #1'), ' points at object #1. ', h('code', {}, 'b = a'), ' makes a second name for the same object; ', h('code', {}, 'a.copy()'), ' makes a new one.')),
  );
}

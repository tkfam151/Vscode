// 📚 Lists lab: a Python list drawn as boxes with their indexes. Click a method to run it in real
// Python and see what it gives back and whether it changed the list. Plus a "changes or gives?" quiz.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { evalPy } from './py-eval.js';

const START = '[5, 3, 8, 1]';
const METHODS = [
  ['nums.append(7)', 'change', 'Adds one item at the end.'],
  ['nums.insert(0, 9)', 'change', 'Adds an item at an index, moving the rest along.'],
  ['nums.extend([2, 2])', 'change', 'Adds every item of another list.'],
  ['nums.pop()', 'both', 'Takes the last item out and gives it back.'],
  ['nums.pop(0)', 'both', 'Takes the item at index 0 out and gives it back.'],
  ['nums.remove(8)', 'change', 'Takes out the first 8 (an error if there is none).'],
  ['nums.sort()', 'change', 'Sorts the list itself, smallest first.'],
  ['nums.reverse()', 'change', 'Turns the list itself around.'],
  ['nums.index(8)', 'gives', 'The index of the first 8.'],
  ['nums.count(3)', 'gives', 'How many 3s there are.'],
  ['len(nums)', 'gives', 'How many items.'],
  ['sorted(nums)', 'gives', 'A new sorted list. nums stays as it was.'],
  ['nums + [4]', 'gives', 'A new, longer list. nums stays as it was.'],
  ['nums[1:3]', 'gives', 'A new list of items 1 and 2.'],
  ['max(nums)', 'gives', 'The biggest item.'],
  ['nums.clear()', 'change', 'Empties the list.'],
];

/** The items of a simple list repr, like [5, 'a', 2.5], as strings (good enough for drawing). */
const items = (repr) => {
  const inner = repr.trim().replace(/^\[|\]$/g, '').trim();
  if (!inner) return [];
  const out = [];
  let depth = 0;
  let cur = '';
  let q = '';
  for (const ch of inner) {
    if (q) (cur += ch), ch === q && (q = '');
    else if (ch === "'" || ch === '"') (q = ch), (cur += ch);
    else if ('[({'.includes(ch)) depth++, (cur += ch);
    else if ('])}'.includes(ch)) depth--, (cur += ch);
    else if (ch === ',' && !depth) out.push(cur.trim()), (cur = '');
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

function methodsTab() {
  let state = START;
  const boxes = h('div', { class: 'li-boxes' });
  const log = h('ol', { class: 'small li-log', reversed: true });
  const own = h('input', { class: 'mono', placeholder: 'Try your own, like nums.insert(2, 6)', 'aria-label': 'Your own Python' });
  const status = h('p', { class: 'small muted', 'aria-live': 'polite' });
  const draw = (changed = false) => {
    const list = items(state);
    boxes.replaceChildren(h('span', { class: 'mono li-name' }, 'nums ='), ...(list.length ? list.map((v, i) => h('div', { class: `li-box${changed ? ' moved' : ''}` }, h('span', { class: 'li-v mono' }, v), h('span', { class: 'li-i' }, `${i} / ${i - list.length}`))) : [h('span', { class: 'mono muted' }, '[]  (empty)')]));
  };
  const run = async (code) => {
    status.textContent = 'Running Python…';
    try {
      const [r] = await evalPy(`nums = ${state}`, [code], 'nums');
      status.textContent = '';
      const before = state;
      if (r.after) state = r.after;
      const changed = before !== state;
      const gave = r.error ? h('span', { class: 'error' }, r.error) : r.repr === undefined || r.repr === 'None' ? h('span', {}, 'gives back nothing (None)') : h('span', {}, 'gives back ', h('b', { class: 'mono' }, r.repr));
      log.prepend(h('li', {}, h('span', { class: 'mono' }, code), ' → ', gave, ' · ', changed ? h('b', {}, 'the list changed') : h('span', { class: 'muted' }, 'the list stayed the same')));
      while (log.children.length > 8) log.lastChild.remove();
      draw(changed);
    } catch (e) {
      status.textContent = e.message;
    }
  };
  draw();
  return panel('📚 List methods',
    h('p', { class: 'small muted' }, 'Each box shows an item with its index from the front and from the back. Some methods change the list itself, others give back a new value and leave it alone.'),
    boxes,
    h('div', { class: 'row git-chips' }, METHODS.map(([m, , tip]) => h('button', { type: 'button', class: 'chip mono', title: tip, onclick: () => run(m) }, m))),
    h('div', { class: 'row' }, own, h('button', { class: 'btn small', type: 'button', onclick: () => own.value.trim() && run(own.value.trim()) }, 'Run'), h('button', { class: 'btn small', type: 'button', onclick: () => ((state = START), log.replaceChildren(), draw()) }, 'Start again')),
    status, log);
}

function quizTab() {
  const out = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    const [m, kind, tip] = METHODS[rand(0, METHODS.length - 1)];
    const fb = h('p', { 'aria-live': 'polite' });
    const pick = (k) => {
      tries++;
      const ok = k === kind;
      if (ok) score++;
      best('lists', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = `${ok ? '✓ Right' : '✗ Not quite'}: ${tip} Score ${score} / ${tries}.`;
      setTimeout(ask, 2000);
    };
    out.replaceChildren(
      h('p', {}, 'nums = [5, 3, 8, 1]. What does this do?'),
      h('p', { class: 'mono li-q' }, m),
      h('div', { class: 'row' }, [['change', 'Changes nums, gives back None'], ['gives', 'Gives back a value, nums stays the same'], ['both', 'Changes nums and gives back an item']].map(([k, label]) => h('button', { class: 'btn small', type: 'button', onclick: () => pick(k) }, label))),
      fb,
    );
  };
  ask();
  return panel('🤔 Changes the list, or gives back a value?', out);
}

export function lab() {
  return labTabs([
    ['📚 Methods', methodsTab],
    ['🤔 Quiz', quizTab],
  ]);
}

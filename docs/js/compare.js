// 📊 Compare classes: pick two or more of your classes and see the same
// numbers side by side, with a bar for each, so you can spot which group
// needs more time (hand-ins, marks, how many are coding).
import { h } from './assignments.js';

const pct = (a, b) => (b ? Math.round((a * 100) / b) : null);

// the rows of the table: label, how to work it out, how to show it, whether higher is better
export const ROWS = [
  ['👥 Students', (c) => c.students, (v) => String(v), null],
  ['💻 Coded this week', (c) => pct(c.active7, c.students), (v) => `${v}%`, true],
  ['📅 Coded this month', (c) => pct(c.active30, c.students), (v) => `${v}%`, true],
  ['⏱ Minutes each (30 days)', (c) => (c.students ? Math.round(c.minutes30 / c.students) : null), (v) => `${v} min`, true],
  ['📝 Work set', (c) => c.work, (v) => String(v), null],
  ['📥 Handed in (past due)', (c) => pct(c.handedIn, c.due * c.students), (v) => `${v}%`, true],
  ['⏰ Handed in late', (c) => c.late, (v) => String(v), false],
  ['🎯 Average mark', (c) => c.avgMark, (v) => `${v}%`, true],
  ['✍ Waiting to mark', (c) => c.toMark, (v) => String(v), false],
];

export function compareView({ backend, page }) {
  const KEY = 'classcode_compare';
  let picked = [];
  try {
    picked = JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {}
  const pickBox = h('div', { class: 'cmp-pick' }, h('p', { class: 'muted small' }, 'Loading…'));
  const out = h('div', { class: 'cmp-out' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });

  const draw = async () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(picked));
    } catch {}
    if (picked.length < 2) return out.replaceChildren(h('p', { class: 'muted' }, 'Tick two or more classes to compare them.'));
    out.replaceChildren(h('p', { class: 'muted small' }, 'Working it out…'));
    let list;
    try {
      list = await backend.compareClasses(picked);
    } catch (e) {
      return out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
    const head = h('tr', {}, h('th', {}, ''), list.map((c) => h('th', { scope: 'col' }, h('a', { href: `#/class/${c.id}` }, c.name), c.teacherName ? h('div', { class: 'muted small' }, c.teacherName) : '')));
    const rows = ROWS.map(([label, get, show, better]) => {
      const vals = list.map(get);
      const nums = vals.filter((v) => v != null);
      const max = Math.max(1, ...nums);
      const best = better == null || nums.length < 2 ? null : better ? Math.max(...nums) : Math.min(...nums);
      const worst = better == null || nums.length < 2 ? null : better ? Math.min(...nums) : Math.max(...nums);
      return h(
        'tr',
        {},
        h('th', { scope: 'row' }, label),
        vals.map((v) =>
          h(
            'td',
            { class: best !== worst && v === best ? 'cmp-best' : best !== worst && v === worst ? 'cmp-worst' : '' },
            v == null ? h('span', { class: 'muted' }, '—') : [h('span', { class: 'cmp-val' }, show(v)), h('span', { class: 'cmp-bar', 'aria-hidden': 'true' }, h('span', { style: `width: ${Math.round((v * 100) / max)}%` }))],
          ),
        ),
      );
    });
    out.replaceChildren(
      h('div', { class: 'cmp-scroll' }, h('table', { class: 'cmp-table' }, h('thead', {}, head), h('tbody', {}, rows))),
      h('p', { class: 'muted small' }, 'Green is the best of these classes and orange the one to look at, for the rows where higher or lower is better. "Handed in" counts work whose due date has passed. Marks are from work you have returned.'),
    );
  };

  backend
    .listClasses()
    .then((classes) => {
      const mine = classes.filter((c) => !c.archivedAt);
      picked = picked.filter((id) => mine.some((c) => c.id === id));
      if (!picked.length) picked = mine.slice(0, 4).map((c) => c.id);
      pickBox.replaceChildren(
        ...(mine.length < 2
          ? [h('p', { class: 'muted' }, 'You need two or more classes to compare.')]
          : mine.map((c) => {
              const box = h('input', { type: 'checkbox', checked: picked.includes(c.id) });
              box.onchange = () => {
                picked = box.checked ? [...picked, c.id].slice(-12) : picked.filter((x) => x !== c.id);
                draw();
              };
              return h('label', { class: 'cmp-chip' }, box, ` ${c.name}`);
            })),
      );
      draw();
    })
    .catch((e) => ((err.textContent = e.message), (err.hidden = false)));

  return page(h('p', {}, h('a', { href: '#' }, '← All classes')), h('h2', {}, '📊 Compare classes'), h('p', { class: 'muted' }, 'The same numbers side by side for your classes (up to 12).'), err, pickBox, out);
}

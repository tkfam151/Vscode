// 🖱 Events lab: click, type and move the mouse over a few things and watch the JavaScript events
// they fire, with the facts each event carries (key, mouse position, target) and the
// addEventListener code to catch it. A second part shows events bubbling up through boxes.
import { h } from './assignments.js';
import { panel, labTabs, best } from './labs.js';

const EVENTS = [
  ['click', true, 'a press and release of the mouse button (or a tap)'],
  ['dblclick', false, 'two clicks close together'],
  ['mouseenter', false, 'the mouse moves onto it'],
  ['mouseleave', false, 'the mouse moves off it'],
  ['mousemove', false, 'the mouse moves over it (lots of these!)'],
  ['keydown', true, 'a key is pressed'],
  ['keyup', false, 'a key is let go'],
  ['input', true, 'the text in a box changes'],
  ['focus', false, 'it is clicked or tabbed into'],
  ['blur', false, 'it loses focus'],
];
const facts = (e) => {
  const f = { 'event.type': e.type, 'event.target': `<${e.target.tagName.toLowerCase()}${e.target.id ? ` id="${e.target.id}"` : ''}>` };
  if ('key' in e && e.key !== undefined) Object.assign(f, { 'event.key': JSON.stringify(e.key), 'event.code': JSON.stringify(e.code), 'event.shiftKey': e.shiftKey });
  if ('clientX' in e) Object.assign(f, { 'event.offsetX': Math.round(e.offsetX), 'event.offsetY': Math.round(e.offsetY), 'event.button': e.button });
  if (e.type === 'input') f['event.target.value'] = JSON.stringify(e.target.value);
  return f;
};

function watchTab() {
  const on = new Set(EVENTS.filter(([, d]) => d).map(([n]) => n));
  const seen = new Set();
  const log = h('ol', { class: 'ev-log mono small', reversed: true });
  const detail = h('div', {});
  let lastMove = 0;
  const show = (e) => {
    if (!on.has(e.type)) return;
    if (e.type === 'mousemove') {
      if (Date.now() - lastMove < 150) return;
      lastMove = Date.now();
    }
    seen.add(e.type);
    best('events', seen.size);
    const f = facts(e);
    log.prepend(h('li', {}, `${e.type} on ${f['event.target']}${f['event.key'] ? ` key ${f['event.key']}` : ''}${'event.offsetX' in f ? ` at (${f['event.offsetX']}, ${f['event.offsetY']})` : ''}`));
    while (log.children.length > 12) log.lastChild.remove();
    const id = e.target.id;
    detail.replaceChildren(
      h('table', { class: 'grid-table small mono' }, Object.entries(f).map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, String(v))))),
      h('pre', { class: 'mono small ck-wire' }, `const el = document.getElementById(${JSON.stringify(id)});\nel.addEventListener(${JSON.stringify(e.type)}, (event) => {\n  console.log(${Object.keys(f).filter((k) => k !== 'event.target').slice(0, 3).join(', ')});\n});`),
      h('p', { class: 'small muted' }, `${seen.size} of ${EVENTS.length} kinds of event seen.`),
    );
  };
  const btn = h('button', { id: 'myButton', type: 'button', class: 'btn primary' }, 'Click me');
  const box = h('input', { id: 'myBox', placeholder: 'Type here', 'aria-label': 'Type here' });
  const area = h('div', { id: 'myArea', class: 'ev-area', tabindex: 0 }, 'Move the mouse here');
  for (const el of [btn, box, area]) for (const [n] of EVENTS) el.addEventListener(n, show);
  const picks = h('div', { class: 'row git-chips' }, EVENTS.map(([n, , text]) => h('label', { class: 'chip', title: text }, h('input', { type: 'checkbox', checked: on.has(n), onchange: (e) => (e.target.checked ? on.add(n) : on.delete(n)) }), ` ${n}`)));
  return panel('🖱 Watch the events',
    h('p', { class: 'small muted' }, 'Pick which events to listen for, then click, type and move the mouse over the three things below. Point at an event name to see what fires it.'),
    picks,
    h('div', { class: 'row ev-things' }, btn, box, area),
    h('div', { class: 'tr-two' }, h('div', {}, h('h4', {}, 'What happened (newest first)'), log), h('div', {}, h('h4', {}, 'The last event'), detail)));
}

function bubbleTab() {
  const stop = h('input', { type: 'checkbox', 'aria-label': 'Stop at the inner box' });
  const log = h('ol', { class: 'ev-log mono small' });
  const mk = (id, label, kids = []) => {
    const el = h('div', { id, class: `ev-nest ev-${id}` }, h('span', { class: 'small' }, label), ...kids);
    el.addEventListener('click', (e) => {
      const first = e.target.closest('.ev-nest') === el;
      if (first) log.replaceChildren();
      el.classList.add('ev-flash');
      setTimeout(() => el.classList.remove('ev-flash'), 400 + log.children.length * 200);
      log.append(h('li', {}, `click reached #${id}${first ? ' (where you clicked)' : ' (bubbled up)'}`));
      if (stop.checked && id === 'inner') e.stopPropagation(), log.append(h('li', { class: 'muted' }, 'event.stopPropagation() — it goes no further'));
    });
    return el;
  };
  const nest = mk('outer', '#outer', [mk('middle', '#middle', [mk('inner', '#inner (click me)')])]);
  return panel('🫧 Bubbling',
    h('p', { class: 'small muted' }, 'Each box has its own click listener. Click the inner box: the click happens there first, then bubbles up to every box around it.'),
    nest,
    h('label', { class: 'small' }, stop, ' Call event.stopPropagation() in the inner box'),
    log,
    h('pre', { class: 'mono small ck-wire' }, "inner.addEventListener('click', (event) => {\n  event.stopPropagation(); // the outer boxes never hear about it\n});\n\n// event.preventDefault() is different: it stops the browser's own action,\n// like a link opening or a form sending."));
}

export function lab() {
  return labTabs([
    ['🖱 Watch', watchTab],
    ['🫧 Bubbling', bubbleTab],
  ]);
}

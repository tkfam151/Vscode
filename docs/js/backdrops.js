// The picture behind a class's name, on its card and at the top of its page.
// All twelve are ClassCode's own drawings (docs/backdrops, drawn by tools/draw-backdrops.mjs).
// A teacher can pick one for the class; until then every class gets one of its own.

import { h } from './assignments.js';
import { codeArt } from './home.js';

// [id, name, the class's colour with it (dark enough for white text)]
export const BACKDROPS = [
  ['tide', 'Gold tide', '#24489f'],
  ['silk', 'Emerald silk', '#0b6b50'],
  ['planet', 'Ringed planet', '#4338a3'],
  ['marble', 'Ruby marble', '#9a1f4a'],
  ['circuit', 'Gold circuit', '#0f5f59'],
  ['dunes', 'Desert dusk', '#a8392f'],
  ['aurora', 'Northern lights', '#0d6273'],
  ['orchid', 'Orchids', '#7d3482'],
  ['city', 'City at night', '#5f3596'],
  ['deep', 'Deep sea', '#0b5c86'],
  ['deco', 'Golden fans', '#14506a'],
  ['peaks', 'First light', '#34509e'],
  ['code', 'Lines of code', null], // the simple one: a flat colour with a few lines of code
];
const known = new Map(BACKDROPS.map((b) => [b[0], b]));
const AUTO = BACKDROPS.filter((b) => b[2]).map((b) => b[0]);

const hash = (s) => {
  let n = 2166136261;
  for (const ch of String(s)) n = Math.imul(n ^ ch.codePointAt(0), 16777619) >>> 0;
  return (n ^ (n >>> 13)) >>> 0;
};

// the flat colours, for a class with the simple backdrop
export const CLASS_COLOURS = ['#2563eb', '#0f766e', '#c2410c', '#7c3aed', '#be185d', '#15803d', '#b45309', '#0369a1'];

export const lookOf = (id, seed = '') => {
  const b = known.get(id) || known.get(AUTO[0]);
  return { id: b[0], name: b[1], colour: b[2] || CLASS_COLOURS[hash(seed) % CLASS_COLOURS.length], picture: b[2] ? `backdrops/${b[0]}.svg` : null };
};

/**
 * Which backdrop each class in a list has: Map of class id -> look. The teacher's choice comes first.
 * The others start from one worked out from the class's id, so it stays the same from day to day, and
 * move on to the next free one, so two classes side by side don't look the same.
 */
export function lookFor(classes) {
  const looks = new Map();
  const used = new Set();
  for (const c of classes) {
    if (!known.has(c.backdrop)) continue;
    looks.set(c.id, lookOf(c.backdrop, c.id));
    used.add(c.backdrop);
  }
  // classes that are over come last, so they never take a picture from one that is running
  const rest = classes.filter((c) => !looks.has(c.id)).sort((a, b) => !!a.archivedAt - !!b.archivedAt || (String(a.id) < String(b.id) ? -1 : 1));
  for (const c of rest) {
    if (AUTO.every((id) => used.has(id))) used.clear();
    let i = hash(c.id) % AUTO.length;
    while (used.has(AUTO[i])) i = (i + 1) % AUTO.length;
    used.add(AUTO[i]);
    looks.set(c.id, lookOf(AUTO[i], c.id));
  }
  return looks;
}

/** What an element needs to wear a look: put it on the card, and class "has-bd" on the banner. */
export const lookStyle = (look) => `--cls:${look.colour}` + (look.picture ? `;--bd:url("${look.picture}")` : '');

/**
 * The box where a teacher picks the backdrop. save(id) stores it; the box shows what is saved.
 */
export function openBackdropPicker({ name, seed, current, save }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const tiles = BACKDROPS.map(([id, label]) => {
    const look = lookOf(id, seed);
    const tile = h(
      'button',
      {
        type: 'button',
        class: 'bd-tile',
        'aria-pressed': String(id === current),
        onclick: async () => {
          if (tile.getAttribute('aria-pressed') === 'true') return;
          err.hidden = true;
          const before = tiles.find((t) => t.getAttribute('aria-pressed') === 'true');
          const show = (t) => tiles.forEach((x) => x.setAttribute('aria-pressed', String(x === t)));
          show(tile);
          grid.inert = true;
          try {
            await save(id);
          } catch (e) {
            show(before);
            err.textContent = e.message || String(e);
            err.hidden = false;
          }
          grid.inert = false;
          tile.focus();
        },
      },
      h('span', { class: 'bd-pic' + (look.picture ? ' has-bd' : ''), style: lookStyle(look), 'aria-hidden': 'true' }, !look.picture && codeArt(name)),
      h('span', { class: 'bd-name' }, label),
    );
    return tile;
  });
  const grid = h('div', { class: 'bd-grid' }, tiles);
  const dlg = h(
    'dialog',
    { class: 'card ask bd-box', 'aria-labelledby': 'bd-title' },
    h('h3', { id: 'bd-title' }, 'Choose a backdrop'),
    h('p', { class: 'muted small' }, `Everyone in ${name} sees it. You can change it whenever you like.`),
    grid,
    err,
    h('div', { class: 'row ask-end' }, h('button', { class: 'btn primary', type: 'button', onclick: () => dlg.close() }, 'Done')),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  (tiles.find((t) => t.getAttribute('aria-pressed') === 'true') || tiles[0]).focus();
  return dlg;
}

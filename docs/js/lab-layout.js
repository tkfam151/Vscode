// 🎨 CSS layout playground: change flexbox and grid properties with buttons or by typing, and see
// the boxes move straight away. Challenges show a faint target; your layout is checked by
// comparing where each box ends up with where it should be.
import { h } from './assignments.js';
import { panel, labTabs, best } from './labs.js';

const FLEX_PROPS = [
  ['flex-direction', ['row', 'row-reverse', 'column', 'column-reverse']],
  ['justify-content', ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly']],
  ['align-items', ['stretch', 'flex-start', 'center', 'flex-end']],
  ['flex-wrap', ['nowrap', 'wrap']],
  ['gap', ['0', '8px', '16px', '24px']],
];
const GRID_PROPS = [
  ['grid-template-columns', ['1fr 1fr 1fr', 'repeat(2, 1fr)', '100px 1fr', '1fr 2fr 1fr', 'repeat(4, 1fr)']],
  ['grid-template-rows', ['auto', '60px 60px', '1fr 2fr']],
  ['gap', ['0', '8px', '16px']],
  ['justify-items', ['stretch', 'start', 'center', 'end']],
  ['align-items', ['stretch', 'start', 'center', 'end']],
];

export const CHALLENGES = [
  { mode: 'flex', title: 'Put the three boxes in the middle of the row', items: 3, target: 'display: flex;\njustify-content: center;' },
  { mode: 'flex', title: 'Push the boxes to the right-hand end', items: 3, target: 'display: flex;\njustify-content: flex-end;' },
  { mode: 'flex', title: 'Spread the boxes out: the first at the left, the last at the right', items: 4, target: 'display: flex;\njustify-content: space-between;' },
  { mode: 'flex', title: 'Stack the boxes in a column, centred left to right', items: 3, target: 'display: flex;\nflex-direction: column;\nalign-items: center;' },
  { mode: 'flex', title: 'Put the boxes at the bottom of the box, in the middle', items: 3, target: 'display: flex;\njustify-content: center;\nalign-items: flex-end;' },
  { mode: 'flex', title: 'Reverse the order, with 16px gaps', items: 3, target: 'display: flex;\nflex-direction: row-reverse;\njustify-content: flex-end;\ngap: 16px;' },
  { mode: 'grid', title: 'Make a grid with 3 equal columns', items: 6, target: 'display: grid;\ngrid-template-columns: 1fr 1fr 1fr;' },
  { mode: 'grid', title: 'A narrow 100px sidebar column and a wide column, with 8px gaps', items: 4, target: 'display: grid;\ngrid-template-columns: 100px 1fr;\ngap: 8px;' },
  { mode: 'grid', title: '4 equal columns with 16px gaps', items: 8, target: 'display: grid;\ngrid-template-columns: repeat(4, 1fr);\ngap: 16px;' },
  { mode: 'grid', title: 'A middle column twice as wide as the others, boxes centred in their cells', items: 3, target: 'display: grid;\ngrid-template-columns: 1fr 2fr 1fr;\njustify-items: center;' },
];

const START = { flex: 'display: flex;\n', grid: 'display: grid;\n' };

/** Keeps only safe `property: value;` declarations (no url(), no braces). */
export function cleanCss(text) {
  return String(text || '')
    .split(/[;\n]/)
    .map((l) => l.trim())
    .filter((l) => /^[a-z-]+\s*:\s*[^{}<>]+$/i.test(l) && !/url\s*\(|expression|@import/i.test(l))
    .map((l) => `${l};`)
    .join(' ');
}

/** Sets (or adds) one declaration in the CSS text. */
export function setProp(text, prop, value) {
  const re = new RegExp(`^\\s*${prop}\\s*:.*$`, 'm');
  const line = `${prop}: ${value};`;
  return re.test(text) ? text.replace(re, line) : `${text.replace(/\s*$/, '')}\n${line}\n`;
}

const box = (n, cls = '') => h('div', { class: `lay-box ${cls}` }, Array.from({ length: n }, (_, i) => h('div', { class: `lay-item c${i % 6}` }, String(i + 1))));

/** Where each item sits inside its box, as fractions of the box size. */
const spots = (el) => {
  const r = el.getBoundingClientRect();
  return [...el.children].map((c) => {
    const b = c.getBoundingClientRect();
    return [(b.left - r.left) / r.width, (b.top - r.top) / r.height, b.width / r.width, b.height / r.height];
  });
};
const same = (a, b) => a.length === b.length && a.every((p, i) => p.every((v, j) => Math.abs(v - b[i][j]) < 0.01));

function editor(mode, challenge, onSolved) {
  const items = challenge?.items || (mode === 'grid' ? 6 : 3);
  let n = items;
  const css = h('textarea', { class: 'code-input lay-css', rows: 7, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'CSS for the container' }, START[mode]);
  const stage = h('div', { class: 'lay-stage' });
  const mine = box(n);
  const ghost = challenge ? box(n, 'lay-ghost') : null;
  const verdict = h('p', { 'aria-live': 'polite' });
  let done = false;
  const apply = () => {
    mine.setAttribute('style', cleanCss(css.value));
    if (!ghost) return;
    ghost.setAttribute('style', cleanCss(challenge.target));
    requestAnimationFrame(() => {
      const ok = same(spots(mine), spots(ghost));
      verdict.className = ok ? 'ok-line' : 'muted small';
      verdict.textContent = ok ? '✓ That matches the target!' : 'Make your coloured boxes sit on top of the dotted ones.';
      if (ok && !done) (done = true), onSolved?.();
    });
  };
  css.oninput = apply;
  const props = mode === 'grid' ? GRID_PROPS : FLEX_PROPS;
  const pickers = h(
    'div',
    { class: 'lay-pickers' },
    props.map(([p, vals]) => h('div', { class: 'lay-prop' }, h('span', { class: 'mono small' }, `${p}:`), vals.map((v) => h('button', { class: 'chip', type: 'button', onclick: () => ((css.value = setProp(css.value, p, v)), apply()) }, v)))),
  );
  const count = challenge
    ? ''
    : h('label', { class: 'small' }, 'Boxes ', h('input', { type: 'number', min: 1, max: 12, value: n, style: 'width:5em', oninput: (e) => {
        n = Math.max(1, Math.min(12, Number(e.target.value) || 1));
        mine.replaceChildren(...box(n).children);
        apply();
      } }));
  stage.append(...[ghost, mine].filter(Boolean));
  apply();
  return h('div', {}, pickers, h('div', { class: 'lay-cols' }, h('div', {}, h('div', { class: 'small muted' }, '.box {'), css, h('div', { class: 'small muted' }, '}'), count), stage), verdict);
}

export function lab() {
  const challenges = () => {
    let i = 0;
    const solved = new Set();
    try {
      JSON.parse(localStorage.getItem('classcode_lab_layout_done') || '[]').forEach((x) => solved.add(x));
    } catch {}
    const out = h('div', {});
    const list = h('div', { class: 'row lay-list' });
    const show = () => {
      list.replaceChildren(...CHALLENGES.map((c, j) => h('button', { type: 'button', class: `chip${j === i ? ' on' : ''}`, 'aria-pressed': String(j === i), onclick: () => ((i = j), show()) }, `${solved.has(j) ? '✓' : c.mode === 'grid' ? '▦' : '↔'} ${j + 1}`)));
      const c = CHALLENGES[i];
      out.replaceChildren(
        h('div', { class: 'lg-challenge' }, h('b', {}, `🎯 ${i + 1}. `), c.title, h('div', { class: 'small muted' }, `Use ${c.mode === 'grid' ? 'grid' : 'flexbox'}. ${solved.size} of ${CHALLENGES.length} solved.`)),
        editor(c.mode, c, () => {
          solved.add(i);
          best('layout', solved.size);
          try {
            localStorage.setItem('classcode_lab_layout_done', JSON.stringify([...solved]));
          } catch {}
          list.children[i].textContent = `✓ ${i + 1}`;
        }),
        i < CHALLENGES.length - 1 ? h('button', { class: 'btn small', type: 'button', onclick: () => ((i += 1), show()) }, 'Next challenge →') : '',
      );
    };
    show();
    return h('div', {}, list, out);
  };
  return h(
    'div',
    {},
    labTabs([
      ['↔ Flexbox', () => panel('↔ Flexbox: boxes in a row or a column', editor('flex'))],
      ['▦ Grid', () => panel('▦ Grid: boxes in rows and columns', editor('grid'))],
      ['🎯 Challenges', () => panel('🎯 Layout challenges', challenges())],
    ]),
    h('details', { class: 'card' }, h('summary', {}, '📖 What the properties do'), h('table', { class: 'grid-table small' }, [
      ['flex-direction', 'Which way the boxes go: in a row or a column (or reversed).'],
      ['justify-content', 'Where the boxes sit along that direction, and how spare space is shared.'],
      ['align-items', 'Where the boxes sit the other way (across).'],
      ['flex-wrap', 'Whether boxes move onto a new line when they run out of room.'],
      ['gap', 'The space between boxes.'],
      ['grid-template-columns', 'How many columns and how wide. 1fr is one share of the spare space.'],
      ['grid-template-rows', 'How tall each row is.'],
      ['justify-items / align-items', 'Where each box sits inside its grid cell.'],
    ].map(([a, b]) => h('tr', {}, h('td', { class: 'mono' }, a), h('td', {}, b))))),
  );
}

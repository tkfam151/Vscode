// 🎨 CSS layout playground: change flexbox and grid properties with buttons or by typing, and see
// the boxes move straight away. Challenges show a faint target; your layout is checked by
// comparing where each box ends up with where it should be.
import { h } from './assignments.js';
import { panel, labTabs, best } from './labs.js';
import { activeMedia, boxSizes } from './lab-kit.js';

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

// 📱 Responsive CSS: media queries with a page width you can drag, and checks that measure the
// page at a phone width and a laptop width.
const R_HTML = '<h1>My class</h1><div class="side">📌 Sidebar: links</div><div class="cards"><div class="card">Python</div><div class="card">HTML</div><div class="card">SQL</div></div>';
const R_CSS = `.cards { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.card { background: #dbeafe; padding: 12px; border-radius: 8px; }
.side { background: #fef3c7; padding: 8px; margin-bottom: 8px; }
h1 { font-size: 24px; }

@media (max-width: 600px) {
  /* rules here only work when the page is 600px wide or less */
}`;
const R_KEY = 'classcode_lab_responsive_done';
const R_CHECKS = [
  ['One card per row on a phone (400px), three in a row on a laptop (900px)', (d, w) => {
    const c = [...d.querySelectorAll('.card')].map((e) => e.getBoundingClientRect());
    return w === 400 ? c.every((r) => Math.abs(r.left - c[0].left) < 2) : c.every((r) => Math.abs(r.top - c[0].top) < 2);
  }],
  ['Hide the sidebar on a phone, show it on a laptop', (d, w) => (d.defaultView.getComputedStyle(d.querySelector('.side')).display === 'none') === (w === 400)],
  ['Make the heading bigger on a laptop than on a phone', (d, w, prev) => (w === 400 ? true : parseFloat(d.defaultView.getComputedStyle(d.querySelector('h1')).fontSize) > prev.h1)],
];
function responsive() {
  const done = new Set(JSON.parse(localStorage.getItem(R_KEY) || '[]'));
  const css = h('textarea', { class: 'mono', rows: 11, spellcheck: 'false', 'aria-label': 'CSS' }, R_CSS);
  const width = h('input', { type: 'range', min: 320, max: 1200, step: 10, value: 400, 'aria-label': 'Page width' });
  const wLabel = h('b', { class: 'mono' });
  const frame = h('iframe', { class: 'rs-frame', sandbox: 'allow-same-origin', title: 'Page at this width' });
  const holder = h('div', { class: 'rs-holder' }, frame);
  const media = h('div', { class: 'small' });
  const list = h('ol', { class: 'git-challenges' });
  const fit = () => {
    const w = Number(width.value);
    wLabel.textContent = `${w}px${w <= 480 ? ' 📱 phone' : w <= 900 ? ' 📟 tablet' : ' 💻 laptop'}`;
    frame.style.width = `${w}px`;
    const k = Math.min(1, (holder.clientWidth || w) / w);
    frame.style.transform = `scale(${k})`;
    holder.style.height = `${300 * k}px`;
    const m = activeMedia(css.value, w);
    media.replaceChildren(m.length ? h('ul', { class: 'rs-media' }, m.map((x) => h('li', { class: x.active ? 'on' : '' }, x.active ? '🟢 ' : '⚪ ', h('code', {}, `@media ${x.query}`), x.active ? ' is working at this width' : ' is off at this width'))) : h('span', { class: 'muted' }, 'No @media rules yet.'));
  };
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const check = async () => {
    const keep = width.value;
    const at = {};
    for (const w of [400, 900]) {
      frame.style.width = `${w}px`;
      await frames();
      const d = frame.contentDocument;
      if (!d?.querySelector('.card')) return;
      at[w] = { d, h1: parseFloat(d.defaultView.getComputedStyle(d.querySelector('h1')).fontSize), ok: R_CHECKS.map(([, f]) => f(d, w, at[400] || {})) };
    }
    R_CHECKS.forEach((_, i) => at[400].ok[i] && at[900].ok[i] && done.add(i));
    try {
      localStorage.setItem(R_KEY, JSON.stringify([...done]));
    } catch {}
    best('responsive', done.size);
    list.replaceChildren(...R_CHECKS.map(([t], i) => h('li', { class: done.has(i) ? 'done' : '' }, done.has(i) ? '✅ ' : '⬜ ', t)), h('p', { class: 'small muted' }, `${done.size} of ${R_CHECKS.length} done. Checked at 400px and 900px each time you type.`));
    width.value = keep;
    fit();
  };
  const draw = () => {
    frame.srcdoc = `<style>body{font-family:system-ui,sans-serif;margin:10px}${css.value.replace(/<\/style/gi, '')}</style>${R_HTML}`;
  };
  frame.onload = () => check();
  css.oninput = () => (draw(), fit());
  width.oninput = fit;
  draw();
  requestAnimationFrame(fit);
  return h('div', {},
    h('p', { class: 'small muted' }, 'A media query is CSS that only works at some page widths. Drag the width, then add rules inside @media so the page fits a phone and a laptop.'),
    h('div', { class: 'row' }, h('span', { class: 'small' }, 'Page width'), width, wLabel),
    holder, media,
    h('div', { class: 'lay-cols' }, h('div', {}, css), h('div', {}, h('h4', {}, '🎯 Make it fit'), list)),
    h('details', { class: 'small' }, h('summary', {}, 'Hint'), h('pre', { class: 'mono' }, '@media (max-width: 600px) {\n  .cards { grid-template-columns: 1fr; }\n  .side { display: none; }\n}\n@media (min-width: 900px) {\n  h1 { font-size: 36px; }\n}')),
  );
}

// 📦 Box model: drag width, padding, border and margin and see the real box, its sizes added up,
// and how box-sizing: border-box keeps the width you set.
function boxModel() {
  const v = { width: 200, padding: 20, border: 6, margin: 16, borderBox: false };
  const out = h('div', {});
  const stage = h('div', { class: 'bm-stage' });
  const slider = (key, label, max) => h('label', { class: 'small bm-slider' }, `${label} `, h('input', { type: 'range', min: 0, max, value: v[key], 'aria-label': label, oninput: (e) => ((v[key] = Number(e.target.value)), draw()) }), h('span', { class: 'mono', 'data-for': key }));
  const sliders = h('div', { class: 'bm-sliders' }, slider('width', 'width', 320), slider('padding', 'padding', 60), slider('border', 'border', 20), slider('margin', 'margin', 50));
  const sizing = h('label', { class: 'small' }, h('input', { type: 'checkbox', onchange: (e) => ((v.borderBox = e.target.checked), draw()) }), ' box-sizing: border-box');
  const draw = () => {
    for (const s of sliders.querySelectorAll('[data-for]')) s.textContent = `${v[s.dataset.for]}px`;
    const z = boxSizes(v);
    const box = h('div', { class: 'bm-box', style: `width:${v.width}px;padding:${v.padding}px;border-width:${v.border}px;margin:${v.margin}px;box-sizing:${v.borderBox ? 'border-box' : 'content-box'}` }, h('div', { class: 'bm-content' }, `content ${z.content}px`));
    stage.replaceChildren(h('div', { class: 'bm-margin' }, box));
    const sum = v.borderBox ? `${v.width} (width already holds the padding and border)` : `${v.width} + ${v.padding} + ${v.padding} + ${v.border} + ${v.border}`;
    out.replaceChildren(
      h('p', { class: 'mono small' }, `Box width on the page = ${sum} = ${z.outer}px`),
      h('p', { class: 'mono small' }, `Space it takes up with margin = ${z.outer} + ${v.margin} + ${v.margin} = ${z.space}px`),
      h('pre', { class: 'output small' }, `.box {\n  width: ${v.width}px;\n  padding: ${v.padding}px;\n  border: ${v.border}px solid;\n  margin: ${v.margin}px;${v.borderBox ? '\n  box-sizing: border-box;' : ''}\n}`),
    );
  };
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'Every box has content, then padding (space inside), then a border, then margin (space outside). Green is padding, dark is the border, and the orange dashed area is margin.'), sliders, sizing, stage, out);
}

const POSITIONS = {
  static: 'The normal place in the page. top and left do nothing.',
  relative: 'Moved from where it would normally be. Its old space is kept, so nothing else moves.',
  absolute: 'Taken out of the page and placed inside the nearest parent that has a position (the grey box here). Other boxes close the gap.',
  fixed: 'Placed against the window, so it stays put when the box scrolls. In this lab it is held inside the grey box.',
  sticky: 'Normal until you scroll past it, then it sticks at top. Scroll the grey box to see.',
};
const AREA_LAYOUTS = {
  'Header, sidebar, footer': '"head head"\n"side main"\n"foot foot"',
  'Sidebar on the right': '"head head"\n"main side"\n"foot foot"',
  'Phone (one column)': '"head"\n"main"\n"side"\n"foot"',
  'Full-height sidebar': '"side head"\n"side main"\n"side foot"',
};
function gridAreasTab() {
  const text = h('textarea', { class: 'mono', rows: 4, spellcheck: false, 'aria-label': 'grid-template-areas' });
  text.value = Object.values(AREA_LAYOUTS)[0];
  const stage = h('div', { class: 'ga-stage' });
  const note = h('p', { 'aria-live': 'polite', class: 'small' });
  const css = h('pre', { class: 'output small' });
  const draw = () => {
    const rows = text.value.split('\n').map((l) => l.trim()).filter(Boolean);
    const cells = rows.map((r) => r.replace(/"/g, '').trim().split(/\s+/));
    const cols = Math.max(...cells.map((r) => r.length));
    const ok = cells.every((r) => r.length === cols);
    stage.style.gridTemplateAreas = ok ? rows.map((r) => (r.startsWith('"') ? r : `"${r}"`)).join(' ') : '';
    stage.style.gridTemplateColumns = cols === 1 ? '1fr' : `120px ${'1fr '.repeat(cols - 1)}`.trim();
    const names = [...new Set(cells.flat())].filter((n) => n !== '.');
    stage.replaceChildren(...names.map((n) => h('div', { class: 'ga-box', style: ok ? `grid-area:${n}` : '' }, n)));
    note.className = ok ? 'small' : 'small error';
    note.textContent = ok ? `${rows.length} rows and ${cols} column${cols === 1 ? '' : 's'}. Each name must make a rectangle, and a dot (.) leaves a cell empty.` : 'Every row needs the same number of names.';
    css.textContent = `.page {\n  display: grid;\n  grid-template-areas:\n${rows.map((r) => `    ${r.startsWith('"') ? r : `"${r}"`}`).join('\n')};\n}\n${names.map((n) => `.${n} { grid-area: ${n}; }`).join('\n')}`;
  };
  text.oninput = draw;
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'Name the parts of a page, then draw where they go: one line of names per row. Change the words and the layout follows.'),
    h('div', { class: 'row git-chips' }, Object.entries(AREA_LAYOUTS).map(([k, v]) => h('button', { type: 'button', class: 'chip', onclick: () => ((text.value = v), draw()) }, k))), text, stage, note, css);
}

const EASES = ['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out', 'cubic-bezier(0.5, -0.6, 0.5, 1.6)'];
function transitionTab() {
  const v = { ms: 600, ease: 'ease', prop: 'all' };
  const box = h('div', { class: 'tr-box', tabindex: 0 }, 'Hover or tap me');
  const css = h('pre', { class: 'output small' });
  const slider = h('label', { class: 'small bm-slider' }, 'duration ', h('input', { type: 'range', min: 0, max: 3000, step: 100, value: v.ms, 'aria-label': 'Duration in milliseconds', oninput: (e) => ((v.ms = Number(e.target.value)), draw()) }), h('span', { class: 'mono', 'data-ms': 1 }));
  const eases = h('div', { class: 'row git-chips' });
  const draw = () => {
    slider.querySelector('[data-ms]').textContent = `${v.ms}ms`;
    eases.replaceChildren(...EASES.map((e) => h('button', { type: 'button', class: `chip mono${e === v.ease ? ' on' : ''}`, 'aria-pressed': String(e === v.ease), onclick: () => ((v.ease = e), draw()) }, e.startsWith('cubic') ? 'bounce' : e)));
    box.style.transition = `all ${v.ms}ms ${v.ease}`;
    css.textContent = `.box {\n  transition: all ${v.ms}ms ${v.ease};\n}\n.box:hover {\n  transform: translateX(220px) rotate(8deg);\n  background: #f59f00;\n  border-radius: 50%;\n}`;
  };
  box.onclick = () => box.classList.toggle('go');
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'A transition makes a change happen smoothly instead of all at once. Pick how long it takes and its easing (the speed curve), then hover over the box or tap it.'), slider, eases, h('div', { class: 'tr-track' }, box), css);
}

// 🧷 order and align-self: change one flex item at a time, where it goes in the row and how it
// lines up across it, without touching the HTML.
function orderTab() {
  const items = [{ order: 0, self: 'auto' }, { order: 0, self: 'auto' }, { order: 0, self: 'auto' }];
  const stage = h('div', { class: 'fo-stage' });
  const ctrls = h('div', { class: 'fo-ctrls' });
  const css = h('pre', { class: 'output small' });
  const SELF = ['auto', 'flex-start', 'center', 'flex-end', 'stretch'];
  const draw = () => {
    stage.replaceChildren(...items.map((it, i) => h('div', { class: 'fo-box', style: `order:${it.order};align-self:${it.self};${it.self === 'stretch' ? '' : 'height:' + (40 + i * 14) + 'px'}` }, `Box ${i + 1}`)));
    ctrls.replaceChildren(...items.map((it, i) => h('div', { class: 'fo-row small' }, h('b', {}, `Box ${i + 1}`),
      h('label', {}, ' order ', h('input', { type: 'number', min: -3, max: 5, value: it.order, style: 'width:56px', 'aria-label': `Box ${i + 1} order`, onchange: (e) => ((it.order = Number(e.target.value) || 0), draw()) })),
      h('label', {}, ' align-self ', h('select', { 'aria-label': `Box ${i + 1} align-self`, onchange: (e) => ((it.self = e.target.value), draw()) }, SELF.map((v) => h('option', { value: v, selected: v === it.self }, v)))))));
    const rules = items.map((it, i) => (it.order || it.self !== 'auto' ? `.box${i + 1} {${it.order ? `\n  order: ${it.order};` : ''}${it.self !== 'auto' ? `\n  align-self: ${it.self};` : ''}\n}` : '')).filter(Boolean);
    css.textContent = `.row {\n  display: flex;\n  align-items: flex-start;\n}${rules.length ? '\n' + rules.join('\n') : ''}`;
  };
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'order moves one box along the row: smaller numbers go first, and every box starts at 0. align-self lines up one box across the row, whatever align-items says for the rest. Try making Box 1 come last with order: 1.'), ctrls, stage, css);
}

// 📏 CSS units: the same width in px, %, em, rem, vw and ch, measured live so the difference shows.
const UNITS = [
  ['px', 200, 'Pixels: a fixed size on the screen.'],
  ['%', 50, 'Percent of the parent box’s width.'],
  ['em', 10, 'Times this element’s own font size, so it grows when the text is bigger: tick Big text.'],
  ['rem', 10, 'Times the page’s root font size (16px), whatever the parent does.'],
  ['vw', 30, 'Percent of the window’s width: try making the window narrower.'],
  ['ch', 20, 'About the width of that many "0" characters.'],
];
function unitsTab() {
  let big = false;
  const vals = Object.fromEntries(UNITS.map(([u, v]) => [u, v]));
  const box = h('div', { class: 'un-wrap' });
  const draw = () => {
    box.replaceChildren(...UNITS.map(([u, , tip]) => {
      const bar = h('div', { class: 'un-bar', style: `width:${vals[u]}${u}` }, h('span', {}, `${vals[u]}${u}`));
      const px = h('span', { class: 'small muted mono' });
      const row = h('div', { class: 'un-row', style: big ? 'font-size:24px' : '' },
        h('label', { class: 'small un-lab' }, h('input', { type: 'number', value: vals[u], min: 0, max: 400, style: 'width:64px', 'aria-label': `width in ${u}`, onchange: (e) => ((vals[u] = Number(e.target.value) || 0), draw()) }), ` ${u}`),
        h('div', { class: 'un-track' }, bar), px, h('p', { class: 'small muted un-tip' }, tip));
      requestAnimationFrame(() => (px.textContent = `= ${Math.round(bar.getBoundingClientRect().width)}px`));
      return row;
    }));
  };
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'Each bar sets width in a different unit. The number on the right is how wide it really is on your screen right now.'),
    h('label', { class: 'small' }, h('input', { type: 'checkbox', onchange: (e) => ((big = e.target.checked), draw()) }), ' Big text (font-size: 24px on each row): watch em change but rem stay the same'), box);
}

function positionTab() {
  const v = { position: 'relative', top: 20, left: 30 };
  const stage = h('div', { class: 'ps-stage', tabindex: 0, 'aria-label': 'Example page, scrolls' });
  const note = h('p', { 'aria-live': 'polite' });
  const css = h('pre', { class: 'output small' });
  const pick = h('div', { class: 'row git-chips' });
  const slider = (key, max) => h('label', { class: 'small bm-slider' }, `${key} `, h('input', { type: 'range', min: 0, max, value: v[key], 'aria-label': key, oninput: (e) => ((v[key] = Number(e.target.value)), draw()) }), h('span', { class: 'mono', 'data-for': key }));
  const sliders = h('div', { class: 'bm-sliders' }, slider('top', 120), slider('left', 200));
  const draw = () => {
    for (const s of sliders.querySelectorAll('[data-for]')) s.textContent = `${v[s.dataset.for]}px`;
    pick.replaceChildren(...Object.keys(POSITIONS).map((k) => h('button', { type: 'button', class: `chip mono${k === v.position ? ' on' : ''}`, 'aria-pressed': String(k === v.position), onclick: () => ((v.position = k), draw()) }, k)));
    const pos = v.position === 'fixed' ? 'absolute' : v.position;
    stage.replaceChildren(h('div', { class: 'ps-inner' },
      h('div', { class: 'ps-box' }, 'Box 1'),
      h('div', { class: 'ps-box ps-me', style: `position:${pos};top:${v.top}px;left:${v.left}px` }, `Box 2: ${v.position}`),
      h('div', { class: 'ps-box' }, 'Box 3'),
      ...[4, 5, 6, 7].map((n) => h('div', { class: 'ps-box ps-faint' }, `Box ${n}`))));
    note.textContent = POSITIONS[v.position];
    css.textContent = `.box2 {\n  position: ${v.position};${v.position === 'static' ? '' : `\n  top: ${v.top}px;\n  left: ${v.left}px;`}\n}`;
  };
  draw();
  return h('div', {}, h('p', { class: 'small muted' }, 'Pick a position for Box 2, then move it with top and left. Watch what happens to the boxes around it.'), pick, sliders, stage, note, css);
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
      ['📱 Responsive', () => panel('📱 Responsive pages with media queries', responsive())],
      ['📦 Box model', () => panel('📦 The box model: margin, border, padding', boxModel())],
      ['🗺 Grid areas', () => panel('🗺 Grid areas: name the parts of a page', gridAreasTab())],
      ['✨ Transitions', () => panel('✨ CSS transitions: smooth changes', transitionTab())],
      ['📍 Position', () => panel('📍 CSS position: static, relative, absolute, fixed, sticky', positionTab())],
      ['🧷 Order', () => panel('🧷 order and align-self: move one box', orderTab())],
      ['📏 Units', () => panel('📏 CSS units: px, %, em, rem, vw, ch', unitsTab())],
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

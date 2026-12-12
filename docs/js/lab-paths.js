// 📁 File paths lab: a pretend website folder. Pick the page you are in, type a path (like
// ../images/logo.png) and see which file it reaches, then write paths yourself in challenges.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { resolvePath, relativePath } from './lab-kit.js';

export const FILES = [
  'index.html', 'about.html', 'css/style.css', 'js/app.js', 'images/logo.png', 'images/cats/tom.jpg',
  'pages/contact.html', 'pages/team/staff.html', 'pages/team/photos/ms-lee.jpg',
];
const PAGES = FILES.filter((f) => f.endsWith('.html'));

/** The folder tree as nested rows: [{ name, path, depth, dir }]. */
function treeRows() {
  const rows = [];
  const seen = new Set();
  for (const f of [...FILES].sort()) {
    const parts = f.split('/');
    parts.forEach((p, i) => {
      const path = parts.slice(0, i + 1).join('/');
      if (seen.has(path)) return;
      seen.add(path);
      rows.push({ name: p, path, depth: i, dir: i < parts.length - 1 });
    });
  }
  return rows;
}
const icon = (r) => (r.dir ? '📁' : /\.(png|jpg)$/.test(r.name) ? '🖼' : r.name.endsWith('.css') ? '🎨' : r.name.endsWith('.js') ? '⚙' : '📄');
const tree = (from, to) =>
  h('div', { class: 'fp-tree mono' }, h('div', { class: 'fp-row' }, '📁 my-site/'), treeRows().map((r) =>
    h('div', { class: `fp-row${r.path === from ? ' from' : ''}${r.path === to ? ' to' : ''}`, style: `padding-left:${(r.depth + 1) * 18}px` }, `${icon(r)} ${r.name}${r.dir ? '/' : ''}`, r.path === from ? h('span', { class: 'fp-tag' }, ' ← you are here') : '', r.path === to ? h('span', { class: 'fp-tag' }, ' ← reaches this') : '')));

function followTab() {
  const from = h('select', { 'aria-label': 'The page you are in' }, PAGES.map((p) => h('option', { value: p, selected: p === 'pages/contact.html' }, p)));
  const path = h('input', { class: 'mono', value: '../images/logo.png', 'aria-label': 'Path in the link' });
  const out = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const to = resolvePath(from.value, path.value.trim());
    const ok = to != null && FILES.includes(to);
    const steps = [];
    if (path.value.trim().startsWith('/')) steps.push('Starts with / so it begins at the top of the site.');
    else {
      steps.push(`Starts in the folder ${from.value.includes('/') ? `${from.value.split('/').slice(0, -1).join('/')}/` : 'at the top (my-site/)'}.`);
      for (const p of path.value.trim().split('/')) if (p === '..') steps.push('.. goes up one folder.');
      else if (p === '.') steps.push('. means this same folder.');
    }
    out.replaceChildren(
      tree(from.value, ok ? to : null),
      h('ol', { class: 'small' }, steps.map((s) => h('li', {}, s))),
      h('p', { class: ok ? 'ok-line' : 'error' }, to == null ? '✗ That goes up above the top of the site, so it reaches nothing.' : ok ? `✓ Reaches ${to}` : `✗ Looks for ${to || '(the top folder)'}, but there’s no such file, so the link or picture would be broken.`),
      h('p', { class: 'small mono muted' }, `<a href="${path.value.trim()}">  or  <img src="${path.value.trim()}">`),
    );
  };
  from.onchange = draw;
  path.oninput = draw;
  draw();
  return panel('📁 Follow a path', h('p', { class: 'small muted' }, 'Links, pictures and stylesheets find files with a path. A relative path starts from the folder the page is in.'), h('div', { class: 'row' }, h('label', { class: 'small' }, 'I am in ', from), h('label', { class: 'small' }, 'path ', path)), out);
}

function writeTab() {
  const out = h('div', {});
  let score = 0;
  let tries = 0;
  const ask = () => {
    let a;
    let b;
    do {
      a = PAGES[rand(0, PAGES.length - 1)];
      b = FILES[rand(0, FILES.length - 1)];
    } while (a === b);
    const ans = h('input', { class: 'mono', 'aria-label': 'Your path', placeholder: 'e.g. ../css/style.css' });
    const fb = h('p', { 'aria-live': 'polite' });
    const check = () => {
      tries++;
      const got = resolvePath(a, ans.value.trim());
      const ok = got === b && !ans.value.trim().startsWith('/');
      if (ok) score++;
      best('paths', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = ok ? `✓ Right. Score ${score} / ${tries}.` : `✗ That reaches ${got ?? 'nothing'}. One answer: ${relativePath(a, b)}. Score ${score} / ${tries}.`;
      if (ok) setTimeout(ask, 1400);
    };
    ans.onkeydown = (e) => e.key === 'Enter' && check();
    out.replaceChildren(h('p', {}, 'Write a relative path from ', h('b', { class: 'mono' }, a), ' to ', h('b', { class: 'mono' }, b), '.'), tree(a, null), h('div', { class: 'row' }, ans, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check'), h('button', { class: 'btn small', type: 'button', onclick: ask }, 'Skip')), fb);
  };
  ask();
  return panel('✍ Write the path', out);
}

export function lab() {
  return labTabs([
    ['📁 Follow', followTab],
    ['✍ Write', writeTab],
  ]);
}

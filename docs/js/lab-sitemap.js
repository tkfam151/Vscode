// 🗺 Sitemap lab: write a site's pages and the links on each, see the map, and check it for
// pages nothing links to (orphans) and links to pages that don't exist (broken links).
import { h } from './assignments.js';
import { panel } from './labs.js';
import { sitemapCheck } from './lab-kit.js';

const START = `index.html: about.html, menu.html, contact.html
about.html: index.html
menu.html: index.html, order.html
contact.html: index.html
order.html: thanks.html
old-news.html: index.html`;

export function parseSitemap(text) {
  const pages = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([^:\s]+)\s*:(.*)$/);
    if (m) pages[m[1]] = m[2].split(',').map((s) => s.trim()).filter(Boolean);
  }
  return pages;
}

export function lab() {
  const text = h('textarea', { class: 'mono', rows: 8, spellcheck: false, 'aria-label': 'Pages and their links' });
  text.value = START;
  const out = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const pages = parseSitemap(text.value);
    const home = Object.keys(pages)[0] || 'index.html';
    const r = sitemapCheck(pages, home);
    const depth = { [home]: 0 };
    for (const p of r.reached) for (const to of pages[p] || []) if (to in pages && depth[to] == null) depth[to] = depth[p] + 1;
    out.replaceChildren(
      h('div', { class: 'sm-map' }, Object.keys(pages).map((p) => h('div', { class: `sm-page${p === home ? ' home' : ''}${r.orphans.includes(p) ? ' orphan' : ''}` }, h('b', { class: 'mono' }, p), h('div', { class: 'muted' }, r.orphans.includes(p) ? 'nothing links here' : p === home ? 'home page' : `${depth[p]} click${depth[p] === 1 ? '' : 's'} from home`), h('div', { class: 'mono small' }, (pages[p] || []).map((to) => `→ ${to}`).join('  '))))),
      r.orphans.length ? h('p', { class: 'error' }, `Orphan page${r.orphans.length > 1 ? 's' : ''}: ${r.orphans.join(', ')}. Visitors can’t click their way there from ${home}.`) : h('p', { class: 'ok-line' }, `Every page can be reached from ${home}.`),
      r.broken.length ? h('p', { class: 'error' }, `Broken link${r.broken.length > 1 ? 's' : ''}: ${r.broken.map(([a, b]) => `${a} → ${b}`).join(', ')} (that page doesn’t exist).`) : h('p', { class: 'ok-line' }, 'No broken links.'),
      h('p', { class: 'small muted' }, `${Object.keys(pages).length} pages. Good sites keep every page within about 3 clicks of home and give every page a way back.`),
    );
  };
  text.oninput = draw;
  draw();
  return panel('🗺 Plan a website and check its links', h('p', { class: 'small muted' }, 'One page per line: the page, a colon, then the pages it links to. The first page is the home page. Try adding a link to old-news.html, or a page called thanks.html.'), text, out);
}

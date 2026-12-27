// 🌲 HTML tree lab: type HTML and see it as a tree of tags (the DOM) next to the page it makes,
// with unclosed or mismatched tags pointed out by line, and small challenges. The page preview
// runs no scripts.
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { tagProblems, semanticChecks, focusOrder } from './lab-kit.js';

const KEY = 'classcode_lab_html_done';
const START = `<h1>My class</h1>
<p>We are <b>7A</b> and we like <a href="https://www.classcode.net">coding</a>.</p>
<ul>
  <li>Python</li>
  <li>HTML</li>
</ul>`;
const CHALLENGES = [
  ['Make a list with at least 3 items', 'Add one more <li> inside the <ul>', (d) => [...d.querySelectorAll('ul, ol')].some((l) => l.querySelectorAll(':scope > li').length >= 3)],
  ['Put a link inside a paragraph', '<p>Visit <a href="https://example.com">this</a></p>', (d) => !!d.querySelector('p a[href]')],
  ['Add a picture with alt text', '<img src="cat.png" alt="A sleepy cat">', (d) => [...d.querySelectorAll('img')].some((i) => (i.getAttribute('alt') || '').trim())],
  ['Make a table with 2 rows', '<table><tr><td>A</td></tr><tr><td>B</td></tr></table>', (d) => [...d.querySelectorAll('table')].some((t) => t.querySelectorAll('tr').length >= 2)],
  ['Nest 4 levels deep inside <body>', 'Like <div><ul><li><b>deep</b></li></ul></div>', (d) => depth(d.body) >= 4],
  ['Fix every tag problem', 'Break a tag on purpose (delete a </b>), then fix it', (d, probs, had) => had && d.body.children.length > 0 && !probs.length],
];
const depth = (el) => (el.children.length ? 1 + Math.max(...[...el.children].map(depth)) : 0);

function tree(el, hover) {
  const kids = [...el.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
  if (el.nodeType === 3) return h('li', { class: 'tr-text' }, `"${el.textContent.trim().slice(0, 40)}"`);
  const attrs = [...el.attributes].map((a) => ` ${a.name}="${a.value.slice(0, 24)}"`).join('');
  const box = h('span', { class: 'tr-tag mono', onmouseenter: () => hover(el, true), onmouseleave: () => hover(el, false) }, `<${el.tagName.toLowerCase()}${attrs}>`);
  return h('li', {}, box, kids.length ? h('ul', {}, kids.map((k) => tree(k, hover))) : '');
}

export function lab() {
  const done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  let had = false; // a tag problem has been seen, so fixing them all counts
  const ta = h('textarea', { class: 'mono', rows: 10, spellcheck: 'false', 'aria-label': 'HTML' }, START);
  const frame = h('iframe', { class: 'tr-frame', sandbox: 'allow-same-origin', title: 'Page preview' });
  const treeBox = h('div', { class: 'tr-tree' });
  const probs = h('div', { 'aria-live': 'polite' });
  const clist = h('ol', { class: 'git-challenges' });
  const semBox = h('div', { 'aria-live': 'polite' });
  const tabBox = h('div', {});
  const draw = () => {
    const doc = new DOMParser().parseFromString(ta.value, 'text/html');
    const p = tagProblems(ta.value);
    frame.srcdoc = `<style>body{font-family:system-ui,sans-serif;margin:10px}.tr-hl{outline:3px solid #f59e0b;background:#fef3c7}</style>${ta.value.replace(/<script[\s\S]*?<\/script>/gi, '')}`;
    const hover = (el, on) => {
      const path = [];
      for (let n = el; n && n !== doc.body && n.parentElement; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
      let t = frame.contentDocument?.body;
      for (const i of path) t = t?.children[i];
      t?.classList?.toggle('tr-hl', on);
    };
    treeBox.replaceChildren(h('ul', {}, tree(doc.body, hover)));
    // 🏛 semantic HTML and ⌨ tab order, from the same HTML
    const sem = semanticChecks(ta.value);
    semBox.replaceChildren(h('ul', { class: 'sm-list small' }, sem.map((x) => h('li', { class: x.ok ? 'ok' : 'bad' }, x.ok ? '✅ ' : '💡 ', x.text))));
    const order = focusOrder(ta.value);
    tabBox.replaceChildren(order.length
      ? h('ol', { class: 'tb-list small' }, order.map((x) => h('li', {}, h('span', { class: 'mono' }, `<${x.tag}>`), ` ${x.label || '(no label)'}`, h('span', { class: 'muted' }, ` · line ${x.line}${x.tabindex != null ? ` · tabindex=${x.tabindex}` : ''}`), x.label ? '' : h('span', { class: 'error' }, ' ⚠ a screen reader has nothing to read out'))))
      : h('p', { class: 'muted small' }, 'Nothing here can be reached with the Tab key. Links need an href; buttons, inputs, selects and text areas can be reached.'));
    probs.replaceChildren(p.length ? h('ul', { class: 'ht-status bad small tr-probs' }, p.map((x) => h('li', {}, x))) : h('p', { class: 'ht-status ok small' }, '✅ Every tag is closed in the right order.'));
    had ||= p.length > 0;
    CHALLENGES.forEach(([, , ok], i) => ok(doc, p, had) && done.add(i));
    try {
      localStorage.setItem(KEY, JSON.stringify([...done]));
    } catch {}
    best('html', done.size);
    clist.replaceChildren(...CHALLENGES.map(([title, hint], i) => h('li', { class: done.has(i) ? 'done' : '' }, done.has(i) ? '✅ ' : '⬜ ', title, h('details', { class: 'small' }, h('summary', {}, 'Hint'), h('code', {}, hint)))), h('p', { class: 'small muted' }, `${done.size} of ${CHALLENGES.length} done`));
  };
  ta.oninput = draw;
  draw();
  return h('div', {},
    panel('🌲 HTML as a tree',
      h('p', { class: 'small muted' }, 'The browser turns HTML into a tree of tags called the DOM. Point at a tag in the tree to light it up in the page.'),
      ta, probs,
      h('div', { class: 'tr-two' }, h('div', {}, h('h4', {}, 'The tree (DOM)'), treeBox), h('div', {}, h('h4', {}, 'The page'), frame))),
    panel('🎯 Challenges', clist),
    panel('🏛 Semantic HTML', h('p', { class: 'small muted' }, 'Tags like header, nav, main and footer tell screen readers and search engines what each part of the page is. Suggestions for the HTML above:'), semBox),
    viewportPanel(),
    panel('⌨ Tab order', h('p', { class: 'small muted' }, 'People who use a keyboard move through a page with the Tab key. This is the order they would visit the links, buttons and boxes above. A positive tabindex jumps the queue, which is usually a mistake.'), tabBox),
  );
}

// 📱 The viewport meta tag: the same page on a phone screen with and without it. Without it a phone
// draws the page 980px wide and shrinks it, so the text comes out tiny.
const VP_PAGE = '<style>body{font-family:sans-serif;margin:12px}h1{font-size:28px}p{font-size:16px}button{font-size:16px;padding:8px 14px}</style><h1>Class 7A news</h1><p>Sports day is on Friday. Bring water and a hat.</p><button>Read more</button>';
function viewportPanel() {
  const phone = (withTag) => {
    const w = withTag ? 200 : 980;
    const frame = h('iframe', { title: withTag ? 'Phone with the viewport tag' : 'Phone without the viewport tag', srcdoc: `<!doctype html><html><head>${withTag ? '<meta name="viewport" content="width=device-width, initial-scale=1">' : ''}</head><body>${VP_PAGE}</body></html>`, style: `width:${w}px;height:${Math.round(340 * (w / 200))}px;transform:scale(${200 / w})` });
    return h('div', {}, h('p', { class: 'small' }, h('b', {}, withTag ? '✓ With the tag' : '✗ Without the tag')), h('div', { class: 'vp-phone' }, frame));
  };
  return panel('📱 The viewport meta tag',
    h('p', { class: 'small muted' }, 'Phones assume an old page is about 980px wide and shrink it to fit, so the words are tiny. This one line in the <head> tells the phone to use its real width:'),
    h('pre', { class: 'output small' }, '<meta name="viewport" content="width=device-width, initial-scale=1">'),
    h('div', { class: 'vp-two' }, phone(false), phone(true)),
    h('p', { class: 'small muted' }, 'Media queries only work on phones when this tag is there, so put it in every page you make.'));
}

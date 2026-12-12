// 🎯 CSS selectors game: write a selector that picks exactly the starred tags in a small page.
// The browser's own querySelectorAll checks it, and each tag lights up as your selector matches it.
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { specificity, specificityWinner } from './lab-kit.js';

/** [what to pick, html, a selector that works, hint]. */
export const LEVELS = [
  ['Every paragraph', '<h1>News</h1><p>School is open.</p><p>Lunch is at 12.</p><div>Clubs start Monday.</div>', 'p', 'A tag name on its own picks every tag of that kind.'],
  ['The warnings', '<p class="warning">Bring a coat</p><p>Sunny later</p><div class="warning">Road works</div><p class="info">Bus at 3</p>', '.warning', 'A dot then a class name: .name'],
  ['The page title only', '<h1 id="title">ClassCode</h1><h1>Old title</h1><p id="intro">Hello</p>', '#title', 'A # then the id: #name'],
  ['List items inside the list (not the menu links)', '<nav><a href="/">Home</a><a href="/labs">Labs</a></nav><ul><li>Loops</li><li>Lists</li><li>Strings</li></ul>', 'ul li', 'Two selectors with a space: the second inside the first.'],
  ['Only the top-level items, not the nested ones', '<ul class="menu"><li>Python<ul><li>Loops</li><li>Lists</li></ul></li><li>Web</li></ul>', '.menu > li', '> means a direct child, one level down only.'],
  ['Links that go to https sites', '<a href="https://python.org">Python</a><a href="/labs">Labs</a><a href="https://mdn.dev">MDN</a><a href="mailto:hi@school.test">Email</a>', 'a[href^="https"]', '[attr^="text"] means the attribute starts with that text.'],
  ['The first item of each list', '<ol><li>Plan</li><li>Code</li><li>Test</li></ol><ul><li>Red</li><li>Blue</li></ul>', 'li:first-child', ':first-child picks a tag that is the first in its parent.'],
  ['The paragraph straight after each heading', '<h2>Loops</h2><p>Repeat code.</p><p>Use for or while.</p><h2>Lists</h2><p>Hold many items.</p>', 'h2 + p', '+ means the very next tag after it.'],
  ['The tick boxes only', '<input type="text" name="name"><input type="checkbox" name="news"><input type="checkbox" name="rules"><input type="email" name="mail">', 'input[type="checkbox"]', 'Pick by attribute: tag[attr="value"]'],
  ['Cards that are not done yet', '<div class="card done">Homework 1</div><div class="card">Homework 2</div><div class="card">Homework 3</div><div class="card done">Homework 4</div>', '.card:not(.done)', ':not(...) leaves out the tags that match what is inside.'],
  ['Every second row of the table', '<table><tr><td>Ploy</td></tr><tr><td>Sam</td></tr><tr><td>Aiko</td></tr><tr><td>Ben</td></tr></table>', 'tr:nth-child(even)', ':nth-child(even) picks the 2nd, 4th, 6th…'],
  ['All the headings and the note', '<h1>Start</h1><p>Text</p><h2>Part 1</h2><span class="note">Read me</span><span>Not me</span>', 'h1, h2, .note', 'A comma lets one rule pick several kinds of tag.'],
];

/** The elements of the snippet in page order, with their depth. */
function elements(doc) {
  const out = [];
  const walk = (el, d) => {
    for (const c of el.children) {
      out.push([c, d]);
      walk(c, d + 1);
    }
  };
  walk(doc.body, 0);
  return out;
}
const openTag = (el) => `<${el.tagName.toLowerCase()}${[...el.attributes].map((a) => ` ${a.name}="${a.value}"`).join('')}>`;
const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();

// ⚖ Which rule wins? Two selectors for the same tag, scored by specificity (ids, classes, tags).
const PAIRS = [['p', '.intro'], ['.card p', '#main p'], ['ul li a', '.menu a'], ['nav a:hover', 'nav .link'], ['.btn.primary', 'button.btn'], ['h1', 'body h1'], ['#title', '.page .header .title']];
function whichWins() {
  const x = h('input', { class: 'mono sel-input', value: '.card p', 'aria-label': 'First selector' });
  const y = h('input', { class: 'mono sel-input', value: '#main p', 'aria-label': 'Second selector' });
  const out = h('div', { 'aria-live': 'polite' });
  const score = (sel) => {
    const [a, b, c] = specificity(sel);
    return h('span', { class: 'mono' }, `(${a}, ${b}, ${c})`);
  };
  const draw = () => {
    const w = specificityWinner(x.value, y.value);
    out.replaceChildren(
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Selector'), h('th', {}, 'ids, classes, tags')),
        [x, y].map((e, i) => h('tr', { class: w === i + 1 ? 'sp-win' : '' }, h('td', { class: 'mono' }, e.value || '(empty)'), h('td', {}, score(e.value))))),
      h('p', { class: 'ok-line' }, w ? `The ${w === 1 ? 'first' : 'second'} rule wins: ${w === 1 ? x.value : y.value}` : 'A tie: the rule written later in the CSS wins.'),
    );
  };
  x.oninput = y.oninput = draw;
  draw();
  return panel('⚖ Which rule wins?',
    h('p', { class: 'small muted' }, 'When two rules style the same tag, the more specific selector wins. Compare the numbers from the left: one id beats any number of classes, and one class beats any number of tags. style="…" on the tag beats them all, and !important beats even that.'),
    h('div', { class: 'row' }, x, h('span', {}, 'vs'), y),
    h('div', { class: 'row git-chips' }, PAIRS.map(([p, q]) => h('button', { type: 'button', class: 'chip mono', onclick: () => ((x.value = p), (y.value = q), draw()) }, `${p} vs ${q}`))),
    out);
}

export function lab() {
  let i = 0;
  const solved = new Set();
  try {
    JSON.parse(localStorage.getItem('classcode_lab_selectors_done') || '[]').forEach((x) => solved.add(x));
  } catch {}
  const list = h('div', { class: 'row lay-list' });
  const out = h('div', {});
  const show = () => {
    list.replaceChildren(...LEVELS.map((l, j) => h('button', { type: 'button', class: `chip${j === i ? ' on' : ''}`, 'aria-pressed': String(j === i), title: l[0], onclick: () => ((i = j), show()) }, `${solved.has(j) ? '✓' : '🎯'} ${j + 1}`)));
    const [goal, html, answer, hint] = LEVELS[i];
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const els = elements(doc);
    const want = new Set(doc.body.querySelectorAll(answer));
    const sel = h('input', { class: 'mono sel-input', placeholder: 'Type a CSS selector', 'aria-label': 'Your CSS selector', spellcheck: false });
    const code = h('div', { class: 'sel-code mono' });
    const fb = h('p', { 'aria-live': 'polite' });
    const draw = () => {
      let got = new Set();
      let err = '';
      const s = sel.value.trim();
      if (s) {
        try {
          got = new Set(doc.body.querySelectorAll(s));
        } catch {
          err = 'That isn’t a valid selector yet.';
        }
      }
      code.replaceChildren(...els.map(([el, d]) => h('div', { class: `sel-line${want.has(el) ? ' want' : ''}${got.has(el) ? ' got' : ''}`, style: `padding-left:${d * 20 + 8}px` }, want.has(el) ? '★ ' : '  ', openTag(el), ownText(el) ? h('span', { class: 'sel-text' }, ` ${ownText(el)}`) : '')));
      const extra = [...got].filter((e) => !want.has(e)).length;
      const missing = [...want].filter((e) => !got.has(e)).length;
      if (err) (fb.className = 'error'), (fb.textContent = err);
      else if (!s) (fb.className = 'muted small'), (fb.textContent = `Pick the ${want.size} starred tag${want.size === 1 ? '' : 's'}.`);
      else if (!extra && !missing) {
        fb.className = 'ok-line';
        fb.textContent = `✓ Exactly right! ${solved.size + (solved.has(i) ? 0 : 1)} of ${LEVELS.length} solved.`;
        solved.add(i);
        best('selectors', solved.size);
        try {
          localStorage.setItem('classcode_lab_selectors_done', JSON.stringify([...solved]));
        } catch {}
        list.children[i].textContent = `✓ ${i + 1}`;
      } else (fb.className = 'small'), (fb.textContent = `Matches ${got.size}: ${missing ? `${missing} starred tag${missing === 1 ? '' : 's'} still missing` : 'all the starred ones'}${extra ? `, plus ${extra} it shouldn’t` : ''}.`);
    };
    sel.oninput = draw;
    draw();
    out.replaceChildren(
      h('div', { class: 'lg-challenge' }, h('b', {}, `🎯 ${i + 1}. `), goal),
      code,
      h('div', { class: 'row' }, sel, h('button', { class: 'btn small', type: 'button', onclick: (e) => e.target.replaceWith(h('span', { class: 'small muted' }, `💡 ${hint}`)) }, 'Hint')),
      fb,
      i < LEVELS.length - 1 ? h('button', { class: 'btn small', type: 'button', onclick: () => ((i += 1), show()) }, 'Next level →') : '',
    );
  };
  show();
  return h('div', {},
    panel('🎯 CSS selectors game', h('p', { class: 'small muted' }, 'CSS rules start with a selector that says which tags they style. Write one that picks exactly the starred (★) tags: matches turn green as you type.'), list, out),
    h('details', { class: 'card' }, h('summary', {}, '📖 Selector cheat sheet'), h('table', { class: 'grid-table small' }, [
      ['p', 'every <p>'], ['.warning', 'class="warning"'], ['#title', 'id="title"'], ['ul li', '<li> anywhere inside a <ul>'], ['ul > li', '<li> directly inside a <ul>'], ['h2 + p', 'the <p> right after an <h2>'],
      ['[type="checkbox"]', 'an attribute with that value'], ['[href^="https"]', 'an attribute starting with https'], [':first-child', 'first in its parent'], [':nth-child(even)', '2nd, 4th, 6th…'], [':not(.done)', 'leave out class done'], ['h1, h2', 'either one'],
    ].map(([a, b]) => h('tr', {}, h('td', { class: 'mono' }, a), h('td', {}, b))))),
    whichWins());
}

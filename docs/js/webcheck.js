// 🩺 Web page checker: friendly, rule-based checks for a student's HTML (and
// CSS): tags that are never closed, pictures without alt text, links to files
// that don't exist, a missing title, headings that skip a level, and more.
// Everything runs in the browser; nothing is sent anywhere.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// tags whose end tag may be left out (the browser closes them itself)
const OPTIONAL_END = new Set(['p', 'li', 'td', 'th', 'tr', 'thead', 'tbody', 'tfoot', 'option', 'dt', 'dd', 'html', 'head', 'body', 'colgroup', 'caption', 'optgroup', 'rt', 'rp']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);

const lineAt = (text, i) => text.slice(0, i).split('\n').length;

/** Resolve `ref` against the folder of `from`; null for web addresses and page anchors. */
export function resolveRef(from, ref) {
  const r = String(ref || '').trim().split(/[?#]/)[0];
  if (!r || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref.trim()) || r.startsWith('/')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const p of decodeURI(r).split('/')) {
    if (p === '..') parts.pop();
    else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

/**
 * Check an HTML page. `exists(path)` says whether a workspace file exists.
 * Returns [{ level: 'error'|'warn'|'tip', line, text }].
 */
export function checkHtml(src, { path = 'index.html', exists = () => true } = {}) {
  const out = [];
  const say = (level, i, text) => out.push({ level, line: typeof i === 'number' ? lineAt(src, i) : null, text });
  // comments out of the way (keep the line numbers)
  const text = src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  if (/<!--(?![\s\S]*-->)/.test(src)) say('error', src.lastIndexOf('<!--'), 'A comment <!-- is never closed with -->, so the rest of the page is hidden.');
  if (!/^\s*<!doctype html>/i.test(text)) say('tip', 0, 'Start the page with <!doctype html> so browsers use the modern rules.');
  if (!/<title>\s*\S[\s\S]*?<\/title>/i.test(text)) say('warn', null, 'The page has no <title>. It is the name shown on the browser tab.');
  if (/<html(?![^>]*\blang=)/i.test(text)) say('tip', text.search(/<html/i), 'Add a language to <html>, like <html lang="en">, so screen readers read it properly.');
  if (!/<meta[^>]+charset/i.test(text)) say('tip', null, 'Add <meta charset="utf-8"> inside <head> so Thai letters and emoji show properly.');

  const stack = [];
  const ids = new Map();
  let lastHeading = 0;
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
  let m;
  while ((m = tagRe.exec(text))) {
    const [whole, rawName, attrs] = m;
    const name = rawName.toLowerCase();
    const at = m.index;
    if (whole.startsWith('</')) {
      const idx = stack.map((s) => s.name).lastIndexOf(name);
      if (idx < 0) {
        if (!VOID.has(name)) say('error', at, `</${name}> closes a <${name}> that was never opened.`);
        continue;
      }
      // anything opened after it and not closed
      for (const open of stack.splice(idx).slice(1)) if (!OPTIONAL_END.has(open.name)) say('error', open.at, `<${open.name}> is never closed. Add </${open.name}> before </${name}> on line ${lineAt(src, at)}.`);
      continue;
    }
    const attr = (n) => {
      const a = new RegExp(`(?:^|\\s)${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i').exec(attrs);
      return a ? (a[2] ?? a[3] ?? a[4] ?? '') : new RegExp(`(?:^|\\s)${n}(?=\\s|$)`, 'i').test(attrs) ? '' : null;
    };
    if (name === 'img') {
      if (attr('alt') == null) say('warn', at, 'A picture has no alt text. Add alt="…" to say what it shows, for people who can\'t see it.');
      if (attr('src') == null || attr('src') === '') say('error', at, 'A picture has no src, so nothing will show.');
    }
    if (name === 'a' && attr('href') == null) say('tip', at, 'A link <a> has no href, so it goes nowhere.');
    if (name === 'a' && attr('href') != null && attr('target') === '_blank' && !/noopener|noreferrer/.test(attr('rel') || '')) say('tip', at, 'A link opens a new tab: add rel="noopener" to it as well.');
    for (const [tag, key] of [['img', 'src'], ['script', 'src'], ['link', 'href'], ['a', 'href'], ['source', 'src'], ['audio', 'src'], ['video', 'src']]) {
      if (name !== tag) continue;
      const ref = attr(key);
      const file = ref ? resolveRef(path, ref) : null;
      if (file && !exists(file)) say('error', at, `${tag === 'a' ? 'A link goes to' : `<${tag}> uses`} "${ref}", but there is no file called ${file} in your workspace. Check the spelling and capitals.`);
    }
    if (name === 'input' && !['hidden', 'submit', 'button', 'reset', 'image'].includes((attr('type') || '').toLowerCase()) && attr('id') == null && attr('aria-label') == null && attr('placeholder') == null) say('tip', at, 'A text box has no label. Give it an id and a <label for="…">, or aria-label="…".');
    const id = attr('id');
    if (id) {
      if (ids.has(id)) say('warn', at, `Two things have id="${id}" (the first on line ${ids.get(id)}). Each id should be used once.`);
      else ids.set(id, lineAt(src, at));
    }
    const h = /^h([1-6])$/.exec(name);
    if (h) {
      const level = Number(h[1]);
      if (lastHeading && level > lastHeading + 1) say('tip', at, `<${name}> comes after <h${lastHeading}>: headings should go down one step at a time (h1, h2, h3…).`);
      lastHeading = level;
    }
    if (VOID.has(name) || m[3] === '/') continue;
    if (RAW.has(name)) {
      // skip to the end tag
      const end = text.toLowerCase().indexOf(`</${name}`, tagRe.lastIndex);
      if (end < 0) say('error', at, `<${name}> is never closed. Add </${name}>.`);
      else tagRe.lastIndex = end;
      stack.push({ name, at });
      continue;
    }
    stack.push({ name, at });
  }
  for (const open of stack) if (!OPTIONAL_END.has(open.name)) say('error', open.at, `<${open.name}> is never closed. Add </${open.name}>.`);
  if (!/<h1[\s>]/i.test(text) && /<body/i.test(text)) say('tip', null, 'The page has no <h1> main heading.');
  // CSS inside the page
  for (const sm of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) for (const p of checkCss(sm[1])) out.push({ ...p, line: p.line == null ? null : lineAt(src, sm.index) + p.line - 1 });
  return sort(out);
}

/** Check a CSS file: braces that don't match, and missing semicolons or colons. */
export function checkCss(src) {
  const out = [];
  const text = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  let depth = 0;
  let open = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') depth++, open.push(i);
    else if (text[i] === '}') {
      if (!depth) out.push({ level: 'error', line: lineAt(src, i), text: 'This } has no { to match.' });
      else depth--, open.pop();
    }
  }
  for (const i of open) out.push({ level: 'error', line: lineAt(src, i), text: 'This { is never closed with }.' });
  // inside each rule: "name: value" pairs separated by ;
  for (const rm of text.matchAll(/\{([^{}]*)\}/g)) {
    const body = rm[1];
    const start = rm.index + 1;
    const lines = body.split('\n');
    let pos = start;
    lines.forEach((l, k) => {
      const t = l.trim();
      const next = lines.slice(k + 1).find((x) => x.trim());
      if (t && !t.includes(':') && !t.startsWith('@')) out.push({ level: 'error', line: lineAt(src, pos), text: `"${t.slice(0, 40)}" needs a colon, like color: red;` });
      else if (t && /:/.test(t) && !/[;{]\s*$/.test(t) && next && /^\s*[\w-]+\s*:/.test(next)) out.push({ level: 'warn', line: lineAt(src, pos), text: `Missing ; at the end of "${t.slice(0, 40)}".` });
      pos += l.length + 1;
    });
  }
  return sort(out);
}

const RANK = { error: 0, warn: 1, tip: 2 };
const sort = (list) => list.sort((a, b) => RANK[a.level] - RANK[b.level] || (a.line ?? 0) - (b.line ?? 0));

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n[k] = v;
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : String(k));
  return n;
};

/** The 🩺 panel. getFile() → { path, content }; exists(path); goTo(line). */
export function webCheckPanel({ getFile, exists, goTo, onClose }) {
  const list = el('div', { class: 'wc-list', 'aria-live': 'polite' });
  const head = el('div', { class: 'wc-sum small' });
  const run = () => {
    const f = getFile();
    if (!f || !/\.(html?|css)$/i.test(f.path)) {
      head.textContent = 'Open an .html or .css file, then press Check again.';
      list.replaceChildren();
      return;
    }
    const found = /\.css$/i.test(f.path) ? checkCss(f.content) : checkHtml(f.content, { path: f.path, exists });
    const n = (lv) => found.filter((x) => x.level === lv).length;
    head.textContent = found.length ? `${f.path}: ${n('error')} to fix, ${n('warn')} to look at, ${n('tip')} tip${n('tip') === 1 ? '' : 's'}.` : `✅ ${f.path} looks good!`;
    const icon = { error: '❌', warn: '⚠️', tip: '💡' };
    list.replaceChildren(
      ...found.map((x) =>
        el(
          'button',
          { type: 'button', class: `wc-item ${x.level}`, disabled: x.line == null, title: x.line == null ? '' : `Go to line ${x.line}`, onclick: () => x.line != null && goTo(x.line) },
          el('span', { class: 'wc-icon', 'aria-hidden': 'true' }, icon[x.level]),
          el('span', {}, x.line != null ? el('b', {}, `Line ${x.line}: `) : '', x.text),
        ),
      ),
    );
  };
  const box = el(
    'div',
    { class: 'dbg-panel wc-panel' },
    el('div', { class: 'dbg-head' }, el('strong', {}, '🩺 Check my page'), el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => onClose?.() }, '✕')),
    el('p', { class: 'muted small' }, 'Finds common mistakes in your web page: tags that are never closed, pictures without alt text, links to files that don’t exist, and more.'),
    el('div', { class: 'row' }, el('button', { class: 'btn small primary', type: 'button', onclick: run }, '🩺 Check again')),
    head,
    list,
  );
  return { el: box, run };
}

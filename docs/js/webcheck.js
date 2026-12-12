// 🩺 Web page checker: friendly, rule-based checks for a student's HTML (and
// CSS): tags that are never closed, pictures without alt text, links to files
// that don't exist, a missing title, headings that skip a level, and more.
// Everything runs in the browser; nothing is sent anywhere.

import { hexToRgb, contrast } from './lab-kit.js';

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
  accessChecks(text, say);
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
  contrastChecks(text, src, out);
  return sort(out);
}

// ---- ♿ accessibility: things that make a page hard to use with a screen reader or keyboard ----
const plain = (html) => html.replace(/<img\b[^>]*\balt\s*=\s*("([^"]*)"|'([^']*)')[^>]*>/gi, ' $2$3 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').trim();
const hasAttr = (attrs, n) => new RegExp(`(?:^|\\s)${n}\\s*=\\s*("[^"]*\\S[^"]*"|'[^']*\\S[^']*'|[^\\s"'>]+)`, 'i').test(attrs);
function accessChecks(text, say) {
  for (const m of text.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const words = plain(m[2]);
    if (!words && !hasAttr(m[1], 'aria-label') && !hasAttr(m[1], 'title')) say('warn', m.index, '♿ A link has no words (or only a picture with no alt text), so a screen reader can only say "link".');
    else if (/^(click here|here|read more|more|link|this|click)$/i.test(words)) say('tip', m.index, `♿ A link just says "${words}". Say where it goes, like "the homework sheet", so it makes sense on its own.`);
  }
  for (const m of text.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi))
    if (!plain(m[2]) && !hasAttr(m[1], 'aria-label') && !hasAttr(m[1], 'title')) say('warn', m.index, '♿ A button has no words. Add text inside it, or aria-label="…" if it only shows an icon.');
  const labelled = new Set([...text.matchAll(/<label\b[^>]*\bfor\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]));
  const wraps = [...text.matchAll(/<label\b[\s\S]*?<\/label>/gi)].map((m) => [m.index, m.index + m[0].length]);
  for (const m of text.matchAll(/<(select|textarea)\b([^>]*)>/gi)) {
    const id = /\bid\s*=\s*["']?([^"'\s>]+)/i.exec(m[2])?.[1];
    if (!(id && labelled.has(id)) && !hasAttr(m[2], 'aria-label') && !wraps.some(([a, b]) => m.index > a && m.index < b)) say('tip', m.index, `♿ A <${m[1].toLowerCase()}> has no label. Give it an id and a <label for="…">, or aria-label="…".`);
  }
  for (const m of text.matchAll(/<iframe\b([^>]*)>/gi)) if (!hasAttr(m[1], 'title')) say('tip', m.index, '♿ An <iframe> has no title. Add title="…" to say what is inside it.');
  for (const m of text.matchAll(/<(video|audio)\b([^>]*)>/gi)) if (/\bautoplay\b/i.test(m[2])) say('tip', m.index, `♿ A <${m[1].toLowerCase()}> plays by itself (autoplay). Sound that starts on its own makes a screen reader hard to hear; let people press play.`);
  for (const m of text.matchAll(/\btabindex\s*=\s*["']?([1-9]\d*)/gi)) say('tip', m.index, `♿ tabindex="${m[1]}" changes the order the Tab key moves in. Use 0 or leave it out, and put things in the HTML in the right order instead.`);
}

const NAMED = { black: '#000', white: '#fff', red: '#f00', green: '#008000', blue: '#00f', yellow: '#ff0', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', grey: '#808080', gray: '#808080', silver: '#c0c0c0', lime: '#0f0', aqua: '#0ff', cyan: '#0ff', navy: '#000080', maroon: '#800000', brown: '#a52a2a', gold: '#ffd700', lightgrey: '#d3d3d3', lightgray: '#d3d3d3', darkgrey: '#a9a9a9', darkgray: '#a9a9a9' };
/** A CSS colour as [r, g, b], or null for anything this doesn't understand. */
export function cssColour(v) {
  const t = String(v || '').trim().toLowerCase().replace(/\s*!important$/, '');
  if (NAMED[t]) return hexToRgb(NAMED[t]);
  if (/^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/.test(t)) return hexToRgb(t);
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(t);
  if (m && (m[4] == null || parseFloat(m[4]) >= (m[4].endsWith('%') ? 100 : 1))) return [m[1], m[2], m[3]].map(Number);
  return null;
}
function contrastChecks(text, src, out) {
  for (const rm of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const get = (re) => [...rm[2].matchAll(re)].map((x) => x[1]).pop();
    const fg = cssColour(get(/(?:^|;|\s)color\s*:\s*([^;]+)/gi));
    const bgv = get(/background(?:-color)?\s*:\s*([^;]+)/gi);
    const bg = cssColour(bgv) || (bgv && cssColour(bgv.trim().split(/\s+/)[0]));
    if (!fg || !bg) continue;
    const c = contrast(fg, bg);
    if (c < 4.5) out.push({ level: c < 3 ? 'warn' : 'tip', line: lineAt(src, rm.index + rm[1].search(/\S|$/)), text: `♿ ${rm[1].trim().slice(0, 30) || 'This rule'}: the text colour on its background has a contrast of ${c.toFixed(1)} to 1. Aim for 4.5 or more so everyone can read it.` });
  }
}

// ---- 🔍 how the page shows up in a search result and when its link is shared ----
const decode = (t) => String(t).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** The title, description, share picture and site name a page gives search engines and chat apps. */
export function pageMeta(src) {
  const text = String(src).replace(/<!--[\s\S]*?-->/g, '');
  const metas = [...text.matchAll(/<meta\b([^>]*)>/gi)].map((m) => m[1]);
  const val = (attrs, n) => /=/.test(attrs) && new RegExp(`(?:^|\\s)${n}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(attrs);
  const meta = (key) => {
    for (const a of metas) {
      const k = val(a, 'name') || val(a, 'property');
      if (k && (k[2] ?? k[3] ?? k[4] ?? '').toLowerCase() === key) {
        const c = val(a, 'content');
        return c ? decode(c[2] ?? c[3] ?? c[4] ?? '') : '';
      }
    }
    return null;
  };
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text);
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(text);
  return {
    title: title ? decode(title[1]) : '',
    description: meta('description'),
    ogTitle: meta('og:title'),
    ogDescription: meta('og:description'),
    ogImage: meta('og:image'),
    siteName: meta('og:site_name'),
    h1: h1 ? decode(h1[1].replace(/<[^>]+>/g, ' ')) : '',
  };
}
/** Tips for a better search result and share card. */
export function previewTips(m) {
  const out = [];
  if (!m.title) out.push('Add a <title>: it is the blue link in a search result.');
  else if (m.title.length > 60) out.push(`The title is ${m.title.length} letters long. Search results cut it at about 60, so put the important words first.`);
  else if (m.title.length < 10) out.push('The title is very short. Say what the page is about, like "Year 9 Python club · Sign up".');
  if (m.description == null) out.push('Add <meta name="description" content="…"> with one or two sentences about the page. Search results show it under the title.');
  else if (m.description.length > 160) out.push(`The description is ${m.description.length} letters long. Keep it under about 160 or it gets cut off.`);
  else if (m.description.length < 50) out.push('The description is short. One or two full sentences (50 to 160 letters) work best.');
  if (m.ogImage == null) out.push('Add <meta property="og:image" content="https://…/picture.png"> so a picture shows when the link is shared in a chat.');
  else if (m.ogImage && !/^https?:\/\//i.test(m.ogImage)) out.push('og:image should be a full web address starting with https://, or chat apps can\'t find the picture.');
  if (m.ogTitle == null && m.title) out.push('Add <meta property="og:title" content="…"> to choose the title chat apps show. Without it they use the <title>.');
  return out;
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
  const preview = el('div', { class: 'wc-preview' });
  const run = () => {
    const f = getFile();
    preview.replaceChildren();
    if (!f || !/\.(html?|css)$/i.test(f.path)) {
      head.textContent = 'Open an .html or .css file, then press Check again.';
      list.replaceChildren();
      return;
    }
    const found = /\.css$/i.test(f.path) ? checkCss(f.content) : checkHtml(f.content, { path: f.path, exists });
    const n = (lv) => found.filter((x) => x.level === lv).length;
    head.textContent = found.length ? `${f.path}: ${n('error')} to fix, ${n('warn')} to look at, ${n('tip')} tip${n('tip') === 1 ? '' : 's'}.` : `✅ ${f.path} looks good!`;
    if (/\.html?$/i.test(f.path)) preview.replaceChildren(previewCards(f));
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
    el('p', { class: 'muted small' }, 'Finds common mistakes in your web page: tags that are never closed, pictures without alt text, links to files that don’t exist, and more. ♿ marks things that make a page hard to use with a screen reader or keyboard, or hard to read.'),
    el('div', { class: 'row' }, el('button', { class: 'btn small primary', type: 'button', onclick: run }, '🩺 Check again')),
    head,
    list,
    preview,
  );
  return { el: box, run };
}

/** 🔍 The page as a search result and as a shared link, with tips. */
function previewCards(f) {
  const m = pageMeta(f.content);
  const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
  const title = m.title || m.h1 || f.path;
  const desc = m.description || 'No description, so the search engine picks some words from the page itself.';
  const url = `yourschool.example › ${f.path.replace(/(^|\/)index\.html?$/i, '$1').replace(/\/$/, '').split('/').join(' › ')}`.replace(/ › $/, '');
  const tips = previewTips(m);
  const pic = m.ogImage && /^https?:\/\//i.test(m.ogImage) ? el('img', { src: m.ogImage, alt: '', class: 'wc-share-img', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: function () { this.replaceWith(el('div', { class: 'wc-share-img none' }, 'The picture could not be loaded')); } }) : el('div', { class: 'wc-share-img none' }, 'No og:image picture');
  return el('details', { class: 'wc-prev', open: true },
    el('summary', {}, '🔍 How this page looks in search and in chats'),
    el('div', { class: 'wc-serp' },
      el('div', { class: 'wc-serp-url' }, url),
      el('div', { class: 'wc-serp-title' }, cut(title, 60)),
      el('div', { class: `wc-serp-desc${m.description ? '' : ' none'}` }, cut(desc, 160))),
    el('div', { class: 'wc-share' }, pic,
      el('div', { class: 'wc-share-text' },
        el('div', { class: 'wc-share-site' }, m.siteName || 'yourschool.example'),
        el('b', {}, cut(m.ogTitle || title, 70)),
        el('div', { class: 'muted' }, cut(m.ogDescription ?? m.description ?? '', 110)))),
    tips.length ? el('ul', { class: 'wc-prev-tips small' }, tips.map((t) => el('li', {}, '💡 ', t))) : el('p', { class: 'ok-line small' }, '✅ Title, description and share picture are all set.'),
  );
}

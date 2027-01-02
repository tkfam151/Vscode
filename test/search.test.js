// What search engines see: the homepage can be found, and pages about one
// person, class or document stay out.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
const noindex = (html) => /<meta name="robots" content="[^"]*noindex/.test(html);
const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

test('the sitemap lists only public pages that exist and may be indexed', () => {
  assert.ok(locs.includes('https://classcode.net/'));
  for (const url of locs) {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://classcode.net');
    const name = pathname.slice(1) || 'index.html';
    const html = read(name.endsWith('.html') ? name : `${name}.html`);
    assert.equal(noindex(html), false, `${url} is in the sitemap but says noindex`);
  }
});

test('robots.txt lets search engines in and names the sitemap', () => {
  const txt = read('robots.txt');
  assert.match(txt, /^Sitemap: https:\/\/classcode\.net\/sitemap\.xml$/m);
  assert.doesNotMatch(txt, /^Disallow: *\//m);
});

test('pages about one person, class or document, and owner-only pages, say noindex', () => {
  const pages = ['show', 'cover', 'verify', 'family', 'set-password', 'workspace', 'setup', 'bingo', 'party', 'pokemondex', 'pos/index', 'pos/kiosk/index', 'pos/staff/index'];
  for (const p of pages) assert.ok(noindex(read(`${p}.html`)), `${p}.html needs noindex`);
});

test('the homepage has a title, description, address, and the same words as the page people see', () => {
  const html = read('index.html');
  assert.match(html, /<title>ClassCode: [^<]{10,55}<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{70,170}">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/classcode\.net\/">/);
  const about = /<section id="about"[\s\S]*?<\/section>/.exec(html)[0];
  const landing = read('js/landing.js');
  const h1 = /<h1>([^<]+)<\/h1>/.exec(about)[1];
  const lead = /<p>ClassCode: ([^<]+)<\/p>/.exec(about)[1];
  const items = [...about.matchAll(/<li><strong>([^<]+):<\/strong> ([^<]+)<\/li>/g)];
  assert.ok(items.length);
  for (const words of [h1, lead, ...items.flatMap((m) => [m[1], m[2]])]) assert.ok(landing.includes(`'${words}'`), `not on the homepage any more: ${words}`);
});

test('the demo mode note is added by the page only in demo mode, so it is never the search description', () => {
  assert.match(read('index.html'), /<div id="demo" class="demo-banner" hidden><\/div>/);
  assert.doesNotMatch(read('index.html'), /Demo mode/i);
  const js = read('js/dashboard.js');
  const line = /if \(demoMode && !tryDemo\) banner\.append\(.*\);/.exec(js)[0];
  const parts = [];
  const run = (demoMode, tryDemo) => (parts.length = 0, new Function('demoMode', 'tryDemo', 'banner', 'h', line)(demoMode, tryDemo, { append: (...a) => parts.push(...a) }, (tag, attrs, text) => text), parts.join(''));
  assert.equal(run(true, false), 'Demo mode: accounts and files are stored in this browser only. Add your Supabase details to config.js to use it with a class.');
  assert.equal(run(false, false), '');
  assert.equal(run(true, true), '');
});

test('the homepage names a square logo picture for search results, in the page itself and not blocked', () => {
  const head = read('index.html').split('</head>')[0];
  const href = /<link rel="icon"[^>]* href="\/([\w-]+\.png)">/.exec(head)[1];
  const png = fs.readFileSync(new URL(`../docs/${href}`, import.meta.url));
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  assert.equal(w, h);
  assert.ok(w >= 48);
  assert.ok(fs.existsSync(new URL('../docs/favicon.ico', import.meta.url)));
  assert.doesNotMatch(read('robots.txt'), /^Disallow: *\S/m);
});

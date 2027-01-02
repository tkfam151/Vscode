// Gives every site file a version tag in its address (?v=...), so browsers
// load the new files right after an update instead of reusing old copies.
//
// Run after changing anything in docs/:   node tools/stamp-version.mjs
// The tag is made from the files' contents, so it only changes when they do.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const docs = path.resolve(new URL('../docs', import.meta.url).pathname);
const jsFiles = fs.readdirSync(path.join(docs, 'js')).filter((f) => f.endsWith('.js')).sort();
const hashed = [...jsFiles.map((f) => `js/${f}`), 'config.js', 'style.css', 'dashboard.css', 'site.css', 'logo.png', 'favicon.png', ...(fs.existsSync(path.join(docs, 'backdrops')) ? fs.readdirSync(path.join(docs, 'backdrops')).sort().map((f) => `backdrops/${f}`) : [])].filter((f) => fs.existsSync(path.join(docs, f)));
const hash = crypto.createHash('sha256');
for (const f of hashed) hash.update(f).update(fs.readFileSync(path.join(docs, f)));
const v = hash.digest('hex').slice(0, 10);

// every module the pages load, mapped to its versioned address
const map = { './config.js': `./config.js?v=${v}` };
for (const f of jsFiles) map[`./js/${f}`] = `./js/${f}?v=${v}`;
const importMap = `<script type="importmap" id="cc-version">${JSON.stringify({ imports: map })}</script>`;

// Every module a page's entry script imports (directly or not), so the browser can fetch
// them all at once (modulepreload) instead of one level of imports at a time.
const importsOf = (rel) => {
  const src = fs.readFileSync(path.join(docs, rel), 'utf8');
  const dir = path.posix.dirname(rel);
  const out = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm)) out.push(path.posix.normalize(path.posix.join(dir, m[1] || m[2])));
  // the backend is picked at run time: the real one is what a live site uses
  if (rel === 'js/backend.js') out.push('js/backend-supabase.js');
  return out.filter((f) => fs.existsSync(path.join(docs, f)));
};
const closure = (entry) => {
  const seen = new Set();
  const walk = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    importsOf(f).forEach(walk);
  };
  walk(entry);
  seen.delete(entry);
  return [...seen].sort();
};

for (const page of fs.readdirSync(docs).filter((f) => f.endsWith('.html'))) {
  const file = path.join(docs, page);
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace(/<script type="importmap" id="cc-version">.*?<\/script>\n?/s, '');
  html = html.replace(/<!-- cc-preload -->.*?<!-- \/cc-preload -->\n?/s, '');
  html = html.replace(/href="(style|dashboard|site)\.css(\?v=[^"]*)?"/g, (m, name) => `href="${name}.css?v=${v}"`);
  html = html.replace(/src="js\/([\w-]+\.js)(\?v=[^"]*)?"/g, (m, name) => `src="js/${name}?v=${v}"`);
  // the import map must come before the first module script
  const at = html.indexOf('<script type="module"');
  if (at >= 0) {
    const entry = /<script type="module" src="(js\/[\w-]+\.js)/.exec(html.slice(at))?.[1];
    const pre = entry ? closure(entry).map((f) => `<link rel="modulepreload" href="${f === 'config.js' ? './config.js' : f}?v=${v}">`).join('') : '';
    html = html.slice(0, at) + importMap + '\n' + (pre ? `<!-- cc-preload -->${pre}<!-- /cc-preload -->\n` : '') + html.slice(at);
  }
  fs.writeFileSync(file, html);
}
console.log(`version ${v} stamped into ${fs.readdirSync(docs).filter((f) => f.endsWith('.html')).join(', ')}`);

// 🌐 Web page speed lab: a page made of files (HTML, CSS, scripts, pictures). Change the sizes,
// the connection and the ping, and see roughly how long it takes to load, which file costs most,
// and what each fix saves.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { pageLoad } from './lab-kit.js';

const START = [['index.html', 30], ['style.css', 40], ['app.js', 250], ['hero.jpg', 2400], ['logo.png', 300], ['font.woff2', 90]];
const NETS = [['School Wi-Fi', 50, 20], ['Home fibre', 200, 10], ['4G phone', 15, 60], ['Slow 3G', 0.4, 400]];
const FIXES = [
  ['Squash the pictures (photo to WebP at 80%)', (f) => f.map(([n, kb]) => [n, /\.(jpg|png)$/.test(n) ? Math.round(kb * 0.25) : kb])],
  ['Minify CSS and JavaScript', (f) => f.map(([n, kb]) => [n, /\.(css|js)$/.test(n) ? Math.round(kb * 0.6) : kb])],
  ['Join the scripts and styles into fewer files', (f) => [...f.filter(([n]) => !/\.(css|js)$/.test(n)), ['bundle.js', f.filter(([n]) => /\.(css|js)$/.test(n)).reduce((s, [, kb]) => s + kb, 0)]]],
  ['Add 10 more pictures of 500 KB', (f) => [...f, ...Array.from({ length: 10 }, (_, i) => [`photo${i + 1}.jpg`, 500])]],
];

export function lab() {
  let files = START.map((r) => [...r]);
  let net = NETS[0];
  const list = h('div', {});
  const result = h('div', { 'aria-live': 'polite' });
  const nets = h('div', { class: 'row git-chips' });
  const draw = () => {
    nets.replaceChildren(...NETS.map((n) => h('button', { type: 'button', class: `chip${n === net ? ' on' : ''}`, 'aria-pressed': String(n === net), onclick: () => ((net = n), draw()) }, `${n[0]} (${n[1]} Mbps, ${n[2]} ms)`)));
    const most = Math.max(...files.map((f) => f[1]), 1);
    list.replaceChildren(...files.map((f, i) => h('div', { class: 'sp-row' }, h('span', { class: 'mono' }, f[0]),
      h('input', { type: 'number', class: 'st-num', value: f[1], min: 0, 'aria-label': `${f[0]} size in KB`, onchange: (e) => ((files[i][1] = Math.max(0, Number(e.target.value) || 0)), draw()) }),
      h('div', { class: 'sp-bar', style: `width:${(f[1] / most) * 100}%` }))));
    const r = pageLoad(files.map(([name, kb]) => ({ name, kb })), net[1], net[2]);
    const big = files.reduce((a, b) => (b[1] > a[1] ? b : a), files[0] || ['none', 0]);
    result.replaceChildren(
      h('p', {}, h('b', {}, `About ${r.seconds} seconds`), ` to load ${files.length} files (${(r.totalKb / 1000).toFixed(2)} MB) on ${net[0]}.`),
      h('p', { class: 'small' }, `The biggest file is ${big[0]} at ${big[1]} KB, ${Math.round((big[1] / Math.max(1, r.totalKb)) * 100)}% of the page.`),
      h('p', { class: 'small muted' }, `Time = ping for each round of up to 6 files (${r.rounds} round${r.rounds === 1 ? '' : 's'}) + size ÷ speed. Size in bits = KB × 8 × 1000. Real browsers are cleverer, but this is the idea.`),
    );
  };
  draw();
  return h('div', {},
    panel('🌐 How long does this page take to load?', h('p', { class: 'small muted' }, 'A web page is lots of files, and the browser downloads each one. Change a file’s size (in KB) or the connection.'), nets, list, result),
    panel('🛠 Try a fix', h('p', { class: 'small muted' }, 'Each button changes the files above. Start again to undo them.'),
      h('div', { class: 'row git-chips' }, FIXES.map(([t, fn]) => h('button', { type: 'button', class: 'chip', onclick: () => ((files = fn(files)), draw()) }, t)), h('button', { type: 'button', class: 'chip', onclick: () => ((files = START.map((r) => [...r])), draw()) }, '↺ Start again'))));
}

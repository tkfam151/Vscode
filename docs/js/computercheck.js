// 💻 Computer check (check.html): for IT staff. Tests the browser, storage, USB /
// Web Serial, the sites ClassCode needs and the speed of this computer and its
// network. Everything runs in the page; nothing is sent anywhere.

import { SUPABASE_URL } from '../config.js';

const $ = (id) => document.getElementById(id);
const OK = 'ok';
const WARN = 'warn';
const BAD = 'bad';
const ICON = { ok: '✅', warn: '⚠️', bad: '❌' };

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) k === 'class' ? (e.className = v) : e.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

/** Browser name and main version from the user agent. */
export function browserOf(ua = navigator.userAgent) {
  const m = (re) => Number(re.exec(ua)?.[1] || 0);
  if (/Edg\//.test(ua)) return { name: 'Edge', version: m(/Edg\/(\d+)/) };
  if (/OPR\//.test(ua)) return { name: 'Opera', version: m(/OPR\/(\d+)/) };
  if (/Firefox\//.test(ua)) return { name: 'Firefox', version: m(/Firefox\/(\d+)/) };
  if (/Chrome\//.test(ua)) return { name: /CrOS/.test(ua) ? 'Chrome (Chromebook)' : 'Chrome', version: m(/Chrome\/(\d+)/) };
  if (/Safari\//.test(ua)) return { name: 'Safari', version: m(/Version\/(\d+)/) };
  return { name: 'Unknown browser', version: 0 };
}

const fmt = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

// a site is reachable if fetch gets any answer (opaque is fine); a network error means blocked
async function reach(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  const t0 = performance.now();
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
    return { ok: true, ms: Math.round(performance.now() - t0) };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(t);
  }
}

async function checks() {
  const rows = [];
  const add = (group, name, level, detail) => rows.push({ group, name, level, detail });

  // browser
  const b = browserOf();
  const min = { Chrome: 100, 'Chrome (Chromebook)': 100, Edge: 100, Firefox: 100, Safari: 15, Opera: 90 }[b.name];
  add('Browser', 'Browser', !min ? WARN : b.version >= min ? OK : BAD, `${b.name} ${b.version || ''}${min && b.version < min ? ` — please update to ${min} or newer` : ''}`);
  add('Browser', 'Web Workers (run code without freezing)', typeof Worker === 'function' ? OK : BAD, typeof Worker === 'function' ? 'Yes' : 'Missing');
  add('Browser', 'WebAssembly (Python in the browser)', typeof WebAssembly === 'object' ? OK : BAD, typeof WebAssembly === 'object' ? 'Yes' : 'Missing: Python will not run');
  add('Browser', 'Cookies', navigator.cookieEnabled ? OK : BAD, navigator.cookieEnabled ? 'On' : 'Off: signing in will not stay');
  const w = screen.width;
  const hgt = screen.height;
  add('Browser', 'Screen size', w >= 1280 && hgt >= 720 ? OK : WARN, `${w} × ${hgt}${w < 1280 ? ' (1280 × 720 or bigger is easier for coding)' : ''}`);

  // storage
  let ls = false;
  try {
    localStorage.setItem('cc_check', '1');
    ls = localStorage.getItem('cc_check') === '1';
    localStorage.removeItem('cc_check');
  } catch {}
  add('Storage', 'Local storage', ls ? OK : BAD, ls ? 'Works' : 'Blocked: settings and offline saving will not work (private mode or a policy?)');
  let idb = false;
  try {
    idb = await new Promise((res) => {
      const r = indexedDB.open('cc_check');
      r.onsuccess = () => {
        r.result.close();
        indexedDB.deleteDatabase('cc_check');
        res(true);
      };
      r.onerror = () => res(false);
      setTimeout(() => res(false), 3000);
    });
  } catch {}
  add('Storage', 'IndexedDB (offline copies)', idb ? OK : WARN, idb ? 'Works' : 'Blocked: work is not kept offline if the internet drops');
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota) add('Storage', 'Space for this site', est.quota - (est.usage || 0) > 200e6 ? OK : WARN, `${fmt(est.quota - (est.usage || 0))} free`);
  } catch {}

  // devices
  add('Devices', 'Web Serial (micro:bit, Pico, VEX robots)', 'serial' in navigator ? OK : WARN, 'serial' in navigator ? 'Yes' : 'No: use Chrome or Edge on a computer to send code to a robot or board (the on-screen robot still works)');
  add('Devices', 'WebUSB', 'usb' in navigator ? OK : WARN, 'usb' in navigator ? 'Yes' : 'No');
  add('Devices', 'Clipboard', navigator.clipboard ? OK : WARN, navigator.clipboard ? 'Yes' : 'No: copy buttons may not work');

  // network
  const sites = [
    ...(/^https:\/\//.test(SUPABASE_URL || '') ? [['ClassCode data', SUPABASE_URL + '/auth/v1/health']] : []),
    ['Python packages', 'https://cdn.jsdelivr.net/pyodide/'],
    ['Google sign-in', 'https://accounts.google.com/gsi/client'],
  ];
  const res = await Promise.all(sites.map(([, u]) => reach(u)));
  sites.forEach(([name, u], i) => add('Network', `${name} (${new URL(u).host})`, res[i].ok ? (res[i].ms > 1500 ? WARN : OK) : BAD, res[i].ok ? `Reached in ${res[i].ms} ms` : 'Blocked or unreachable'));

  // speed: download a 2.5 MB file this site uses, and a short busy loop
  try {
    const t0 = performance.now();
    const r = await fetch('vendor/pyodide/python_stdlib.zip?check=' + Date.now(), { cache: 'no-store' });
    const n = (await r.arrayBuffer()).byteLength;
    const s = (performance.now() - t0) / 1000;
    const mbps = (n * 8) / 1e6 / s;
    add('Speed', 'Download speed (this computer)', mbps >= 20 ? OK : mbps >= 5 ? WARN : BAD, `${mbps.toFixed(1)} Mbit/s (${fmt(n)} in ${s.toFixed(1)} s)${mbps < 5 ? ': Python will take a long time to start' : ''}`);
  } catch {
    add('Speed', 'Download speed (this computer)', BAD, 'Could not download a test file from this site');
  }
  const t1 = performance.now();
  let x = 0;
  for (let i = 0; i < 3e7; i++) x = (x + i * 7) % 1000003;
  const cpu = Math.round(performance.now() - t1);
  add('Speed', 'Processor', cpu < 250 ? OK : cpu < 700 ? WARN : BAD, `${cpu} ms for a test that takes about 100 ms on a recent laptop`);
  if (x === -1) console.log(x); // keeps the loop from being skipped
  if (navigator.deviceMemory) add('Speed', 'Memory', navigator.deviceMemory >= 4 ? OK : WARN, `About ${navigator.deviceMemory} GB`);
  if (navigator.hardwareConcurrency) add('Speed', 'Processor cores', navigator.hardwareConcurrency >= 4 ? OK : WARN, String(navigator.hardwareConcurrency));
  return rows;
}

let last = [];
async function run() {
  $('out').replaceChildren(h('p', { class: 'muted' }, 'Checking… (about 10 seconds)'));
  $('note').textContent = '';
  last = await checks();
  const worst = last.some((r) => r.level === BAD) ? BAD : last.some((r) => r.level === WARN) ? WARN : OK;
  const groups = [...new Set(last.map((r) => r.group))];
  $('out').replaceChildren(
    h('p', { class: `check-summary ${worst}` }, worst === OK ? '✅ This computer is ready for ClassCode.' : worst === WARN ? '⚠️ ClassCode will work, with the notes below.' : '❌ Some things need fixing before ClassCode works well here.'),
    ...groups.map((g) =>
      h(
        'table',
        { class: 'grid-table check-table' },
        h('caption', {}, g),
        h('tbody', {}, last.filter((r) => r.group === g).map((r) => h('tr', { class: r.level }, h('td', {}, ICON[r.level]), h('th', { scope: 'row' }, r.name), h('td', {}, r.detail)))),
      ),
    ),
  );
}

$('run').onclick = run;
$('copy').onclick = async () => {
  const text = [`ClassCode computer check · ${new Date().toLocaleString()}`, navigator.userAgent, ...last.map((r) => `${ICON[r.level]} ${r.group} · ${r.name}: ${r.detail}`)].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('note').textContent = '✓ Copied';
  } catch {
    $('note').textContent = 'Copy did not work: select the table and copy it instead.';
  }
};
run();

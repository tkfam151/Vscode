// 📇 classcode.net/pokemondex: scan your Pokémon cards and see them in a binder and a Pokédex.
// GitHub Pages serves pokemondex.html at /pokemondex. Anyone with a ClassCode account (owner,
// teacher or student) signs in and keeps their own collection. It can be added to the Home
// Screen as its own app (pokemondex.webmanifest).
//
// Scanning: the camera frames the card, the bottom strip (where the card number and set code
// are printed, e.g. "G SV2a 025/165") is read on the phone with tesseract.js, and the number
// is matched against TCGdex's card lists (Thai, Japanese or English). Nothing is uploaded.
// The collection is saved to the account (pokedex_cards, schema v36); until that table
// exists it is kept on this device and moved into the account later.
// Pure parts are in dex-kit.js (tested).

import { backend } from './backend.js';
import * as config from '../config.js';
import { API, LANGS, GENS, DEX_MAX, parseCardText, parseTyped, rankSets, sameNumber, imageUrl, cardKey, keyParts, binderPages, dexMap, progress, cleanCard, mergeCards } from './dex-kit.js';

const root = document.getElementById('dex');
const who = document.getElementById('who');
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
};
const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((c) => c != null && c !== false));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let me = null;
let cards = [];
let mode = 'server'; // 'server': saved to the account; 'device': only on this phone (table not set up yet)
let tab = store.get('classcode_dex_tab', 'scan');
let lang = store.get('classcode_dex_lang', 'th');
const deviceKey = () => `classcode_pokedex_${me.id}`;

// ------------------------------------------------------------------ data --
const cache = new Map();
function api(path) {
  if (cache.has(path)) return cache.get(path);
  const p = fetch(API + path).then((r) => {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`The card list didn't load (TCGdex ${r.status})`);
    return r.json();
  }).catch((e) => {
    cache.delete(path);
    throw /fetch|network|load failed/i.test(e.message) ? new Error("Can't reach the card list. Check the internet connection.") : e;
  });
  cache.set(path, p);
  return p;
}
const enc = encodeURIComponent;
const setsOf = async (l) => (await api(`/${l}/sets`)) || [];
const setIdOf = (cardId) => cardId.slice(0, cardId.lastIndexOf('-'));

// some Thai cards have no picture on TCGdex: the Japanese card with the same id looks the same
// (one list per set: the Japanese set with the same id, card number -> picture)
const numKey = (localId) => String(localId || '').replace(/^0+(?=\d)/, '').toLowerCase();
async function jaPictures(setId) {
  try {
    const set = await api(`/ja/sets/${enc(setId)}`);
    return new Map((set?.cards || []).filter((c) => c.image).map((c) => [numKey(c.localId), c.image]));
  } catch {
    return new Map();
  }
}
async function pictureFor(l, card) {
  if (card.image) return card.image;
  if (l !== 'ja') {
    const fromSet = (await jaPictures(setIdOf(card.id))).get(numKey(card.localId));
    if (fromSet) return fromSet;
    try {
      const ja = await api(`/ja/cards/${enc(card.id)}`);
      if (ja?.image) return ja.image;
    } catch {}
  }
  return '';
}
// no card picture anywhere (a few Asia-only sets): the Pokémon's own artwork instead
const artwork = (n) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${n}.png`;

// Pokémon names and pictures for the Pokédex (PokéAPI), kept on the device
let names = store.get('classcode_dex_names', null);
async function loadNames() {
  if (names?.length === DEX_MAX) return names;
  try {
    const r = await fetch(`https://pokeapi.co/api/v2/pokemon-species?limit=${DEX_MAX}`);
    const j = await r.json();
    const list = new Array(DEX_MAX).fill('');
    for (const s of j.results || []) {
      const n = Number(/\/(\d+)\/?$/.exec(s.url)?.[1]);
      if (n >= 1 && n <= DEX_MAX) list[n - 1] = s.name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
    }
    names = list;
    store.set('classcode_dex_names', list);
  } catch {
    names = names || [];
  }
  return names;
}
const sprite = (n) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${n}.png`;

// --------------------------------------------------------- the collection --
async function loadCards() {
  const local = store.get(deviceKey(), []);
  try {
    let server = await backend.pokedexCards();
    mode = 'server';
    if (local.length) {
      // cards saved on this phone before the account could keep them: move them in
      for (const c of mergeCards(server, local)) {
        const s = server.find((x) => x.key === c.key);
        if (!s || (s.qty || 1) < (c.qty || 1)) await backend.pokedexSave(cleanCard(c));
      }
      localStorage.removeItem(deviceKey());
      server = await backend.pokedexCards();
    }
    cards = server;
  } catch (e) {
    if (!/pokedex|function|schema cache|does not exist|not found/i.test(e.message || '')) toast(e.message || String(e));
    mode = 'device';
    cards = local;
  }
}
async function saveCard(c) {
  c = cleanCard(c);
  if (mode === 'server') await backend.pokedexSave(c);
  const i = cards.findIndex((x) => x.key === c.key);
  if (c.qty > 0) i >= 0 ? (cards[i] = c) : cards.unshift(c);
  if (mode === 'device') store.set(deviceKey(), cards);
  return c;
}
async function removeCard(key) {
  const c = cards.find((x) => x.key === key);
  if (!c) return;
  if (mode === 'server') await backend.pokedexSave({ ...c, qty: 0 });
  cards = cards.filter((x) => x.key !== key);
  if (mode === 'device') store.set(deviceKey(), cards);
}

async function addCard(cand) {
  const full = (await api(`/${cand.lang}/cards/${enc(cand.id)}`)) || cand;
  const image = full.image || cand.image || (await pictureFor(cand.lang, { ...full, id: cand.id }));
  const key = cardKey(cand.lang, cand.id);
  const old = cards.find((x) => x.key === key);
  const c = await saveCard({ key, name: full.name || cand.name, set: full.set?.name || cand.setName || '', localId: full.localId || cand.localId, dex: full.dexId || [], image, qty: (old?.qty || 0) + 1, addedAt: old?.addedAt });
  toast(c.qty > 1 ? `✅ ${c.name}: you now have ${c.qty}` : `✅ Added ${c.name}`);
  return c;
}

// ------------------------------------------------------------- the page --
let toastTimer;
function toast(text) {
  document.querySelector('.dx-toast')?.remove();
  const t = h('div', { class: 'dx-toast', role: 'status' }, text);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 3200);
}

gate();

async function gate() {
  me = await backend.init().catch(() => null);
  who.replaceChildren();
  if (!me) return signInView();
  who.append(`${me.displayName || me.email} · `, h('a', { href: '#', onclick: async (e) => (e.preventDefault(), stopCamera(), await backend.signOut().catch(() => {}), gate()) }, 'Sign out'));
  put(root, h('p', { class: 'muted' }, 'Loading your cards…'));
  await loadCards();
  nav();
  show();
}

function signInView() {
  document.querySelector('.dx-nav')?.remove();
  const email = h('input', { type: 'text', placeholder: 'Email (or guest name)', autocomplete: 'username', required: true, autocapitalize: 'off' });
  const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (x) => { err.textContent = x.message || String(x); err.hidden = false; };
  put(root, h('div', { class: 'card dx-signin dx-glass' },
    h('img', { class: 'logo', src: 'dex-192.png', alt: '' }),
    h('h1', { style: 'text-align:center;margin:4px 0' }, 'Pokédex'),
    h('p', { class: 'muted', style: 'text-align:center' }, 'Scan your Pokémon cards and see them in a binder and a Pokédex. Sign in with your ClassCode account: students, teachers and owners.'),
    config.GOOGLE_SIGN_IN && h('button', { class: 'btn wide', type: 'button', onclick: () => backend.signInWith('google').catch(fail) }, 'Continue with Google'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      err.hidden = true;
      try { await backend.signIn({ email: email.value, password: pass.value }); gate(); } catch (x) { fail(x); }
    } }, email, pass, err, h('button', { class: 'btn primary wide dx-red', type: 'submit' }, 'Sign in')),
    h('p', { class: 'muted small', style: 'text-align:center' }, 'No account yet? ', h('a', { href: './', onclick: () => { try { sessionStorage.setItem('cc-next', 'pokemondex'); } catch {} } }, 'Make one on ClassCode'), ', then come back here.')));
}

function nav() {
  document.querySelector('.dx-nav')?.remove();
  const items = [['scan', '📷', 'Scan'], ['sets', '📚', 'Sets'], ['binder', '📒', 'Binder'], ['dex', '🔢', 'Pokédex']];
  document.body.append(h('nav', { class: 'dx-nav', 'aria-label': 'Pokédex' },
    items.map(([id, icon, label]) => h('button', { type: 'button', class: tab === id ? 'on' : '', 'aria-current': tab === id ? 'page' : null, onclick: () => go(id) }, h('b', {}, icon), label))));
}
function go(id) {
  tab = id;
  store.set('classcode_dex_tab', id);
  nav();
  show();
  scrollTo(0, 0);
}
function show() {
  if (tab !== 'scan') stopCamera();
  if (tab === 'binder') return binderView();
  if (tab === 'dex') return dexView();
  if (tab === 'sets') return setsView();
  return scanView();
}

function notes() {
  const out = [];
  if (mode === 'device') out.push(h('div', { class: 'dx-note' }, '📱 Your cards are saved on this phone for now. They move into your ClassCode account by themselves once it is set up to keep them.'));
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!standalone && !store.get('classcode_dex_installhint', false)) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const box = h('div', { class: 'dx-install' },
      h('span', {}, ios ? '📲 Make it an app: tap Share ⬆️ then Add to Home Screen.' : '📲 Make it an app: open the browser menu and choose Install app or Add to Home screen.'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn small', type: 'button', 'aria-label': 'Hide', onclick: () => (store.set('classcode_dex_installhint', true), box.remove()) }, '✕'));
    out.push(box);
  }
  return out;
}

// ------------------------------------------------------------------ scan --
let stream = null;
let video = null;
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); else if (tab === 'scan' && me && video?.isConnected) startCamera(); });

async function startCamera() {
  const cam = document.querySelector('.dx-cam');
  if (!cam) return;
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    cam.querySelector('.dx-off')?.remove();
  } catch (e) {
    cam.querySelector('.dx-off')?.remove();
    cam.append(h('div', { class: 'dx-off' },
      h('div', { style: 'font-size:40px' }, '📷'),
      h('div', {}, /denied|notallowed|permission/i.test(`${e.name} ${e.message}`) ? 'Camera access is off. Allow the camera for classcode.net in Settings › Safari › Camera, or use Take a photo.' : 'The camera didn’t start. Use Take a photo, or type the card number below.'),
      h('button', { class: 'btn', type: 'button', onclick: startCamera }, 'Try again')));
  }
}

let status, readOut, results;
function scanView() {
  video = h('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  status = h('p', { class: 'dx-status muted', role: 'status' }, 'Fill the yellow frame with the card, in good light, then press Scan.');
  readOut = h('div', { class: 'dx-read' });
  results = h('div', { class: 'dx-results' });
  const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: () => photo.files[0] && scanPhoto(photo.files[0]) });
  const q = h('input', { type: 'search', placeholder: 'Or type a name or number, e.g. พิคาชู or 025/165', 'aria-label': 'Search cards', enterkeyhint: 'search' });
  put(root,
    notes(),
    h('div', { class: 'dx-head' }, h('h1', {}, 'Scan a card'), h('span', { class: 'spacer' }), h('span', { class: 'dx-count' }, `${cards.length} card${cards.length === 1 ? '' : 's'}`)),
    h('div', { class: 'dx-langs', role: 'group', 'aria-label': 'Card language' },
      h('span', { class: 'muted small', style: 'align-self:center' }, 'My card is in'),
      LANGS.map(([id, label]) => h('button', { type: 'button', class: `btn${lang === id ? ' on' : ''}`, 'aria-pressed': String(lang === id), onclick: () => { lang = id; store.set('classcode_dex_lang', id); scanView(); } }, label))),
    h('div', { class: 'dx-cam' }, video, h('div', { class: 'dx-guide' }, h('span', {}, 'card number here ↓'))),
    h('div', { class: 'dx-scanrow' },
      h('button', { class: 'btn dx-scan', type: 'button', onclick: scanFrame }, '◎ Scan'),
      h('button', { class: 'btn', type: 'button', onclick: () => photo.click() }, '🖼 Take a photo'), photo),
    status, readOut,
    h('form', { class: 'dx-search', onsubmit: (e) => (e.preventDefault(), search(q.value)) }, q, h('button', { class: 'btn', type: 'submit' }, 'Find')),
    results);
  startCamera();
}

// the card inside the yellow frame -> a canvas of the bottom strip, big and high-contrast
function guideCrop() {
  const cam = document.querySelector('.dx-cam'), g = document.querySelector('.dx-guide');
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return null;
  const cr = cam.getBoundingClientRect(), gr = g.getBoundingClientRect();
  const scale = Math.max(cr.width / vw, cr.height / vh); // object-fit: cover
  const ox = (cr.width - vw * scale) / 2, oy = (cr.height - vh * scale) / 2;
  return { src: video, x: (gr.left - cr.left - ox) / scale, y: (gr.top - cr.top - oy) / scale, w: gr.width / scale, h: gr.height / scale };
}
function strip({ src, x, y, w, h: ht }, from = 0.8, to = 1.03) {
  // keep the source box inside the picture (Safari draws nothing for a box that runs off it)
  const SW = src.videoWidth || src.width, SH = src.videoHeight || src.height;
  const x0 = Math.max(0, x), x1 = Math.min(SW, x + w);
  const y0 = Math.max(0, y + ht * from), y1 = Math.min(SH, y + ht * to);
  const sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0);
  const out = document.createElement('canvas');
  const W = 1800;
  out.width = W;
  out.height = Math.max(40, Math.round((W * sh) / sw));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, x0, y0, sw, sh, 0, 0, out.width, out.height);
  // grey, stretched contrast
  const img = ctx.getImageData(0, 0, out.width, out.height), d = img.data;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const k = 255 / Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] - lo) * k;
  ctx.putImageData(img, 0, 0);
  return out;
}
function invert(canvas) {
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.filter = 'invert(1)';
  ctx.drawImage(canvas, 0, 0);
  return c;
}

let ocrWorker = null;
function loadScript(src) {
  return new Promise((ok, bad) => document.head.append(h('script', { src, onload: ok, onerror: () => bad(new Error('The card reader didn’t load. Check the internet connection.')) })));
}
function reader() {
  ocrWorker ||= (async () => {
    if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
    const w = await window.Tesseract.createWorker('eng', 1, { workerPath: new URL('vendor/tesseract/worker.min.js', location.href).href });
    await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '0123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-.' });
    return w;
  })().catch((e) => { ocrWorker = null; throw e; });
  return ocrWorker;
}
async function read(canvases) {
  const w = await reader();
  let text = '';
  for (const c of canvases) {
    const t = (await w.recognize(c)).data.text || '';
    text += `${t}\n`;
    const p = parseCardText(t);
    if (p.number) return { parsed: p, text: t };
  }
  return { parsed: parseCardText(text), text };
}

let busy = false;
async function scanFrame() {
  if (busy) return;
  const crop = video && guideCrop();
  if (!crop) return (status.textContent = 'The camera isn’t on yet. Allow the camera, or use Take a photo.');
  await scanCanvas(crop);
}
async function scanPhoto(file) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return (status.textContent = 'That picture didn’t open. Try another photo.');
  // the photo is mostly the card: read its bottom, then all of it
  await scanCanvas({ src: img, x: 0, y: 0, w: img.width, h: img.height }, true);
}
async function scanCanvas(crop, wholeToo = false) {
  busy = true;
  put(results);
  readOut.textContent = '';
  status.textContent = ocrWorker ? '🔎 Reading the card number…' : '🔎 Getting the card reader ready (the first scan takes a few seconds)…';
  try {
    const bottom = strip(crop);
    const tries = [bottom, invert(bottom), strip(crop, 0.86, 1.0)];
    if (wholeToo) tries.push(strip(crop, 0, 1));
    const { parsed, text } = await read(tries);
    readOut.textContent = text.trim() ? `Read: ${text.trim().replace(/\s+/g, ' ').slice(0, 80)}` : '';
    if (!parsed.number) {
      status.textContent = 'I couldn’t read the card number. Hold the card flat with its bottom edge in the yellow strip, avoid glare, and try again, or type the number below.';
      return;
    }
    status.textContent = `Number ${parsed.number}${parsed.total ? `/${parsed.total}` : ''}${parsed.codes.length ? ` · set ${parsed.codes.join(', ')}` : ''}: finding the card…`;
    await showMatches(parsed);
  } catch (e) {
    status.textContent = e.message || String(e);
  } finally {
    busy = false;
  }
}

// a card number -> the cards it could be, in the chosen language first, then the others
async function showMatches(parsed) {
  const order = [lang, ...LANGS.map(([l]) => l).filter((l) => l !== lang)];
  for (const l of order) {
    const found = await matchesIn(l, parsed);
    if (found.length) {
      const label = LANGS.find(([x]) => x === l)[1];
      status.textContent = found.length === 1 ? `Is this your card? (${label})` : `${found.length} cards have this number (${label}). Tap yours.`;
      return showResults(found);
    }
  }
  status.textContent = `No card ${parsed.number}${parsed.total ? `/${parsed.total}` : ''} in the card lists. Check the number, or search by name below.`;
}
async function matchesIn(l, parsed) {
  const sets = await setsOf(l);
  const ranked = rankSets(sets, parsed, 8);
  const found = [];
  await Promise.all(ranked.map(async (s, rank) => {
    try {
      const set = await api(`/${l}/sets/${enc(s.id)}`);
      for (const c of set?.cards || []) if (sameNumber(c.localId, parsed.number)) found.push({ ...c, lang: l, setName: set.name, rank });
    } catch {}
  }));
  return found.sort((a, b) => a.rank - b.rank);
}

async function search(q) {
  q = String(q || '').trim();
  if (!q) return;
  put(results);
  const typed = parseTyped(q);
  if (typed) {
    status.textContent = 'Finding the card…';
    return showMatches(typed).catch((e) => (status.textContent = e.message));
  }
  status.textContent = `Searching for “${q}”…`;
  try {
    const order = [lang, ...LANGS.map(([l]) => l).filter((l) => l !== lang)];
    for (const l of order) {
      const list = (await api(`/${l}/cards?name=${enc(q)}`)) || [];
      if (!list.length) continue;
      const sets = new Map((await setsOf(l)).map((s) => [s.id, s.name]));
      const found = list.slice(0, 60).map((c) => ({ ...c, lang: l, setName: sets.get(setIdOf(c.id)) || setIdOf(c.id) }));
      status.textContent = `${list.length > 60 ? 'The first 60 of ' : ''}${list.length} card${list.length === 1 ? '' : 's'} called “${q}”. Tap yours.`;
      return showResults(found);
    }
    status.textContent = `No cards called “${q}”. Try the name in the card's language, or its number like 025/165.`;
  } catch (e) {
    status.textContent = e.message || String(e);
  }
}

function cardPic(image, alt, size = 'low', dex = null) {
  const src = imageUrl(image, size);
  if (src) return h('img', { src, alt, loading: 'lazy', decoding: 'async' });
  const n = Number(dex);
  return Number.isInteger(n) && n >= 1 && n <= DEX_MAX
    ? h('div', { class: 'dx-ph dx-art' }, h('img', { src: artwork(n), alt: '', loading: 'lazy' }), h('span', {}, alt))
    : h('div', { class: 'dx-ph' }, alt);
}
function showResults(found) {
  put(results, found.map((c) => {
    const pic = h('div', {}, cardPic(c.image, c.name));
    if (!c.image) pictureFor(c.lang, c).then((img) => img && put(pic, cardPic(img, c.name)));
    const have = cards.find((x) => x.key === cardKey(c.lang, c.id));
    const btn = h('button', { class: 'btn primary dx-red', type: 'button', onclick: async () => {
      btn.disabled = true;
      try {
        const saved = await addCard(c);
        btn.textContent = `✓ Added (${saved.qty})`;
        document.querySelector('.dx-count') && (document.querySelector('.dx-count').textContent = `${cards.length} card${cards.length === 1 ? '' : 's'}`);
      } catch (e) {
        toast(e.message || String(e));
      } finally {
        btn.disabled = false;
      }
    } }, have ? `＋ Add another (${have.qty})` : '＋ Add');
    return h('div', { class: 'dx-res' }, pic, h('div', { class: 't' }, c.name), h('div', { class: 's' }, `${c.setName} · ${c.localId}`), btn);
  }));
}

// ---------------------------------------------------------------- binder --
let page = 0;
function binderView() {
  const order = store.get('classcode_dex_order', 'new');
  const filter = h('input', { type: 'search', placeholder: 'Find in my binder', 'aria-label': 'Find in my binder', value: store.get('classcode_dex_filter', '') });
  const wide = matchMedia('(min-width: 900px)').matches;
  const draw = () => {
    store.set('classcode_dex_filter', filter.value);
    const f = cards.length > 9 ? filter.value.trim().toLowerCase() : '';
    const list = f ? cards.filter((c) => `${c.name} ${c.set} ${c.localId}`.toLowerCase().includes(f)) : cards;
    const pages = binderPages(list, { order });
    const step = wide ? 2 : 1;
    page = Math.max(0, Math.min(page, pages.length - 1));
    page -= page % step;
    const shown = pages.slice(page, page + step);
    put(book, shown.map((p) => h('div', { class: 'dx-page' }, Array.from({ length: 9 }, (_, i) => {
      const c = p[i];
      if (!c) return h('div', { class: 'dx-pocket', 'aria-hidden': 'true' });
      const src = imageUrl(c.image);
      return h('button', { class: 'dx-pocket', type: 'button', 'aria-label': `${c.name}, ${c.set} ${c.localId}`, onclick: () => cardDialog(c, draw) },
        src ? h('img', { src, alt: '', loading: 'lazy', decoding: 'async' }) : cardPic('', c.name, 'low', (c.dex || [])[0]),
        (c.qty || 1) > 1 && h('span', { class: 'q' }, `×${c.qty}`));
    }))));
    put(pager,
      h('button', { class: 'btn', type: 'button', disabled: page === 0, onclick: () => ((page -= step), draw()) }, '‹ Back'),
      h('span', { class: 'muted' }, `Page ${page + 1}${step > 1 && page + 2 <= pages.length ? `-${page + 2}` : ''} of ${pages.length}`),
      h('button', { class: 'btn', type: 'button', disabled: page + step >= pages.length, onclick: () => ((page += step), draw()) }, 'Next ›'));
  };
  const book = h('div', { class: `dx-binder${wide ? ' two' : ''}` });
  const pager = h('div', { class: 'dx-pager' });
  // swipe to turn the page
  let sx = null;
  book.addEventListener('touchstart', (e) => (sx = e.touches[0].clientX), { passive: true });
  book.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    sx = null;
    if (Math.abs(dx) > 60) pager.querySelectorAll('button')[dx < 0 ? 1 : 0]?.click();
  });
  filter.addEventListener('input', () => ((page = 0), draw()));
  const p = progress(cards);
  put(root,
    notes(),
    h('div', { class: 'dx-head' }, h('h1', {}, 'My binder'), h('span', { class: 'spacer' }),
      h('select', { 'aria-label': 'Order', onchange: (e) => (store.set('classcode_dex_order', e.target.value), binderView()) },
        [['new', 'Newest first'], ['set', 'By set'], ['dex', 'By Pokédex number']].map(([v, l]) => h('option', { value: v, selected: order === v }, l)))),
    h('p', { class: 'muted' }, cards.length ? `${cards.length} different card${cards.length === 1 ? '' : 's'}, ${p.copies} in all.` : 'Your binder is empty. Scan a card to add it.'),
    cards.length > 9 && h('div', { class: 'dx-search' }, filter),
    book, pager,
    !cards.length && h('div', { class: 'dx-scanrow' }, h('button', { class: 'btn dx-scan', type: 'button', onclick: () => go('scan') }, '📷 Scan a card')));
  draw();
}

function cardDialog(c, after) {
  const { lang: l, id } = keyParts(c.key);
  const qty = h('span', {}, String(c.qty || 1));
  const change = async (d) => {
    const n = (c.qty || 1) + d;
    try {
      if (n < 1) return;
      c = await saveCard({ ...c, qty: n });
      qty.textContent = String(c.qty);
      after?.();
    } catch (e) {
      toast(e.message || String(e));
    }
  };
  const dlg = h('dialog', { class: 'dx-dialog', onclose: () => dlg.remove() },
    imageUrl(c.image, 'high') ? h('img', { class: 'big', src: imageUrl(c.image, 'high'), alt: c.name }) : cardPic('', c.name, 'low', (c.dex || [])[0]),
    h('h2', { style: 'margin:10px 0 2px' }, c.name),
    h('p', { class: 'muted', style: 'margin:0' }, `${c.set} · ${c.localId} · ${LANGS.find(([x]) => x === l)?.[1] || l}${(c.dex || []).length ? ` · #${String(c.dex[0]).padStart(4, '0')}` : ''}`),
    h('div', { class: 'dx-qty' }, h('button', { class: 'btn', type: 'button', 'aria-label': 'One fewer', onclick: () => change(-1) }, '−'), qty, h('button', { class: 'btn', type: 'button', 'aria-label': 'One more', onclick: () => change(1) }, '＋')),
    h('div', { class: 'dx-scanrow' },
      h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        if (!confirm(`Take ${c.name} out of your collection?`)) return;
        try { await removeCard(c.key); dlg.close(); after?.(); } catch (e) { toast(e.message || String(e)); }
      } }, 'Remove'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => dlg.close() }, 'Done')),
    h('p', { class: 'muted small', style: 'text-align:center;margin:0' }, `Card ${id}`));
  document.body.append(dlg);
  dlg.showModal();
}

// --------------------------------------------------------------- Pokédex --
async function dexView() {
  const gen = store.get('classcode_dex_gen', 0);
  const which = store.get('classcode_dex_show', 'all');
  const p = progress(cards);
  const grid = h('div', {});
  put(root,
    notes(),
    h('div', { class: 'dx-head' }, h('h1', {}, 'Pokédex'), h('span', { class: 'spacer' }), h('strong', { class: 'dx-big' }, `${p.have} / ${p.of}`)),
    h('div', { class: 'dx-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': p.of, 'aria-valuenow': p.have }, h('i', { style: `width:${((100 * p.have) / p.of).toFixed(1)}%` })),
    h('div', { class: 'dx-chips', role: 'group', 'aria-label': 'Generation' },
      [[0, 'All'], ...GENS.map(([g]) => [g, `Gen ${g}`])].map(([g, label]) => {
        const b = p.byGen.find((x) => x.gen === g);
        return h('button', { type: 'button', class: `btn${gen === g ? ' on' : ''}`, onclick: () => (store.set('classcode_dex_gen', g), dexView()) }, b ? `${label} · ${b.have}/${b.of}` : label);
      })),
    h('div', { class: 'dx-chips', role: 'group', 'aria-label': 'Show' },
      [['all', 'All'], ['have', 'Caught'], ['miss', 'Missing']].map(([v, label]) => h('button', { type: 'button', class: `btn${which === v ? ' on' : ''}`, onclick: () => (store.set('classcode_dex_show', v), dexView()) }, label))),
    grid);
  const list = await loadNames();
  const m = dexMap(cards);
  const groups = GENS.filter(([g]) => !gen || g === gen).map(([g, a, b]) => {
    const slots = [];
    for (let n = a; n <= b; n++) {
      const mine = m.get(n);
      if ((which === 'have' && !mine) || (which === 'miss' && mine)) continue;
      const name = mine?.[0]?.name || list[n - 1] || '';
      const src = mine && imageUrl(mine.find((c) => c.image)?.image);
      slots.push(h('button', { type: 'button', class: `dx-slot${mine ? ' have' : ''}`, 'aria-label': `${String(n).padStart(4, '0')} ${list[n - 1] || ''}${mine ? `, ${mine.length} card${mine.length === 1 ? '' : 's'}` : ', not caught yet'}`,
        onclick: () => (mine ? slotDialog(n, mine, list[n - 1]) : toast(`#${String(n).padStart(4, '0')} ${list[n - 1] || ''}: not in your collection yet`)) },
        h('div', { class: 'num' }, `#${String(n).padStart(4, '0')}`),
        src ? h('img', { class: 'card', src, alt: '', loading: 'lazy', decoding: 'async' }) : h('img', { class: mine ? '' : 'miss', src: sprite(n), alt: '', loading: 'lazy', decoding: 'async' }),
        h('div', { class: 'nm' }, name)));
    }
    return slots.length ? [h('h2', { class: 'dx-gen' }, `Generation ${g}`), h('div', { class: 'dx-grid' }, slots)] : null;
  });
  put(grid, groups.some(Boolean) ? groups.filter(Boolean).flat() : h('p', { class: 'muted' }, which === 'have' ? 'No Pokémon caught here yet. Scan a card to start.' : 'You have every Pokémon here! 🎉'));
}

function slotDialog(n, mine, enName) {
  const dlg = h('dialog', { class: 'dx-dialog', onclose: () => dlg.remove() },
    h('h2', { style: 'margin:0 0 8px' }, `#${String(n).padStart(4, '0')} ${enName || mine[0].name}`),
    h('div', { class: 'dx-results' }, mine.map((c) => h('button', { type: 'button', class: 'dx-res', style: 'cursor:pointer;font:inherit;color:inherit', onclick: () => (dlg.close(), cardDialog(c, dexView)) },
      cardPic(c.image, c.name, 'low', n), h('div', { class: 't' }, c.name), h('div', { class: 's' }, `${c.set} · ${c.localId}${(c.qty || 1) > 1 ? ` · ×${c.qty}` : ''}`)))),
    h('div', { class: 'dx-scanrow' }, h('button', { class: 'btn primary', type: 'button', onclick: () => dlg.close() }, 'Done')));
  document.body.append(dlg);
  dlg.showModal();
}

// ------------------------------------------------------------------ sets --
// every card of a set with its picture, the ones you have ticked, and a + to add one
async function setsView() {
  const l = lang;
  const chosen = store.get(`classcode_dex_set_${l}`, '');
  const pick = h('select', { 'aria-label': 'Set', onchange: (e) => (store.set(`classcode_dex_set_${l}`, e.target.value), setsView()) }, h('option', { value: '' }, 'Loading sets…'));
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  put(root,
    notes(),
    h('div', { class: 'dx-head' }, h('h1', {}, 'Card sets'), h('span', { class: 'spacer' })),
    h('div', { class: 'dx-langs', role: 'group', 'aria-label': 'Card language' },
      LANGS.map(([id, label]) => h('button', { type: 'button', class: `btn${l === id ? ' on' : ''}`, 'aria-pressed': String(l === id), onclick: () => { lang = id; store.set('classcode_dex_lang', id); setsView(); } }, label))),
    h('div', { class: 'dx-search' }, pick),
    body);
  let sets = [];
  try {
    sets = [...(await setsOf(l))].filter((s) => (s.cardCount?.total || 0) > 0).reverse();
  } catch (e) {
    return put(body, h('p', { class: 'error' }, e.message || String(e)));
  }
  if (tab !== 'sets' || lang !== l) return;
  const id = sets.some((s) => s.id === chosen) ? chosen : sets[0]?.id;
  put(pick, sets.map((s) => h('option', { value: s.id, selected: s.id === id }, `${s.name} (${s.id}) · ${s.cardCount?.total || 0}`)));
  if (!id) return put(body, h('p', { class: 'muted' }, 'No sets in this language.'));
  let set;
  try {
    set = await api(`/${l}/sets/${enc(id)}`);
  } catch (e) {
    return put(body, h('p', { class: 'error' }, e.message || String(e)));
  }
  if (tab !== 'sets' || lang !== l) return;
  const list = set?.cards || [];
  const pics = l === 'ja' ? new Map() : await jaPictures(id);
  const owned = () => list.filter((c) => cards.some((x) => x.key === cardKey(l, c.id))).length;
  const count = h('strong', { class: 'dx-big' }, `${owned()} / ${list.length}`);
  const which = store.get('classcode_dex_setshow', 'all');
  put(body,
    h('div', { class: 'dx-head' }, h('span', { class: 'muted' }, set.name), h('span', { class: 'spacer' }), count),
    h('div', { class: 'dx-bar' }, h('i', { style: `width:${list.length ? ((100 * owned()) / list.length).toFixed(1) : 0}%` })),
    h('div', { class: 'dx-chips', role: 'group', 'aria-label': 'Show' },
      [['all', 'All'], ['have', 'I have'], ['miss', 'Missing']].map(([v, label]) => h('button', { type: 'button', class: `btn${which === v ? ' on' : ''}`, onclick: () => (store.set('classcode_dex_setshow', v), setsView()) }, label))),
    h('div', { class: 'dx-results' }, list.filter((c) => {
      const have = cards.some((x) => x.key === cardKey(l, c.id));
      return which === 'all' || (which === 'have' ? have : !have);
    }).map((c) => {
      const image = c.image || pics.get(numKey(c.localId)) || '';
      const have = () => cards.find((x) => x.key === cardKey(l, c.id));
      const tile = h('div', { class: `dx-res${have() ? ' have' : ''}` });
      const btn = h('button', { class: 'btn primary dx-red', type: 'button', onclick: async () => {
        btn.disabled = true;
        try {
          const saved = await addCard({ ...c, image, lang: l, setName: set.name });
          btn.textContent = `＋ Add another (${saved.qty})`;
          tile.classList.add('have');
          count.textContent = `${owned()} / ${list.length}`;
        } catch (e) {
          toast(e.message || String(e));
        } finally {
          btn.disabled = false;
        }
      } }, have() ? `＋ Add another (${have().qty})` : '＋ Add');
      put(tile, cardPic(image, c.name), h('div', { class: 't' }, c.name), h('div', { class: 's' }, `${c.localId} / ${set.cardCount?.official || list.length}`), btn);
      return tile;
    })));
}

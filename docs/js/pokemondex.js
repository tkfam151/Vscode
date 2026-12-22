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
// if raw.githubusercontent.com can't be reached (some networks block it), the same file from jsDelivr
const viaCdn = (img) => img.addEventListener('error', () => {
  if (img.dataset.cdn || !img.src.startsWith('https://raw.githubusercontent.com/PokeAPI/sprites/master/')) return;
  img.dataset.cdn = '1';
  img.src = img.src.replace('https://raw.githubusercontent.com/PokeAPI/sprites/master/', 'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/');
});

// 🔤 English names on every card: a card's Pokédex number -> its English name
const enOf = (dex) => {
  const n = Array.isArray(dex) ? dex[0] : dex;
  return (Number.isInteger(n) && names?.[n - 1]) || '';
};
const squash = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// English name -> Pokédex numbers (exact name first, then names starting with it, then the rest)
function speciesLike(q) {
  const k = squash(q);
  if (!k || !names?.length) return [];
  const hits = [];
  names.forEach((nm, i) => {
    const s = squash(nm);
    if (!s.includes(k)) return;
    hits.push([s === k ? 0 : s.startsWith(k) ? 1 : 2, i + 1]);
  });
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, n]) => n);
}
// a card's Pokédex number when the list didn't give it: read the card once, a few at a time
const dexCache = new Map();
let dexRunning = 0;
const dexWaiting = [];
function dexOfCard(l, id) {
  const k = `${l}:${id}`;
  if (!dexCache.has(k)) {
    dexCache.set(k, new Promise((ok) => {
      const go = () => {
        dexRunning++;
        api(`/${l}/cards/${enc(id)}`).then((c) => ok(c?.dexId || []), () => ok([])).finally(() => {
          dexRunning--;
          dexWaiting.shift()?.();
        });
      };
      dexRunning < 4 ? go() : dexWaiting.push(go);
    }));
  }
  return dexCache.get(k);
}
const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); e.target._fill?.(); }
}, { rootMargin: '300px' }) : null;
// the card's English name in big letters, and the printed (Thai or Japanese) name small under it
function nameLines(l, c) {
  const big = h('div', { class: 't' }, enOf(c.dex) || c.name);
  const small = h('div', { class: 'orig' }, enOf(c.dex) && enOf(c.dex) !== c.name ? c.name : '');
  if (!enOf(c.dex) && l !== 'en' && c.id) {
    big._fill = () => dexOfCard(l, c.id).then((dex) => {
      const en = enOf(dex);
      if (en && en !== c.name) {
        big.textContent = en;
        small.textContent = c.name;
      }
    });
    seen ? seen.observe(big) : big._fill();
  }
  return [big, small];
}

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

// 📸 a card with no picture in the card lists yet (new sets): keep the photo the scanner took, on this device
const snapKey = (key) => `classcode_dex_snap_${key}`;
const snapOf = (key) => { try { return localStorage.getItem(snapKey(key)) || ''; } catch { return ''; } };
function keepSnap(key, dataUrl) {
  if (!dataUrl || !/^data:image\/jpeg;base64,/.test(dataUrl)) return;
  try { localStorage.setItem(snapKey(key), dataUrl); } catch {}
}
// the card inside the frame as a small JPEG
function snapOfFrame() {
  const crop = video && guideCrop();
  if (!crop) return '';
  const W = 300, H = Math.round((W * 88) / 63);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const SW = video.videoWidth, SH = video.videoHeight;
  const x0 = Math.max(0, crop.x), y0 = Math.max(0, crop.y), x1 = Math.min(SW, crop.x + crop.w), y1 = Math.min(SH, crop.y + crop.h);
  c.getContext('2d').drawImage(video, x0, y0, x1 - x0, y1 - y0, 0, 0, W, H);
  try { return c.toDataURL('image/jpeg', 0.72); } catch { return ''; }
}
// a saved card's picture: the card list's picture, else the scanner's photo, else the Pokémon artwork
function savedPic(c, size = 'low', attrs = {}) {
  if (imageUrl(c.image, size)) return cardImg(c.image, c.name, size, (c.dex || [])[0], attrs);
  const snap = snapOf(c.key);
  if (snap) return h('img', { src: snap, alt: c.name, ...attrs });
  return cardPic('', c.name, size, (c.dex || [])[0]);
}

async function addCard(cand) {
  const full = (await api(`/${cand.lang}/cards/${enc(cand.id)}`)) || cand;
  const image = full.image || cand.image || (await pictureFor(cand.lang, { ...full, id: cand.id }));
  const key = cardKey(cand.lang, cand.id);
  const old = cards.find((x) => x.key === key);
  const c = await saveCard({ key, name: full.name || cand.name, set: full.set?.name || cand.setName || '', localId: full.localId || cand.localId, dex: full.dexId || [], image, qty: (old?.qty || 0) + 1, addedAt: old?.addedAt });
  if (!c.image && cand.snap) keepSnap(c.key, cand.snap);
  const nm = enOf(c.dex) || c.name;
  toast(c.qty > 1 ? `✅ ${nm}: you now have ${c.qty}` : `✅ Added ${nm}`);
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
  await Promise.all([loadCards(), loadNames()]);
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
let autoOn = true; // read the camera picture again and again until a card is found
let paused = false; // a card was found: wait for "Scan next card"
let loopId = 0;
function stopCamera() {
  loopId++;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); else if (tab === 'scan' && me && video?.isConnected) startCamera(); });

// iPhones list several back cameras; the "triple" or "dual wide" one switches lenses by itself
// (so it can focus close up), so it is the best pick when there is one
const camPick = () => store.get('classcode_dex_cam', '');
async function backCameras() {
  try {
    return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.label && !/front|user|facetime/i.test(d.label));
  } catch {
    return [];
  }
}
const bestBack = (list) => list.find((d) => /triple/i.test(d.label)) || list.find((d) => /dual wide/i.test(d.label)) || list.find((d) => /dual/i.test(d.label)) || null;

async function startCamera() {
  const cam = document.querySelector('.dx-cam');
  if (!cam) return;
  try {
    stopCamera();
    const size = { width: { ideal: 3840 }, height: { ideal: 2160 } };
    const open = (deviceId) => navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: 'environment' }, ...size } });
    let id = camPick();
    stream = await open(id).catch(() => open(''));
    // labels show only after the first permission: now pick the lens-switching camera if there is one
    const list = await backCameras();
    if (!id && bestBack(list) && stream.getVideoTracks()[0]?.getSettings().deviceId !== bestBack(list).deviceId) {
      const better = await open(bestBack(list).deviceId).catch(() => null);
      if (better) {
        stream.getTracks().forEach((t) => t.stop());
        stream = better;
      }
    }
    const track = stream.getVideoTracks()[0];
    // keep focusing (where the browser lets a page ask)
    try {
      const caps = track.getCapabilities?.() || {};
      const adv = {};
      if (caps.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
      if (caps.exposureMode?.includes('continuous')) adv.exposureMode = 'continuous';
      if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] });
    } catch {}
    video.srcObject = stream;
    await video.play();
    cam.querySelector('.dx-off')?.remove();
    camChooser(list, track.getSettings().deviceId);
    paused = false;
    if (autoOn) autoLoop();
  } catch (e) {
    cam.querySelector('.dx-off')?.remove();
    cam.append(h('div', { class: 'dx-off' },
      h('div', { style: 'font-size:40px' }, '📷'),
      h('div', {}, /denied|notallowed|permission/i.test(`${e.name} ${e.message}`) ? 'Camera access is off. Allow the camera for classcode.net in Settings › Safari › Camera, or use Take a photo.' : 'The camera didn’t start. Use Take a photo, or type the card number below.'),
      h('button', { class: 'btn', type: 'button', onclick: startCamera }, 'Try again')));
  }
}
function camChooser(list, current) {
  const box = document.querySelector('.dx-camsel');
  if (!box) return;
  if (list.length < 2) return put(box);
  put(box, h('select', { 'aria-label': 'Camera', onchange: (e) => (store.set('classcode_dex_cam', e.target.value), startCamera()) },
    h('option', { value: '' }, 'Camera: automatic'),
    list.map((d) => h('option', { value: d.deviceId, selected: d.deviceId === current && !!camPick() }, d.label))));
}

let status, readOut, results, scanBtn;
function scanView() {
  video = h('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  status = h('p', { class: 'dx-status muted', role: 'status' }, '');
  readOut = h('div', { class: 'dx-read' });
  results = h('div', { class: 'dx-results' });
  scanBtn = h('button', { class: 'btn dx-scan', type: 'button', onclick: () => (paused || !autoOn ? resume() : ((autoOn = false), store.set('classcode_dex_auto', false), loopId++, setScanBtn())) });
  autoOn = store.get('classcode_dex_auto', true);
  const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: () => photo.files[0] && scanPhoto(photo.files[0]) });
  const q = h('input', { type: 'search', placeholder: 'Or type a name (Pikachu works for every language) or 025/165', 'aria-label': 'Search cards', enterkeyhint: 'search' });
  put(root,
    notes(),
    h('div', { class: 'dx-head' }, h('h1', {}, 'Scan a card'), h('span', { class: 'spacer' }), h('span', { class: 'dx-count' }, `${cards.length} card${cards.length === 1 ? '' : 's'}`)),
    h('div', { class: 'dx-langs', role: 'group', 'aria-label': 'Card language' },
      h('span', { class: 'muted small', style: 'align-self:center' }, 'My card is in'),
      LANGS.map(([id, label]) => h('button', { type: 'button', class: `btn${lang === id ? ' on' : ''}`, 'aria-pressed': String(lang === id), onclick: () => { lang = id; store.set('classcode_dex_lang', id); scanView(); } }, label))),
    h('div', { class: 'dx-cam' }, video, h('div', { class: 'dx-guide' }, h('i', { class: 'dx-beam' }), h('span', {}, 'card number here ↓'))),
    h('p', { class: 'muted small', style: 'text-align:center;margin:6px 0 0' }, 'Hold the phone about 20 cm away so the card is sharp, and fit the card in the frame.'),
    h('div', { class: 'dx-scanrow' }, scanBtn, h('button', { class: 'btn', type: 'button', onclick: () => photo.click() }, '🖼 Take a photo'), photo),
    h('div', { class: 'dx-camsel' }),
    status, readOut, results,
    h('form', { class: 'dx-search', onsubmit: (e) => (e.preventDefault(), search(q.value)) }, q, h('button', { class: 'btn', type: 'submit' }, 'Find')));
  setScanBtn();
  startCamera();
}
function setScanBtn() {
  if (!scanBtn) return;
  const looking = autoOn && !paused;
  scanBtn.textContent = paused ? '▶ Scan next card' : looking ? '⏸ Pause' : '◎ Auto scan';
  document.querySelector('.dx-cam')?.classList.toggle('looking', looking);
  if (looking) status.textContent = '🔎 Looking for the card number… it scans by itself.';
  else if (!paused) status.textContent = 'Paused. Press Auto scan to start again.';
}
function resume() {
  autoOn = true;
  store.set('classcode_dex_auto', true);
  paused = false;
  put(results);
  readOut.textContent = '';
  setScanBtn();
  if (stream) autoLoop();
  else startCamera();
}

// the card inside the yellow frame, in the camera's own (full) resolution
function guideCrop() {
  const cam = document.querySelector('.dx-cam'), g = document.querySelector('.dx-guide');
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return null;
  const cr = cam.getBoundingClientRect(), gr = g.getBoundingClientRect();
  const scale = Math.max(cr.width / vw, cr.height / vh); // object-fit: cover
  const ox = (cr.width - vw * scale) / 2, oy = (cr.height - vh * scale) / 2;
  return { src: video, x: (gr.left - cr.left - ox) / scale, y: (gr.top - cr.top - oy) / scale, w: gr.width / scale, h: gr.height / scale };
}
// a band of the picture, big, grey and high-contrast for the text reader
function strip({ src, x, y, w, h: ht }, from = 0.8, to = 1.03, W = 1600) {
  // keep the source box inside the picture (Safari draws nothing for a box that runs off it)
  const SW = src.videoWidth || src.width, SH = src.videoHeight || src.height;
  const x0 = Math.max(0, x), x1 = Math.min(SW, x + w);
  const y0 = Math.max(0, y + ht * from), y1 = Math.min(SH, y + ht * to);
  const sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = Math.max(40, Math.round((W * sh) / sw));
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, x0, y0, sw, sh, 0, 0, out.width, out.height);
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
// how sharp a picture is (bigger = sharper): the spread of the edges in a small grey copy
function sharpness(canvas) {
  const w = 320, ht = Math.max(8, Math.round((canvas.height * w) / canvas.width));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = ht;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, ht);
  const d = ctx.getImageData(0, 0, w, ht).data;
  const g = (x, y) => d[(y * w + x) * 4];
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < ht - 1; y++) for (let x = 1; x < w - 1; x++) {
    const l = 4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1);
    sum += l;
    sq += l * l;
    n++;
  }
  return n ? sq / n - (sum / n) ** 2 : 0;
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
    if (p.number && p.total) return { parsed: p, text: t };
  }
  return { parsed: parseCardText(text), text };
}

// 🔁 auto scan: read the frame again and again; stop when a card number matches a real card
let busy = false;
async function autoLoop() {
  const my = ++loopId;
  const live = () => my === loopId && autoOn && !paused && stream && tab === 'scan';
  setScanBtn();
  if (!ocrWorker) status.textContent = '🔎 Getting the card reader ready (a few seconds the first time)…';
  try {
    await reader();
  } catch (e) {
    status.textContent = e.message;
    return;
  }
  setScanBtn();
  let blurryTimes = 0, lastTry = '';
  while (live()) {
    const crop = guideCrop();
    if (!crop) {
      await new Promise((r) => setTimeout(r, 300));
      continue;
    }
    const bottom = strip(crop);
    if (sharpness(bottom) < 25) {
      if (++blurryTimes >= 6) status.textContent = '📏 The picture is blurry: move the phone a little farther away (about 20 cm) and hold still, or use Take a photo.';
      await new Promise((r) => setTimeout(r, 250));
      continue;
    }
    blurryTimes = 0;
    busy = true;
    let got;
    try {
      got = await read([bottom, invert(bottom)]);
    } finally {
      busy = false;
    }
    if (!live()) return;
    const p = got.parsed;
    readOut.textContent = got.text.trim() ? `Seeing: ${got.text.trim().replace(/\s+/g, ' ').slice(0, 60)}` : '';
    if (!p.number || !p.total) continue;
    const tag = `${p.number}/${p.total}`;
    status.textContent = `Number ${tag}${p.codes.length ? ` · set ${p.codes.join(', ')}` : ''}: checking…`;
    // a number read the same way twice in a row, or one that matches a card, counts
    const found = await findMatches(p);
    if (!live()) return;
    if (found) {
      paused = true;
      if (navigator.vibrate) navigator.vibrate(60);
      setScanBtn();
      const snap = snapOfFrame();
      found.found.forEach((c) => (c.snap = snap));
      showFound(found, p, true);
      return;
    }
    status.textContent = lastTry === tag ? `No card ${tag} in the card lists yet. Keep the card still, or type it below.` : `🔎 Read ${tag}, no match yet: looking again…`;
    lastTry = tag;
  }
}

async function scanPhoto(file) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return (status.textContent = 'That picture didn’t open. Try another photo.');
  paused = true;
  loopId++;
  setScanBtn();
  put(results);
  status.textContent = ocrWorker ? '🔎 Reading the photo…' : '🔎 Getting the card reader ready (a few seconds the first time)…';
  try {
    const all = { src: img, x: 0, y: 0, w: img.width, h: img.height };
    // the card can be anywhere in the photo: read it in overlapping bands, bottom first
    const bands = [[0.78, 1], [0.6, 0.85], [0.42, 0.67], [0.25, 0.5], [0, 0.32]];
    let text = '';
    for (const [a, b] of bands) {
      const s = strip(all, a, b, 2000);
      const got = await read([s, invert(s)]);
      text += ` ${got.text}`;
      if (got.parsed.number && got.parsed.total) {
        readOut.textContent = `Read: ${got.text.trim().replace(/\s+/g, ' ').slice(0, 60)}`;
        const found = await findMatches(got.parsed);
        if (found) return showFound(found, got.parsed, false);
      }
    }
    readOut.textContent = text.trim() ? `Read: ${text.trim().replace(/\s+/g, ' ').slice(0, 80)}` : '';
    status.textContent = 'I couldn’t find a card number in that photo. Take it closer, flat and without glare, or type the number below.';
  } catch (e) {
    status.textContent = e.message || String(e);
  }
}

// a card number -> the cards it could be, in the chosen language first, then the others
async function findMatches(parsed) {
  const order = [lang, ...LANGS.map(([l]) => l).filter((l) => l !== lang)];
  for (const l of order) {
    const found = await matchesIn(l, parsed).catch(() => []);
    if (found.length) return { l, found };
  }
  return null;
}
async function showFound({ l, found }, parsed, auto) {
  const label = LANGS.find(([x]) => x === l)[1];
  // exactly one card fits and its set code was read too: add it straight away
  if (auto && found.length === 1 && parsed.codes.some((c) => c.toLowerCase() === setIdOf(found[0].id).toLowerCase())) {
    showResults(found);
    try {
      const saved = await addCard(found[0]);
      status.textContent = `✅ Added ${enOf(saved.dex) || saved.name} (${label}). Press Scan next card for the next one.`;
      results.querySelector('.dx-res .btn')?.replaceChildren(`＋ Add another (${saved.qty})`);
      updateCount();
    } catch (e) {
      status.textContent = e.message || String(e);
    }
    return;
  }
  status.textContent = found.length === 1 ? `Found it (${label}). Tap Add to keep it.` : `${found.length} cards have number ${parsed.number}${parsed.total ? `/${parsed.total}` : ''} (${label}). Tap Add on yours.`;
  showResults(found);
}
const updateCount = () => {
  const el = document.querySelector('.dx-count');
  if (el) el.textContent = `${cards.length} card${cards.length === 1 ? '' : 's'}`;
};
async function showMatches(parsed) {
  const got = await findMatches(parsed);
  if (got) return showFound(got, parsed, false);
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
  paused = true;
  loopId++;
  setScanBtn();
  put(results);
  const typed = parseTyped(q);
  if (typed) {
    status.textContent = 'Finding the card…';
    return showMatches(typed).catch((e) => (status.textContent = e.message));
  }
  status.textContent = `Searching for “${q}”…`;
  try {
    const order = [lang, ...LANGS.map(([l]) => l).filter((l) => l !== lang)];
    // an English Pokémon name finds Thai and Japanese cards too, by Pokédex number
    await loadNames();
    const species = /[a-z]/i.test(q) ? speciesLike(q).slice(0, 6) : [];
    if (species.length) {
      for (const l of order) {
        const lists = await Promise.all(species.map((n) => api(`/${l}/cards?dexId=eq:${n}`).then((x) => (x || []).map((c) => ({ ...c, dex: [n] })), () => [])));
        const list = lists.flat();
        if (!list.length) continue;
        const sets = new Map((await setsOf(l)).map((s) => [s.id, s.name]));
        const found = list.slice(0, 80).map((c) => ({ ...c, lang: l, setName: sets.get(setIdOf(c.id)) || setIdOf(c.id) }));
        const label = LANGS.find(([x]) => x === l)[1];
        status.textContent = `${list.length > 80 ? 'The first 80 of ' : ''}${list.length} ${label} card${list.length === 1 ? '' : 's'} of ${species.slice(0, 3).map(enOf).join(', ')}${species.length > 3 ? '…' : ''}. Tap Add on yours.`;
        return showResults(found);
      }
    }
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

// a card's picture: JPG first, then PNG, then the Pokémon artwork (or its name) if neither loads
function cardImg(image, alt, size = 'low', dex = null, attrs = {}) {
  const img = h('img', { src: imageUrl(image, size), alt, decoding: 'async', ...attrs });
  img.addEventListener('error', () => {
    if (!img.dataset.tried) {
      img.dataset.tried = '1';
      img.src = imageUrl(image, size, 'png');
    } else img.replaceWith(cardPic('', alt, size, dex));
  });
  return img;
}
function cardPic(image, alt, size = 'low', dex = null) {
  const src = imageUrl(image, size);
  if (src) return cardImg(image, alt, size, dex);
  const n = Number(dex);
  return Number.isInteger(n) && n >= 1 && n <= DEX_MAX
    ? h('div', { class: 'dx-ph dx-art' }, (() => { const i = h('img', { src: artwork(n), alt: '' }); viaCdn(i); return i; })(), h('span', {}, alt))
    : h('div', { class: 'dx-ph' }, alt);
}
function showResults(found) {
  put(results, found.map((c) => {
    const pic = h('div', {}, cardPic(c.image, c.name, 'low', (c.dex || [])[0]));
    if (!c.image) pictureFor(c.lang, c).then(async (img) => {
      if (img) return put(pic, cardPic(img, c.name));
      // no picture in the card lists yet: the scanner's photo, or the Pokémon's artwork
      if (c.snap) return put(pic, h('img', { src: c.snap, alt: c.name }));
      const dex = c.dex?.length ? c.dex : await dexOfCard(c.lang, c.id);
      put(pic, cardPic('', `${c.name} · no card picture yet`, 'low', dex[0]));
    });
    const have = cards.find((x) => x.key === cardKey(c.lang, c.id));
    const btn = h('button', { class: 'btn primary dx-red', type: 'button', onclick: async () => {
      btn.disabled = true;
      try {
        const saved = await addCard(c);
        btn.textContent = `✓ Added (${saved.qty})`;
        updateCount();
      } catch (e) {
        toast(e.message || String(e));
      } finally {
        btn.disabled = false;
      }
    } }, have ? `＋ Add another (${have.qty})` : '＋ Add');
    return h('div', { class: 'dx-res' }, pic, nameLines(c.lang, c), h('div', { class: 's' }, `${c.setName} · ${c.localId}`), btn);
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
    const list = f ? cards.filter((c) => `${c.name} ${enOf(c.dex)} ${c.set} ${c.localId}`.toLowerCase().includes(f)) : cards;
    const pages = binderPages(list, { order });
    const step = wide ? 2 : 1;
    page = Math.max(0, Math.min(page, pages.length - 1));
    page -= page % step;
    const shown = pages.slice(page, page + step);
    put(book, shown.map((p) => h('div', { class: 'dx-page' }, Array.from({ length: 9 }, (_, i) => {
      const c = p[i];
      if (!c) return h('div', { class: 'dx-pocket', 'aria-hidden': 'true' });
      const src = imageUrl(c.image);
      return h('button', { class: 'dx-pocket', type: 'button', 'aria-label': `${enOf(c.dex) || c.name}, ${c.set} ${c.localId}`, onclick: () => cardDialog(c, draw) },
        savedPic(c),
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
    savedPic(c, 'high', { class: 'big' }),
    h('h2', { style: 'margin:10px 0 2px' }, enOf(c.dex) || c.name),
    enOf(c.dex) && enOf(c.dex) !== c.name && h('div', { class: 'muted' }, c.name),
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
      const name = list[n - 1] || mine?.[0]?.name || '';
      const src = mine && imageUrl(mine.find((c) => c.image)?.image);
      slots.push(h('button', { type: 'button', class: `dx-slot${mine ? ' have' : ''}`, 'aria-label': `${String(n).padStart(4, '0')} ${list[n - 1] || ''}${mine ? `, ${mine.length} card${mine.length === 1 ? '' : 's'}` : ', not caught yet'}`,
        onclick: () => (mine ? slotDialog(n, mine, list[n - 1]) : toast(`#${String(n).padStart(4, '0')} ${list[n - 1] || ''}: not in your collection yet`)) },
        h('div', { class: 'num' }, `#${String(n).padStart(4, '0')}`),
        src ? cardImg(mine.find((c) => c.image)?.image, '', 'low', n, { class: 'card' }) : (() => { const i = h('img', { class: mine ? '' : 'miss', src: sprite(n), alt: '', loading: 'lazy', decoding: 'async' }); viaCdn(i); return i; })(),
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
      savedPic(c), nameLines(keyParts(c.key).lang, c), h('div', { class: 's' }, `${c.set} · ${c.localId}${(c.qty || 1) > 1 ? ` · ×${c.qty}` : ''}`)))),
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
      const pic = h('div', {}, cardPic(image, c.name));
      if (!image) {
        // no picture in the card lists yet (new sets): show the Pokémon's artwork when it scrolls into view
        pic._fill = () => dexOfCard(l, c.id).then((dex) => dex[0] && put(pic, cardPic('', `${c.name} · no card picture yet`, 'low', dex[0])));
        seen ? seen.observe(pic) : pic._fill();
      }
      put(tile, pic, nameLines(l, c), h('div', { class: 's' }, `${c.localId} / ${set.cardCount?.official || list.length}`), btn);
      return tile;
    })));
}

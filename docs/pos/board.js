// 🍳 classcode.net/pos/#kitchen-… and #ready-…: the screens beside the ticket machine. gate.js loads this only for a
// signed-in owner. The kitchen screen shows what to cook, oldest first; an order that waits too long turns red and
// beeps, and a customer's call for staff rings here. The order-ready screen shows customers their number, big.
import { joinRoom } from './room.js';
import { isRoom } from './lock.js';
import { isLate, minutesOld } from './wait.js';
import { placeMark, startsAt } from './place.js';
import { cleanMap, tagOf, whereHtml } from './map.js';
import { signSvg } from './signs.js';
import { esc } from './menu.js';
import { ICONS } from './art.js';
import { allergyCells, hitCells, mark, shot, signCells, typedCell } from './look.js';
import { holdNames } from './asks.js';
import { T, staffWords } from './words.js';
import { play } from './sound.js';
import { goFull, canFull, fromHome } from './full.js';

const [, kind, code] = /^#(kitchen|ready)-(\w+)$/.exec(location.hash) || [];
const HELLO = 20000;
const QUIET = 50000; // no word from the ticket machine for this long: say so
const SHOWN = 15 * 60000; // a ready number stays this long when nobody marks it collected

const add = (tag, more) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(more)) el.setAttribute(k, v); document.head.append(el); return el; };
await Promise.all(['pos.css', 'board.css'].map((href) => new Promise((ok) => { const css = add('link', { rel: 'stylesheet', href }); css.onload = css.onerror = ok; })));
document.title = kind === 'ready' ? 'Mendowa: ready orders' : 'Mendowa kitchen';
document.body.className = `board ${kind}`;
document.body.innerHTML = `<header class="top"><img src="logo-mark.png" alt="" width="300" height="300"><h1 id="name"></h1><p id="call" role="alert" hidden></p><p id="clock" class="num"></p><button id="lang" data-do="lang"></button></header><main id="main"></main><footer id="foot"></footer><section class="starter" id="starter"></section><dialog class="ask wheres onmap" id="where"></dialog>`;
const $ = (id) => document.getElementById(id);
const read = (k) => { try { return localStorage.getItem(`mendowa-board-${k}`); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(`mendowa-board-${k}`, v); } catch { /* private browsing */ } };

let lang = read('lang') === 'th' ? 'th' : 'en';
const w = (k) => staffWords(lang)[k];
const three = (k) => `<b lang="ja">${T.ja[k]}</b><span>${T.en[k]}</span><span lang="th">${T.th[k]}</span>`;
let state = null; // the last word from the ticket machine
let heard = 0;
let off = 0; // this device's clock and the machine's can differ
let known = null; // the orders that were here last time, so a new one rings
let rang = {}; // when a late order last beeped
let done = new Set(); // dishes struck through on this screen
const waiting = new Map(); // tapped here, not yet back from the machine: order -> where it goes
const id = Math.random().toString(36).slice(2, 12);
const now = () => Date.now() - off;
const no = (n) => String(n).padStart(3, '0');

let room = null;
let map = null; // the shop from above, asked for once and after a change
let mapTag = '';
let askedMap = 0;
const photos = new Map(); // the shop's own photos, asked for when an order needs one
const wanted = new Map();
const photo = (id) => photos.get(id) || (() => { if (room && Date.now() - (wanted.get(id) || 0) > 20000) { wanted.set(id, Date.now()); room.send('photos', { ids: [id] }); } return ''; })();
function take(what, x) {
  if (what === 'open') return hello(true);
  if (what === 'desk-photo' && typeof x?.photo === 'string' && x.photo.startsWith('data:image/')) { photos.set(x.id, x.photo); return draw(); }
  if (what === 'map') { map = cleanMap(x?.map); mapTag = tagOf(map); return draw(); }
  if (what !== 'state' || !Array.isArray(x?.orders)) return;
  if ((x.map || '') !== mapTag && Date.now() - askedMap > 4000) { if (x.map) { askedMap = Date.now(); room?.send('askmap', {}); } else { map = null; mapTag = ''; } }
  state = x;
  heard = Date.now();
  off = Date.now() - x.now;
  for (const [k, to] of waiting) { const o = x.orders.find((y) => y.k === k); if (!o || (to === 'ready') === !!o.ready) waiting.delete(k); }
  const cook = x.orders.filter((o) => (kind === 'ready' ? o.ready : !o.ready));
  if (known && cook.some((o) => !known.has(o.k))) play(kind === 'ready' ? 'ready' : 'order', true);
  known = new Set(cook.map((o) => o.k));
  done = new Set([...done].filter((d) => x.orders.some((o) => d.startsWith(`${o.k} `))));
  draw();
}
const hello = (first) => room?.send('hello', { kind, id, first });
function tapTo(k, to) {
  waiting.set(k, to);
  room?.send('mark', { k, to });
  draw();
}

function kitchen(list) {
  const cook = list.filter((o) => (waiting.get(o.k) || (o.ready ? 'ready' : 'cook')) === 'cook').sort((a, b) => startsAt(a, state.late) - startsAt(b, state.late));
  const ready = list.filter((o) => (waiting.get(o.k) || (o.ready ? 'ready' : 'cook')) === 'ready');
  const card = (o) => {
    const age = minutesOld(o, now());
    const late = !o.due && isLate(o, state.late, now());
    return `<article class="card${late ? ' late' : ''}${o.due ? ' due' : ''}"><header><b class="num">${no(o.n)}</b><div><span>${w(`k_${o.mode}`)}${o.test ? ' · TEST' : ''}</span><span class="num">${late ? `${w('k_late')} · ` : ''}${w('k_min')(age)}</span></div>${mark(o.mode === 'takeout' ? 'bag' : 'eat')}</header>${placeMark(o, map, w)}${o.due ? `<p class="unpaid">${mark('unpaid')}${w('k_due')}</p>` : ''}${(o.al || []).map((a) => allergyCells(a, lang, `${w('allergyIs')}${a.who ? ` · ${w('forFriend')(a.who)}` : ''}`)).join('')}
      <ul>${o.lines.map((l, i) => { const d = `${o.k} ${i}`; const note = lang === 'th' ? l.noteTh : l.noteEn; const todo = `${l.hit ? hitCells(l.hit, w('hasThat')(holdNames(l.hit, lang))) : ''}${signCells(l, lang)}${l.note ? `<span class="sgns">${typedCell(`“${l.note}”`)}</span>` : ''}`; return `<li><button data-do="dish" data-v="${esc(d)}" aria-pressed="${done.has(d)}"><b class="qty num">${l.qty}</b>${shot(l, photo)}<span class="what"><strong>${esc((lang === 'th' && l.th) || l.en)}</strong>${note ? `<small>${esc(note)}</small>` : ''}${l.set ? `<small>${esc(l.set)}</small>` : ''}${l.who ? `<em class="hit">${w('allergyIs')} · ${w('forFriend')(l.who)}</em>` : ''}</span>${todo ? `<span class="todo">${todo}</span>` : ''}</button></li>`; }).join('')}</ul>${o.note ? `<p class="said">${typedCell(`“${o.note}”`)}</p>` : ''}
      <button class="done" data-do="ready" data-v="${esc(o.k)}"><i aria-hidden="true">✓</i> ${w('k_ready')}</button></article>`;
  };
  $('main').innerHTML = cook.length ? cook.map(card).join('') : `<p class="nothing">${w('k_none')}</p>`;
  $('foot').innerHTML = ready.length ? `<h2>${w('k_out')}</h2><div>${ready.map((o) => `<span class="out"><b class="num">${no(o.n)}</b>${placeMark(o, map, w)}<button data-do="served" data-v="${esc(o.k)}">${w('k_got')}</button><button data-do="cook" data-v="${esc(o.k)}" aria-label="${w('k_back')} ${no(o.n)}">↩</button></span>`).join('')}</div>` : '';
}
function readyBoard(list) {
  const out = list.filter((o) => o.ready && now() - o.ready < SHOWN).sort((a, b) => b.ready - a.ready).slice(0, 12);
  const cook = list.filter((o) => !o.ready && !o.due).slice(0, 24);
  $('main').innerHTML = `<section class="wait"><h2>${three('making')}</h2><div>${cook.map((o) => `<b class="num">${no(o.n)}</b>`).join('')}</div></section>
    <section class="come"><h2>${three('comeGet')}</h2><div class="${out.length > 4 ? 'many' : ''}">${out.map((o) => `<b class="num${now() - o.ready < 20000 ? ' new' : ''}">${no(o.n)}</b>`).join('')}</div></section>`;
}
function draw() {
  document.documentElement.lang = lang;
  const lost = !state || Date.now() - heard > QUIET;
  $('name').textContent = kind === 'ready' ? 'MENDOWA' : w('scr_kitchen');
  $('lang').hidden = kind === 'ready';
  $('lang').textContent = lang === 'th' ? 'EN' : 'ไทย';
  $('clock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  document.body.classList.toggle('lost', lost);
  const call = kind === 'kitchen' && state?.call;
  const paper = kind === 'kitchen' && !call && !lost && state?.paper === 'low';
  $('call').hidden = !(call || lost || paper);
  $('call').className = call ? 'ring' : '';
  const banner = call ? `${ICONS[call.why === 'left' ? 'shut' : 'bell']}<span>${w(call.why === 'left' ? 'k_left' : 'k_call')}</span><button data-do="coming" data-v="${esc(call.id)}">${w('k_coming')}</button>` : lost ? w(state ? 'k_lost' : 'k_wait') : paper ? `<i class="sg">${signSvg({ k: 'roll' })}</i>${w('rollLow')}` : '';
  if ($('call').innerHTML !== banner) $('call').innerHTML = banner;
  if (!state) return;
  (kind === 'ready' ? readyBoard : kitchen)(state.orders);
}

const DO = {
  start: async () => {
    $('starter').hidden = true;
    play('tap', true); // sounds are allowed only after a tap
    if (canFull() && !fromHome()) await goFull();
    try { await navigator.wakeLock?.request('screen'); } catch { /* the device's own setting decides */ }
  },
  lang: () => { lang = lang === 'th' ? 'en' : 'th'; write('lang', lang); draw(); },
  dish: (v) => { if (!done.delete(v)) done.add(v); play('tap', true); draw(); },
  ready: (v) => { tapTo(v, 'ready'); play('add', true); },
  cook: (v) => tapTo(v, 'cook'),
  served: (v) => { tapTo(v, 'served'); state.orders = state.orders.filter((o) => o.k !== v); draw(); },
  whereTable: (v) => { if (!map) return; $('where').innerHTML = `${whereHtml({ map, table: v, w })}<button class="quiet" data-do="whereShut">${w('close2')}</button>`; $('where').showModal(); play('tap', true); },
  whereShut: () => $('where').close(),
  coming: (v) => { room?.send('coming', { id: v }); state.call = null; draw(); },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (el) DO[el.dataset.do]?.(el.dataset.v); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { navigator.wakeLock?.request('screen').catch(() => {}); hello(true); } });

if (!isRoom(code)) $('starter').innerHTML = `<p>${w('k_bad')}</p>`;
else {
  $('starter').innerHTML = `<button data-do="start"><b>${kind === 'ready' ? 'Mendowa' : w('scr_kitchen')}</b><span>${w('k_start')}</span></button>`;
  draw();
  room = await joinRoom(code, take);
  hello(true);
  setInterval(() => hello(!state), HELLO);
  setInterval(() => {
    // tapped, and the machine hasn't answered: tell it again
    for (const [k, to] of waiting) room.send('mark', { k, to });
    if (state && Date.now() - heard > QUIET * 2) { heard = Date.now() - QUIET; room.again(); }
  }, 8000);
  let tick = 0;
  setInterval(() => {
    tick += 1;
    if (tick % 5 === 0 || Date.now() - heard > QUIET) draw();
    if (kind !== 'kitchen' || !state) return;
    if (state.call && tick % 4 === 0) play('call', true);
    const late = state.orders.filter((o) => !o.ready && !o.due && !waiting.has(o.k) && isLate(o, state.late, now()));
    if (late.some((o) => Date.now() - (rang[o.k] || 0) > 60000)) { play('late', true); rang = Object.fromEntries(late.map((o) => [o.k, Date.now()])); draw(); }
  }, 1000);
}

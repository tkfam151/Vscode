// 🍜 classcode.net/pos: the TEST ticket machine for Mendowa. gate.js loads this file only for a signed-in owner.
// It works like the push-button machines by the door of ramen shops in Japan: put (pretend) money in, the buttons
// you can afford light up, press them, and the ticket drops into the tray. No database, no payment service: the menu,
// the tickets and the settings stay on this device (store.js). Only a ticket ever leaves it, to the printer staff picked.
import { CATEGORIES, NOODLES, MAX_QTY, itemById, nameOf, unitPrice, choices, cartTotal, settle, usable, nextNumber, ticketLines, baht, esc } from './menu.js';
import { face, lamps, ICONS } from './art.js';
import { ticketHtml, printTicket, findUsb, TICKET_CSS } from './print.js';
import { starAnswer } from './printers.js';
import { loadMenu, loadSettings, saveSettings, loadOrders, saveOrders, loadVisit, saveVisit, takeSent, saveAnswer, hasCode } from './store.js';
import { T, LANGS, staffWords } from './words.js';
import { play } from './sound.js';
import { staffSide } from './staff.js';

const MONEY = [10, 20, 50, 100, 500, 1000]; // the 10 is a coin
const IDLE = 75; // seconds with no touch before "Are you still there?"
const ASK = 15; // seconds to answer it
const NEXT = 40; // seconds a printed ticket stays on screen

// the page's frame, put in only now that the owner check has passed
const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'pos.css' });
await new Promise((ok) => { css.onload = css.onerror = ok; document.head.append(css); });
document.head.append(Object.assign(document.createElement('style'), { textContent: TICKET_CSS }), Object.assign(document.createElement('style'), { id: 'page-size' }));
document.title = 'Mendowa ticket machine (test)';
document.body.innerHTML = `<p class="test" id="test" role="note"></p>
<main>
  <section class="machine" id="machine">
    <header class="crown"><img src="mark-light.png" alt="" width="292" height="292"><h1>MENDOWA<small lang="ja">食券<i>券売機</i></small></h1><div class="langs" id="langs" role="group" aria-label="Language"></div><button class="staffbtn" data-do="staff"></button></header>
    <div class="keys" id="keys"></div>
    <div class="deck" id="deck"></div>
  </section>
  <section class="done" id="done"></section>
  <section class="staff" id="staff"></section>
</main>
<dialog class="sheet" id="sheet"></dialog><dialog class="ask" id="ask"></dialog><p class="toast" id="toast" role="status"></p><p class="sr" id="say" aria-live="polite"></p><div id="paper" aria-hidden="true"></div>`;

const $ = (id) => document.getElementById(id);
const visit = loadVisit();
const S = {
  screen: 'start', lang: T[visit.lang] ? visit.lang : 'en', mode: visit.mode === 'takeout' ? 'takeout' : 'dine_in', way: ['qr', 'card'].includes(visit.way) ? visit.way : 'cash', cash: Number(visit.cash) || 0,
  menu: loadMenu(), set: loadSettings(), orders: loadOrders(), cart: [], ticket: null, printed: '', wrong: '', staff: false,
};
S.cart = usable(S.menu, visit.cart); // one line for each press, in the order they were pressed
const keep = () => saveVisit({ lang: S.lang, mode: S.mode, way: S.way, cash: S.cash, cart: S.cart });
const t = (k) => T[S.lang][k];
/** Japanese first, as on the real ones, with the customer's language under it. */
const both = (k) => `<b lang="ja">${T.ja[k]}</b>${S.lang === 'ja' ? '' : `<small>${t(k)}</small>`}`;
const sound = (name) => play(name, S.set.sound);
const say = (text) => { $('say').textContent = text; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let toasting = 0;
const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toasting); toasting = setTimeout(() => $('toast').classList.remove('on'), 2600); };

// ---- moving between screens (the phone's back button goes back one screen) ----
function show(screen, fresh) {
  if ((screen === 'ticket' && !S.ticket) || (screen === 'staff' && !S.staff)) screen = 'start';
  if (screen !== 'staff' && S.staff) lock();
  const moved = S.screen !== screen;
  S.screen = screen;
  document.body.dataset.screen = screen;
  if (screen !== 'ticket') { S.ticket = null; clearInterval(leaving); }
  $('done').classList.toggle('fresh', !!fresh);
  draw();
  if (moved) scrollTo(0, 0);
}
function go(screen, fresh) {
  if (S.screen !== screen) history.pushState({ screen }, '');
  show(screen, fresh);
}
addEventListener('popstate', (e) => {
  for (const d of ['sheet', 'ask']) if ($(d).open) $(d).close();
  show(e.state?.screen || 'start');
});

// ---- the money and the lamps ----
const total = () => cartTotal(S.menu, S.cart);
const left = () => (S.way === 'cash' ? S.cash - total() : Infinity);
/** The bowl that the noodle and topping buttons work on: the last one pressed. */
const bowl = () => S.cart.findLast((l) => { const i = itemById(S.menu, l.id); return i.noodles || i.extras; });
const full = () => S.cart.length >= MAX_QTY;

// ---- drawing ----
function draw() {
  document.documentElement.lang = S.lang;
  $('test').textContent = t('test');
  $('langs').innerHTML = Object.entries(LANGS).map(([k, name]) => `<button data-do="lang" data-v="${k}" lang="${k}" aria-pressed="${k === S.lang}">${name}</button>`).join('');
  document.querySelector('.staffbtn').innerHTML = `${ICONS.staff}<span>${t('staff')}</span>`;
  drawKeys();
  drawTicket();
  if (S.screen === 'staff') staff.draw();
}

const key = (what, id, group, inside, more = '') => `<button class="key ${group}" data-do="${what}" data-v="${id}" ${more}><span class="face">${inside}</span><span class="led num"></span></button>`;
/** A row is filled up with empty buttons, as on a machine with room for more dishes. */
const blanks = (n, small) => Array.from({ length: 3 }, (_, i) => `<i class="key blank${i < (small - (n % small)) % small ? ' thin' : ''}${i < (4 - (n % 4)) % 4 ? ' broad' : ''}"><span class="face"></span><span class="led"></span></i>`).join('');
function drawKeys() {
  const row = (id, name, keys, n, small = 4) => (n ? `<section class="row-${id}"><h2>${name}</h2><div class="grid">${keys}${blanks(n, small)}</div></section>` : '');
  const items = (c) => S.menu.items.filter((i) => i.cat === c.id).sort((a, b) => b.star - a.star);
  const label = (ja, own) => `<b lang="ja">${ja}</b>${S.lang === 'ja' ? '' : ` <small>${own}</small>`}`;
  const dishes = (c, small) => { const list = items(c); return row(c.id, label(c.ja, c[S.lang]), list.map((i) => key('dish', i.id, `${c.id}${i.star ? ' star' : ''}`, `${face(i, S.lang)}${i.star ? `<em lang="ja">${T.ja.star}</em>` : ''}`)).join(''), list.length, small); };
  const [ramen, ...others] = CATEGORIES;
  const extras = S.menu.items.some((i) => i.extras) ? S.menu.extras : [];
  $('keys').innerHTML = `<div class="modes" role="group">${['dine_in', 'takeout'].map((m) => `<button class="key mode-key" data-do="mode" data-v="${m}" aria-pressed="${m === S.mode}">${ICONS[m === 'dine_in' ? 'eat' : 'bag']}<span>${both(m)}</span></button>`).join('')}</div>
    ${dishes(ramen, 3)}<div class="pair">${row('noodles', label(T.ja.noodles, t('noodles')), NOODLES.map((n) => key('noodles', n.id, 'noodles', face({ ...n, price: undefined }, S.lang))).join(''), S.menu.items.some((i) => i.noodles) ? NOODLES.length : 0)}
    ${row('extras', label(T.ja.extras, t('extras')), extras.map((e) => key('extra', e.id, 'extras', face(e, S.lang))).join(''), extras.length)}${others.map((c) => dishes(c, 4)).join('')}</div>
    <div class="spare" aria-hidden="true">${'<i class="key blank thin broad"><span class="face"></span><span class="led"></span></i>'.repeat(8)}</div>`;
  drawDeck();
}

/** Which buttons are lit: the ones the money covers. Tapping one that isn't says what is missing. */
function light() {
  const money = left();
  const now = bowl();
  const on = now && itemById(S.menu, now.id);
  for (const el of document.querySelectorAll('#keys [data-do="dish"], #keys [data-do="noodles"], #keys [data-do="extra"]')) {
    const { do: what, v } = el.dataset;
    const x = what === 'dish' ? itemById(S.menu, v) : what === 'extra' ? S.menu.extras.find((e) => e.id === v) : NOODLES.find((n) => n.id === v);
    const count = what === 'dish' ? S.cart.filter((l) => l.id === v).length : 0;
    const picked = what === 'noodles' ? !!on?.noodles && now.noodles === v : what === 'extra' && !!on?.extras && now.extras.includes(v);
    const can = !x.off && (what === 'dish' ? (S.cash > 0 || S.way !== 'cash') && money >= x.price && !full() : what === 'noodles' ? !!on?.noodles : !!on?.extras && (picked || money >= x.price));
    el.disabled = !!x.off;
    el.classList.toggle('lit', can);
    if (what === 'dish') el.setAttribute('aria-label', `${nameOf(x, S.lang)}, ${baht(x.price)}${x.off ? `, ${t('soldout')}` : count ? `, ×${count}` : ''}`);
    else el.setAttribute('aria-pressed', picked);
    el.lastElementChild.innerHTML = x.off ? `<b lang="ja">売切</b>${S.lang === 'ja' ? '' : ` ${t('soldout')}`}` : count ? `×${count}` : picked ? '●' : '';
    el.classList.toggle('on', !!count || picked);
  }
}

let hinting = 0;
/** The line of help in the money window: the next step, or for a moment what just went wrong. */
function guide() {
  const now = S.cart.at(-1);
  const hot = now && now === bowl();
  return S.way === 'cash' && !S.cash && !S.cart.length ? t('g1') : left() < 0 ? t('need')(baht(-left())) : !now ? t(S.way === 'cash' ? 'g2' : 'g2free') : hot ? t('g3') : t('g4');
}
function hint(text) {
  const el = $('guide');
  sound('no');
  el.textContent = text;
  say(text);
  if (!calm()) el.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 90, iterations: 3 });
  clearTimeout(hinting);
  hinting = setTimeout(() => { if ($('guide')) $('guide').textContent = guide(); }, 3200);
}

function drawDeck(fell) {
  clearTimeout(hinting);
  const sum = total();
  const money = left();
  const [word, much] = S.way !== 'cash' ? ['total', sum] : money < 0 ? ['short', -money] : ['left', money];
  const ready = S.cart.length > 0 && money >= 0;
  const was = $('slips')?.scrollLeft || 0;
  $('deck').innerHTML = `<div class="window${word === 'short' ? ' short' : ''}"><p class="label">${both(word)}</p><p class="amount" aria-label="${baht(much)}">${lamps(much)}<i>฿</i></p><p class="guide" id="guide">${guide()}</p></div>
    <div class="slots"><p class="slot coin" id="coin"><span>${both('coins')}</span><i></i></p><p class="slot bill" id="bill"><span>${both('notes')}</span><i></i></p>
      <div class="wallet">${MONEY.map((n) => `<button class="${n === 10 ? 'ten' : 'bank'} n${n}" data-do="money" data-v="${n}" aria-label="TEST ${baht(n)}"><b class="num">${n}</b><small>TEST</small></button>`).join('')}</div>
      <div class="reader">${['qr', 'card'].map((w) => `<button data-do="way" data-v="${w}" aria-pressed="${w === S.way}">${both(w)}</button>`).join('')}</div></div>
    <div class="well"><div class="tray"><p class="label">${both('tray')}</p><div class="slips" id="slips">${S.cart.map((l, i) => {
      const item = itemById(S.menu, l.id);
      const name = nameOf(item, S.lang);
      const more = choices(S.menu, l, S.lang);
      return `<button class="slip${fell && i === S.cart.length - 1 ? ' fell' : ''}${l === bowl() && S.cart.length > 1 ? ' last' : ''}" data-do="undo" data-v="${i}" aria-label="${esc(t('undo')(name))}"><b${item.ja ? ' lang="ja"' : ''}>${esc(item.ja || name)}</b>${item.ja && name !== item.ja ? `<small>${esc(name)}</small>` : ''}${more ? `<small class="with">${esc(more)}</small>` : ''}<span class="num">${baht(unitPrice(S.menu, l))}</span><i aria-hidden="true">×</i></button>`;
    }).join('')}</div></div>
      <button class="lever" data-do="lever" ${S.cash || S.cart.length ? '' : 'disabled'}><i></i><span>${both('lever')}</span></button>
      <button class="issue" data-do="issue" ${ready ? '' : 'disabled'}><span>${both('get')}</span><strong class="num">${sum ? baht(sum) : ''}</strong></button></div>`;
  $('slips').scrollLeft = fell ? 1e6 : was;
  light();
}

/** QR and card are only acted out: this says so where the code or the reader would be. */
function drawFake() {
  $('sheet').className = 'sheet fake';
  $('sheet').setAttribute('aria-label', t('payTitle'));
  $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${t('close')}">×</button><h2>${t('payTitle')}</h2><p class="hint">${t('payHint')}</p>
    <div class="nothing"><b>TEST</b><span>${t(S.way === 'qr' ? 'fakeQr' : 'fakeCard')}</span><span>${t(S.way === 'qr' ? 'fakeQr2' : 'fakeCard2')}</span></div><button class="go" data-do="paid">${t('pretend')} <span class="num">${baht(total())}</span></button>`;
}

// S.printed: '' only on screen · 'going' · 'yes' it printed · 'unsure' nothing can tell us · 'no' it didn't, and S.wrong says why
function drawTicket() {
  const o = S.ticket;
  if (!o || S.screen !== 'ticket') { $('done').innerHTML = ''; return; }
  const head = { '': [t('show'), t('thanks')], going: [t('printing'), t('give')], yes: [t('take'), t('give')], unsure: [t('take'), t('give')], no: [t('noprint'), t('noprint2')] }[S.printed];
  $('done').innerHTML = `<div class="heads${S.printed === 'no' ? ' bad' : ''}"><h1 tabindex="-1">${head[0]}</h1><p>${head[1]}</p>${S.printed === 'no' && S.wrong ? `<p class="why">${t('staff')}: ${staffWords(S.lang)[S.wrong]}</p>` : ''}</div>
    <div class="out"><div class="mouth"><span>${both('tray')}</span><i></i></div><div class="feed"><article class="ticket">${ticketHtml(o)}</article></div></div>
    ${o.paid > o.total ? `<p class="cup"><span>${both('change2')}</span><b class="num">${baht(o.paid - o.total)}</b></p>` : ''}
    <div class="after">${S.printed === 'unsure' ? `<p class="nopaper">${t('nopaper')}</p>` : ''}${['', 'no'].includes(S.printed) ? `<button class="plain" data-do="print">${t(S.printed ? 'retry' : 'print')}</button>` : ''}<button class="go" data-do="again">${t('done')}</button><p id="next" class="hint"></p></div>`;
}

// ---- paying and the ticket ----
let leaving = 0;
function countDown() {
  clearInterval(leaving);
  let n = NEXT;
  const tick = () => {
    if (S.screen !== 'ticket') return clearInterval(leaving);
    const el = $('next');
    if (el) el.textContent = t('next')(n);
    if (n-- <= 0) newCustomer();
  };
  tick();
  leaving = setInterval(tick, 1000);
}
const empty = () => { S.cart = []; S.cash = 0; S.way = 'cash'; S.mode = 'dine_in'; keep(); };
function newCustomer() {
  clearInterval(leaving);
  empty();
  if ($('sheet').open) $('sheet').close();
  go('start');
  draw();
}
/** Prints and keeps what the printer said: { said: 'yes' | 'unsure' } or { wrong }. */
async function paper(o, again) {
  try {
    const going = printTicket(o, S.set, again);
    o.prints = (o.prints || 0) + 1;
    saveOrders(S.orders);
    const said = await going;
    if (said === 'yes') { S.set = { ...S.set, ok: Date.now(), wrong: '' }; saveSettings(S.set); }
    return { said };
  } catch (e) {
    const wrong = e.word || 'eReach';
    if (S.set.brand && S.set.way !== 'window') { S.set = { ...S.set, ok: 0, wrong }; saveSettings(S.set); }
    return { wrong };
  }
}
/** Prints the ticket on screen and says how it went. */
async function printShown(o, again) {
  S.printed = 'going';
  drawTicket();
  clearInterval(leaving);
  const { said, wrong } = await paper(o, again);
  if (S.ticket !== o) return;
  S.printed = said || 'no';
  S.wrong = wrong || '';
  $('done').classList.remove('fresh');
  drawTicket();
  sound(said ? 'ready' : 'no');
  if (said) countDown();
}
async function paid() {
  const sum = total();
  if (!S.cart.length || left() < 0) return;
  const at = new Date();
  const day = at.toDateString();
  const today = S.orders.filter((x) => x.day === day);
  const o = { n: nextNumber(today, day), day, at: at.toISOString(), lang: S.lang, mode: S.mode, way: S.way, total: sum, paid: S.way === 'cash' ? S.cash : sum, lines: ticketLines(S.menu, settle(S.cart)), served: false, prints: 0 };
  S.orders = [o, ...today];
  saveOrders(S.orders);
  empty();
  S.ticket = o;
  S.printed = S.set.auto ? 'going' : '';
  S.wrong = '';
  if ($('sheet').open) $('sheet').close();
  go('ticket', true);
  $('done').querySelector('h1').focus({ preventScroll: true });
  sound('print');
  // the print window and Star's app open at once: a browser only allows it straight after a tap
  if (S.set.auto) return printShown(o);
  setTimeout(sound, 1300, 'ready');
}

// ---- nobody there: ask, then clear the order for the next customer ----
let quiet = 0;
let asking = 0;
const awake = () => { quiet = 0; };
for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchmove']) addEventListener(ev, awake, { passive: true });
setInterval(() => {
  quiet += 1;
  if (S.screen === 'staff') { if (quiet > 180) go('start'); return; }
  if ($('ask').open || quiet < IDLE || S.screen !== 'start' || !(S.cart.length || S.cash)) return;
  let n = ASK;
  const tick = () => {
    if (!$('ask').open) return clearInterval(asking);
    if (n < 0) { $('ask').close(); if ($('sheet').open) $('sheet').close(); return newCustomer(); }
    $('ask').querySelector('p').textContent = t('still2')(n--);
  };
  $('ask').innerHTML = `<h2>${t('still')}</h2><p></p><button class="go" data-do="here">${t('here')}</button><button class="quiet" data-do="restart">${t('restart')}</button>`;
  $('ask').showModal();
  tick();
  clearInterval(asking);
  asking = setInterval(tick, 1000);
}, 1000);
$('ask').addEventListener('close', awake);

// ---- the staff side ----
const staff = staffSide({ S, $, sound, toast, paper, go, onMenu: () => { S.cart = usable(S.menu, S.cart); keep(); drawKeys(); } });
function lock() { S.staff = false; staff.close(); }

// ---- what each button does ----
/** After a press: keep it, and draw the money window, the tray and the lamps again. */
const changed = (fell) => { keep(); drawDeck(fell); };
const swap = (was, now) => { S.cart = S.cart.map((l) => (l === was ? now : l)); changed(); };
/** No money in yet: the pretend notes wave. */
function beg() {
  hint(t('g1'));
  if (!calm()) for (const [i, el] of [...document.querySelectorAll('.wallet button')].entries()) el.animate([{ transform: 'none' }, { transform: 'translateY(-9px)' }, { transform: 'none' }], { duration: 380, delay: i * 55 });
}
const DO = {
  here: () => $('ask').close(),
  restart: () => { if ($('ask').open) $('ask').close(); newCustomer(); },
  lang: (v) => { S.lang = v; keep(); $('done').classList.remove('fresh'); draw(); if (['yes', 'unsure'].includes(S.printed) && S.screen === 'ticket') countDown(); },
  mode: (v) => { S.mode = v; keep(); sound('tap'); for (const el of document.querySelectorAll('.mode-key')) el.setAttribute('aria-pressed', el.dataset.v === v); },
  dish: (v) => {
    const item = itemById(S.menu, v);
    if (full()) return hint(t('most'));
    if (S.way === 'cash' && !S.cash) return beg();
    if (left() < item.price) return hint(t('need')(baht(item.price - left())));
    S.cart = [...S.cart, { id: v, noodles: item.noodles ? 'normal' : '', extras: [], qty: 1 }];
    changed(true);
    sound('add');
    say(t('added')(nameOf(item, S.lang)));
  },
  noodles: (v) => {
    const now = bowl();
    if (!now || !itemById(S.menu, now.id).noodles) return hint(t('first'));
    swap(now, { ...now, noodles: v });
    sound('tap');
  },
  extra: (v) => {
    const now = bowl();
    const e = S.menu.extras.find((x) => x.id === v);
    if (!now || !itemById(S.menu, now.id).extras) return hint(t('first'));
    const had = now.extras.includes(v);
    if (!had && left() < e.price) return hint(t('need')(baht(e.price - left())));
    swap(now, { ...now, extras: had ? now.extras.filter((x) => x !== v) : [...now.extras, v] });
    sound(had ? 'tap' : 'add');
  },
  undo: (v) => { S.cart = S.cart.filter((_, i) => i !== Number(v)); changed(); sound('tap'); },
  money: (v, el) => {
    if (S.way !== 'cash') S.way = 'cash';
    S.cash = Math.min(S.cash + Number(v), 99999);
    const a = el.getBoundingClientRect();
    const note = el.cloneNode(true);
    const ten = v === '10';
    changed();
    sound(ten ? 'coin' : 'note');
    const b = $(ten ? 'coin' : 'bill').querySelector('i').getBoundingClientRect();
    if (calm() || !b.width) return;
    note.className += ' flying';
    note.removeAttribute('data-do');
    note.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    document.body.append(note);
    const x = b.left + b.width / 2 - a.left - a.width / 2;
    const y = b.top + b.height / 2 - a.top - a.height;
    note.animate([{ transform: 'none', clipPath: 'inset(0)' }, { transform: `translate(${x}px,${y + a.height}px)`, clipPath: 'inset(0)', offset: 0.6 }, { transform: `translate(${x}px,${y}px)`, clipPath: 'inset(100% 0 0)' }], { duration: 430, easing: 'ease-in-out' }).finished.finally(() => note.remove());
  },
  // the lever gives everything back, as on the real ones
  lever: () => { const back = S.cash; empty(); draw(); sound('coin'); if (back) toast(t('returned')(baht(back))); },
  way: (v) => { const back = S.cash; S.way = S.way === v ? 'cash' : v; S.cash = 0; changed(); sound(back ? 'coin' : 'tap'); if (back) toast(t('returned')(baht(back))); },
  issue: () => { if (S.way === 'cash') return paid(); drawFake(); $('sheet').showModal(); },
  close: () => $('sheet').close(),
  paid,
  // a ticket the printer never took isn't marked "printed again"
  print: () => printShown(S.ticket, S.printed !== 'no' && S.ticket.prints > 0),
  again: newCustomer,
  staff: () => staff.open(),
};
document.addEventListener('click', (e) => {
  if (e.target === $('sheet')) return $('sheet').close(); // tapped beside the sheet
  const el = e.target.closest('[data-do]');
  if (!el || el.disabled) return;
  const near = ['do', 'v', 'by'].filter((k) => el.dataset[k]).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  (DO[el.dataset.do] || staff.DO[el.dataset.do])?.(el.dataset.v, el);
  if (!el.isConnected && document.activeElement === document.body) document.querySelector(near)?.focus({ preventScroll: true }); // a redrawn button keeps the focus
});

if (S.set.way === 'usb') findUsb().catch(() => {});
new Image().src = 'logo.png'; // ready before the first ticket prints
const back = starAnswer(location.search); // Star's app just came back: null when it didn't
history.replaceState({ screen: 'start' }, '', location.pathname);
show('start');
if (!hasCode()) document.body.classList.add('nocode'); // the Staff button glows until a staff code is set
if (back !== null) fromStar(takeSent(), back);

/** Star's app opened this page again with its answer: show the ticket it was printing, or how the test went. */
function fromStar(sent, wrong) {
  saveAnswer(wrong); // the page that asked may still be open in another tab
  if (!sent) return;
  const test = sent.test;
  if (test && !wrong) S.set = { ...S.set, brand: test.brand, way: test.way, host: '', paper: test.paper };
  if (S.set.way === 'app') { S.set = { ...S.set, ok: wrong ? 0 : Date.now(), wrong }; saveSettings(S.set); }
  if (T[test?.lang]) { S.lang = test.lang; keep(); draw(); }
  const o = S.orders.find((x) => x.n === sent.n && x.day === sent.day);
  if (o) {
    S.ticket = o;
    S.printed = wrong ? 'no' : 'yes';
    S.wrong = wrong;
    go('ticket');
    if (!wrong) countDown();
    return;
  }
  const w = staffWords(S.lang);
  $('ask').innerHTML = `<h2>${wrong ? w.back2 : w.connectedNow}</h2><p>${wrong ? w[wrong] : ''}</p><button class="go" data-do="here">OK</button>`;
  $('ask').showModal();
}

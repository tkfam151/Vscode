// 🍜 classcode.net/pos: the TEST ticket machine for Mendowa. gate.js loads this file only for a signed-in owner.
// It works like the touch-screen ticket machines in Japan's ramen shops, on an iPad on its side: eat here or takeaway,
// member or not, tap the dishes, see the order at the side, pay, get the ticket. In test mode, how it starts, paying
// is pretend (payment.js). The menu, the tickets and the settings stay on this device (store.js); a ticket goes to the
// printer staff picked, and orders go to Lumen POS once that is linked (link.js).
import { NOODLES, MAX_QTY, itemById, nameOf, unitPrice, choices, cartCount, cartTotal, addLine, changeQty, lineKey, usable, soldOut, roomFor, sell, nextNumber, ticketLines, baht, esc } from './menu.js';
import { tile, picture, names, ICONS } from './art.js';
import { piecesHtml, printTicket, findUsb, TICKET_CSS } from './print.js';
import { starAnswer } from './printers.js';
import { loadMenu, saveMenu, loadSettings, saveSettings, loadPay, orderKey, loadOrders, saveOrders, loadVisit, saveVisit, takeSent, saveAnswer, hasCode } from './store.js';
import { T, LANGS, staffWords } from './words.js';
import { play } from './sound.js';
import { canFull, isFull, fromHome, goFull, onFull } from './full.js';
import { stateOf, open } from './payment.js';
import { payHtml } from './pay.js';
import { charge, payOut, answer } from './machine.js';
import { TEST_MEMBER, WELCOME, isMobile, memberFront, memberSide } from './member.js';
import { link, checkLink, findMember, sender } from './link.js';
import { staffSide } from './staff.js';

const IDLE = 75; // seconds with no touch before "Are you still there?"
const PAYING = 240; // the same while paying: a customer is busy in their bank app then
const ASK = 15; // seconds to answer it
const FEW = 5; // customers see how many are left from here down
const NEXT = 40; // seconds a printed ticket stays on screen

// the page's frame, put in only now that the owner check has passed
const add = (tag, more) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(more)) el.setAttribute(k, v); document.head.append(el); return el; };
await new Promise((ok) => { const css = add('link', { rel: 'stylesheet', href: 'pos.css' }); css.onload = css.onerror = ok; });
add('style', {}).textContent = TICKET_CSS;
add('style', { id: 'page-size' });
add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }); // opened from the Home Screen: no browser bars
add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'default' });
add('link', { rel: 'apple-touch-icon', href: 'logo.png' });
document.title = 'Mendowa ticket machine';
document.body.innerHTML = `<p class="test" id="test" role="note"></p>
<main>
  <section class="machine" id="machine">
    <header class="hello"><p id="hello"></p><div class="langs" id="langs" role="group" aria-label="Language"></div><button class="staffbtn" data-do="staff"></button></header>
    <div class="front" id="front"></div>
    <aside class="side" id="side"></aside>
  </section>
  <section class="staff" id="staff"></section>
</main>
<div class="bar" id="bar"></div><section class="hold" id="hold" hidden></section><section class="turn" id="turn"></section>
<dialog class="sheet" id="sheet"></dialog><dialog class="ask" id="ask"></dialog><p class="toast" id="toast" role="status"></p><p class="sr" id="say" aria-live="polite"></p><div id="paper" aria-hidden="true"></div>`;

const $ = (id) => document.getElementById(id);
const visit = loadVisit();
const S = {
  screen: 'start', lang: T[visit.lang] ? visit.lang : 'en', mode: visit.mode === 'takeout' ? 'takeout' : 'dine_in', cat: '',
  menu: loadMenu(), set: loadSettings(), pay: loadPay(), orders: loadOrders(), cart: [], ticket: null, printed: '', wrong: '', way: '', cash: 0, card: '', dish: null, // card: what a machine is doing: '' · 'wait' for the card · 'change' coming out · 'declined' 'cancelled' 'timeout' it said no
  staff: false,
  typed: '', look: '', member: isMobile(visit.member || '') ? visit.member : '', // the member question: the number being keyed in, how the search went, the number that was found
};
S.cart = usable(S.menu, visit.cart);
const keep = () => saveVisit({ lang: S.lang, mode: S.mode, cart: S.cart, member: S.member });
const t = (k) => T[S.lang][k];
/** Japanese first, as on the real ones, with the customer's language under it. */
const both = (k) => `<b lang="ja">${T.ja[k]}</b>${t(k) === T.ja[k] ? '' : `<small>${t(k)}</small>`}`;
const sound = (name) => play(name, S.set.sound);
const say = (text) => { $('say').textContent = text; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let toasting = 0;
const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('up'); clearTimeout(toasting); toasting = setTimeout(() => $('toast').classList.remove('up'), 2600); };

// ---- moving between screens (the browser's back button goes back one screen) ----
function show(screen, fresh) {
  if ((['order', 'pay'].includes(screen) && !S.cart.length) || (screen === 'ticket' && !S.ticket) || (screen === 'staff' && !S.staff)) screen = 'start';
  if (screen !== 'staff' && S.staff) lock();
  const moved = S.screen !== screen;
  S.screen = screen;
  document.body.dataset.screen = screen;
  if (screen === 'pay' && !S.pay.ways.includes(S.way)) S.way = S.pay.ways[0];
  if (screen !== 'pay') { answer('cancelled'); Object.assign(S, { card: '', cash: 0 }); }
  if (screen !== 'member') Object.assign(S, { typed: '', look: '' });
  if (screen !== 'ticket') { S.ticket = null; clearInterval(leaving); }
  draw(fresh);
  hold();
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

// ---- the full screen, which staff switch on (staff.js). An iPad always lets someone leave it: then the page stops
// and asks for staff, who turn it on again behind their code. A ticket on screen stays, so nobody loses a number. ----
let typing = false; // a keyboard over the code box can end full screen by itself: that isn't a customer leaving
const wanted = () => S.set.full && canFull() && !fromHome() && !isFull();
function hold() {
  const on = wanted() && !['staff', 'ticket'].includes(S.screen);
  $('hold').hidden = !on;
  $('machine').inert = on;
  $('hold').innerHTML = on ? `<div>${ICONS.staff}<h1>${both('hold')}</h1><p>${both('hold2')}</p><button data-do="staff">${both('staff')}</button></div>` : '';
}
onFull(() => {
  if (!isFull() && $('sheet').open && $('sheet').classList.contains('code') && $('hold').hidden) typing = true;
  else hold();
  if (S.screen === 'staff') staff.draw();
});

$('sheet').addEventListener('cancel', () => setTimeout(hold)); // closed with the Esc key

// ---- drawing ----
const picked = (id) => cartCount(S.cart.filter((l) => l.id === id));
const shown = () => S.menu.cats.filter((c) => !c.off && S.menu.items.some((i) => i.cat === c.id));

function draw(fresh) {
  document.documentElement.lang = S.lang;
  const live = S.pay.live;
  $('test').textContent = !live ? t('test') : S.screen === 'staff' ? staffWords(staff.lang()).liveNow : '';
  $('test').classList.toggle('live', live);
  $('turn').innerHTML = `<div>${ICONS.turn}<h1>${both('turn')}</h1><p>${both('turn2')}</p></div>`;
  $('hello').innerHTML = S.screen === 'start' ? '' : both('hello');
  $('langs').innerHTML = Object.entries(LANGS).map(([k, name]) => `<button data-do="lang" data-v="${k}" lang="${k}" aria-pressed="${k === S.lang}">${name}</button>`).join('');
  document.querySelector('.staffbtn').innerHTML = `${ICONS.staff}<span>${t('staff')}</span>`;
  drawFront(fresh);
  drawSide();
  if (S.screen === 'staff') staff.draw();
}

function drawFront(fresh) {
  const front = $('front');
  const was = front.querySelector('.tiles')?.scrollTop || 0;
  front.className = `front ${{ start: 'f-start', member: 'f-member', pay: 'f-pay', ticket: 'f-ticket' }[S.screen] || 'f-menu'}${fresh ? ' fresh' : ''}`;
  if (S.screen === 'start') front.innerHTML = `<span class="kanji" lang="ja" aria-hidden="true">麺</span><h1>${both('hello')}</h1><p class="tap">${both('start')}</p>`;
  else if (S.screen === 'member') front.innerHTML = memberFront({ S, t, both, tryOne: tryNumber() });
  else if (S.screen === 'pay') front.innerHTML = payHtml({ S, t, both, total: cartTotal(S.menu, S.cart) });
  else if (S.screen === 'ticket') front.innerHTML = ticketScreen();
  else {
    if (!shown().some((c) => c.id === S.cat)) S.cat = shown()[0]?.id;
    const items = S.menu.items.filter((i) => i.cat === S.cat).sort((a, b) => b.star - a.star);
    front.innerHTML = `<nav class="cats${shown().length > 4 ? ' lots' : ''}">${shown().map((c) => `<button data-do="cat" data-v="${c.id}" aria-current="${c.id === S.cat}">${names(c, S.lang)}</button>`).join('')}</nav>
      <div class="tiles n${Math.min(items.length, 7)}">${items.map((i) => `<button class="tile" data-do="dish" data-v="${i.id}" ${soldOut(i) ? 'disabled' : ''}>${tile(i, S.lang)}${soldOut(i) ? `<em class="gone">${both('soldout')}</em>` : i.left !== null && i.left <= FEW ? `<em class="gone few">${t('fewLeft')(i.left)}</em>` : i.star ? `<em class="pick">${both('star')}</em>` : ''}<span class="lamp num" hidden></span></button>`).join('')}</div>`;
    front.querySelector('.tiles').scrollTop = was;
    lamps();
  }
}

/** How many of each dish are in the order, on its tile. */
function lamps() {
  for (const el of document.querySelectorAll('.tile[data-do="dish"]')) {
    const n = picked(el.dataset.v);
    const lamp = el.querySelector('.lamp');
    if (n && lamp.textContent !== String(n) && !calm()) lamp.animate([{ transform: 'scale(1.6)' }, { transform: 'none' }], 260);
    lamp.hidden = !n;
    lamp.textContent = n || '';
  }
}

const LOGO = `<div class="logo"><img src="logo.png" alt="Mendowa, the flow of craft" width="414" height="420"></div>`;
const brand = () => `<div class="brand">${S.member && S.screen !== 'member' ? '' : '<img src="mark-light.png" alt="" width="292" height="292">'}<button class="where" data-do="swap" aria-label="${t(S.mode)}. ${t('change')}">${ICONS[S.mode === 'dine_in' ? 'eat' : 'bag']}<span lang="ja">${T.ja[S.mode]}</span>${S.lang === 'ja' ? '' : `<small>${t(S.mode)}</small>`}</button>${S.member && S.screen !== 'member' ? `<button class="where" data-do="member" aria-label="${t('isMember')}. ${t('change')}">${ICONS.star}<small class="num">•••${S.member.slice(6)}</small></button>` : ''}</div>`;
const modeKey = (m, icon) => `<button class="way-in" data-do="mode" data-v="${m}">${ICONS[icon]}<span>${both(m)}</span></button>`;
const cardKeys = () => (S.card === 'change' ? '' : S.card === 'wait' ? `<button class="grey" data-do="answer" data-v="cancelled">${both('cardStop')}</button>` : `<button class="grey" data-do="otherWay">${both('otherWay')}</button><button class="issue" data-do="charge">${both('cardRetry')}</button>`);
function drawSide() {
  const side = $('side');
  const count = cartCount(S.cart);
  const sum = baht(cartTotal(S.menu, S.cart));
  if (S.screen === 'start') side.innerHTML = `${LOGO}<div class="ways-in">${modeKey('dine_in', 'eat')}${modeKey('takeout', 'bag')}</div>`;
  else if (S.screen === 'ticket') side.innerHTML = ticketSide();
  else if (S.screen === 'member') side.innerHTML = brand() + memberSide({ S, t, both });
  else {
    const paying = S.screen === 'pay';
    const total = cartTotal(S.menu, S.cart);
    const coins = paying && S.way === 'cash' && S.pay.cashAt === 'machine';
    const short = coins && S.cash < total;
    const was = side.querySelector('.lines')?.scrollTop || 0;
    side.innerHTML = `${brand()}
      <h2>${both('order')}</h2><ul class="lines">${S.cart.map((l) => {
        const i = itemById(S.menu, l.id);
        const key = esc(lineKey(l));
        const name = esc(nameOf(i, S.lang));
        const more = esc(choices(S.menu, l, S.lang));
        return `<li>${names(i, S.lang)}${more ? `<small class="with">${more}</small>` : ''}<span class="cost num">${baht(l.qty * unitPrice(S.menu, l))}</span>
          <div class="many" ${['wait', 'change'].includes(S.card) ? 'inert' : ''}><button data-do="qty" data-by="-1" data-v="${key}" aria-label="${t('less')}: ${name}">−</button><output class="num">${l.qty}</output><button data-do="qty" data-by="1" data-v="${key}" aria-label="${t('plus')}: ${name}" ${roomFor(S.menu, S.cart, l.id) <= 0 ? 'disabled' : ''}>+</button></div></li>`;
      }).join('')}</ul>${count ? '' : `<p class="empty">${t('empty')}</p>`}
      <div class="sums"><p><span>${both('bought')}</span><b class="lit num">${sum}</b></p>${coins ? `<p><span>${both('inserted')}</span><b class="lit num" id="slot">${baht(S.cash)}</b></p><p><span>${both(short ? 'left' : 'change2')}</span><b class="lit num">${baht(Math.abs(total - S.cash))}</b></p>` : ''}</div>
      <div class="keys">${paying && S.card ? cardKeys() : `<button class="grey" data-do="${paying ? 'back' : 'restart'}" ${count ? '' : 'disabled'}>${both(paying ? 'back' : 'restart')}</button>${S.screen === 'menu' ? '' : `<button class="grey more" data-do="more">${both('more')}</button>`}<button class="issue" data-do="${paying ? (S.way === 'card' ? 'charge' : 'paid') : 'topay'}" ${count && !short ? '' : 'disabled'}>${both(paying ? { cash: 'get', card: 'byCard' }[S.way] || 'didpay' : 'topay')}</button>`}</div>`;
    side.querySelector('.lines').scrollTop = was;
  }
  $('bar').innerHTML = count ? `<button class="issue" data-do="see"><span>${both('see')}</span><b class="num">${count}</b><strong class="num">${sum}</strong></button>` : '';
  lamps();
}

// S.printed: '' only on screen · 'going' · 'yes' it printed · 'unsure' nothing can tell us · 'no' it didn't, and S.wrong says why
const give = () => (S.ticket.owed ? 'giveOwed' : S.ticket.way === 'cash' && !S.ticket.cashIn ? 'givePay' : 'give');
const heads = () => ({ '': ['show', 'thanks'], going: ['printing', give()], yes: ['take', give()], unsure: ['take', give()], no: ['noprint', 'noprint2'] })[S.printed];
const ticketScreen = () => `<div class="heads${S.printed === 'no' ? ' bad' : ''}"><h1 tabindex="-1">${both(heads()[0])}</h1><p>${t(heads()[1])}</p>${S.printed === 'no' && S.wrong ? `<p class="why">${t('staff')}: ${staffWords(S.lang)[S.wrong]}</p>` : ''}</div>
  <div class="out"><i class="mouth"></i><div class="feed">${piecesHtml(S.ticket).map((x) => `<article class="ticket">${x}</article>`).join('')}</div></div>`;
function ticketSide() {
  const o = S.ticket;
  return `${LOGO}<div class="big"><p>${both('number')}</p><b class="lit num">${String(o.n).padStart(3, '0')}</b></div>
    ${o.change ? `<div class="sums"><p><span>${both(o.owed ? 'owed' : 'change2')}</span><b class="lit num">${baht(o.change)}</b></p></div>` : ''}
    <div class="after">${S.printed === 'unsure' ? `<p>${t('nopaper')}</p>` : ''}${['', 'no'].includes(S.printed) ? `<button class="grey" data-do="print">${both(S.printed ? 'retry' : 'print')}</button>` : ''}<button class="issue" data-do="again">${both('done')}</button><p id="next"></p></div>`;
}
const drawTicket = () => { if (S.ticket && S.screen === 'ticket') { drawFront(S.printed === 'going'); drawSide(); } };

function drawSheet() {
  const { item, line } = S.dish;
  const offered = item.extras ? S.menu.extras.filter((e) => !e.off) : [];
  const was = $('sheet').querySelector('.pickers')?.scrollTop || 0;
  const room = roomFor(S.menu, S.cart, item.id);
  $('sheet').className = 'sheet build';
  $('sheet').setAttribute('aria-label', nameOf(item, S.lang));
  $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${t('close')}">×</button><div class="tile show">${tile(item, S.lang)}</div>
    <div class="pickers">${item.noodles ? `<fieldset><legend>${both('noodles')}</legend><div class="picks">${NOODLES.map((c) => `<button data-do="noodles" data-v="${c.id}" aria-pressed="${line.noodles === c.id}"><b lang="ja">${c.ja}</b>${S.lang === 'ja' ? '' : `<small>${c[S.lang]}</small>`}</button>`).join('')}</div></fieldset>` : ''}
    ${offered.length ? `<fieldset><legend>${both('extras')}</legend><div class="tops">${offered.map((e) => `<button class="tile" data-do="extra" data-v="${e.id}" aria-pressed="${line.extras.includes(e.id)}">${tile(e, S.lang)}<i class="tickmark" aria-hidden="true">✓</i></button>`).join('')}</div></fieldset>` : ''}</div>
    <div class="foot"><div class="many"><button data-do="howmany" data-by="-1" aria-label="${t('less')}" ${line.qty > 1 ? '' : 'disabled'}>−</button><output class="num">${line.qty}</output><button data-do="howmany" data-by="1" aria-label="${t('plus')}" ${line.qty < room ? '' : 'disabled'}>+</button></div>
      <button class="issue" data-do="add"><span>${both('add')}</span><strong class="num">${baht(line.qty * unitPrice(S.menu, line))}</strong></button></div>`;
  $('sheet').querySelector('.pickers').scrollTop = was;
}

/** Says why no more of this dish fits. */
function full(id) {
  if (roomFor(S.menu, S.cart, id) > 0) return false;
  sound('no');
  toast(cartCount(S.cart) >= MAX_QTY ? t('most') : t('allLeft'));
  return true;
}
/** The dish flies into the order. */
function fly(from) {
  const to = [...document.querySelectorAll('.side .lines li:last-child, #bar .issue > b')].find((el) => el.offsetParent) || $('side').querySelector('.lines li');
  if (calm() || !from || !to?.offsetParent) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = from.cloneNode(true);
  ghost.className = 'ghost';
  ghost.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
  document.body.append(ghost);
  const x = b.left + b.width / 2 - a.left - a.width / 2;
  const y = b.top + b.height / 2 - a.top - a.height / 2;
  ghost.animate([{ transform: 'none' }, { transform: `translate(${x * 0.5}px,${y * 0.4 - 40}px) scale(.6)`, offset: 0.45 }, { transform: `translate(${x}px,${y}px) scale(.12)`, opacity: 0.5 }], { duration: 460, easing: 'cubic-bezier(.4,0,.5,1)' }).finished.finally(() => ghost.remove());
}
function put(line, from) {
  if (full(line.id)) return;
  S.cart = addLine(S.cart, line);
  keep();
  drawSide();
  const last = $('side').querySelector('.lines li:last-child');
  last?.scrollIntoView({ block: 'nearest' });
  fly(from);
  sound('add');
  say(t('added')(nameOf(itemById(S.menu, line.id), S.lang)));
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
function newCustomer() {
  clearInterval(leaving);
  S.cart = [];
  Object.assign(S, { way: '', cat: '', member: '', typed: '', look: '' });
  keep();
  if ($('sheet').open) $('sheet').close();
  go('start');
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
  if (S.printed !== 'going') { S.printed = 'going'; drawTicket(); }
  clearInterval(leaving);
  const { said, wrong } = await paper(o, again);
  if (S.ticket !== o) return;
  S.printed = said || 'no';
  S.wrong = wrong || '';
  drawTicket();
  sound(said ? 'ready' : 'no');
  if (said) countDown();
}
/** Asks the card machine for the money. The ticket prints by itself once it says yes. */
async function byCard() {
  if (S.screen !== 'pay' || S.card === 'wait' || !S.cart.length) return;
  S.card = 'wait';
  drawFront();
  drawSide();
  const said = await charge(cartTotal(S.menu, S.cart));
  if (S.screen !== 'pay' || S.card !== 'wait') return;
  if (said === 'approved') { S.card = ''; return paid(); }
  S.card = said;
  sound('no');
  drawFront();
  drawSide();
}
/** Cash in the machine: the change comes out first, then the ticket. A machine that can't give it owes it: the ticket says so. */
async function byCash() {
  const change = S.cash - cartTotal(S.menu, S.cart);
  if (S.screen !== 'pay' || S.card || change < 0) return;
  if (!change) return paid();
  S.card = 'change';
  drawFront();
  drawSide();
  sound('coin');
  const said = await payOut(change);
  if (S.screen === 'pay' && said !== 'cancelled') paid({ change, owed: said === 'done' ? 0 : change });
}
async function paid(more) {
  if (!S.cart.length) return;
  const at = new Date();
  const day = at.toDateString();
  const n = nextNumber(S.orders, day);
  const o = { n, day, key: orderKey(at, n, !S.pay.live), state: stateOf(S.pay), at: at.toISOString(), lang: S.lang, mode: S.mode, way: S.way, total: cartTotal(S.menu, S.cart), member: !!S.member, lines: ticketLines(S.menu, S.cart), served: false, prints: 0, ...more };
  if (S.cash) o.cashIn = S.cash;
  if (S.pay.live && isMobile(S.member) && S.member !== TEST_MEMBER) o.phone = S.member; // for the points; a test order never carries it
  S.orders = [o, ...S.orders.filter((x) => x.day === day || open(x))];
  saveOrders(S.orders);
  S.menu = sell(S.menu, S.cart); // the kitchen has that many fewer: at 0 a dish is sold out by itself
  saveMenu(S.menu);
  S.cart = [];
  S.ticket = o;
  S.printed = S.set.auto ? 'going' : '';
  S.wrong = '';
  S.member = '';
  keep();
  go('ticket', true);
  send();
  $('front').querySelector('h1').focus({ preventScroll: true });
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
  if ($('ask').open || ['wait', 'change'].includes(S.card) || quiet < (S.screen === 'pay' ? PAYING : IDLE) || !['member', 'menu', 'order', 'pay'].includes(S.screen)) return;
  let n = ASK;
  const tick = () => {
    if (!$('ask').open) return clearInterval(asking);
    if (n < 0) { $('ask').close(); return newCustomer(); }
    $('ask').querySelector('p').textContent = t('still2')(n--);
  };
  $('ask').innerHTML = `<h2>${both('still')}</h2><p></p><button class="issue" data-do="here">${both('here')}</button><button class="quiet" data-do="restart">${t('restart')}</button>`;
  $('ask').showModal();
  tick();
  clearInterval(asking);
  asking = setInterval(tick, 1000);
}, 1000);
$('ask').addEventListener('close', awake);

// ---- member or not ----
/** In test mode, while the CRM isn't linked, one made-up number is a member. */
const pretend = () => !S.pay.live && link.crm !== 'yes';
const tryNumber = () => (pretend() ? TEST_MEMBER : '');
const asksMember = () => pretend() || link.crm !== 'no'; // real orders and no CRM: nothing could give the points
async function lookUp() {
  const phone = S.typed;
  if (!isMobile(phone) || S.look === 'busy') return;
  S.look = 'busy';
  draw();
  await checkLink();
  const found = pretend() ? (phone === TEST_MEMBER ? 'yes' : 'no') : await findMember(phone);
  if (S.screen !== 'member' || S.typed !== phone) return;
  if (found === 'no') { S.look = 'no'; sound('no'); return draw(); }
  S.member = phone; // when the CRM can't be reached it goes with the order, and the CRM decides
  keep();
  if (found !== 'yes') { sound('add'); toast(t('memberLater')); return go('menu'); }
  S.look = 'hi';
  sound('ready');
  say(`${t('welcome')} ${t('memberYes')}`);
  draw();
  clearTimeout(welcoming);
  welcoming = setTimeout(toMenu, WELCOME);
}
/** From the welcome to the menu: by itself, or sooner with a tap. */
let welcoming = 0;
function toMenu() {
  clearTimeout(welcoming);
  if (S.screen === 'member' && S.look === 'hi') go('menu');
}

// ---- orders to Lumen POS ----
const send = sender({ orders: () => S.orders, keep: () => saveOrders(S.orders), changed: () => staff.sent() });

// ---- the staff side ----
const staff = staffSide({ S, $, sound, toast, paper, go, send, redraw: () => draw(), onMenu: () => { S.cart = usable(S.menu, S.cart); keep(); } });
function lock() { S.staff = false; staff.close(); }

// ---- what each button does ----
const DO = {
  here: () => $('ask').close(),
  restart: () => { if ($('ask').open) $('ask').close(); newCustomer(); },
  lang: (v) => { S.lang = v; keep(); draw(); hold(); if (['yes', 'unsure'].includes(S.printed) && S.screen === 'ticket') countDown(); },
  mode: (v, el) => {
    S.mode = v;
    keep();
    sound('open');
    const next = asksMember() ? 'member' : 'menu';
    if (calm()) return go(next);
    el.classList.add('lit-up');
    setTimeout(() => S.screen === 'start' && go(next), 220);
  },
  swap: () => { S.mode = S.mode === 'dine_in' ? 'takeout' : 'dine_in'; keep(); drawSide(); sound('tap'); },
  member: () => go('member'),
  digit: (v) => { if ($('sheet').open) return staff.DO.codeDigit(v); if (S.look === 'busy' || S.typed.length > 9) return; S.typed += v; S.look = ''; draw(); sound('tap'); },
  erase: (v) => { if ($('sheet').open) return staff.DO.codeErase(); if (S.look === 'busy') return; S.typed = v === 'all' ? '' : S.typed.slice(0, -1); S.look = ''; draw(); sound('tap'); },
  lookup: lookUp,
  toMenu: () => { sound('tap'); toMenu(); },
  notMember: () => { S.member = ''; keep(); sound('tap'); go('menu'); },
  cat: (v) => { S.cat = v; drawFront(); $('front').querySelector('.tiles').scrollTop = 0; sound('tap'); },
  dish: (v, el) => {
    const item = itemById(S.menu, v);
    if (full(v)) return;
    const line = { id: v, noodles: item.noodles ? 'normal' : '', extras: [], qty: 1 };
    if (!item.noodles && !(item.extras && S.menu.extras.some((e) => !e.off))) return put(line, el.firstElementChild);
    S.dish = { item, line };
    drawSheet();
    $('sheet').showModal();
    sound('tap');
  },
  close: () => { $('sheet').close(); if (typing) { typing = false; goFull().then(hold); } },
  noodles: (v) => { S.dish.line.noodles = v; drawSheet(); sound('tap'); },
  extra: (v) => {
    const { line } = S.dish;
    const on = !line.extras.includes(v);
    line.extras = on ? [...line.extras, v] : line.extras.filter((e) => e !== v);
    drawSheet();
    sound(on ? 'add' : 'tap');
  },
  howmany: (v, el) => { S.dish.line.qty = Math.min(roomFor(S.menu, S.cart, S.dish.item.id), Math.max(1, S.dish.line.qty + Number(el.dataset.by))); drawSheet(); sound('tap'); },
  add: () => { put(S.dish.line, $('sheet').querySelector('.show').firstElementChild); $('sheet').close(); },
  qty: (v, el) => {
    if (['wait', 'change'].includes(S.card)) return; // a machine is busy with this amount
    S.card = '';
    if (Number(el.dataset.by) > 0 && full(v.split('|')[0])) return;
    S.cart = changeQty(S.cart, v, Number(el.dataset.by));
    keep();
    sound('tap');
    if (!S.cart.length && S.screen !== 'menu') return go('menu');
    if (S.screen === 'pay') drawFront(); // the amount, and the code that holds it
    drawSide();
  },
  see: () => go('order'),
  more: () => go('menu'),
  topay: () => { go('pay'); sound('tap'); },
  back: () => go('order'),
  charge: byCard,
  answer: (v) => answer(v),
  otherWay: () => { S.card = ''; S.way = S.pay.ways.find((x) => x !== 'card') || 'card'; drawFront(); drawSide(); },
  way: (v) => { S.way = v; S.cash = 0; drawFront(); drawSide(); sound('tap'); },
  money: (v, el) => {
    const a = el.getBoundingClientRect();
    const note = el.cloneNode(true);
    S.cash = Math.min(S.cash + Number(v), 99999);
    drawFront();
    drawSide();
    sound('note');
    const b = $('slot').getBoundingClientRect();
    if (calm() || !b.width) return;
    note.classList.add('flying');
    note.removeAttribute('data-do');
    note.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    document.body.append(note);
    const x = b.left + b.width / 2 - a.left - a.width / 2;
    const y = b.top + b.height / 2 - a.top - a.height / 2;
    note.animate([{ transform: 'none' }, { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 0.2 }], { duration: 380, easing: 'ease-in' }).finished.finally(() => note.remove());
  },
  refund: () => { S.cash = 0; drawFront(); drawSide(); sound('coin'); },
  paid: () => (S.way === 'cash' && S.pay.cashAt === 'machine' ? byCash() : paid()),
  // a ticket the printer never took isn't marked "printed again"
  print: () => printShown(S.ticket, S.printed !== 'no' && S.ticket.prints > 0),
  again: () => { if (wanted()) goFull().then(hold); newCustomer(); }, // printing can end full screen by itself
  staff: () => { typing = false; staff.open(); },
};
document.addEventListener('click', (e) => {
  if (e.target === $('sheet')) return DO.close(); // tapped beside the sheet
  const el = e.target.closest('[data-do]');
  if (!el || el.disabled) return;
  const near = ['do', 'v', 'by'].filter((k) => el.dataset[k]).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  (DO[el.dataset.do] || staff.DO[el.dataset.do])?.(el.dataset.v, el);
  if (!el.isConnected && document.activeElement === document.body) document.querySelector(near)?.focus({ preventScroll: true }); // a redrawn button keeps the focus
});

if (S.set.way === 'usb') findUsb().catch(() => {});
new Image().src = 'logo.png'; // ready before the first ticket prints
const first = S.cart.length ? 'menu' : 'start';
const back = starAnswer(location.search); // Star's app just came back: null when it didn't
history.replaceState({ screen: first }, '', location.pathname);
show(first);
checkLink();
// asked again while the page stays open: a link that comes later switches the member question on by itself
setInterval(() => { if (!document.hidden && Date.now() - link.at > (link.crm === 'yes' ? 600000 : 60000)) checkLink(true).then(() => staff.sent()); }, 15000);
if (hasCode() === 'none') document.body.classList.add('nocode'); // the Staff button glows until a staff code is set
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
  $('ask').innerHTML = `<h2>${wrong ? w.back2 : w.connectedNow}</h2><p>${wrong ? w[wrong] : ''}</p><button class="issue" data-do="here">OK</button>`;
  $('ask').showModal();
}

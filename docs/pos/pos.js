// 🍜 classcode.net/pos: the TEST ticket machine for Mendowa. gate.js loads this file only for a signed-in owner.
// It works like the touch-screen ticket machines in Japan's ramen shops, on an iPad on its side: eat here or takeaway,
// member or not, tap the dishes, see the order at the side, pay, get the ticket. In test mode, how it starts, paying
// is pretend (payment.js). The menu, the tickets and the settings stay on this device (store.js); a ticket goes to the
// printer staff picked, and orders go to Lumen POS once that is linked (link.js).
import { KAEDAMA, TODAY, tabOf, dishesAt, MAX_QTY, itemById, nameOf, unitPrice, choices, startLine, priced, friends, dishesOf, MAX_FRIENDS, cartCount, cartTotal, addLine, changeQty, lineKey, usable, gone, roomFor, sell, nextNumber, ticketLines, baht, esc } from './menu.js';
import { tile, names, picture, holdSigns, ICONS } from './art.js';
import { sheetHtml, legendHtml, plainDish } from './dish.js';
import { MAX, allergyBar, allergyFront, allergyKey, allergySide, askedHtml, clashHtml, clashes, cleanAllergy, cleanAnswers, forOrder, hits, holdNames, tidy, writeHtml } from './asks.js';
import { asksPlace, cleanSpot, clock, placeHtml, placeKey, placeOf } from './place.js';
import { hasMap } from './map.js';
import { isLow, printed } from './paper.js';
import { ranOut, swapHtml } from './swap.js';
import { pictureShow } from './show.js';
import { prepare, signSvg } from './signs.js';
import { helloShow, mascotHtml, masterHtml, watchMood } from './mascot.js';
import { walletSide, offLines } from './wallet.js';
import { kidsHtml, forKids, groupBar, payHow } from './friends.js';
import { piecesHtml, printTicket, findUsb, used, TICKET_CSS } from './print.js';
import { starAnswer } from './printers.js';
import { HERE, knowsBranch, shopName, loadMenu, saveMenu, loadSettings, saveSettings, loadPay, orderKey, loadOrders, saveOrders, loadVisit, saveVisit, takeSent, saveAnswer, hasCode, lastTaken, saveTaken, lastDrawing, saveDrawing, hasKeys, saveCall, loadDesk, saveDesk, loadDays } from './store.js';
import { pickDrawing } from './colour.js';
import { T, LANGS, staffWords } from './words.js';
import { play } from './sound.js';
import { canFull, isFull, fromHome, goFull, onFull } from './full.js';
import { stateOf, open } from './payment.js';
import { payHtml } from './pay.js';
import { charge, payOut, answer } from './machine.js';
import { TEST_MEMBER, TEST_NAME, WELCOME, isMobile, memberFront, memberSide } from './member.js';
import { link, checkLink, findMember, sender } from './link.js';
import { staffSide } from './staff.js';
import { machineRoom } from './screens.js';
import { deskMachine, deskStaff } from './desk.js';
import { BRANCH, PAGE, KIOSK } from './page.js';
import { asApp, onOffer } from './app.js';
import { takeKeys } from './keys.js';
import { isRoom } from './lock.js';
import { waitMinutes, toCook } from './wait.js';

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
asApp();
document.title = `${PAGE === 'staff' ? 'Mendowa staff' : 'Mendowa ticket machine'}${BRANCH ? `: ${shopName()}` : ''}`;
document.body.dataset.page = PAGE;
document.body.innerHTML = `<p class="test" id="test" role="note"></p>
<main>
  <section class="machine" id="machine">
    <header class="hello"><p id="hello"></p><div class="langs" id="langs" role="group" aria-label="Language"></div><button class="staffbtn callbtn" data-do="call"></button><button class="staffbtn" data-do="staff"></button></header>
    <div class="front" id="front"></div>
    <aside class="side" id="side"></aside>
  </section>
  <section class="staff" id="staff"></section>
  <section class="door" id="door"></section>
</main>
<div class="bar" id="bar"></div><section class="reel" id="reel" data-do="wake" hidden></section><section class="hold" id="hold" hidden></section><section class="turn" id="turn"></section>
<dialog class="sheet" id="sheet"></dialog><dialog class="ask" id="ask"></dialog><p class="toast" id="toast" role="status"></p><p class="sr" id="say" aria-live="polite"></p><div id="paper" aria-hidden="true"></div>`;

const $ = (id) => document.getElementById(id);
const visit = loadVisit();
const S = {
  screen: 'start', lang: T[visit.lang] ? visit.lang : 'en', mode: visit.mode === 'takeout' ? 'takeout' : 'dine_in', cat: '',
  menu: loadMenu(), set: loadSettings(), pay: loadPay(), orders: loadOrders(), cart: [], ticket: null, printed: '', wrong: '', way: '', cash: 0, card: '', dish: null, // card: what a machine is doing: '' · 'wait' for the card · 'change' coming out · 'declined' 'cancelled' 'timeout' it said no
  staff: false,
  kids: false, // the kids' menu is showing
  group: 0, who: 1, bills: null, // friends who order together: how many, whose dishes are being added, and the bills still to pay
  slot: null, // the order number that is being paid with a coupon or points: { n, day, key, at }
  joinable: false, join: '', // a number that isn't a member yet: the points can wait until they join, and where that is
  allergy: cleanAnswers(visit.allergy), pick: { ids: [], other: '' }, back: 'menu', // what each friend can't eat; the answer being given, and the screen it came from
  spot: cleanSpot(visit.spot, loadSettings()), // their table, or when they pick it up (place.js)
  note: tidy(visit.note, MAX.order), // what they want to tell the kitchen about the whole order
  name: '', // the member's first name, only while the welcome shows
  typed: '', look: '', member: isMobile(visit.member || '') ? visit.member : '', // the member question: the number being keyed in, how the search went, the number that was found
};
// S.menu is the menu staff keep; S.shop is what customers see, with the happy hour prices of the moment this customer
// started. So a price never changes under someone who is ordering or paying.
S.since = Number(visit.since) > Date.now() - 3600000 ? Number(visit.since) : Date.now();
const reprice = () => { S.shop = priced(S.menu, new Date(S.since)); prepare(S.menu); };
reprice();
S.cart = usable(S.shop, visit.cart);
S.group = Math.min(MAX_FRIENDS, Math.max(Number(visit.group) || 0, S.cart.some((l) => l.who) ? Math.max(...S.cart.map((l) => l.who || 1)) : 0));
const keep = () => saveVisit({ left, locked: locked?.at || 0, lang: S.lang, mode: S.mode, cart: S.cart, member: S.member, since: S.since, group: S.group, allergy: S.allergy, note: S.note, spot: S.spot });
/** Whose dishes are being added or paid now, and what they can't eat. */
const whoNow = () => (S.bills ? S.bills.who : S.group ? S.who : 1);
const cantEat = (who = whoNow()) => S.allergy[who];
const t = (k) => T[S.lang][k];
/** Japanese first, as on the real ones, with the customer's language under it. */
const both = (k) => `<b lang="ja">${T.ja[k]}</b>${t(k) === T.ja[k] ? '' : `<small>${t(k)}</small>`}`;
const sound = (name) => play(name, S.set.sound);
const say = (text) => { $('say').textContent = text; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const waving = helloShow({ box: () => $('front').querySelector('.f-start > .mascot'), still: () => calm() || S.screen !== 'start' || S.set.shut });
let toasting = 0;
const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('up'); clearTimeout(toasting); toasting = setTimeout(() => $('toast').classList.remove('up'), 2600); };

// ---- moving between screens (the browser's back button goes back one screen) ----
function show(screen, fresh) {
  if ((['order', 'pay'].includes(screen) && !S.cart.length) || (screen === 'ticket' && !S.ticket) || (screen === 'staff' && !S.staff)) screen = 'start';
  if (screen !== 'staff' && S.staff) lock();
  const moved = S.screen !== screen;
  S.screen = screen;
  if (screen === 'allergy' && moved) S.pick = cleanAllergy(cantEat());
  document.body.dataset.screen = screen;
  if (screen === 'pay' && !S.pay.ways.includes(S.way)) S.way = S.pay.ways[0];
  if (screen !== 'pay') { answer('cancelled'); Object.assign(S, { card: '', cash: 0 }); }
  if (screen !== 'member') Object.assign(S, { typed: '', look: '', name: '' });
  if (screen !== 'pay' && S.slot) { S.slot = null; wallet.sweep(''); } // not paid after all: it goes back
  if (screen !== 'ticket') { S.ticket = null; clearInterval(leaving); }
  draw(fresh);
  hold();
  if (moved) { scrollTo(0, 0); if (screen === 'start') waving.play(); else waving.stop(); }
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
// and calls staff, who turn it on again behind their code. A ticket on screen stays, so nobody loses a number.
// Only leaving does that. A page that just opened, or loaded again, fills the screen with the next tap. ----
let typing = false; // a keyboard over the code box can end full screen by itself: that isn't a customer leaving
let left = visit.left === true; // someone closed the full screen, and staff haven't opened it again
const UNDO = 15; // seconds to take back a tap on "Call our staff"
const AGAIN = 180; // staff are rung again after this long
/** A customer called: the screen waits for a member of staff and their code. { at, rung, coming }. Kept when the page is loaded again. */
let locked = Number(visit.locked) > Date.now() - 6 * 3600000 && hasKeys() ? { at: Number(visit.locked), rung: 0 } : null;
const wanted = () => PAGE !== 'staff' && S.set.full && canFull() && !fromHome() && !isFull();
function leftIt(yes) {
  if (left === yes) return;
  left = yes;
  leftAt = Date.now();
  keep();
  if (!yes && !locked && leftRang) screens.hush();
  leftRang = false;
}
let leftAt = Date.now();
let leftRang = false; // staff were rung for it
const SOON = 30; // seconds a customer has to bring the full screen back before staff are rung
function hold() {
  const shut = left && wanted() && !['staff', 'ticket'].includes(S.screen);
  const on = (locked && S.screen !== 'staff') || shut;
  const held = !$('hold').hidden;
  $('hold').hidden = !on;
  $('machine').inert = on;
  $('bar').inert = on;
  if (!on) { $('hold').innerHTML = ''; return; }
  const n = cartCount(S.cart);
  const undo = locked ? UNDO - Math.floor((Date.now() - locked.at) / 1000) : 0;
  const [head, more] = locked ? (locked.coming ? ['coming', 'called2'] : ['called', 'called2']) : leftRang ? ['hold', 'hold2'] : ['smaller', 'smaller2'];
  $('hold').innerHTML = `<div><i class="sign ${locked && !locked.coming ? 'ringing' : ''}">${ICONS[locked ? 'bell' : 'shut']}</i><h1>${both(head)}</h1><p>${both(more)}</p>${S.screen === 'ticket' && S.ticket ? `<p class="kept">${ICONS.ticket}<span>${t('number')} <b class="num">${String(S.ticket.n).padStart(3, '0')}</b></span></p>` : n ? `<p class="kept">${ICONS.eat}<span><b class="num">×${n}</b> ${t('kept')}</span></p>` : ''}
    ${shut && !locked ? `<button class="issue refill" data-do="refill">${both('refill')}</button>` : ''}${undo > 0 ? `<button class="oops" data-do="oops">${t('oops')} <b class="num" id="undo">${undo}</b></button>` : ''}<button class="unlock" data-do="unlock">${ICONS.staff}<span>${both('staff')}</span><i class="four" aria-hidden="true">••••</i></button></div>`;
  if (!held) $('hold').querySelector('button').focus({ preventScroll: true });
}
/** Once a second while the screen waits: the time to take it back runs out, and staff are rung again. */
function onHold() {
  if ($('hold').hidden) return;
  if (!locked) { if (Date.now() - leftAt > (leftRang ? AGAIN : SOON) * 1000) { leftAt = Date.now(); leftRang = true; ringStaff('left'); hold(); } return; }
  const undo = UNDO - Math.floor((Date.now() - locked.at) / 1000);
  if ($('undo')) { if (undo > 0) $('undo').textContent = undo; else hold(); }
  if (Date.now() - (locked.rung || locked.at) > AGAIN * 1000) { Object.assign(locked, { rung: Date.now(), coming: false }); ringStaff('call'); hold(); }
}
/** Staff came and keyed in a code: the customer goes on where they were. */
function freed(who) {
  const why = locked ? 'call' : 'left';
  saveCall({ at: locked ? locked.at : leftAt, done: Date.now(), why, who: who?.name || '' });
  locked = null;
  left = false;
  leftRang = false;
  keep();
  screens.hush();
  if (wanted()) goFull().then(hold); // the browser may say no so long after the tap: then the next tap fills the screen
  hold();
  awake();
  sound('ready');
  if (who?.name) toast(`✓ ${who.name}`);
}
onFull(() => {
  if (!isFull() && $('sheet').open && ($('sheet').classList.contains('code') || document.activeElement?.matches('#words, #dishnote')) && $('hold').hidden) typing = true;
  else {
    if (!wanted()) leftIt(false); else if (!['staff', 'ticket'].includes(S.screen)) leftIt(true);
    hold();
  }
  if (S.screen === 'staff') staff.draw();
});
/** The full screen comes back with a customer's first tap, when nobody closed it: after the page opened or was loaded again. */
const fillAgain = (el) => { if (!left && wanted() && S.screen !== 'staff' && !$('sheet').classList.contains('code') && !['staff', 'paid', 'print', 'again'].includes(el.dataset.do)) goFull(); };

/** After a customer typed something: back to the full screen that the keyboard ended. */
const fullAgain = () => { if (!typing || S.screen === 'staff') return; typing = false; goFull().then(hold); };
$('sheet').addEventListener('cancel', () => setTimeout(hold)); // closed with the Esc key

// ---- drawing ----
const picked = (id) => cartCount(S.cart.filter((l) => l.id === id));
const shown = () => S.shop.cats.filter((c) => !c.off && dishesAt(S.shop, c.id).length);

function draw(fresh) {
  document.documentElement.lang = S.lang;
  const live = away ? !!remote?.live : S.pay.live;
  $('test').textContent = !live ? t('test') : S.screen === 'staff' ? staffWords(staff.lang()).liveNow : '';
  $('test').classList.toggle('live', live);
  if (PAGE === 'staff') { const w = (k) => staffWords(staff.lang())[k]; $('door').innerHTML = `${LOGO}<h1>${w('doorHead')}</h1><button class="go" data-do="staff">${w('doorOpen')}</button><a class="plain" href="${KIOSK}">${w('doorKiosk')}</a>`; }
  $('turn').innerHTML = `<div>${ICONS.turn}<h1>${both('turn')}</h1><p>${both('turn2')}</p></div>`;
  $('hello').innerHTML = S.screen === 'start' ? '' : both('hello');
  $('langs').innerHTML = Object.entries(LANGS).map(([k, name]) => `<button data-do="lang" data-v="${k}" lang="${k}" aria-pressed="${k === S.lang}">${name}</button>`).join('');
  document.querySelector('.staffbtn:not(.callbtn)').innerHTML = `${ICONS.staff}<span>${t('staff')}</span>`;
  document.querySelector('.callbtn').innerHTML = `${ICONS.bell}<span>${t('call')}</span>`;
  drawFront(fresh);
  drawSide();
  if (S.screen === 'staff') staff.draw();
}

/** The happy hour that is on, for the first screen. */
const happy = () => {
  const deal = S.shop.items.find((i) => i.deal && !gone(S.shop, i))?.deal;
  return deal ? `<p class="happy"><b>${esc(nameOf(deal, S.lang))} −${deal.percent}%</b> ${t('until')(deal.to)}</p>` : '';
};
function drawFront(fresh) {
  const front = $('front');
  const was = front.querySelector('.tiles')?.scrollTop || 0;
  front.className = `front ${{ start: 'f-start', member: 'f-member', allergy: 'f-allergy', pay: 'f-pay', ticket: 'f-ticket' }[S.screen] || 'f-menu'}${fresh ? ' fresh' : ''}`;
  front.classList.toggle('asleep', S.screen === 'start' && S.set.shut); // closed: the noodle master sleeps
  const master = S.screen === 'start' && front.querySelector(':scope > .mascot'); // still waving while the words change
  if (S.screen === 'start' && S.set.shut) front.innerHTML = `${mascotHtml()}<h1>${both('shut')}</h1><p class="tap">${both('shut2')}</p>`;
  else if (S.screen === 'start') front.innerHTML = `${mascotHtml()}<h1>${both('hello')}</h1><p class="tap">${both('start')}</p>${happy()}`;
  else if (S.screen === 'member') front.innerHTML = memberFront({ S, t, both, tryOne: tryNumber() });
  else if (S.screen === 'allergy') front.innerHTML = allergyFront({ S, t, both, who: whoNow() });
  else if (S.screen === 'pay') front.innerHTML = payHtml({ S, t, both, total: wallet.bill().due });
  else if (S.screen === 'ticket') front.innerHTML = ticketScreen();
  else if (S.kids && forKids(S.shop).length) { front.innerHTML = allergyBar({ a: cantEat(), t, lang: S.lang }) + kidsHtml({ S, t, both, a: cantEat() }); front.classList.add('f-kids'); lamps(); } else {
    if (!shown().some((c) => c.id === S.cat)) S.cat = shown()[0]?.id;
    const items = tabOf(S.shop, S.cat, S.cat === shown()[0]?.id);
    front.innerHTML = `<nav class="cats${shown().length + (forKids(S.shop).length ? 1 : 0) > 4 ? ' lots' : ''}">${shown().map((c) => `<button data-do="cat" data-v="${c.id}" aria-current="${c.id === S.cat}">${tabPicture(dishesAt(S.shop, c.id))}<span>${names(c, S.lang)}</span></button>`).join('')}${forKids(S.shop).length ? `<button class="kidstab" data-do="kids">${tabPicture(forKids(S.shop))}<span>${both('kidsTab')}</span></button>` : ''}</nav>${allergyBar({ a: cantEat(), t, lang: S.lang }) || legendHtml(items, S.lang, t)}
      <div class="tiles n${Math.min(items.length, 7)}">${items.map((i) => `<button class="tile" data-do="${gone(S.shop, i) ? 'soldOut' : 'dish'}" data-v="${i.id}"${gone(S.shop, i) ? ' data-out' : ''}>${tile(i, S.lang)}${i.has.length ? `<span class="signs">${holdSigns(i.has, S.lang)}</span>` : ''}${gone(S.shop, i) ? `<em class="gone">${both('soldout')}</em>` : hits(S.shop, startLine(S.shop, i), cantEat()).length ? `<em class="gone cant-it">${esc(t('contains')(holdNames(hits(S.shop, startLine(S.shop, i), cantEat()), S.lang)))}</em>` : i.left !== null && i.left <= FEW ? `<em class="gone few">${t('fewLeft')(i.left)}</em>` : i.deal ? `<em class="gone few">−${i.deal.percent}% ${t('until')(i.deal.to)}</em>` : i.id === TODAY ? `<em class="gone few today">${both('todays')}</em>` : i.star ? `<em class="pick">${both('star')}</em>` : ''}<span class="lamp num" hidden></span></button>`).join('')}</div>`;
    front.querySelector('.tiles').scrollTop = was;
    lamps();
  }
  if (master && S.screen === 'start') front.querySelector(':scope > .mascot')?.replaceWith(master);
}

/** A dish type's round picture: its first dish that isn't sold out. */
const tabPicture = (list) => `<i class="dot">${picture(list.find((i) => !gone(S.shop, i)) || list[0])}</i>`;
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
const brand = () => `<div class="brand">${S.member && S.screen !== 'member' ? '' : '<img src="logo-mark.png" alt="" width="300" height="300">'}<button class="where" data-do="swap" aria-label="${t(S.mode)}. ${t('change')}">${ICONS[S.mode === 'dine_in' ? 'eat' : 'bag']}<span lang="ja">${T.ja[S.mode]}</span>${S.lang === 'ja' ? '' : `<small>${t(S.mode)}</small>`}</button>${S.member && S.screen !== 'member' ? `<button class="where" data-do="member" aria-label="${t('isMember')}. ${t('change')}">${ICONS.star}<small class="num">•••${S.member.slice(6)}</small></button>` : ''}${['menu', 'order', 'pay'].includes(S.screen) ? allergyKey({ a: cantEat(), t, lang: S.lang, locked: !!S.bills || !!S.card }) : ''}</div>`;
const modeKey = (m, icon) => `<button class="way-in" data-do="mode" data-v="${m}">${ICONS[icon]}<span>${both(m)}</span></button>`;
/** More noodles, straight from the first screen, once staff have given it a price. */
const kaedamaKey = () => { const i = itemById(S.shop, KAEDAMA); return i && !gone(S.shop, i) ? `<button class="way-in noodles" data-do="kaedama"><i class="sg">${signSvg({ k: 'plus', i: 'noodles' })}</i><span>${names(i, S.lang)}</span><strong class="num">${baht(i.price)}</strong></button>` : ''; };
const cardKeys = () => (S.card === 'change' ? '' : S.card === 'wait' ? `<button class="grey" data-do="answer" data-v="cancelled">${both('cardStop')}</button>` : `<button class="grey" data-do="otherWay">${both('otherWay')}</button><button class="issue" data-do="charge">${both('cardRetry')}</button>`);
/** About how long this order takes, before it is paid. */
const wait = () => (S.set.wait ? waitMinutes({ menu: S.shop, cart: S.cart, orders: S.orders, set: S.set }) : 0);
const waiting = () => { const n = wait(); return n ? `<p class="about">${ICONS.clock}<span>${t('about')(n)}</span></p>` : ''; };
const byFriend = () => (S.group ? [...S.cart].sort((a, b) => (a.who || 1) - (b.who || 1)) : S.cart);
function drawSide() {
  const side = $('side');
  const count = cartCount(S.cart);
  const b = wallet.bill();
  const sum = baht(b.due);
  if (S.screen === 'start' && S.set.shut) side.innerHTML = LOGO;
  else if (S.screen === 'start') side.innerHTML = `${LOGO}<div class="ways-in">${modeKey('dine_in', 'eat')}${modeKey('takeout', 'bag')}${kaedamaKey()}</div>`;
  else if (S.screen === 'ticket') side.innerHTML = ticketSide();
  else if (S.screen === 'member') side.innerHTML = brand() + memberSide({ S, t, both });
  else if (S.screen === 'allergy') side.innerHTML = brand() + allergySide({ S, t, both });
  else {
    const paying = S.screen === 'pay';
    const total = b.due;
    const coins = paying && total > 0 && S.way === 'cash' && S.pay.cashAt === 'machine';
    const short = coins && S.cash < total;
    const was = side.querySelector('.lines')?.scrollTop || 0;
    side.innerHTML = `${brand()}
      <h2>${S.bills ? t('billOf')(S.bills.who) : both('order')}</h2>${groupBar({ S, t })}<ul class="lines">${byFriend().map((l, n, all) => {
        const i = itemById(S.shop, l.id);
        const key = esc(lineKey(l));
        const name = esc(nameOf(i, S.lang));
        const more = esc(choices(S.shop, l, S.lang));
        return `${S.group && l.who !== all[n - 1]?.who ? `<li class="whose">${t('friend')(l.who || 1)}</li>` : ''}<li><i class="thumb">${picture(i)}</i>${names(i, S.lang)}${more ? `<small class="with">${more}</small>` : ''}${askedHtml({ menu: S.shop, line: l, a: cantEat(S.bills?.who || (S.group ? l.who || 1 : 1)), t, lang: S.lang })}${paying || S.bills ? '' : `<button class="edit" data-do="edit" data-v="${key}" aria-label="${t('edit')}: ${name}">${ICONS.pen}${t('edit')}</button>`}<span class="cost num">${baht(l.qty * unitPrice(S.shop, l))}</span>
          <div class="many" ${S.slot || ['wait', 'change'].includes(S.card) ? 'inert' : ''}><button data-do="qty" data-by="-1" data-v="${key}" aria-label="${t('less')}: ${name}">−</button><output class="num">${l.qty}</output><button data-do="qty" data-by="1" data-v="${key}" aria-label="${t('plus')}: ${name}" ${roomFor(S.shop, S.cart, l) <= 0 ? 'disabled' : ''}>+</button></div></li>`;
      }).join('')}</ul>${count ? '' : `<div class="empty">${masterHtml()}<p>${t('empty')}</p></div>`}
      <div class="sums">${waiting()}<div class="besides">${wallet.shown() && !S.slot && !S.card ? `<button class="usecoupon" data-do="wallet">${ICONS.coupon}<span>${t('couponTitle')}</span></button>` : ''}${count && !S.bills && !S.slot && !S.card ? `<button class="usecoupon addnote" data-do="write" data-v="order">${ICONS.pen}<span>${S.note ? `“${esc(S.note)}”` : t('comment')}</span></button>${placeKey({ S, t })}` : ''}</div>${offLines({ b, w: wallet.get(), t, locked: !!S.slot })}<p><span>${both('bought')}</span><b class="lit num">${sum}</b></p>${coins ? `<p><span>${both('inserted')}</span><b class="lit num" id="slot">${baht(S.cash)}</b></p><p><span>${both(short ? 'left' : 'change2')}</span><b class="lit num">${baht(Math.abs(total - S.cash))}</b></p>` : ''}</div>
      <div class="keys">${paying && S.card ? cardKeys() : `<button class="grey" data-do="${paying ? 'back' : 'restart'}" ${count && !(paying && S.bills?.first) ? '' : 'disabled'}>${both(paying ? 'back' : 'restart')}</button>${S.screen === 'menu' || S.bills ? '' : `<button class="grey more" data-do="more">${both('more')}</button>`}<button class="issue" data-do="${paying ? (S.way === 'card' && total ? 'charge' : 'paid') : 'topay'}" ${count && !short ? '' : 'disabled'}>${both(paying ? (total ? { cash: 'get', card: 'byCard' }[S.way] || 'didpay' : 'get') : 'topay')}</button>`}</div>`;
    side.querySelector('.lines').scrollTop = was;
  }
  $('bar').innerHTML = count ? `<button class="issue" data-do="see"><span>${both('see')}</span><b class="num">${count}</b><strong class="num">${sum}</strong></button>` : '';
  lamps();
}

// S.printed: '' only on screen · 'going' · 'yes' it printed · 'unsure' nothing can tell us · 'no' it didn't, and S.wrong says why
const give = () => (S.ticket.owed ? 'giveOwed' : S.ticket.way === 'cash' && !S.ticket.cashIn ? 'givePay' : 'give');
const heads = () => ({ '': ['show', 'thanks'], going: ['printing', give()], yes: ['take', give()], unsure: ['take', give()], no: ['noprint', 'noprint2'] })[S.printed];
const ticketScreen = () => `<div class="heads${S.printed === 'no' ? ' bad' : ''}"><h1 tabindex="-1">${both(heads()[0])}</h1><p>${t(heads()[1])}</p>${S.ticket.allergies ? `<p class="clash">${t('allergyShow')}</p>` : ''}${S.printed === 'no' && S.wrong ? `<p class="why">${t('staff')}: ${staffWords(S.lang)[S.wrong]}</p>` : ''}</div>
  <div class="out"><i class="mouth"></i><div class="feed">${piecesHtml(S.ticket).map((x) => `<article class="ticket">${x}</article>`).join('')}</div></div>`;
function ticketSide() {
  const o = S.ticket;
  return `${LOGO}<div class="big"><p>${both('number')}</p><b class="lit num">${String(o.n).padStart(3, '0')}</b></div>
    ${o.get || (S.set.wait && o.eta) ? `<p class="about">${ICONS.clock}<span>${o.get ? t('pickAt')(clock(o.get)) : t('about')(o.eta)}</span></p>` : ''}${o.change ? `<div class="sums"><p><span>${both(o.owed ? 'owed' : 'change2')}</span><b class="lit num">${baht(o.change)}</b></p></div>` : ''}
    <div class="after">${S.printed === 'unsure' ? `<p>${t('nopaper')}</p>` : ''}${['', 'no'].includes(S.printed) ? `<button class="grey" data-do="print">${both(S.printed ? 'retry' : 'print')}</button>` : ''}<button class="issue" data-do="again">${S.bills?.rest.length ? `<b>${t('nextFriend')(S.bills.rest[0])}</b>` : both('done')}</button><p id="next"></p></div>`;
}
const drawTicket = () => { if (S.ticket && S.screen === 'ticket') { drawFront(S.printed === 'going'); drawSide(); } };

/** The order without the dish that is being changed. */
const others = () => (S.dish?.from ? S.cart.filter((l) => lineKey(l) !== S.dish.from) : S.cart);
function openDish(dish) {
  S.dish = dish;
  drawSheet();
  $('sheet').showModal();
  sound('tap');
}
function drawSheet() {
  const { item, line } = S.dish;
  const was = $('sheet').querySelector('.pickers')?.scrollTop || 0;
  $('sheet').className = `sheet build${item.set ? ' setmenu' : ''}`;
  $('sheet').setAttribute('aria-label', nameOf(item, S.lang));
  $('sheet').innerHTML = sheetHtml({ menu: S.shop, cart: others(), item, line, lang: S.lang, t, both, a: cantEat(S.group ? line.who || S.who : 1), changing: !!S.dish.from });
  $('sheet').querySelector('.pickers').scrollTop = was;
}

/** Staff changed the menu, here or on another device. An order that is being paid at this moment stays as it is. */
function menuChanged() {
  if (S.slot || S.cash || ['wait', 'change'].includes(S.card)) return;
  reprice();
  const was = S.cart;
  S.cart = usable(S.shop, was);
  keep();
  tellOut(was);
}
/** Something in the order has just sold out: say so, and offer another. Not over a question that is open. */
function tellOut(was) {
  if (!['menu', 'order', 'pay'].includes(S.screen)) return;
  const [out] = ranOut(S.shop, was, S.cart);
  if (!S.cart.length && S.screen !== 'menu') go('menu'); else draw();
  if (!out) return;
  if ($('sheet').open || $('ask').open) return toast(`${t('soldout')}: ${nameOf(out.item, S.lang)}`);
  offer(out.item, { kid: !!out.line.kid, who: out.line.who, cut: true });
}
function offer(item, { kid = false, who, cut = false } = {}) {
  if (who) S.who = who;
  $('ask').innerHTML = swapHtml({ menu: S.shop, item, lang: S.lang, t, both, a: cantEat(), kid, cut });
  $('ask').classList.add('sold');
  $('ask').showModal();
  sound(cut ? 'no' : 'tap');
}
let placing = false; // on the way to paying
function askPlace(then) {
  placing = then;
  $('ask').innerHTML = placeHtml({ S, t, both, wait: wait() });
  $('ask').classList.add('wheres');
  $('ask').classList.toggle('onmap', S.mode === 'dine_in' && hasMap(S.set));
  $('ask').showModal();
  sound('tap');
}
/** Says why no more of this dish fits. */
function full(line) {
  if (roomFor(S.shop, S.cart, line) > 0) return false;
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
function put(plain, from) {
  const line = S.group ? { ...plain, who: plain.who || S.who } : plain;
  if (full(line)) return;
  S.cart = addLine(S.cart, line);
  keep();
  drawSide();
  const at = byFriend().findIndex((l) => lineKey(l) === lineKey(line));
  const last = $('side').querySelectorAll('.lines li:not(.whose)')[at];
  last?.scrollIntoView({ block: 'nearest' });
  fly(from);
  sound('add');
  say(t('added')(nameOf(itemById(S.shop, line.id), S.lang)));
}

// ---- paying and the ticket ----
let leaving = 0;
function countDown() {
  clearInterval(leaving);
  let n = NEXT;
  const tick = () => {
    if (S.screen !== 'ticket') return clearInterval(leaving);
    if (!$('hold').hidden) return; // staff are on their way: the number stays
    const el = $('next');
    if (el) el.textContent = S.bills?.rest.length ? '' : t('next')(n);
    if (n-- <= 0) DO.again();
  };
  tick();
  leaving = setInterval(tick, 1000);
}
function newCustomer() {
  clearInterval(leaving);
  S.cart = [];
  S.since = Date.now();
  reprice();
  Object.assign(S, { way: '', cat: '', member: '', typed: '', look: '', kids: false, group: 0, who: 1, bills: null, slot: null, join: '', joinable: false, allergy: {}, note: '', back: 'menu', spot: cleanSpot() });
  wallet.clear();
  keep();
  if ($('sheet').open) $('sheet').close();
  go('start');
}
/** A dot on the Staff button and a line on the kitchen screen when the roll is nearly out. */
function lowPaper() { document.body.classList.toggle('lowpaper', isLow(S.set.roll)); screens.refresh(); }
/** Prints and keeps what the printer said: { said: 'yes' | 'unsure' } or { wrong }. */
async function paper(o, again) {
  try {
    const going = printTicket(o, S.set, again);
    o.prints = (o.prints || 0) + 1;
    saveOrders(S.orders);
    const said = await going;
    const roll = printed(S.set.roll, used);
    if (said === 'yes' || roll) { S.set = { ...S.set, roll, ...(said === 'yes' && { ok: Date.now(), wrong: '' }) }; saveSettings(S.set); }
    lowPaper();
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
  const said = await charge(wallet.bill().due);
  if (S.screen !== 'pay' || S.card !== 'wait') return;
  if (said === 'approved') { S.card = ''; return paid(); }
  S.card = said;
  sound('no');
  drawFront();
  drawSide();
}
/** Cash in the machine: the change comes out first, then the ticket. A machine that can't give it owes it: the ticket says so. */
async function byCash() {
  const change = S.cash - wallet.bill().due;
  if (S.screen !== 'pay' || S.card || change < 0) return;
  if (!change) return paid();
  S.card = 'change';
  drawFront();
  drawSide();
  sound('coin');
  const said = await payOut(change);
  if (S.screen === 'pay' && said !== 'cancelled') paid({ change, owed: said === 'done' ? 0 : change });
}
/** The next friend's bill: first the member question again, since the points are their own, then paying. */
function nextBill() {
  clearInterval(leaving);
  const [who, ...rest] = S.bills.rest;
  Object.assign(S.bills, { who, rest });
  S.cart = usable(S.shop, dishesOf(S.bills.all, who));
  if (!S.cart.length) return rest.length ? nextBill() : newCustomer();
  Object.assign(S, { way: '', cash: 0, card: '' });
  if (who > 1) wallet.clear();
  keep();
  if (who > 1 && S.bills.first && asksMember()) go('member'); else toPay();
}
/** To the pay screen. What the CRM has to take first, a coupon or points, is taken for the number this order will have. */
let holding = false;
async function toPay() {
  if (holding) return;
  const b = wallet.bill();
  if (b.coupon || b.points) {
    holding = true;
    const at = new Date();
    const day = at.toDateString();
    const n = newNumber(day);
    S.slot = { n, day, key: orderKey(at, n, !S.pay.live), at };
    saveTaken(day, n);
    if (S.pay.live) toast(t('holdOn'));
    document.body.inert = true; // the order stays as it is meanwhile
    const { key } = S.slot;
    const wrong = await wallet.hold(key);
    document.body.inert = holding = false;
    if (S.slot?.key !== key) return wallet.sweep(S.slot?.key || ''); // the customer left meanwhile
    if (wrong) {
      S.slot = null;
      const paying = S.bills || S.screen === 'pay';
      if (paying) wallet.clear(); // a friend's own bill goes on at the full price
      wallet.sweep('');
      if (paying) go('pay'); else drawSide();
      sound('no');
      return toast(t(wrong));
    }
  }
  go('pay');
}
const newNumber = (day) => { const n = Math.max(nextNumber(S.orders, day), (lastTaken(day) % 999) + 1); return n; };
async function paid(more) {
  if (!S.cart.length || holding) return;
  const b = wallet.bill();
  const at = S.slot?.at || new Date();
  const day = at.toDateString();
  const n = S.slot?.n || newNumber(day);
  const o = { n, day, key: orderKey(at, n, !S.pay.live), state: stateOf(S.pay), at: at.toISOString(), lang: S.lang, mode: S.mode, way: S.way, total: b.due, member: !!S.member, lines: ticketLines(S.shop, S.cart, (l) => cantEat(S.bills?.who || (S.group ? l.who : 1))?.ids || []), cook: toCook(S.shop, S.cart), eta: waitMinutes({ menu: S.shop, cart: S.cart, orders: S.orders, set: S.set }), served: false, prints: 0, ...more };
  const allergies = forOrder(S.cart, S.group ? S.allergy : { 1: S.allergy[1] }, S.group);
  if (allergies.length) o.allergies = allergies;
  if (S.note) o.note = S.note;
  Object.assign(o, placeOf(S, at.getTime()));
  if (b.coupon || b.points) Object.assign(o, { sum: b.sum, off: { coupon: b.coupon, code: wallet.get().coupon?.code || '', label: wallet.get().coupon?.label || '', points: b.points, pointsBaht: b.pointsBaht } });
  if (!b.due && o.state === 'wait') o.state = 'paid'; // nothing left that staff have to check
  if (S.join) o.join = S.join;
  S.slot = null;
  wallet.clear();
  if (S.cash) o.cashIn = S.cash;
  if (S.set.colour && S.cart.some((l) => l.kid)) { o.colour = pickDrawing(lastDrawing()); saveDrawing(o.colour); } // one for the order, however many kids
  if (S.bills) { if (S.bills.first) o.first = S.bills.first; else S.bills.first = n; } // friends who pay apart: their tickets name the first one's number
  if (S.pay.live && isMobile(S.member) && S.member !== TEST_MEMBER) o.phone = S.member; // for the points; a test order never carries it
  S.orders = [o, ...S.orders.filter((x) => x.day === day || open(x))];
  saveOrders(S.orders);
  S.menu = sell(S.menu, S.cart); // the kitchen has that many fewer: at 0 a dish is sold out by itself
  saveMenu(S.menu);
  reprice();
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

/** Between customers: a happy hour that starts or ends changes the prices. */
function newPrices() {
  S.since = Date.now();
  const now = (menu) => menu.items.map((i) => [i.price, i.small, i.big]).join();
  const was = now(S.shop);
  reprice();
  if (now(S.shop) !== was) drawFront();
}

// ---- nobody there: ask, then clear the order for the next customer ----
let quiet = 0;
let asking = 0;
const awake = () => { quiet = 0; };
const slideshow = pictureShow({ box: $('reel'), S, both });
for (const ev of ['pointerdown', 'keydown', 'input', 'scroll', 'touchmove']) addEventListener(ev, awake, { passive: true });
setInterval(() => {
  quiet += 1;
  onHold();
  if (PAGE === 'staff') { if (S.staff && quiet > 1800) go('start'); return; }
  const covered = $('sheet').open || $('ask').open || !$('hold').hidden;
  waving.again();
  // once a minute the mascot flies on the first screen; the picture show makes room for it and goes on afterwards
  if (!covered && !document.hidden && waving.due()) { slideshow.stop(); waving.play(); }
  slideshow.tick(quiet, covered || waving.busy());
  if (S.screen === 'start' && !S.cart.length) newPrices();
  if (S.screen === 'staff') { if (quiet > 180) go('start'); return; }
  // a question that nobody answers goes away, and then the one below comes
  if ($('ask').open && quiet > IDLE && !$('ask').querySelector('[data-do=restart]')) return $('ask').close();
  if (!$('hold').hidden) return; // the order waits for staff
  if ($('ask').open || ['wait', 'change'].includes(S.card) || quiet < (S.screen === 'pay' ? PAYING : IDLE) || !['member', 'allergy', 'menu', 'order', 'pay'].includes(S.screen)) return;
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
$('ask').addEventListener('close', () => { awake(); $('ask').classList.remove('called', 'clashes', ...($('ask').open ? [] : ['wheres', 'onmap', 'sold'])); });

watchMood();
if (PAGE !== 'staff' && !calm()) { const wave = () => setTimeout(() => { waving.play(); waving.ready(); }, 800); if (document.readyState === 'complete') wave(); else addEventListener('load', wave); }

// ---- member or not ----
/** In test mode, while the CRM isn't linked, one made-up number is a member. */
const pretend = () => !S.pay.live && link.crm !== 'yes';
const tryNumber = () => (pretend() ? TEST_MEMBER : '');
const asksMember = () => pretend() || link.crm !== 'no'; // real orders and no CRM: nothing could give the points
const afterMember = () => (S.bills ? 'pay' : S.allergy[1] ? 'menu' : 'allergy'); // friends who pay apart have ordered already
async function lookUp() {
  const phone = S.typed;
  if (!isMobile(phone) || S.look === 'busy') return;
  S.look = 'busy';
  draw();
  await checkLink();
  const found = pretend() ? (phone === TEST_MEMBER ? 'yes' : 'no') : await findMember(phone);
  if (S.screen !== 'member' || S.typed !== phone) return;
  S.joinable = found === 'no' && (pretend() || !!link.join);
  if (found === 'no') { S.look = 'no'; sound('no'); return draw(); }
  S.join = '';
  S.member = phone; // when the CRM can't be reached it goes with the order, and the CRM decides
  keep();
  if (found !== 'yes') { sound('add'); toast(t('memberLater')); return go(afterMember()); }
  S.look = 'hi';
  S.name = pretend() ? TEST_NAME : link.name;
  link.name = '';
  sound('ready');
  say(`${S.name ? t('welcomeName')(S.name) : t('welcome')} ${t('memberYes')}`);
  draw();
  clearTimeout(welcoming);
  welcoming = setTimeout(toMenu, WELCOME);
}
/** From the welcome to the menu: by itself, or sooner with a tap. */
let welcoming = 0;
function toMenu() {
  clearTimeout(welcoming);
  if (S.screen === 'member' && S.look === 'hi') go(afterMember());
}

// ---- orders to Lumen POS ----
// The staff page of another device leaves this to the ticket machine: it only shows its orders.
const away = PAGE === 'staff' ? deskCode() : '';
if (away) S.orders = [];
const send = away ? () => {} : sender({ orders: () => S.orders, keep: () => saveOrders(S.orders), changed: () => staff.sent() });
/** The machine this staff page looks after: from the code that was just scanned, or from last time. '' for this device's own. */
function deskCode() {
  const scanned = /^#desk-(\w+)$/.exec(location.hash)?.[1];
  if (isRoom(scanned)) saveDesk(scanned === S.set.room ? '' : scanned);
  return loadDesk();
}

// ---- coupons, points and the usual order (wallet.js) ----
const wallet = walletSide({ S, $, t, both, sound, toast, pretend, onUse: () => drawSide(), addAll: (lines) => { for (const l of lines) put(l); } });
// a coupon put on while paying, as a friend with their own bill can, is taken right away
$('sheet').addEventListener('close', fullAgain);
$('sheet').addEventListener('close', () => { const b = wallet.bill(); if (S.screen === 'pay' && !S.slot && (b.coupon || b.points)) toPay(); });
if (!away) setInterval(() => wallet.sweep(S.slot?.key || ''), 30000);

// ---- the kitchen's screen and the order-ready one (screens.js) ----
const desk = deskMachine({ S, link, days: loadDays, run: (...a) => staff.run(...a) });
const screens = away ? { here: () => [], refresh() {}, fresh() {}, ring: () => false, hush() {} } : machineRoom({ S, desk, quiet: PAGE === 'staff', saveOrders, saveSettings, low: () => isLow(S.set.roll), changed: () => staff.sent(), coming: () => { sound('ready'); toast(t('coming')); if (locked) { locked.coming = true; hold(); } if ($('ask').classList.contains('called')) $('ask').close(); } });
let called = 0;
/** Rings the kitchen screen and the staff page; without one this device rings itself. `why`: 'call' a customer asked · 'left' the full screen was closed. */
function ringStaff(why) {
  if (Date.now() - called < 15000) return;
  called = Date.now();
  const heard = screens.ring(why);
  for (let i = 0; i < (heard ? 1 : 4); i++) setTimeout(() => play('call', true), i * 1800);
}
/** A customer asks for staff: the screen waits for them, with the order as it is. Without any staff code there would be no way back, so then it only says so. */
function callStaff() {
  ringStaff('call');
  if (hasKeys()) {
    locked = { at: Date.now(), rung: 0 };
    keep();
    return hold();
  }
  $('ask').innerHTML = `${ICONS.bell}<h2>${both('called')}</h2><p>${t('called2')}</p><button class="issue" data-do="here">${both('close')}</button>`;
  $('ask').classList.remove('clashes');
  $('ask').classList.add('called');
  if (!$('ask').open) $('ask').showModal();
}

// ---- the staff side ----
let remote = null; // on a staff page of its own: the ticket machine it looks after (desk.js)
const staff = staffSide({ S, page: PAGE, away: !!away, remote: () => remote, $, sound, toast, paper, go, send, screens, lowPaper, onVoid: () => wallet.sweep(S.slot?.key || ''), onFree: () => { locked = null; left = false; keep(); }, redraw: () => draw(), onMenu: () => menuChanged() });
onOffer(() => { if (S.screen === 'staff') staff.draw(); });
if (away) remote = await deskStaff({ code: away, S, changed: () => { if (S.staff) draw(); }, failed: (word) => { sound('no'); toast(staffWords(staff.lang())[word]); }, called: (call) => staff.called(call) });
function lock() { S.staff = false; S.who = ''; staff.close(); }

// ---- what each button does ----
/** The dish a button is about: the one on the sheet, or one of a set. */
const lineOf = (el) => (el.dataset.at ? S.dish.line.picks[Number(el.dataset.at)] : S.dish.line);
const DO = {
  ...wallet.DO,
  call: callStaff,
  /** A customer brings the full screen back: a swipe by mistake needs no staff. A call for staff still does. */
  refill: () => { if (!locked) goFull().then(hold); },
  unlock: () => { typing = false; if (hasKeys()) staff.unlock(freed); else staff.open(); }, // no code was ever set: then one is chosen first
  /** Tapped by mistake. */
  oops: () => { if (!locked || Date.now() - locked.at > UNDO * 1000) return hold(); locked = null; called = 0; keep(); screens.hush(); hold(); sound('tap'); },
  wake: () => { slideshow.stop(); waving.play(); sound('tap'); },
  here: () => $('ask').close(),
  restart: () => { if ($('ask').open) $('ask').close(); newCustomer(); },
  lang: (v) => { S.lang = v; keep(); draw(); hold(); if (['yes', 'unsure'].includes(S.printed) && S.screen === 'ticket') countDown(); },
  mode: (v, el) => {
    if (S.set.shut) return;
    S.mode = v;
    keep();
    sound('open');
    const next = asksMember() ? 'member' : S.allergy[1] ? 'menu' : 'allergy';
    if (calm()) return go(next);
    el.classList.add('lit-up');
    setTimeout(() => S.screen === 'start' && go(next), 220);
  },
  swap: () => { S.mode = S.mode === 'dine_in' ? 'takeout' : 'dine_in'; keep(); drawSide(); sound('tap'); },
  member: () => go('member'),
  star: () => { if ($('sheet').open) staff.DO.codeStar(); },
  digit: (v) => { if ($('sheet').open) return $('sheet').classList.contains('wallet') ? wallet.DO.pinDigit(v) : staff.DO.codeDigit(v); if (S.look === 'busy' || S.typed.length > 9) return; S.typed += v; S.look = ''; draw(); sound('tap'); },
  erase: (v) => { if ($('sheet').open) return $('sheet').classList.contains('wallet') ? wallet.DO.pinErase() : staff.DO.codeErase(); if (S.look === 'busy') return; S.typed = v === 'all' ? '' : S.typed.slice(0, -1); S.look = ''; draw(); sound('tap'); },
  lookup: lookUp,
  toMenu: () => { sound('tap'); toMenu(); },
  /** Not a member yet: the number goes with the order, the CRM keeps the points, and the receipt says where to join. */
  joinLater: () => { if (!isMobile(S.typed)) return; S.member = S.typed; S.join = pretend() ? 'MENDOWA TEST: join here' : link.join; keep(); sound('add'); toast(t('joinKept')); go(afterMember()); },
  toMember: () => { $('sheet').close(); go('member'); },
  notMember: () => { S.join = ''; S.member = ''; keep(); sound('tap'); go(afterMember()); },
  cat: (v) => { S.cat = v; drawFront(); $('front').querySelector('.tiles').scrollTop = 0; sound('tap'); },
  dish: (v, el) => {
    const item = itemById(S.shop, v);
    const line = startLine(S.shop, item);
    if (full(line)) return;
    if (plainDish(S.shop, item) && !hits(S.shop, line, cantEat()).length) return put(line, el.firstElementChild);
    openDish({ item, line });
  },
  /** Someone who is eating wants more noodles: how firm, then paying. */
  kaedama: () => { const item = itemById(S.shop, KAEDAMA); if (S.set.shut || !item || gone(S.shop, item)) return; S.mode = 'dine_in'; keep(); go('menu'); openDish({ item, line: startLine(S.shop, item) }); },
  soldOut: (v, el) => offer(itemById(S.shop, v), { kid: !!el.dataset.kid }),
  instead: (v, el) => { $('ask').close(); if (S.screen !== 'menu') go('menu'); const item = itemById(S.shop, v); if (!item || gone(S.shop, item)) return; const line = startLine(S.shop, item, !!el.dataset.kid); if (!full(line)) openDish({ item, line }); },
  /** A dish that is in the order already: its choices, what to leave out and the comment. */
  edit: (v) => { const l = S.cart.find((x) => lineKey(x) === v); if (l) openDish({ item: itemById(S.shop, l.id), line: JSON.parse(JSON.stringify(l)), from: v }); },
  close: () => $('sheet').close(),
  // ---- what someone can't eat ----
  allergy: () => { S.back = S.screen === 'menu' ? 'menu' : 'order'; go('allergy'); sound('tap'); },
  cant: (v) => { const on = S.pick.ids.includes(v); S.pick.ids = on ? S.pick.ids.filter((x) => x !== v) : [...S.pick.ids, v]; drawFront(); drawSide(); sound(on ? 'tap' : 'add'); },
  cantNone: () => { S.pick = cleanAllergy(); drawFront(); drawSide(); sound('tap'); },
  cantDone: () => {
    S.allergy[whoNow()] = cleanAllergy(S.pick);
    keep();
    sound('add');
    const to = S.cart.length ? S.back : 'menu';
    S.back = 'menu';
    go(to);
  },
  /** A box to type in: something they can't eat that isn't on the list, or a comment for the kitchen. */
  write: (v) => {
    S.write = v;
    $('sheet').className = 'sheet write';
    $('sheet').setAttribute('aria-label', t(v === 'other' ? 'allergyOther' : 'comment'));
    $('sheet').innerHTML = writeHtml({ kind: v, value: v === 'other' ? S.pick.other : S.note, t, both });
    $('sheet').showModal();
    $('words').focus();
    sound('tap');
  },
  wrote: () => {
    const text = tidy($('words').value, MAX[S.write]);
    if (S.write === 'other') S.pick.other = text; else { S.note = text; keep(); }
    $('sheet').close();
    drawFront();
    drawSide();
    sound('add');
  },
  /** What a dish comes without. Leaving out an egg and adding one can't both be meant. */
  out: (v, el) => {
    const line = lineOf(el);
    const on = !line.outs?.includes(v);
    line.outs = on ? [...(line.outs || []), v] : line.outs.filter((x) => x !== v);
    if (on) line.extras = line.extras.filter((x) => x !== v);
    drawSheet();
    sound('tap');
  },
  /** What people often ask for: on or off. */
  say: (v, el) => { const line = lineOf(el); line.says = line.says?.includes(v) ? line.says.filter((x) => x !== v) : [...(line.says || []), v]; drawSheet(); sound('tap'); },
  ...Object.fromEntries(['noodles', 'broth', 'spice'].map((k) => [k, (v, el) => { lineOf(el)[k] = v; drawSheet(); sound('tap'); }])),
  /** Another dish for one choice of a set. */
  part: (v, el) => {
    const { line } = S.dish;
    if (lineOf(el).id === v) return;
    const { qty, ...pick } = startLine(S.shop, itemById(S.shop, v));
    line.picks = line.picks.map((x, n) => (n === Number(el.dataset.at) ? pick : x));
    line.qty = Math.max(1, Math.min(line.qty, roomFor(S.shop, others(), line)));
    drawSheet();
    sound('tap');
  },
  extra: (v, el) => {
    const line = lineOf(el);
    const on = !line.extras.includes(v);
    line.extras = on ? [...line.extras, v] : line.extras.filter((e) => e !== v);
    if (on && line.outs) line.outs = line.outs.filter((e) => e !== v);
    drawSheet();
    sound(on ? 'add' : 'tap');
  },
  size: (v) => { const { line } = S.dish; if (v) line.size = v; else delete line.size; drawSheet(); sound('tap'); },
  howmany: (v, el) => { S.dish.line.qty = Math.min(roomFor(S.shop, others(), S.dish.line), Math.max(1, S.dish.line.qty + Number(el.dataset.by))); drawSheet(); sound('tap'); },
  add: () => {
    const { line, from } = S.dish;
    line.note = tidy(line.note, MAX.dish);
    if (!line.note) delete line.note;
    if (!from) put(line, $('sheet').querySelector('.show').firstElementChild);
    else { S.cart = S.cart.map((l) => (lineKey(l) === from ? line : l)).reduce(addLine, []); keep(); drawSide(); sound('add'); }
    $('sheet').close();
  },
  qty: (v, el) => {
    if (['wait', 'change'].includes(S.card)) return; // a machine is busy with this amount
    S.card = '';
    if (Number(el.dataset.by) > 0 && full(S.cart.find((l) => lineKey(l) === v))) return;
    S.cart = changeQty(S.cart, v, Number(el.dataset.by));
    keep();
    sound('tap');
    if (!S.cart.length && S.screen !== 'menu') return go('menu');
    if (S.screen === 'pay') drawFront(); // the amount, and the code that holds it
    drawSide();
  },
  see: () => go('order'),
  more: () => go('menu'),
  topay: (v) => {
    sound('tap');
    if ($('ask').open) $('ask').close();
    const unasked = friends(S.cart).find((n) => !S.allergy[S.group ? n : 1]);
    if (unasked && !S.bills) { if (S.group) S.who = unasked; S.back = 'order'; return go('allergy'); }
    const list = clashes(S.shop, S.cart, S.allergy);
    if (list.length && v !== 'sure' && !S.bills) {
      $('ask').innerHTML = clashHtml({ list, S, t, both });
      $('ask').classList.add('clashes');
      $('ask').showModal();
      return sound('no');
    }
    if (!S.bills && asksPlace(S)) return askPlace(true);
    if (S.bills || friends(S.cart).length < 2) return toPay();
    $('ask').innerHTML = payHow({ S, t, both, total: wallet.bill().due });
    $('ask').showModal();
  },
  askPlace: () => askPlace(false),
  place: (v) => {
    if (S.mode === 'dine_in') S.spot.table = v === '0' ? 0 : hasMap(S.set) ? v : Number(v); else S.spot.soon = Number(v);
    keep();
    $('ask').close();
    if (placing) return DO.topay('sure');
    sound('add');
    drawSide();
  },
  payAll: () => { $('ask').close(); toPay(); },
  /** Each friend pays for their own dishes, one after another, and gets a number of their own. */
  payApart: () => {
    $('ask').close();
    S.bills = { all: S.cart, who: 0, rest: friends(S.cart), first: 0 };
    nextBill();
  },
  group: () => { if (S.group) return; S.group = 2; S.who = 1; S.cart = S.cart.map((l) => ({ ...l, who: 1 })); keep(); drawSide(); sound('add'); },
  friend: (v) => { S.who = Number(v); keep(); sound('tap'); if (S.allergy[S.who]) draw(); else DO.allergy(); },
  addFriend: () => { S.group = Math.min(MAX_FRIENDS, S.group + 1); S.who = S.group; keep(); sound('add'); DO.allergy(); },
  alone: () => {
    S.group = 0;
    S.who = 1;
    S.cart = S.cart.map(({ who, ...l }) => l).reduce(addLine, []);
    const all = Object.values(S.allergy); // one order again: what anyone can't eat counts for all of it
    S.allergy = { 1: cleanAllergy({ ids: all.flatMap((a) => a.ids), other: [...new Set(all.map((a) => a.other).filter(Boolean))].join(', ') }) };
    keep();
    draw();
    sound('tap');
  },
  kids: () => { S.kids = !S.kids; drawFront(); sound('open'); },
  /** A tap on the kids' menu puts the small portion straight in the order. */
  kid: (v, el) => {
    const item = itemById(S.shop, v);
    const line = startLine(S.shop, item, true);
    if (full(line)) return;
    if (hits(S.shop, line, cantEat()).length) openDish({ item, line }); else put(line, el.firstElementChild);
  },
  back: () => { if (S.bills) { if (S.bills.first) return; S.cart = S.bills.all; S.bills = null; keep(); } go('order'); },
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
  again: () => { if (S.bills?.rest.length) return nextBill(); if (wanted()) goFull().then(hold); newCustomer(); }, // printing can end full screen by itself
  staff: () => { typing = false; staff.open(); },
};
document.addEventListener('click', (e) => {
  if (e.target === $('sheet')) return DO.close(); // tapped beside the sheet
  const el = e.target.closest('[data-do]');
  if (!el || el.disabled) return;
  fillAgain(el);
  const near = ['do', 'v', 'by', 'at'].filter((k) => el.dataset[k]).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  (DO[el.dataset.do] || staff.DO[el.dataset.do])?.(el.dataset.v, el);
  if (!el.isConnected && document.activeElement === document.body) document.querySelector(near)?.focus({ preventScroll: true }); // a redrawn button keeps the focus
});
document.addEventListener('input', (e) => { if (e.target.id === 'dishnote' && S.dish) S.dish.line.note = e.target.value; });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !['words', 'dishnote'].includes(e.target.id)) return;
  e.preventDefault();
  if (e.target.id === 'words') DO.wrote(); else e.target.blur(); // Enter puts the keyboard away
});
takeKeys($); // the number pads take a keyboard too

if (S.set.way === 'usb') findUsb().catch(() => {});
new Image().src = 'logo.png'; // ready before the first ticket prints
const first = S.cart.length ? 'menu' : 'start';
const back = starAnswer(location.search); // Star's app just came back: null when it didn't
history.replaceState({ screen: first }, '', location.pathname);
show(first);
if (PAGE === 'staff') staff.open(); // the code first, always
if (left && !wanted()) leftIt(false);
if (locked) ringStaff('call');
if (!away) { checkLink(); document.body.classList.toggle('lowpaper', isLow(S.set.roll)); }
// asked again while the page stays open: a link that comes later switches the member question on by itself
if (!away) setInterval(() => { if (!document.hidden && Date.now() - link.at > (link.crm === 'yes' ? 600000 : 60000)) checkLink(true).then(() => staff.sent()); }, 15000);
if (hasCode() === 'none') document.body.classList.add('nocode'); // the Staff button glows until a staff code is set
if (back !== null) fromStar(takeSent(), back);

// ---- the kiosk and the staff page can be open on one device, each in its own tab: they share what is kept there ----
function catchUp(e) {
  if (away || (e && e.key !== null && !['menu', 'orders', 'settings', 'pay'].some((k) => e.key === HERE + k))) return;
  const { menu, orders, settings, pay } = { menu: loadMenu(), orders: loadOrders(), settings: loadSettings(), pay: loadPay() };
  const moved = JSON.stringify([S.menu, S.set, S.pay]) !== JSON.stringify([menu, settings, pay]);
  Object.assign(S, { menu, orders, set: settings, pay });
  if (S.ticket) S.ticket = orders.find((o) => o.key === S.ticket.key) || S.ticket;
  if (moved && S.screen === 'start') { newPrices(); reprice(); draw(); } else if (moved && ['menu', 'order', 'pay'].includes(S.screen)) menuChanged();
  staff.sent();
}
addEventListener('storage', (e) => {
  if (!away && !knowsBranch()) location.reload(); // it was taken off this device in another tab
  else if (e.key === null || e.key.startsWith(HERE)) catchUp(e);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); });

// ---- the kiosk page has no staff button. Staff hold the shop's sign for two seconds, then key in their code. ----
if (PAGE === 'kiosk') {
  let held = 0;
  const off = () => clearTimeout(held);
  document.addEventListener('pointerdown', (e) => { off(); if (e.target.closest('.logo, .brand img, #hello') && !$('sheet').open && !$('ask').open) held = setTimeout(() => DO.staff(), 2000); });
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, off);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.logo, .brand, .hello')) e.preventDefault(); });
}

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

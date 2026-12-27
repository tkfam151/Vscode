// 🍜 classcode.net/pos: the screens of the TEST ticket machine for Mendowa. gate.js loads this file
// only for a signed-in owner.
// Eat here or takeaway → tap dishes → pretend to pay → ticket prints. No database, no payment service: the menu,
// the tickets and the settings stay on this device (store.js). Only a ticket ever leaves it, to the printer staff picked.
import { CATEGORIES, NOODLES, MAX_QTY, itemById, nameOf, unitPrice, choices, cartCount, cartTotal, addLine, changeQty, lineKey, usable, nextNumber, ticketLines, baht, esc } from './menu.js';
import { picture, ICONS, STEAM, CHOPSTICKS } from './art.js';
import { ticketHtml, printTicket, findUsb, TICKET_CSS } from './print.js';
import { starAnswer } from './printers.js';
import { loadMenu, loadSettings, saveSettings, loadOrders, saveOrders, loadVisit, saveVisit, takeSent, saveAnswer, hasCode } from './store.js';
import { T, LANGS, staffWords } from './words.js';
import { play } from './sound.js';
import { staffSide } from './staff.js';

const MONEY = [20, 50, 100, 500, 1000];
const IDLE = 75; // seconds with no touch before "Are you still there?"
const ASK = 15; // seconds to answer it
const NEXT = 40; // seconds a printed ticket stays on screen

// the page's frame, put in only now that the owner check has passed
const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'pos.css' });
await new Promise((ok) => { css.onload = css.onerror = ok; document.head.append(css); });
document.head.append(Object.assign(document.createElement('style'), { textContent: TICKET_CSS }), Object.assign(document.createElement('style'), { id: 'page-size' }));
document.title = 'Mendowa ticket machine (test)';
document.body.innerHTML = `<p class="test" id="test" role="note"></p>
<header class="top"><button class="brand" data-do="home"><img src="mark-light.png" alt="" width="292" height="292"><b>MENDOWA</b></button><div class="langs" id="langs" role="group" aria-label="Language"></div><button class="staffbtn" data-do="staff"></button></header>
<main>
  <section class="start" id="start"></section>
  <section class="shop"><div class="machine"><nav class="cats" id="cats"></nav><div id="menu"></div></div><aside class="order" id="order"></aside></section>
  <section class="pay" id="pay"></section>
  <section class="done" id="done"></section>
  <section class="staff" id="staff"></section>
</main>
<div class="bar" id="bar"></div><dialog class="sheet" id="sheet"></dialog><dialog class="ask" id="ask"></dialog><p class="toast" id="toast" role="status"></p><p class="sr" id="say" aria-live="polite"></p><div id="paper" aria-hidden="true"></div>`;

const $ = (id) => document.getElementById(id);
const visit = loadVisit();
const S = {
  screen: 'start', lang: T[visit.lang] ? visit.lang : 'en', mode: visit.mode === 'takeout' ? 'takeout' : 'dine_in',
  menu: loadMenu(), set: loadSettings(), orders: loadOrders(), cart: [], ticket: null, printed: '', wrong: '', way: 'cash', cash: 0, dish: null, staff: false,
};
S.cart = usable(S.menu, visit.cart);
const keep = () => saveVisit({ lang: S.lang, mode: S.mode, cart: S.cart });
const t = (k) => T[S.lang][k];
const also = () => (S.lang === 'ja' ? 'en' : 'ja'); // the second language on the big keys, as on machines in Japan
const both = (k) => `<b>${t(k)}</b><small lang="${also()}">${T[also()][k]}</small>`;
const sound = (name) => play(name, S.set.sound);
const say = (text) => { $('say').textContent = text; };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let toasting = 0;
const toast = (text) => { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toasting); toasting = setTimeout(() => $('toast').classList.remove('on'), 2600); };

// ---- moving between screens (the phone's back button goes back one screen) ----
function show(screen, fresh) {
  if ((screen === 'pay' && !S.cart.length) || (screen === 'ticket' && !S.ticket) || (screen === 'staff' && !S.staff)) screen = 'start';
  if (screen !== 'staff' && S.staff) lock();
  const moved = S.screen !== screen;
  S.screen = screen;
  document.body.dataset.screen = screen;
  if (screen === 'pay') S.cash = 0;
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

// ---- drawing ----
function draw() {
  document.documentElement.lang = S.lang;
  $('test').textContent = t('test');
  $('langs').innerHTML = Object.entries(LANGS).map(([k, name]) => `<button data-do="lang" data-v="${k}" lang="${k}" aria-pressed="${k === S.lang}">${name}</button>`).join('');
  document.querySelector('.staffbtn').innerHTML = `${ICONS.staff}<span>${t('staff')}</span>`;
  $('start').innerHTML = S.screen === 'start' ? `<div class="sign"><img src="logo.png" alt="Mendowa, the flow of craft" width="414" height="420"><p class="hello">${both('hello')}</p></div>
    <div class="front">${front().map((i) => `<i>${picture(i)}</i>`).join('')}${STEAM}</div>
    <div class="door"><button class="way eat" data-do="mode" data-v="dine_in">${ICONS.eat}<span>${both('dine_in')}</span></button><button class="way bag" data-do="mode" data-v="takeout">${ICONS.bag}<span>${both('takeout')}</span></button></div><p class="how">${t('start')}</p>` : '';
  drawMenu();
  drawPay();
  drawTicket();
  if (S.screen === 'staff') staff.draw();
}

/** The five bowls on the start screen: the menu's own ramen, the recommended one in the middle. */
function front() {
  const list = S.menu.items.filter((i) => i.cat === 'ramen' && !i.off).sort((a, b) => b.star - a.star).slice(0, 5);
  while (list.length < 5) list.push({ art: ['tonkotsu', 'shoyu', 'spicy', 'miso', 'shio'][list.length] });
  return [3, 1, 0, 2, 4].map((n) => list[n]);
}

const lampOf = (id) => cartCount(S.cart.filter((l) => l.id === id));
function drawMenu() {
  const shown = CATEGORIES.map((c) => [c, S.menu.items.filter((i) => i.cat === c.id)]).filter(([, items]) => items.length);
  $('cats').innerHTML = shown.map(([c]) => `<button class="${c.id}" data-do="cat" data-v="${c.id}"><b>${c[S.lang]}</b><small lang="${also()}">${c[also()]}</small></button>`).join('');
  $('menu').innerHTML = shown.map(([c, items]) => `<section class="${c.id}"><h2 id="cat-${c.id}">${c[S.lang]}</h2><div class="keys">${[...items].sort((a, b) => b.star - a.star).map((i) => `<button class="key" data-do="dish" data-v="${i.id}" ${i.off ? 'disabled' : ''}><span class="pic">${picture(i)}${c.id === 'ramen' && !i.photo ? CHOPSTICKS : ''}</span>
      <span class="plate"><span class="name">${esc(nameOf(i, S.lang))}</span>${i[also()] ? `<small lang="${also()}">${esc(i[also()])}</small>` : ''}<span class="price num">${baht(i.price)}</span></span>${i.off ? `<em>${t('soldout')}</em>` : i.star ? `<span class="flag">${both('star')}</span>` : ''}<span class="lamp num" hidden></span></button>`).join('')}</div></section>`).join('');
  markCat();
  drawOrder();
}

function drawOrder() {
  for (const el of document.querySelectorAll('.key')) {
    const n = lampOf(el.dataset.v);
    const lamp = el.querySelector('.lamp');
    if (n && lamp.textContent !== String(n) && !calm()) lamp.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], 260);
    lamp.hidden = !n;
    lamp.textContent = n || '';
  }
  const count = cartCount(S.cart);
  const total = baht(cartTotal(S.menu, S.cart));
  $('order').innerHTML = `<div class="where"><h2>${t('order')}</h2><button data-do="swap" aria-label="${t(S.mode)}. ${t('change')}">${ICONS[S.mode === 'dine_in' ? 'eat' : 'bag']}${t(S.mode)}</button></div>
    ${count ? `<ul class="lines">${S.cart.map((l) => {
      const i = itemById(S.menu, l.id);
      const extra = choices(S.menu, l, S.lang);
      const name = esc(nameOf(i, S.lang));
      const key = esc(lineKey(l));
      return `<li><i class="pic">${picture(i, l.extras)}</i><b>${name}</b><span class="num">${baht(l.qty * unitPrice(S.menu, l))}</span><small>${esc(extra)}</small>
        <div class="many"><button data-do="qty" data-by="-1" data-v="${key}" aria-label="${t('less')}: ${name}">−</button><output class="num">${l.qty}</output><button data-do="qty" data-by="1" data-v="${key}" aria-label="${t('plus')}: ${name}">+</button></div></li>`;
    }).join('')}</ul><div class="sum"><span>${t('total')}</span><span class="num">${total}</span></div><button class="go" data-do="topay">${t('topay')} <span class="num">${total}</span></button>` : `<p class="empty">${t('empty')}</p>`}
    <div class="under"><button class="quiet back" data-do="more">${t('more')}</button>${count ? `<button class="quiet" data-do="restart">${t('restart')}</button>` : ''}</div>`;
  $('bar').classList.toggle('on', count > 0);
  $('bar').innerHTML = `<button class="go" data-do="see"><span class="stack">${S.cart.slice(-3).map((l) => `<i>${picture(itemById(S.menu, l.id), l.extras)}</i>`).join('')}</span><span>${t('see')} (${count})</span><span class="num">${total}</span></button>`;
}

function drawPay() {
  if (S.screen !== 'pay') { $('pay').innerHTML = ''; return; }
  const total = cartTotal(S.menu, S.cart);
  const short = Math.max(0, total - S.cash);
  const way = S.way === 'cash'
    ? `<p class="hint">${t('cashHint')}</p><div class="cash">${MONEY.map((n) => `<button class="n${n}" data-do="money" data-v="${n}"><b class="num">${n}</b><small>TEST</small></button>`).join('')}</div>
       <div class="slot${short ? '' : ' ok'}" id="slot"><div><small>${t('inserted')}</small><b class="num">${baht(S.cash)}</b></div><div><small>${short ? t('left') : t('change2')}</small><b class="num">${baht(short || S.cash - total)}</b></div></div>
       <button class="go get" data-do="paid" ${short ? 'disabled' : ''}>${t('get')}</button>`
    : `<div class="fake ${S.way}"><b>TEST</b><span>${t(S.way === 'qr' ? 'fakeQr' : 'fakeCard')}</span><span>${t(S.way === 'qr' ? 'fakeQr2' : 'fakeCard2')}</span></div>
       <button class="go" data-do="paid">${t('pretend')} <span class="num">${baht(total)}</span></button>`;
  $('pay').innerHTML = `<div class="paybox"><div class="total"><h1>${t('payTitle')}</h1><span class="num">${baht(total)}</span></div><p class="hint">${t('payHint')}</p>
    <div class="ways">${['cash', 'qr', 'card'].map((w) => `<button data-do="way" data-v="${w}" aria-pressed="${w === S.way}">${both(w)}</button>`).join('')}</div>${way}
    <div class="under"><button class="quiet" data-do="back">${t('back')}</button>${S.way === 'cash' && S.cash ? `<button class="quiet" data-do="refund">${t('back$')}</button>` : ''}</div></div>`;
}

// S.printed: '' only on screen · 'going' · 'yes' it printed · 'unsure' nothing can tell us · 'no' it didn't, and S.wrong says why
function drawTicket() {
  const o = S.ticket;
  if (!o || S.screen !== 'ticket') { $('done').innerHTML = ''; return; }
  const head = { '': [t('show'), t('thanks')], going: [t('printing'), t('give')], yes: [t('take'), t('give')], unsure: [t('take'), t('give')], no: [t('noprint'), t('noprint2')] }[S.printed];
  $('done').innerHTML = `<div class="heads${S.printed === 'no' ? ' bad' : ''}"><h1 tabindex="-1">${head[0]}</h1><p>${head[1]}</p>${S.printed === 'no' && S.wrong ? `<p class="why">${t('staff')}: ${staffWords(S.lang)[S.wrong]}</p>` : ''}</div>
    <div class="out"><div class="mouth"><i></i></div><div class="feed"><article class="ticket">${ticketHtml(o)}</article></div></div>
    <div class="after">${S.printed === 'unsure' ? `<p class="nopaper">${t('nopaper')}</p>` : ''}${['', 'no'].includes(S.printed) ? `<button class="plain" data-do="print">${t(S.printed ? 'retry' : 'print')}</button>` : ''}<button class="go" data-do="again">${t('done')}</button><p id="next" class="hint"></p></div>`;
}

function drawSheet(fresh) {
  const { item, line } = S.dish;
  const other = item[also()];
  const offered = item.extras ? S.menu.extras.filter((e) => !e.off) : [];
  const was = $('sheet').querySelector('.pickers')?.scrollTop || 0;
  $('sheet').className = 'sheet build';
  $('sheet').setAttribute('aria-label', nameOf(item, S.lang));
  $('sheet').innerHTML = `<div class="stage"><button class="x" data-do="close" aria-label="${t('close')}">×</button><div class="big">${picture(item, line.extras, fresh)}</div><div><h2>${esc(nameOf(item, S.lang))}</h2>${other ? `<p lang="${also()}">${esc(other)}</p>` : ''}<p class="num">${baht(item.price)}</p></div></div>
    <div class="pickers">${item.noodles ? `<fieldset><legend>${t('noodles')}</legend><div class="picks">${NOODLES.map((c) => `<button data-do="noodles" data-v="${c.id}" aria-pressed="${line.noodles === c.id}">${c[S.lang]}</button>`).join('')}</div></fieldset>` : ''}
    ${offered.length ? `<fieldset><legend>${t('extras')}</legend><div class="picks many-of">${offered.map((e) => `<button data-do="extra" data-v="${e.id}" aria-pressed="${line.extras.includes(e.id)}"><span>${esc(nameOf(e, S.lang))}</span><span class="num">+${baht(e.price)}</span></button>`).join('')}</div></fieldset>` : ''}</div>
    <div class="foot"><div class="many"><button data-do="howmany" data-by="-1" aria-label="${t('less')}">−</button><output class="num">${line.qty}</output><button data-do="howmany" data-by="1" aria-label="${t('plus')}">+</button></div>
      <button class="go" data-do="add">${t('add')} <span class="num">${baht(line.qty * unitPrice(S.menu, line))}</span></button></div>`;
  $('sheet').querySelector('.pickers').scrollTop = was;
}

// ---- the dish flies into the order ----
function fly(from, art) {
  const to = [...document.querySelectorAll('#bar.on .stack i:last-child, #order .lines li:last-child .pic')].find((el) => el.offsetParent);
  if (calm() || !from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = Object.assign(document.createElement('div'), { className: 'ghost', innerHTML: art });
  ghost.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.width}px`;
  document.body.append(ghost);
  const x = b.left - a.left;
  const y = b.top - a.top;
  ghost.animate([{ transform: 'none' }, { transform: `translate(${x * 0.45}px,${y * 0.3 - 70}px) scale(.75) rotate(-12deg)`, offset: 0.45 }, { transform: `translate(${x}px,${y}px) scale(${b.width / a.width})`, opacity: 0.6 }],
    { duration: 520, easing: 'cubic-bezier(.4,0,.5,1)' }).finished.finally(() => ghost.remove());
}
const put = (line, from) => {
  const item = itemById(S.menu, line.id);
  const art = picture(item, line.extras);
  S.cart = addLine(S.cart, line);
  keep();
  drawOrder();
  fly(from, art);
  sound('add');
  say(t('added')(nameOf(item, S.lang)));
};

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
  S.way = 'cash';
  keep();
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
  const total = cartTotal(S.menu, S.cart);
  if (!S.cart.length || (S.way === 'cash' && S.cash < total)) return;
  const at = new Date();
  const day = at.toDateString();
  const today = S.orders.filter((x) => x.day === day);
  const o = { n: nextNumber(today, day), day, at: at.toISOString(), lang: S.lang, mode: S.mode, way: S.way, total, paid: S.way === 'cash' ? S.cash : total, lines: ticketLines(S.menu, S.cart), served: false, prints: 0 };
  S.orders = [o, ...today];
  saveOrders(S.orders);
  S.cart = [];
  keep();
  S.ticket = o;
  S.printed = S.set.auto ? 'going' : '';
  S.wrong = '';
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
  if ($('ask').open || quiet < IDLE || !['menu', 'order', 'pay'].includes(S.screen)) return;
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
const staff = staffSide({ S, $, sound, toast, paper, go, calm, onMenu: () => { S.cart = usable(S.menu, S.cart); keep(); } });
function lock() { S.staff = false; staff.close(); }

// ---- what each button does ----
const DO = {
  home: () => go('start'),
  here: () => $('ask').close(),
  restart: () => { if ($('ask').open) $('ask').close(); newCustomer(); },
  lang: (v) => { S.lang = v; keep(); $('done').classList.remove('fresh'); draw(); if (['yes', 'unsure'].includes(S.printed) && S.screen === 'ticket') countDown(); },
  mode: (v, el) => {
    S.mode = v;
    keep();
    sound('open');
    if (calm()) return go('menu');
    el.classList.add('lit');
    setTimeout(() => S.screen === 'start' && go('menu'), 320);
  },
  swap: () => { S.mode = S.mode === 'dine_in' ? 'takeout' : 'dine_in'; keep(); drawOrder(); },
  cat: (v) => $(`cat-${v}`).scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }),
  dish: (v, el) => {
    const item = itemById(S.menu, v);
    if (item.off) return;
    const line = { id: v, noodles: item.noodles ? 'normal' : '', extras: [], qty: 1 };
    if (!item.noodles && !(item.extras && S.menu.extras.some((e) => !e.off))) return put(line, el.querySelector('.pic > *'));
    S.dish = { item, line };
    drawSheet();
    $('sheet').showModal();
    sound('tap');
  },
  close: () => $('sheet').close(),
  noodles: (v) => { S.dish.line.noodles = v; drawSheet(); sound('tap'); },
  extra: (v) => {
    const { line } = S.dish;
    const on = !line.extras.includes(v);
    line.extras = on ? [...line.extras, v] : line.extras.filter((e) => e !== v);
    drawSheet(on ? v : '');
    sound(on ? 'top' : 'tap');
  },
  howmany: (v, el) => { S.dish.line.qty = Math.min(MAX_QTY, Math.max(1, S.dish.line.qty + Number(el.dataset.by))); drawSheet(); },
  add: () => {
    const from = $('sheet').querySelector('.big > *');
    put(S.dish.line, from);
    $('sheet').close();
  },
  qty: (v, el) => { S.cart = changeQty(S.cart, v, Number(el.dataset.by)); keep(); drawOrder(); sound('tap'); },
  see: () => go('order'),
  more: () => go('menu'),
  topay: () => go('pay'),
  back: () => go('order'),
  way: (v) => { S.way = v; S.cash = 0; drawPay(); sound('tap'); },
  money: (v, el) => {
    const a = el.getBoundingClientRect();
    const b = $('slot').getBoundingClientRect();
    const note = el.cloneNode(true);
    S.cash = Math.min(S.cash + Number(v), 99999);
    drawPay();
    sound('coin');
    if (calm()) return;
    note.className = 'note';
    note.removeAttribute('data-do');
    note.style.cssText += `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    document.body.append(note);
    note.animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top - a.top - a.height / 2}px) scaleX(1.05)`, offset: 0.7 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top - a.top - a.height / 2 + 8}px) scaleY(0)` }],
      { duration: 380, easing: 'ease-in' }).finished.finally(() => note.remove());
  },
  refund: () => { S.cash = 0; drawPay(); sound('coin'); },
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

// which part of the menu is on screen
function markCat() {
  const heads = [...document.querySelectorAll('#menu h2')];
  const on = heads.findLast((h) => h.getBoundingClientRect().top < innerHeight * 0.4) || heads[0];
  for (const b of $('cats').children) b.setAttribute('aria-current', `cat-${b.dataset.v}` === on?.id);
}
addEventListener('scroll', markCat, { passive: true });

if (S.set.way === 'usb') findUsb().catch(() => {});
new Image().src = 'logo.png'; // ready before the first ticket prints
const first = S.cart.length ? 'menu' : 'start';
const back = starAnswer(location.search); // Star's app just came back: null when it didn't
history.replaceState({ screen: first }, '', location.pathname);
show(first);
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

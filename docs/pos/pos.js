// 🍜 classcode.net/pos: the screens of the TEST ticket machine for Mendowa. gate.js loads this file
// only for a signed-in owner.
// Start → tap dishes → pretend to pay → ticket. No database, no payment service:
// the order and the last ticket stay on this device, and nothing is sent anywhere.
import { CATEGORIES, ITEMS, OPTIONS, MAX_QTY, itemById, firstPicks, pickedChoices, togglePick, unitPrice, cartCount, cartTotal, addLine, changeQty, lineKey, nextNumber, baht, picture } from './menu.js';

const T = {
  en: {
    test: 'TEST ONLY: payment is pretend and nothing is charged. Sample dishes and prices.',
    start: 'Where are you eating?', dine_in: 'Eat here', takeout: 'Takeaway', last: 'See my last ticket',
    order: 'Your order', empty: 'Tap a dish to start your order.', change: 'Change', more: 'Add more dishes', total: 'Total', see: 'See my order', topay: 'Go to payment',
    add: 'Add', close: 'Close', any: 'pick any', less: 'One less', plus: 'One more',
    payHint: 'This is a pretend payment. Pick a way to try.', cash: 'Cash', qr: 'QR code', card: 'Card',
    fakeQr: 'Not a real QR code', fakeQr2: 'A PromptPay code would show here.', fakeCard: 'Not a real card reader', fakeCard2: 'The customer would tap their card here.',
    pretend: 'Pretend to pay', cashHint: 'Tap the pretend money to put it in.', inserted: 'Money in', left: 'Still to pay', change2: 'Change', back$: 'Give the money back', get: 'Get my ticket', back: 'Back to my order',
    give: 'Give this ticket to our staff', given: 'Ticket collected', hold: 'Staff: press and hold to collect', print: 'Print', again: 'New order', added: (n) => `${n} added`,
  },
  th: {
    test: 'ทดสอบเท่านั้น: เป็นการจ่ายเงินสมมติ ไม่มีการเก็บเงินจริง เมนูและราคาเป็นตัวอย่าง',
    start: 'ทานที่ไหนดีคะ', dine_in: 'ทานที่ร้าน', takeout: 'กลับบ้าน', last: 'ดูตั๋วล่าสุดของฉัน',
    order: 'รายการของคุณ', empty: 'แตะเมนูเพื่อเริ่มสั่ง', change: 'เปลี่ยน', more: 'เพิ่มเมนูอื่น', total: 'รวม', see: 'ดูรายการ', topay: 'ไปจ่ายเงิน',
    add: 'เพิ่ม', close: 'ปิด', any: 'เลือกได้หลายอย่าง', less: 'ลดหนึ่ง', plus: 'เพิ่มหนึ่ง',
    payHint: 'นี่คือการจ่ายเงินสมมติ เลือกวิธีที่อยากลอง', cash: 'เงินสด', qr: 'คิวอาร์', card: 'บัตร',
    fakeQr: 'ไม่ใช่คิวอาร์จริง', fakeQr2: 'คิวอาร์พร้อมเพย์จะแสดงตรงนี้', fakeCard: 'ไม่ใช่เครื่องรับบัตรจริง', fakeCard2: 'ลูกค้าจะแตะบัตรตรงนี้',
    pretend: 'สมมติว่าจ่ายแล้ว', cashHint: 'แตะเงินสมมติเพื่อใส่เงิน', inserted: 'ใส่เงินแล้ว', left: 'ยังขาดอีก', change2: 'เงินทอน', back$: 'คืนเงิน', get: 'รับตั๋ว', back: 'กลับไปที่รายการ',
    give: 'ยื่นตั๋วนี้ให้พนักงาน', given: 'พนักงานรับตั๋วแล้ว', hold: 'พนักงาน: กดค้างเพื่อรับตั๋ว', print: 'พิมพ์', again: 'สั่งใหม่', added: (n) => `เพิ่ม ${n} แล้ว`,
  },
  ja: {
    test: 'テスト専用：お支払いは練習で、料金は発生しません。メニューと価格は見本です。',
    start: 'お召し上がり方法は？', dine_in: '店内', takeout: 'お持ち帰り', last: '前回の食券を見る',
    order: 'ご注文', empty: 'メニューを押してください。', change: '変更', more: '料理を追加', total: '合計', see: '注文を見る', topay: 'お支払いへ',
    add: '追加', close: '閉じる', any: '複数可', less: '1つ減らす', plus: '1つ増やす',
    payHint: 'これは練習用のお支払いです。方法を選んでください。', cash: '現金', qr: 'QRコード', card: 'カード',
    fakeQr: '本物のQRコードではありません', fakeQr2: 'ここにPromptPayのコードが出ます。', fakeCard: '本物のカード端末ではありません', fakeCard2: 'ここにカードをタッチします。',
    pretend: '支払ったことにする', cashHint: '練習用のお金を押して入れてください。', inserted: '投入金額', left: '不足', change2: 'おつり', back$: '返金する', get: '食券を受け取る', back: '注文に戻る',
    give: 'この食券をスタッフにお渡しください', given: '食券を回収しました', hold: 'スタッフ：長押しで回収', print: '印刷', again: '新しい注文', added: (n) => `${n}を追加しました`,
  },
};
const LANGS = { en: 'EN', th: 'ไทย', ja: '日本語' };
const MONEY = [[20, '#3f7a4c'], [50, '#2f62a3'], [100, '#a83232'], [500, '#6b4598'], [1000, '#7a5a3c']];
const EAT = '<svg viewBox="0 0 64 64" fill="none" stroke="#e3bf86" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 32h48c0 13-8 21-15 23H23C16 53 8 45 8 32zM30 32 52 8M37 32 58 14M16 25c0-4 5-4 5-9M26 24c0-4 4-4 4-8"/></svg>';
const TAKE = '<svg viewBox="0 0 64 64" fill="none" stroke="#e3bf86" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 22h38l4 34H9zM23 28v-8a9 9 0 0 1 18 0v8M24 42h16"/></svg>';

// the page's frame, put in only now that the owner check has passed
const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'pos.css' });
await new Promise((ok) => { css.onload = css.onerror = ok; document.head.append(css); });
document.title = 'Mendowa ticket machine (test)';
document.body.innerHTML = `<p class="test" id="test" role="note"></p>
<header class="top"><button class="brand" data-do="home"><img src="logo-mark.png" alt="" width="40" height="40"><b>MENDOWA</b></button><div class="langs" id="langs" role="group" aria-label="Language"></div></header>
<main>
  <section class="start" id="start"></section>
  <section class="shop"><div class="machine"><nav class="cats" id="cats"></nav><div id="menu"></div></div><aside class="order" id="order"></aside></section>
  <section class="pay" id="pay"></section>
  <section class="done" id="done"></section>
</main>
<div class="bar" id="bar"></div><dialog class="sheet" id="sheet"></dialog><p class="sr" id="say" aria-live="polite"></p>`;

const $ = (id) => document.getElementById(id);
const read = (store, key) => { try { return JSON.parse(store().getItem(key)); } catch { return null; } };
const write = (store, key, v) => { try { store().setItem(key, JSON.stringify(v)); } catch { /* private browsing: just not remembered */ } };
const session = () => sessionStorage;
const local = () => localStorage;
const KEY = 'mendowa-pos-test';

const kept = read(session, KEY) || {};
const S = {
  screen: 'start', lang: T[kept.lang] ? kept.lang : 'en', mode: kept.mode === 'takeout' ? 'takeout' : 'dine_in',
  cart: (Array.isArray(kept.cart) ? kept.cart : []).filter((l) => itemById(l.id) && Array.isArray(l.picks) && l.qty > 0),
  ticket: read(local, KEY), way: 'cash', cash: 0, dish: null,
};
if (!(S.ticket?.lines || []).every?.((l) => itemById(l.id)) || !S.ticket?.lines) S.ticket = null;
const keep = () => write(session, KEY, { lang: S.lang, mode: S.mode, cart: S.cart });
const t = (k) => T[S.lang][k];
const say = (text) => { $('say').textContent = text; };
const also = (i) => (S.lang === 'en' ? i.th : i.en);
const choiceText = (item, picks, lang) => pickedChoices(item, picks).map((c) => (OPTIONS[c.group].many ? '+' : '') + (lang === 'en' && c.group === 'noodles' ? `${c.en} noodles` : c[lang])).join(', ');

// ---- moving between screens (the phone's back button goes back one screen) ----
function show(screen, fresh) {
  if ((screen === 'pay' && !S.cart.length) || (screen === 'ticket' && !S.ticket)) screen = 'start';
  const moved = S.screen !== screen;
  S.screen = screen;
  document.body.dataset.screen = screen;
  if (screen === 'pay') S.cash = 0;
  $('done').classList.toggle('fresh', !!fresh);
  draw();
  if (moved) scrollTo(0, 0);
}
function go(screen, fresh) {
  if (S.screen !== screen) history.pushState({ screen }, '');
  show(screen, fresh);
}
addEventListener('popstate', (e) => {
  if ($('sheet').open) $('sheet').close();
  show(e.state?.screen || 'start');
});

// ---- drawing ----
function draw() {
  document.documentElement.lang = S.lang;
  $('test').textContent = t('test');
  $('langs').innerHTML = Object.entries(LANGS).map(([k, name]) => `<button data-do="lang" data-v="${k}" lang="${k}" aria-pressed="${k === S.lang}">${name}</button>`).join('');
  $('start').innerHTML = `<img src="logo.png" alt="Mendowa, the flow of craft" width="414" height="420"><h1>${t('start')}</h1>
    <div class="modes"><button data-do="mode" data-v="dine_in">${EAT}${t('dine_in')}</button><button data-do="mode" data-v="takeout">${TAKE}${t('takeout')}</button></div>
    ${S.ticket ? `<button class="plain" data-do="last">${t('last')} (${ticketNo(S.ticket)})</button>` : ''}`;
  $('cats').innerHTML = CATEGORIES.map((c) => `<button data-do="cat" data-v="${c.id}">${c[S.lang]}</button>`).join('');
  $('menu').innerHTML = CATEGORIES.map((c) => `<h2 id="cat-${c.id}">${c[S.lang]}</h2><div class="keys">${ITEMS.filter((i) => i.cat === c.id).map((i) =>
    `<button class="key" data-do="dish" data-v="${i.id}">${picture(i.id)}<span class="name">${i[S.lang]}</span><span class="also" lang="${S.lang === 'en' ? 'th' : 'en'}">${also(i)}</span><span class="price num">${baht(i.price)}</span><span class="lamp num" hidden></span></button>`).join('')}</div>`).join('');
  markCat();
  drawOrder();
  drawPay();
  drawTicket();
}

function drawOrder() {
  for (const el of document.querySelectorAll('.key')) {
    const n = cartCount(S.cart.filter((l) => l.id === el.dataset.v));
    const lamp = el.querySelector('.lamp');
    lamp.hidden = !n;
    lamp.textContent = n || '';
  }
  const count = cartCount(S.cart);
  const total = baht(cartTotal(S.cart));
  $('order').innerHTML = `<h2>${t('order')}</h2>
    <div class="where"><span>${t(S.mode)}</span><button data-do="swap">${t('change')}</button></div>
    ${count ? `<ul class="lines">${S.cart.map((l) => {
      const i = itemById(l.id);
      const extra = choiceText(i, l.picks, S.lang);
      return `<li><div><b>${i[S.lang]}</b>${extra ? `<small>${extra}</small>` : ''}</div><span class="num">${baht(l.qty * unitPrice(i, l.picks))}</span>
        <div class="qty"><button data-do="qty" data-by="-1" data-v="${lineKey(l)}" aria-label="${t('less')}: ${i[S.lang]}">−</button><output class="num">${l.qty}</output><button data-do="qty" data-by="1" data-v="${lineKey(l)}" aria-label="${t('plus')}: ${i[S.lang]}">+</button></div></li>`;
    }).join('')}</ul><div class="sum"><span>${t('total')}</span><span class="num">${total}</span></div><button class="go" data-do="topay">${t('topay')}</button>` : `<p class="empty">${t('empty')}</p>`}
    <button class="plain back" data-do="more">${t('more')}</button>`;
  $('bar').classList.toggle('on', count > 0);
  $('bar').innerHTML = `<button class="go" data-do="see"><span>${t('see')} (${count})</span><span class="num">${total}</span></button>`;
}

function drawPay() {
  const total = cartTotal(S.cart);
  const short = Math.max(0, total - S.cash);
  const way = S.way === 'cash'
    ? `<p class="hint">${t('cashHint')}</p><div class="cash">${MONEY.map(([n, color]) => `<button data-do="money" data-v="${n}" style="background:${color}">${baht(n)}</button>`).join('')}</div>
       <div class="slot"><span>${t('inserted')}</span><span class="num">${baht(S.cash)}</span><span>${short ? t('left') : t('change2')}</span><span class="num">${baht(short || S.cash - total)}</span></div>
       <button class="go" data-do="paid" ${short ? 'disabled' : ''}>${t('get')}</button>${S.cash ? `<button class="plain" data-do="refund">${t('back$')}</button>` : ''}`
    : `<div class="fake"><b>TEST</b><span>${t(S.way === 'qr' ? 'fakeQr' : 'fakeCard')}</span><span>${t(S.way === 'qr' ? 'fakeQr2' : 'fakeCard2')}</span></div>
       <button class="go" data-do="paid">${t('pretend')} <span class="num">${baht(total)}</span></button>`;
  $('pay').innerHTML = `<div class="paybox"><div class="total"><span>${t('total')}</span><span class="num">${baht(total)}</span></div><p class="hint">${t('payHint')}</p>
    <div class="ways">${['cash', 'qr', 'card'].map((w) => `<button data-do="way" data-v="${w}" aria-pressed="${w === S.way}">${t(w)}</button>`).join('')}</div>${way}
    <button class="plain" data-do="back">${t('back')}</button></div>`;
}

const ticketNo = (k) => String(k.n).padStart(3, '0');

// The ticket is for staff, so it is always in English and Thai, whatever language the customer picked.
function drawTicket() {
  const k = S.ticket;
  if (!k) { $('done').innerHTML = ''; return; }
  const both = (key) => `${T.en[key]} / ${T.th[key]}`;
  const when = new Date(k.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('done').innerHTML = `<h1 tabindex="-1">${t(k.collected ? 'given' : 'give')}</h1>
    <div class="out"><div class="mouth"></div><div class="feed"><article class="ticket" lang="en">
      <img src="logo.png" alt="Mendowa" width="414" height="420">
      <p class="t-test">TEST TICKET: NOT PAID<br><span lang="th">ตั๋วทดสอบ ไม่มีการจ่ายเงินจริง</span></p>
      <p class="t-no num">${ticketNo(k)}</p><p class="t-mode">${both(k.mode)}</p>
      <ul>${k.lines.map((l) => {
        const i = itemById(l.id);
        const en = choiceText(i, l.picks, 'en');
        return `<li><b class="num">${l.qty}×</b><div><b>${i.en}</b><small lang="th">${i.th}</small>${en ? `<small>${en}</small><small lang="th">${choiceText(i, l.picks, 'th')}</small>` : ''}</div><span class="num">${baht(l.qty * l.each)}</span></li>`;
      }).join('')}</ul>
      <p class="t-sum"><span>${both('total')}</span><span class="num">${baht(k.total)}</span></p>
      <p class="t-small"><span>Pretend ${T.en[k.way].replace(/^C/, 'c')}</span><span class="num">${baht(k.paid)}</span></p>
      ${k.way === 'cash' ? `<p class="t-small"><span>${both('change2')}</span><span class="num">${baht(k.paid - k.total)}</span></p>` : ''}
      <p class="t-small"><span>${when}</span><span>classcode.net/pos</span></p>
      ${k.collected ? '<p class="stamp">COLLECTED<br><span lang="th">รับแล้ว</span></p>' : ''}
    </article></div></div>
    <div class="after">${k.collected ? '' : `<button class="go hold" id="hold"><span>${t('hold')}</span></button>`}
      <div class="two"><button class="plain" data-do="print">${t('print')}</button><button class="plain" data-do="again">${t('again')}</button></div></div>`;
}

function drawSheet() {
  const { item, picks, qty } = S.dish;
  $('sheet').setAttribute('aria-label', item[S.lang]);
  $('sheet').innerHTML = `<div class="head">${picture(item.id)}<div><h2>${item[S.lang]}</h2><p>${also(item)}</p><p class="num">${baht(item.price)}</p></div><button class="x" data-do="close" aria-label="${t('close')}">×</button></div>
    ${item.options.map((g) => `<fieldset><legend>${OPTIONS[g][S.lang]}${OPTIONS[g].many ? ` (${t('any')})` : ''}</legend><div class="picks ${OPTIONS[g].many ? 'many-of' : ''}">${OPTIONS[g].choices.map((c) =>
      `<button data-do="pick" data-g="${g}" data-v="${c.id}" aria-pressed="${picks.includes(`${g}.${c.id}`)}"><span>${c[S.lang]}</span>${c.add ? `<span class="num">+${baht(c.add)}</span>` : ''}</button>`).join('')}</div></fieldset>`).join('')}
    <div class="foot"><div class="many"><button data-do="howmany" data-by="-1" aria-label="${t('less')}">−</button><output class="num">${qty}</output><button data-do="howmany" data-by="1" aria-label="${t('plus')}">+</button></div>
      <button class="go" data-do="add">${t('add')} <span class="num">${baht(qty * unitPrice(item, picks))}</span></button></div>`;
}

// ---- what each button does ----
const put = (id, picks, qty) => {
  S.cart = addLine(S.cart, id, picks, qty);
  keep();
  drawOrder();
  say(t('added')(itemById(id)[S.lang]));
};
const DO = {
  home: () => go('start'),
  lang: (v) => { S.lang = v; keep(); $('done').classList.remove('fresh'); draw(); },
  mode: (v) => { S.mode = v; keep(); go('menu'); },
  swap: () => { S.mode = S.mode === 'dine_in' ? 'takeout' : 'dine_in'; keep(); drawOrder(); },
  last: () => go('ticket'),
  cat: (v) => $(`cat-${v}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
  dish: (v) => {
    const item = itemById(v);
    if (!item.options) return put(v, [], 1);
    S.dish = { item, picks: firstPicks(item), qty: 1 };
    drawSheet();
    $('sheet').showModal();
  },
  close: () => $('sheet').close(),
  pick: (v, el) => { S.dish.picks = togglePick(S.dish.picks, el.dataset.g, v); drawSheet(); },
  howmany: (v, el) => { S.dish.qty = Math.min(MAX_QTY, Math.max(1, S.dish.qty + Number(el.dataset.by))); drawSheet(); },
  add: () => { put(S.dish.item.id, S.dish.picks, S.dish.qty); $('sheet').close(); },
  qty: (v, el) => { S.cart = changeQty(S.cart, v, Number(el.dataset.by)); keep(); drawOrder(); },
  see: () => go('order'),
  more: () => go('menu'),
  topay: () => go('pay'),
  back: () => go('order'),
  way: (v) => { S.way = v; S.cash = 0; drawPay(); },
  money: (v) => { S.cash = Math.min(S.cash + Number(v), 99999); drawPay(); },
  refund: () => { S.cash = 0; drawPay(); },
  paid: () => {
    const total = cartTotal(S.cart);
    if (!S.cart.length || (S.way === 'cash' && S.cash < total)) return;
    const at = new Date();
    const day = at.toDateString();
    S.ticket = { n: nextNumber(S.ticket, day), day, at: at.toISOString(), mode: S.mode, way: S.way, total, paid: S.way === 'cash' ? S.cash : total, collected: false,
      lines: S.cart.map((l) => ({ ...l, each: unitPrice(itemById(l.id), l.picks) })) };
    S.cart = [];
    write(local, KEY, S.ticket);
    keep();
    go('ticket', true);
    $('done').querySelector('h1').focus({ preventScroll: true });
  },
  print: () => print(),
  again: () => go('start'),
};
document.addEventListener('click', (e) => {
  if (e.target === $('sheet')) return $('sheet').close(); // tapped beside the sheet
  const el = e.target.closest('[data-do]');
  if (!el) return;
  const spot = `[data-do="${el.dataset.do}"]${el.dataset.v ? `[data-v="${CSS.escape(el.dataset.v)}"]` : ''}${el.dataset.by ? `[data-by="${el.dataset.by}"]` : ''}`;
  DO[el.dataset.do](el.dataset.v, el);
  if (!el.isConnected && !$('done').contains(document.activeElement)) document.querySelector(spot)?.focus({ preventScroll: true }); // a redrawn button keeps the focus
});

// Staff collect a ticket by holding the button, so a customer's stray tap can't use it up.
let holding = 0;
const collect = () => {
  if (!S.ticket) return;
  S.ticket.collected = true;
  write(local, KEY, S.ticket);
  $('done').classList.remove('fresh');
  drawTicket();
  say(t('given'));
};
const letGo = () => { clearTimeout(holding); $('hold')?.classList.remove('down'); };
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('#hold');
  if (!b) return;
  b.classList.add('down');
  holding = setTimeout(collect, 900);
});
for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, letGo);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('#hold')) e.preventDefault(); });
document.addEventListener('click', (e) => { if (e.detail === 0 && e.target.closest('#hold')) collect(); }); // keyboard and screen readers

// which part of the menu is on screen
function markCat() {
  let on = CATEGORIES[0].id;
  for (const c of CATEGORIES) if ($(`cat-${c.id}`).getBoundingClientRect().top < innerHeight * 0.4) on = c.id;
  for (const b of $('cats').children) b.setAttribute('aria-current', b.dataset.v === on);
}
addEventListener('scroll', markCat, { passive: true });

history.replaceState({ screen: S.cart.length ? 'menu' : 'start' }, '');
show(S.cart.length ? 'menu' : 'start');

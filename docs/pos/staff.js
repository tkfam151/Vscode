// 🔑 classcode.net/pos: the staff side, behind a 4-digit code because customers use the same screen.
// Staff edit dish types, dishes, prices, photos and extras, mark things sold out, see today's tickets, confirm real
// payments, print a ticket again, and pick and connect the printer. The Payment tab asks for the admin's own code
// (admin.js). Everything is kept on this device (store.js).
import { backend } from '../js/backend.js';
import { KAEDAMA, TODAY, newToday, shopDay, newKaedama, dishesAt, MAX_PRICE, MAX_TYPES, MAX_OUTS, PICS, THINGS, startLine, ticketLines, clean, cleanOut, gone, sell, cleanType, cleanDeal, cleanMenu, moveType, dropType, SAMPLE, sampleMenu, itemById, nameOf, baht, esc, asPicked, sizesOf } from './menu.js';
import { ICONS, tile, picture } from './art.js';
import { holdNames } from './asks.js';
import { allergyCells, hitCells, shot, signCells, typedCell } from './look.js';
import { signSvg } from './signs.js';
import { canFull, fromHome, goFull, isFull, leaveFull } from './full.js';
import { byHand, canInstall, install } from './app.js';
import { printTicket, connectUsb, findUsb } from './print.js';
import { BRANDS, brandById, canWay, canAskNetwork, cleanHost, deviceKind } from './printers.js';
import { shopName, saveMenu, saveSettings, saveOrders, loadDays, savePay, STARTER, hasCode, setCode, checkCode, checkStaff, clearCode, codeWait, loadTeam, taken, saveDesk, loadOpening, saveOpening } from './store.js';
import { pad } from './member.js';
import { link, waiting } from './link.js';
import { adminSide } from './admin.js';
import { teamSide } from './team.js';
import { offersSide } from './offers.js';
import { salesHtml } from './sales.js';
import { screensHtml } from './screens.js';
import { isLate, minutesOld } from './wait.js';
import { isLow, lowBar, newRoll, rollHtml } from './paper.js';
import { checks, openingHtml, ticksOf } from './opening.js';
import { MAX_TABLES, cleanTables, placeMark } from './place.js';
import { hasMap, whereHtml } from './map.js';
import { menuDiff, menuPatch } from './desk.js';
import { BRANCH, GUIDE, KIOSK, STAFF } from './page.js';
import { play } from './sound.js';
import { staffWords } from './words.js';

export function staffSide({ S, $, sound, toast, paper, go, send, screens, lowPaper, onVoid, onFree, redraw, onMenu, page = 'all', away = false, remote = () => null }) {
  const lang = () => S.set.lang || (S.lang === 'th' ? 'th' : 'en'); // staff choose their own language, apart from the customers'
  const w = (k) => staffWords(lang())[k];
  // the staff page of another device shows what the ticket machine has; its printer, payment and settings stay there
  const TABS = away ? ['orders', 'dishes', 'offers', 'extras', 'sales', 'kiosk'] : page === 'staff' ? ['orders', 'dishes', 'offers', 'extras', 'sales', 'screens', 'printer', 'payment', 'admin', 'settings'] : ['dishes', 'offers', 'extras', 'orders', 'sales', 'screens', 'printer', 'payment', 'admin', 'settings'];
  const TAB_ICON = { orders: 'ticket', dishes: 'eat', offers: 'tag', extras: 'half', sales: 'bars', screens: 'tv', printer: 'window', payment: 'cash', admin: 'people', settings: 'gear', kiosk: 'app' }; // for who can't read the words
  const first = TABS[0];
  let tab = first;
  let code = null; // { which: '' | 'admin' | 'boss' | 'person', step: 'ask' | 'word' | 'new' | 'again' | 'forgot', typed, first, note, star, num, many, then, person }
  let pick = null; // choosing a printer: { brand, way, host, busy, note, good }
  let edit = null; // { kind: 'dish' | 'extra' | 'type' | 'deal', x, isNew }
  let sure = ''; // a button that needs a second tap
  const soldOut = (i) => gone(S.menu, i);
  const offers = offersSide({ S, w, lang, soldOut, toggle: (...a) => toggle(...a) });
  let range = 1; // the Sales tab: how many days, and the hour that was tapped
  let hour = -1;
  const today = () => S.orders.filter((o) => o.day === new Date().toDateString());

  // ---- the codes: the staff side's, the Payment tab's, the Admin tab's, and one for each member of staff ----
  const WORDS = { '': 'code', admin: 'adm', boss: 'bos', person: 'per' };
  function drawCode() {
    const { which, step, typed, note, star, many, then, person } = code;
    const wait = Math.ceil(codeWait(which) / 1000);
    const k = WORDS[which];
    const [head, more] = {
      ask: then && !which ? [w('unAsk'), w('unAsk2')] : [w(`${k}Ask`), w(`${k}Ask2`)],
      word: [w('codeWord'), w('codeWord2')],
      new: [which === 'person' ? w('perNew')(esc(person.name)) : w(`${k}New`), w(`${k}New2`)],
      again: [which === 'person' ? w('perNew')(esc(person.name)) : w(`${k}New`), w('codeAgain')],
      forgot: [w('forgot'), which ? w(`${k}Forgot2`) : `${w('forgot2')}${loadTeam().length ? ` ${w('perForgot')}` : ''}`],
    }[step];
    const told = `<p class="${many && !note ? 'who' : 'bad'}" role="alert">${wait && ['ask', 'word'].includes(step) ? w('codeWait')(wait) : note || (many ? w('codeWho') : '')}</p>`;
    const stars = step === 'ask' && !which && loadTeam().length > 0;
    $('sheet').className = 'sheet code';
    $('sheet').setAttribute('aria-label', head);
    $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${w('cancel')}">×</button><h2>${head}</h2><p>${more}</p>${{
      forgot: () => `${told}<button class="go" data-do="codeReset">${w('forgotGo')}</button><button class="quiet" data-do="codeBack">${w('cancel')}</button>`,
      word: () => `<form id="codeform" novalidate><input id="code" aria-label="${head}" maxlength="40" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false">${told}<button class="go">${w('codeNext')}</button></form>`,
    }[step]?.() || `<div class="dots" role="status" aria-label="${typed.length} / 4">${[0, 1, 2, 3].map((n) => `<i class="${n < typed.length ? 'on' : ''}"></i>`).join('')}${star || many ? `<b class="${star ? 'on' : ''}">★</b>` : ''}</div>${told}${pad(w('codeErase'), '', stars)}`}${['ask', 'word'].includes(step) ? `<button class="quiet" data-do="forgot">${w('forgot')}</button>` : ''}`;
    $('sheet').classList.toggle('askwho', !!many);
    $('code')?.focus();
  }
  const askCode = (step, which = '', more = {}) => { code = { which, step, typed: '', first: '', note: '', ...more }; if (!$('sheet').open) $('sheet').showModal(); drawCode(); };
  /** The code asked for before the staff side, the Payment tab or the Admin tab opens: the first time, a new one is chosen. The Admin tab has one to start with. */
  const door = (which) => askCode(which === 'boss' ? 'ask' : { none: 'new', word: 'word', four: 'ask' }[hasCode(which)], which);
  function enter(who) {
    const { which, then } = code;
    $('sheet').close();
    if (then) return then(who);
    if (which === 'admin') { admin.enter(); tab = 'payment'; return draw(); }
    if (which === 'boss') { team.enter(); tab = 'admin'; return draw(); }
    S.staff = true;
    S.who = who?.name || ''; // whose code it was: their name goes on the money they take
    tab = first;
    go('staff');
  }
  async function digit(d) {
    if (!code) return;
    // after the four digits: who it is, when two people have the same ones
    if (code.typed.length === 4 && (code.star || code.many)) { if (d === '0') return; code.num = Number(d); sound('tap'); if (!code.busy) tryCode(code.typed); return; }
    if (code.busy || code.typed.length > 3) return;
    code.typed += d;
    code.note = '';
    sound('tap');
    drawCode();
    if (code.typed.length === 4) tryCode(code.typed);
  }
  /** The star: the number of the person comes next. */
  function star() {
    if (!code || code.typed.length < 4) return;
    code.star = true;
    sound('tap');
    drawCode();
  }
  function erase() {
    if (!code || code.busy) return;
    if (code.star) { code.star = false; return drawCode(); }
    code.many = false;
    code.typed = code.typed.slice(0, -1);
    drawCode();
  }
  async function tryCode(typed) {
    const now = code;
    const { which } = now;
    const again = (step, note, more) => { if (code !== now) return; Object.assign(now, { step, note, typed: '', busy: false, star: false, many: false, num: 0, ...more }); if (note) sound('no'); drawCode(); };
    now.busy = true;
    if (now.step === 'ask' || now.step === 'word') {
      if (codeWait(which)) return again(now.step, '');
      if (!which && now.step === 'ask') {
        let who = await checkStaff(typed, now.num);
        if (code !== now) return;
        if (who === 'who' && now.num) who = await checkStaff(typed, now.num); // the number came while the digits were looked at
        if (code !== now) return;
        if (who === 'who') { Object.assign(now, { busy: false, many: true, note: '' }); return drawCode(); }
        return who ? enter(who) : again('ask', w('codeBad'));
      }
      const ok = which === 'boss' && hasCode('boss') === 'none' ? typed === STARTER : await checkCode(typed, which);
      if (code !== now) return;
      if (!ok) return again(now.step, w('codeBad'));
      return now.step === 'ask' ? enter() : again('new', '');
    }
    if (now.step === 'new') {
      const no = await taken(typed, which); // every code here opens one thing only
      if (code !== now) return;
      return no ? again('new', w(no === 'wait' ? 'codeLater' : 'codeSame')) : again('again', '', { first: typed });
    }
    if (typed !== now.first) return again('new', w('codeDiff'), { first: '' });
    if (which === 'person') { code = null; return team.saved(now.person, typed); }
    await setCode(typed, which);
    if (code !== now) return;
    document.body.classList.remove('nocode');
    if ({ '': !S.staff, admin: !admin.inside(), boss: !team.inside() }[which]) return enter();
    $('sheet').close();
    toast(w('saved'));
    draw();
  }
  // the wait after too many tries counts down
  setInterval(() => {
    if (!['ask', 'word'].includes(code?.step) || !$('sheet').open) return;
    const wait = Math.ceil(codeWait(code.which) / 1000);
    if (wait || code.waited) $('sheet').querySelector('.bad').textContent = wait ? w('codeWait')(wait) : '';
    code.waited = wait > 0;
  }, 1000);
  $('sheet').addEventListener('close', () => { team.closed(); code = null; edit = null; sure = ''; });

  // ---- before the shop opens ----
  let openUp = false;
  const opening = () => checks({ menu: S.menu, set: S.set, pay: S.pay, pos: BRANCH ? '' : link.pos, kitchen: screens.here().some((x) => x.kind === 'kitchen') });

  // ---- the tabs ----
  function draw() {
    if (!S.staff) return;
    const shop = shopName();
    const tabs = TABS;
    const call = remote()?.call;
    const lost = away && !!remote()?.heard && remote().lost();
    const list = S.orders.filter((o) => o.state === 'wait').length;
    $('staff').lang = lang();
    $('staff').innerHTML = `<div class="stafftop"><p class="house"><img src="logo-mark.png" alt="" width="300" height="300"><b>MENDOWA${shop ? `<small>${esc(shop)}</small>` : ''}</b></p><nav class="tabs">${tabs.map((k) => `<button data-do="tab" data-v="${k}" aria-current="${k === tab}">${ICONS[TAB_ICON[k]]}<span>${w(k)}</span>${k === 'orders' && list ? `<i class="num">${list}</i>` : ''}</button>`).join('')}</nav><div class="slang" role="group" aria-label="Language">${[['en', 'EN'], ['th', 'ไทย']].map(([k, name]) => `<button data-do="staffLang" data-v="${k}" lang="${k}" aria-pressed="${k === lang()}">${name}</button>`).join('')}</div><button class="go small" data-do="lock">${w('lock')}</button></div>
      ${call ? `<p class="callbar" role="alert">${ICONS[call.why === 'left' ? 'shut' : 'bell']}<span>${w(call.why === 'left' ? 'k_left' : 'k_call')}</span><button data-do="coming">${w('k_coming')}</button></p>` : lost ? `<p class="callbar lost" role="alert">${w('k_lost')}</p>` : ''}${!away && S.set.shut ? `<p class="callbar lost" role="status"><span>${w('shutIs')}</span><button data-do="shut">${w('openNow')}</button></p>` : ''}${!away && isLow(S.set.roll) ? lowBar(w, true) : ''}${away ? '' : openingHtml({ list: opening(), ticks: ticksOf(loadOpening()), open: openUp, w: (k, n) => { const x = w(k); return typeof x === 'function' ? x(n) : x; } })}<div class="stafftab">${away && !remote()?.heard && tab !== 'kiosk' ? `<p class="empty">${w('k_wait')}</p>` : { kiosk: kioskTab, dishes, offers: offers.html, extras, orders, sales, screens: () => screensHtml({ S, w, here: screens.here, oneOf, onOff, sure: sure === 'room' }), printer, payment: admin.html, admin: team.html, settings }[tab]()}</div>`;
    // on a phone the tabs are one long row: keep the open one in view
    const nav = $('staff').querySelector('.tabs');
    const on = nav.querySelector('[aria-current="true"]');
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }
  /** On another device: which machine this page looks after, and how it is. */
  function kioskTab() {
    const r = remote();
    const ok = !!r?.heard && !r.lost();
    const row = (name, state) => `<div class="linkrow"><div><b>${name}</b></div><b class="${{ yes: 'good', away: 'bad' }[state] || 'hint'}">${w({ yes: 'linkYes', no: 'linkNo', away: 'linkAway' }[state] || 'linkWait')}</b></div>`;
    return `<div class="panel"><h3>${w('deskHead')}</h3><p>${ok ? `<b class="good">${w('connected')}</b>` : `<b class="${r?.heard ? 'bad' : 'hint'}">${w(r?.heard ? 'k_lost' : 'k_wait')}</b>`}</p>${ok ? `<p>${w(r.live ? 'testOff' : 'testOn')}</p>${row('Lumen POS', r.links.pos)}${row('CRM', r.links.crm)}` : ''}<p class="hint">${w('deskKeeps')}</p></div>
      <div class="panel"><div class="inline"><button class="plain" data-do="newCode">${w('newCode')}</button><button class="quiet bad" data-do="unlinkDesk">${w(sure === 'desk' ? 'deskOff2' : 'deskOff')}</button></div></div>`;
  }
  const toggle = (what, x, [on, off] = ['on', 'off']) => `<button class="switch" role="switch" data-do="${what}" data-v="${x.id}" aria-checked="${!x.off}" aria-label="${esc(x.en)}"><i></i><span>${w(x.off ? off : on)}</span></button>`;
  const also = (x) => esc([x.en, x.th].filter((n) => n && n !== nameOf(x, lang())).join(' · '));
  /** The dish's tile, as customers see it. */
  const mini = (i) => `<i class="mini tile">${tile(i, lang())}</i>`;
  const thumb = (i) => `<i class="thumb">${picture(i)}</i>`;
  const dishes = () => `<div class="inline adds"><button class="plain" data-do="newDish">+ ${w('addDish')}</button>${S.menu.cats.length < MAX_TYPES ? `<button class="plain" data-do="newType">+ ${w('addType')}</button>` : `<span class="hint">${w('typesFull')}</span>`}</div>${S.menu.cats.map((c, n, all) => {
    const items = dishesAt(S.menu, c.id);
    return `<div class="typehead ${c.off ? 'off' : ''}"><h2>${esc(nameOf(c, lang()))}${c.off ? ` <small>${w('typeHidden')}</small>` : ''}</h2><button class="plain" data-do="typeUp" data-v="${c.id}" aria-label="${w('up')}: ${esc(c.en)}" ${n ? '' : 'disabled'}>↑</button><button class="plain" data-do="typeDown" data-v="${c.id}" aria-label="${w('down')}: ${esc(c.en)}" ${n < all.length - 1 ? '' : 'disabled'}>↓</button><button class="plain" data-do="editType" data-v="${c.id}">${w('editType')}</button></div>${items.length ? `<ul class="rows">${items.map((i) => `<li class="${soldOut(i) ? 'off' : ''}">${thumb(i)}<div><b>${esc(nameOf(i, lang()))}</b><small>${also(i)}<em>${soldOut(i) ? w('off') : ''}</em></small>${sizesOf(i).length ? `<small>${sizesOf(i).map((z) => `${esc(z[lang()] || z.en)} ${baht(asPicked(i, { size: z.id === 'regular' ? '' : z.id }).price)}`).join(' · ')}</small>` : ''}</div>${i.left === null ? '' : `<b class="left num ${i.left > 5 ? '' : 'low'}">${w('leftNow')(i.left)}</b>`}<b class="num">${baht(i.price)}</b>${toggle('dishOff', { ...i, off: i.off || i.left === 0 })}<button class="plain" data-do="editDish" data-v="${i.id}">${w('edit')}</button></li>`).join('')}</ul>` : `<p class="hint none">${w('typeEmpty')}</p>`}`;
  }).join('')}`;
  const extras = () => `<button class="plain wide" data-do="newExtra">+ ${w('addExtra')}</button><ul class="rows">${S.menu.extras.map((e) => `<li class="${e.off ? 'off' : ''}">${thumb(e)}<div><b>${esc(nameOf(e, lang()))}</b><small>${also(e)}<em>${e.off ? w('off') : ''}</em></small></div><b class="num">+${baht(e.price)}</b>${toggle('extraOff', e)}<button class="plain" data-do="editExtra" data-v="${e.id}">${w('edit')}</button></li>`).join('')}</ul>
    ${taps('out')}${taps('say')}`;
  /** The list of what customers can leave out, or ask for: each with the picture that tickets show. */
  const taps = (k) => `<h2>${w(`${k}sHead`)}</h2><p class="hint">${w(`${k}sHint`)}</p><ul class="rows">${S.menu[`${k}s`].map((x) => `<li class="${x.off ? 'off' : ''}"><i class="sg">${signSvg({ k: 'wish', i: x.icon })}</i><div><b>${esc(nameOf(x, lang()))}</b><small>${also(x)}</small></div>${toggle(`${k}Off`, x, ['shownIs', 'hiddenIs'])}<button class="plain" data-do="edit${k === 'out' ? 'Out' : 'Say'}" data-v="${x.id}">${w('edit')}</button></li>`).join('')}</ul>${S.menu[`${k}s`].length < MAX_OUTS ? `<div class="inline"><button class="plain" data-do="new${k === 'out' ? 'Out' : 'Say'}">+ ${w('addOut')}</button></div>` : ''}`;
  /** What the customer said about an order, for the one who cooks or serves it: the allergy in red, then what to leave out and the comments. */
  const said = (o) => {
    const photo = (id) => itemById(S.menu, id)?.photo || '';
    const one = (l, x) => { const old = x.signs ? '' : lang() === 'th' ? x.outTh : x.outEn; const more = `${x.hit ? hitCells(x.hit, w('hasThat')(holdNames(x.hit, lang()))) : ''}${old ? `<small class="asked">${esc(old)}</small>` : ''}${signCells(x, lang())}${x === (l.parts?.[0] || l) && l.note ? `<span class="sgns">${typedCell(`“${l.note}”`)}</span>` : ''}`; return `<div class="dishline"><b class="qty num">${l.qty}×</b>${shot(x, photo)}<div><b>${esc(nameOf(x, lang()))}</b>${l.who ? ` <small>${w('forFriend')(l.who)}</small>` : ''}${more}</div></div>`; };
    return `${(o.allergies || []).map((a) => allergyCells(a, lang(), `${w('allergyIs')}${a.who ? ` · ${w('forFriend')(a.who)}` : ''}`)).join('')}${o.lines.flatMap((l) => (l.parts || [l]).map((x) => one(l, x))).join('')}${o.note ? `<span class="sgns">${typedCell(`“${o.note}”`)}</span>` : ''}`;
  };
  const modeSign = (o) => `<i class="sg mode">${signSvg({ k: o.mode === 'takeout' ? 'bag' : 'eat' })}</i>`;
  const lateNow = (o) => !o.served && !o.ready && ['test', 'paid'].includes(o.state || 'test') && o.day === new Date().toDateString() && isLate(o, S.set.late);
  const money = (o) => ({ wait: `<b class="bad">${w('toCheck')}</b>`, paid: `<b class="good">${w('paidIs')}</b>${o.by ? ` · ${esc(o.by)}` : ''}`, void: w('voided') }[o.state] || w('testIs'));
  const orders = () => {
    const list = S.orders.filter((o) => o.day === new Date().toDateString() || o.state === 'wait');
    const line = waiting(S.orders).length;
    const own = page === 'staff' && !away ? `<p class="hint">${w('deskOwn')}</p>` : '';
    if (!list.length) return `${own}<p class="empty">${w('noOrders')}</p>`;
    const sum = (of) => { const some = today().filter(of); return [some.length, baht(some.reduce((n, o) => n + o.total, 0))]; };
    const real = today().some((o) => o.state && o.state !== 'test');
    return `${own}<p class="hint">${real ? w('sumPaid')(...sum((o) => o.state === 'paid')) : w('sum')(...sum(() => true))}${line && link.pos !== 'no' ? ` · ${w('queue')(line)}` : ''}</p><ul class="rows tickets">${list.map((o) => {
      const v = `data-v="${esc(o.key || o.n)}"`;
      return `<li class="${o.served || o.state === 'void' ? 'off' : lateNow(o) ? 'late' : ''}"><b class="big num">${String(o.n).padStart(3, '0')}</b><div class="what"><small>${modeSign(o)}${new Date(o.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${baht(o.total)} · ${w('pay_' + o.way)} · ${money(o)}${o.state && o.state !== 'test' && o.state !== 'void' ? ` · ${o.pts && o.state === 'paid' ? `<b class="${{ earned: o.pts.line ? 'good' : '', error: 'bad', off: 'bad' }[o.pts.status] || ''}">${esc(w(`pts_${o.pts.status}`)(o.pts))}</b>` : w(o.member ? 'withNumber' : 'noNumber')}` : ''}${o.refused ? ` · <b class="bad">${w('refused')}</b>` : ''}${o.served ? ` · ${w('collected')}` : o.ready ? ` · <b class="good">${w('isReady')}</b>` : lateNow(o) ? ` · <b class="bad">${w('k_late')}, ${w('k_min')(minutesOld(o))}</b>` : ''}</small>${placeMark(o, S.set.map, w)}${said(o)}</div>
      ${o.state === 'wait' ? `<button class="go small" data-do="gotMoney" ${v}>${ICONS.cash}${w('gotMoney')}</button><button class="quiet bad" data-do="voidIt" ${v}>${w(sure === `void${o.key}` ? 'void2' : 'voidIt')}</button>` : `<button class="plain" data-do="reprint" ${v}>${ICONS.window}${w('again')}</button>${o.served || o.ready || o.state === 'void' ? '' : `<button class="plain" data-do="makeReady" ${v}>${ICONS.bell}${w('k_ready')}</button>`}<button class="plain" data-do="served" ${v}>${o.served ? '' : ICONS.eat}${w(o.served ? 'undo' : 'collect')}</button>`}</li>`;
    }).join('')}</ul>`;
  };
  const sales = () => {
    const days = away ? remote()?.days || {} : loadDays();
    const test = !Object.values(days).some((d) => d.real?.n);
    return salesHtml({ days: Object.fromEntries(Object.entries(days).map(([k, d]) => [k, test ? d.test : d.real]).filter(([, d]) => d?.hours)), test, range, hour, w, lang: lang() });
  };
  const oneOf = (name, value, list) => `<div class="ways" role="radiogroup">${list.map(([v, title]) => `<button role="radio" data-do="${name}" data-v="${v}" aria-checked="${v === value}">${title}</button>`).join('')}</div>`;
  const onOff = (name, on, label) => `<button class="switch long" role="switch" data-do="${name}" aria-checked="${on}"><span>${label}</span><i></i></button>`;

  // ---- the printer: which one, connect it, try it ----
  const brandName = (id) => brandById(id)?.name || w('otherBrand');
  const steps = (list) => `<ol class="steps">${list.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const at = (ms) => new Date(ms).toLocaleString(lang() === 'th' ? 'th' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function printer() {
    const { brand, way, ok, wrong, host, paper: size, auto } = S.set;
    if (pick) return picker();
    const direct = brand && way !== 'window';
    const lamp = direct ? (ok ? 'ok' : 'no') : '';
    const state = !brand ? w('noPrinter2') : !direct ? w('throughWindow') : ok ? `<b class="good">${w('connected')}</b> · ${w('lastOk')(at(ok))}` : wrong ? `<b class="bad">${w('notAnswering')}</b> · ${w(wrong)}` : w('notYet');
    return `<div class="panel now ${lamp}"><i class="round">${ICONS[brand ? way : 'window']}</i><div><h3>${brand ? `${brandName(brand)} <small>${w(way)}${host ? ` · ${esc(host)}` : ''}</small>` : w('noPrinter')}</h3><p>${state}</p></div>
        <div class="inline"><button class="${brand ? 'plain' : 'go small'}" data-do="changePrinter">${w(brand ? 'changePrinter' : 'pickBrand')}</button>${brand ? `<button class="go small" data-do="testPrint">${w('test')}</button>` : ''}</div></div>
      <div class="panel two">${onOff('auto', auto, w('auto'))}<div class="field"><span>${w('paper')}</span>${oneOf('paperSize', size, [['80', w('p80')], ['58', w('p58')], ...(way === 'window' ? [['a4', w('pa4')]] : [])])}</div></div>${size === 'a4' ? '' : rollHtml({ roll: S.set.roll, w, oneOf })}<div class="panel"><h3>${w('guideHead')}</h3><p class="hint">${w('guideHint')}</p><div class="inline"><a class="plain" href="${GUIDE}" target="_blank">${w('guideOpen')}</a></div></div>`;
  }
  function picker() {
    const kind = deviceKind();
    const brand = brandById(pick.brand);
    const way = pick.way;
    const grid = `<div class="brands" role="radiogroup" aria-label="${w('pickBrand')}">${BRANDS.map((b) => `<button role="radio" data-do="brand" data-v="${b.id}" aria-checked="${b.id === pick.brand}"><b>${brandName(b.id)}</b><span>${b.ways.map((x) => `<i class="${canWay(x) ? '' : 'cannot'}">${ICONS[x]}</i>`).join('')}</span></button>`).join('')}</div>`;
    const top = `<div class="pickhead"><h2>${w('pickBrand')}</h2><button class="quiet" data-do="keepPrinter">${w(S.set.brand ? 'keepPrinter' : 'cancel')}</button></div>`;
    if (!brand) return top + grid;
    const need = { lan: w('lanNeeds'), app: canWay('app') ? w('appNeeds') : w('noApp'), usb: canWay('usb') ? w('usbNeeds') : w('noUsb'), window: w('winNeeds')[kind] }[way];
    const todo = { lan: canAskNetwork() ? w('lanSteps') : w('lanSafe'), app: w('appSteps'), usb: w('usbSteps'), window: w('winSteps')[kind] }[way];
    const more = way === 'lan' && !canAskNetwork() ? w('lanEasier') : way === 'usb' && kind === 'windows' ? w('usbWindows') : '';
    return `${top}${grid}<div class="panel"><div class="routes" role="radiogroup">${brand.ways.map((x) => `<button role="radio" data-do="wayTo" data-v="${x}" aria-checked="${x === way}" class="${canWay(x) ? '' : 'cannot'}">${ICONS[x]}<span>${w(x)}</span></button>`).join('')}</div>
      <p class="need">${need}</p>${canWay(way) ? `${steps(todo)}${more ? `<p class="hint">${more}</p>` : ''}
      <form id="printerform" novalidate>${way === 'lan' ? `<label class="field"><span>${w('host')}</span><input id="host" value="${esc(pick.host)}" placeholder="192.168.1.50" inputmode="url" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="120"></label>` : ''}
        ${pick.note ? `<p class="bad" role="alert">${pick.note}</p>` : ''}<button class="go" ${pick.busy ? 'disabled' : ''}>${w(pick.busy ? 'connecting' : way === 'window' ? 'useWindow' : 'connect')}</button></form>` : ''}</div>`;
  }
  const bestWay = (brand) => brandById(brand).ways.find((x) => canWay(x));
  function testTicket() {
    const item = S.menu.items[0];
    return { n: 0, at: new Date().toISOString(), lang: S.lang, mode: 'dine_in', way: 'cash', state: 'test', total: item.price, lines: ticketLines(S.menu, [startLine(S.menu, item)]), prints: 0 };
  }
  // a printer is kept only once it has really printed the test ticket; the print window can't say, so it's kept as that
  async function connect() {
    if (!pick || pick.busy || !canWay(pick.way)) return;
    const now = pick;
    const { brand, way } = now;
    const host = way === 'lan' ? cleanHost(now.host) : '';
    if (way === 'lan' && !host) { now.note = w('hostBad'); return draw(); }
    const next = { brand, way, host, paper: S.set.paper === 'a4' && way !== 'window' ? '80' : S.set.paper };
    Object.assign(now, { note: '', busy: way !== 'window' });
    draw();
    try {
      if (way === 'usb') await connectUsb().catch(() => { throw Object.assign(new Error('usb'), { word: 'eUsb' }); });
      const said = await printTicket(testTicket(), next, false, { ...next, lang: S.lang });
      if (pick !== now) return;
      now.busy = false;
      if (said === 'unsure' && way !== 'window') { now.note = w('unsure'); return draw(); }
      pick = null;
      set({ ...next, ok: way === 'window' ? 0 : Date.now(), wrong: '' });
      toast(w(way === 'window' ? 'sentWindow' : 'connectedNow'));
    } catch (e) {
      if (pick !== now) return;
      Object.assign(now, { busy: false, note: w(e.word || 'eReach') });
      sound('no');
      draw();
    }
  }

  const settings = () => `<div class="panel openup">${onOff('shut', !S.set.shut, w('openIs'))}<p class="hint">${w('openHint')}</p></div>
    <div class="panel"><h3>${w('pagesHead')}</h3><div class="inline"><a class="plain" href="${KIOSK}">${w('pageKiosk')}</a><a class="plain" href="${STAFF}">${w('pageStaff')}</a></div><p class="hint">${w('holdSign')}</p></div>
    <div class="panel">${onOff('sound', S.set.sound, w('sound'))}${onOff('slides', S.set.slides, w('slides'))}<p class="hint">${w('slidesHint')}</p>${onOff('colour', S.set.colour, w('colourTicket'))}<h3>${w('camHead')}</h3>${oneOf('camSide', S.set.cam, [['user', w('camFront')], ['environment', w('camBack')]])}<p class="hint">${w('camHint')}</p><h3>${w('tablesHead')}</h3>${hasMap(S.set) ? `<p class="hint">${w('tablesMap')(S.set.map.tables.length)}</p>` : `<div class="stepper"><button class="plain" data-do="tables" data-by="-1" aria-label="${w('fewer')}" ${S.set.tables ? '' : 'disabled'}>−</button><output class="num">${S.set.tables || w('tablesOff')}</output><button class="plain" data-do="tables" data-by="1" aria-label="${w('moreOf')}" ${S.set.tables < MAX_TABLES ? '' : 'disabled'}>+</button></div><p class="hint">${w('tablesHint')}</p>`}<div class="inline"><button class="plain" data-do="newCode">${w('newCode')}</button></div></div>
    <div class="panel">${fromHome() ? `<h3>${w('full2')}</h3><p class="hint">${w('fullHome')}</p>` : canFull() ? `${onOff('full', S.set.full, w('full2'))}<p class="hint">${w(S.set.full ? 'fullIs' : 'fullOff2')}</p><p class="hint">${w('fullLeave')}</p>` : `<h3>${w('full2')}</h3><p class="hint">${w('fullCant')}</p>`}
      <div class="two"><div><h3>${w('lockHead')}</h3><p class="hint">${w('lockWhy')}</p>${steps(w('lockSteps'))}</div><div><h3>${w('appHead')}</h3>${fromHome() && !isFull() ? `<p class="hint">${w('appIn')}</p>` : `<p class="hint">${w('appWhy')}</p>${canInstall() ? `<div class="inline"><button class="go small" data-do="install">${w('appGo')}</button></div>` : steps(w(`app_${byHand()}`))}`}</div></div></div>
    <div class="panel"><h3>${w('copy')}</h3><p class="hint">${w('copy2')}</p><div class="inline"><button class="plain" data-do="saveCopy">${w('saveCopy')}</button><label class="plain file">${w('loadCopy')}<input type="file" accept=".json,application/json" id="copyfile"></label></div>
      <button class="quiet bad" data-do="reset">${w(sure === 'reset' ? 'reset2' : 'reset')}</button></div>`;

  // ---- editing one dish or extra ----
  /** The ready-made pictures, the empty plate first, and a photo of the shop's own. */
  /** Which drawing stands for it on tickets and screens. */
  const icons = (x) => { const now = THINGS.includes(x.icon) ? x.icon : ''; return `<div class="field"><span>${w('iconPick')}</span><div class="icongrid" role="radiogroup" aria-label="${w('iconPick')}">${['', ...THINGS].map((id) => `<button type="button" role="radio" data-do="setIcon" data-v="${id || 'none'}" aria-checked="${now === id}" aria-label="${id || w('iconNone')}"><i class="sg">${signSvg({ k: 'wish', i: id })}</i></button>`).join('')}</div><small class="hint">${w('iconHint')}</small></div>`; };
  const nextNum = () => { const used = new Set(S.menu.items.map((i) => i.num)); let n = 1; while (used.has(n)) n += 1; return n; };
  const pics = (x) => `<div class="field"><span>${w('pic')}</span><div class="picgrid" role="radiogroup" aria-label="${w('pic')}">${['', ...PICS].map((id) => `<button type="button" role="radio" data-do="setPic" data-v="${id || 'none'}" aria-checked="${!x.photo && (x.pic || '') === id}" aria-label="${id ? esc(nameOf(picName(id), lang())) : w('picNone')}">${picture({ pic: id, cat: x.cat })}</button>`).join('')}</div>
    <div class="inline"><label class="plain file">${w('photo')}<input type="file" accept="image/*" id="photofile"></label>${x.photo ? `<button type="button" class="plain" data-do="unphoto">${w('unphoto')}</button>` : ''}</div></div>`;
  const picName = (id) => [...SAMPLE.items, ...SAMPLE.extras].find((s) => s.id === id);
  const field = (name, label, value, more = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" maxlength="60" autocomplete="off" ${more}></label>`;
  function drawEdit() {
    const { x, kind, isNew } = edit;
    const dish = kind === 'dish';
    const type = kind === 'type';
    const deal = kind === 'deal';
    const out = kind === 'out' || kind === 'say';
    const inside = type ? S.menu.items.filter((i) => i.cat === x.id).length : 0;
    const tick = (name, on, label) => `<label class="tick"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    const title = isNew ? w(out ? 'addOut' : deal ? 'addHappy' : x.set ? 'addSet' : dish ? 'addDish' : type ? 'addType' : 'addExtra') : esc(nameOf(x, lang()));
    $('sheet').className = 'sheet editor';
    $('sheet').setAttribute('aria-label', title);
    $('sheet').innerHTML = `<form id="editor" novalidate><div class="edithead">${type || deal || out ? '' : mini(x)}<h2>${title}</h2><button type="button" class="x" data-do="close" aria-label="${w('cancel')}">×</button></div>
      <div class="fields">${field('en', w('name'), x.en)}${field('th', `${w('nameTh')} ${w('optional')}`, x.th, 'lang="th"')}${field('ja', `${w('nameJa')} ${w('optional')}`, x.ja, 'lang="ja"')}${type ? `${tick('show', !x.off, w('typeShow'))}${tick('quick', x.quick, w('typeQuick'))}${inside && !isNew && S.menu.cats.length > 1 ? `<label class="field"><span>${w('typeMove')(inside)}</span><select name="to">${S.menu.cats.filter((c) => c.id !== x.id).map((c) => `<option value="${c.id}" ${c.id === x.to ? 'selected' : ''}>${esc(nameOf(c, lang()))}</option>`).join('')}</select></label>` : ''}` : out ? `${tick('show', !x.off, w('outShow'))}${icons(x)}` : deal ? offers.dealFields(x) : field('price', w('price'), x.price, `inputmode="numeric" type="number" min="0" max="${MAX_PRICE}" step="1"`)}
      ${dish ? `<label class="field"><span>${w('dishNum')}</span><input name="num" value="${x.num || ''}" type="number" inputmode="numeric" min="1" max="999" step="1" placeholder="${nextNum()}" autocomplete="off"><small class="hint">${w('dishNumHint')}</small></label>
        <label class="field"><span>${w('cat')}</span><select name="cat">${S.menu.cats.map((c) => `<option value="${c.id}" ${c.id === x.cat ? 'selected' : ''}>${esc(nameOf(c, lang()))}</option>`).join('')}</select></label>
        <label class="field"><span>${w('left')} ${w('optional')}</span><input name="left" value="${x.left ?? ''}" type="number" inputmode="numeric" min="0" max="999" step="1" placeholder="${w('leftNone')}" autocomplete="off"><small class="hint">${w('leftHint')}</small></label>
        ${x.set ? offers.setFields(x) : x.id === KAEDAMA ? '' : `<label class="field"><span>${w('kidsPrice')} ${w('optional')}</span><input name="kids" value="${x.kids ?? ''}" type="number" inputmode="numeric" min="0" max="${MAX_PRICE}" step="1" autocomplete="off"><small class="hint">${w('kidsPriceHint')}</small></label>${['small', 'big'].map((k) => `<label class="field"><span>${w(k)} ${w('optional')}</span><input name="${k}" value="${x[k] ?? ''}" type="number" inputmode="numeric" min="0" max="${MAX_PRICE}" step="1" autocomplete="off">${k === 'big' ? `<small class="hint">${w('sizeHint')}</small>` : ''}</label>`).join('')}`}${x.set ? '' : `${tick('noodles', x.noodles, w('askNoodles'))}${tick('broth', x.broth, w('askBroth'))}${tick('extras', x.extras, w('askExtras'))}`}${x.id === KAEDAMA ? '' : tick('star', x.star, w('askStar'))}${x.set ? '' : offers.spiceField(x)}` : ''}${type || deal || out ? '' : `${x.set ? '' : offers.holdField(x)}${dish && !x.set ? `${offers.tapField(x, 'out')}${offers.tapField(x, 'say')}` : ''}${dish ? '' : icons(x)}${pics(x)}`}</div>
      <div class="foot"><button class="go">${w('save')}</button>${isNew ? '' : `<button type="button" class="quiet bad" data-do="del">${w(sure === 'del' ? 'del2' : 'del')}</button>`}<p class="bad" role="alert">${edit.note || ''}</p></div></form>`;
  }
  // what's typed so far, so redrawing the form (a new picture) keeps it
  function typed() {
    const f = new FormData($('editor'));
    for (const k of ['en', 'th', 'ja', 'price']) edit.x[k] = f.get(k);
    if (edit.kind === 'type') Object.assign(edit.x, { off: !f.has('show'), quick: f.has('quick'), to: f.get('to') });
    if (edit.kind === 'dish') Object.assign(edit.x, { num: f.get('num'), cat: f.get('cat'), left: f.get('left'), kids: f.get('kids'), small: f.get('small'), big: f.get('big'), noodles: f.has('noodles'), broth: f.has('broth'), spice: f.get('spice') || '', extras: f.has('extras'), star: f.has('star') });
    if (edit.kind === 'out' || edit.kind === 'say') edit.x.off = !f.has('show');
    if (edit.kind === 'deal') Object.assign(edit.x, { percent: f.get('percent'), from: f.get('from'), to: f.get('to') });
  }
  /** Draws the form again where it was scrolled to. */
  function redrawEdit() {
    const was = $('sheet').scrollTop;
    const over = $('sheet').querySelector('.picgrid')?.scrollLeft || 0;
    drawEdit();
    $('sheet').scrollTop = was;
    if (over) $('sheet').querySelector('.picgrid').scrollLeft = over;
  }
  const openEdit = (kind, x, isNew) => { edit = { kind, x: { ...x }, isNew, note: '' }; sure = ''; drawEdit(); $('sheet').showModal(); };
  const newId = () => `N${Date.now().toString(36)}`;
  const listOf = (kind) => ({ dish: 'items', extra: 'extras', type: 'cats', deal: 'deals', out: 'outs', say: 'says' })[kind];
  function change(menu, note = w('saved')) {
    if (away) remote().ask('menu', menuDiff(S.menu, menu));
    else if (!saveMenu(menu)) return false;
    S.menu = menu;
    if (!away) onMenu();
    draw();
    toast(note);
    return true;
  }
  const flip = (kind, id) => change({ ...S.menu, [listOf(kind)]: S.menu[listOf(kind)].map((x) => (x.id === id ? { ...x, off: !x.off } : x)) }) || toast(w('full'));
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.id === 'codeform') return code && !code.busy && tryCode($('code').value);
    if (e.target.id === 'printerform') return connect();
    if (['personform', 'branchform', 'branchname'].includes(e.target.id)) return team.submit(e);
    if (!edit) return;
    typed();
    const price = Number(edit.x.price);
    const type = edit.kind === 'type';
    const deal = edit.kind === 'deal';
    const out = edit.kind === 'out' || edit.kind === 'say';
    const x = type ? cleanType(edit.x) : out ? cleanOut(edit.x) : deal ? cleanDeal(edit.x) : clean(edit.x, edit.kind, S.menu.cats);
    edit.note = !String(edit.x.en || edit.x.th || edit.x.ja || '').trim() ? w('needName') : type || out ? '' : deal ? (x ? '' : w('needHappy')) : edit.x.set?.some((ids) => !ids.length) ? w('needSet') : edit.x.price === '' || !(price >= 0 && price <= MAX_PRICE) || !x ? w('needPrice') : edit.kind === 'dish' && ((x.small ?? 0) > x.price || (x.big ?? x.price) < x.price) ? w('needSizes') : '';
    if (edit.note) return drawEdit();
    const list = S.menu[listOf(edit.kind)];
    if (edit.kind === 'dish' && !x.num) x.num = list.find((y) => y.id === x.id)?.num || nextNum();
    const had = edit.kind === 'dish' && list.find((y) => y.id === x.id)?.num;
    // a number that another dish has: they swap
    const others = (y) => (edit.kind === 'dish' && y.num === x.num ? { ...y, num: had || nextNum() } : y);
    const next = { ...S.menu, [listOf(edit.kind)]: edit.isNew ? [...list.map(others), x] : list.map((y) => (y.id === x.id ? x : others(y))) };
    if (change(next)) return $('sheet').close();
    edit.note = w('full');
    drawEdit();
  });

  /** A photo from the camera or the library: cut to the tile's shape and made small, so many fit on the device. */
  async function photo(file) {
    const bmp = await createImageBitmap(file);
    const [wide, high] = [640, 480];
    const k = Math.max(wide / bmp.width, high / bmp.height);
    const c = Object.assign(document.createElement('canvas'), { width: wide, height: high });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, wide, high);
    g.drawImage(bmp, (wide - bmp.width * k) / 2, (high - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    return c.toDataURL('image/jpeg', 0.8);
  }
  document.addEventListener('input', (e) => {
    if (S.staff) team.input(e.target);
    if (e.target.id === 'host' && pick) pick.host = e.target.value;
    if (edit && ['dish', 'extra'].includes(edit.kind) && e.target.closest('#editor') && e.target.type !== 'file') { typed(); $('sheet').querySelector('.mini').outerHTML = mini(edit.x); }
  });
  document.addEventListener('change', async (e) => {
    if (S.staff && !e.target.files) { admin.typed(e.target); team.typed(e.target); }
    const file = e.target.files?.[0];
    if (!file || !S.staff) return;
    if (await admin.file(e.target, file)) return;
    if (e.target.id === 'photofile' && edit) {
      typed();
      const mine = edit;
      try { mine.x.photo = await photo(file); mine.note = ''; } catch { mine.note = w('badPhoto'); }
      if (edit === mine) drawEdit();
    }
    if (e.target.id === 'copyfile') {
      let menu = null;
      try { const c = JSON.parse(await file.text()); if (c.kind === 'mendowa-menu') menu = cleanMenu(c); } catch { /* not a copy */ }
      if (!menu) toast(w('badCopy'));
      else if (!change(menu, w('loaded'))) toast(w('full'));
      e.target.value = '';
    }
  });

  const set = (more) => { S.set = { ...S.set, ...more }; saveSettings(S.set); draw(); };
  const orderBy = (v) => S.orders.find((o) => String(o.key || o.n) === v);
  const admin = adminSide({ S, $, w, sound, toast, draw, redraw, onOff, askCode });
  const team = teamSide({ S, $, w, lang, sound, toast, draw, askCode, onMenu, onVoid, linked: () => link.pos !== 'no', saveSet: (more) => { S.set = { ...S.set, ...more }; return saveSettings(S.set); } });
  // ---- what staff do to an order, here or for the staff page of another device (desk.js) ----
  const ACT = {
    gotMoney: (o, by) => { if (o.state !== 'wait') return; o.state = 'paid'; const name = typeof by === 'string' ? by.trim().slice(0, 20) : ''; if (name) o.by = name; },
    voidIt: (o) => { o.state = 'void'; delete o.phone; },
    makeReady: (o) => { o.ready ||= Date.now(); },
    served: (o, to) => { o.served = to; },
  };
  /** Changes the order that this device keeps, with all that follows from it. */
  function keepAct(name, o, to) {
    if (name === 'voidIt' && o.state === 'void') return;
    ACT[name](o, to);
    saveOrders(S.orders);
    if (name === 'voidIt') { S.menu = sell(S.menu, o.lines, true); saveMenu(S.menu); onVoid(); }
    if (name === 'gotMoney') send();
  }
  function act(name, v, to) {
    const o = orderBy(v);
    if (!o) return;
    if (away) { ACT[name](o, to); remote().ask(name, v, to); } else keepAct(name, o, to);
    draw();
  }
  /** Asked by the staff page of another device. Gives back a word for what went wrong, or ''. */
  async function run(name, v, to) {
    if (name === 'menu') {
      const menu = menuPatch(S.menu, v);
      if (!menu || !saveMenu(menu)) return 'full';
      S.menu = menu;
      onMenu();
    } else {
      const o = orderBy(v);
      if (!o) return 'eDesk';
      if (name === 'reprint') return (await paper(o, o.prints > 0)).wrong || '';
      keepAct(name, o, name === 'gotMoney' ? to : to === true);
    }
    screens.refresh();
    if (S.staff) draw();
    return '';
  }
  const DO = {
    coming: () => { remote()?.coming(); draw(); },
    unlinkDesk: () => { if (sure !== 'desk') { sure = 'desk'; return draw(); } saveDesk(''); location.reload(); },
    codeDigit: digit, codeErase: erase, codeStar: star,
    forgot: () => askCode('forgot', code.which, { then: code.then }), codeBack: () => (code.then ? askCode('ask', code.which, { then: code.then }) : door(code.which)), newCode: () => askCode('new'),
    codeReset: async () => {
      // only an owner can get back in after this, so a customer can't choose a new code
      await backend.signOut({ keepOnDevice: true }).catch(() => {});
      if (await backend.init().catch(() => 'unsure')) { code.note = w('forgotFail'); return drawCode(); }
      clearCode(code.which);
      onFree();
      if (code.which === 'admin') savePay({ ...S.pay, live: false });
      location.replace('/');
    },
    tab: (v) => {
      if (v === 'payment' && !admin.inside()) return door('admin');
      if (v === 'admin' && !team.inside()) return door('boss');
      if (v !== 'payment') admin.leave();
      if (v !== 'admin') team.leave();
      tab = v;
      sure = '';
      pick = null;
      if (v === 'sales') remote()?.wantDays();
      draw();
      scrollTo(0, 0);
    },
    staffLang: (v) => { S.set = { ...S.set, lang: v }; saveSettings(S.set); redraw(); }, lock: async () => { if (S.set.full && page !== 'staff') await goFull(); go('start'); if (page === 'kiosk') toast(w('holdSign')); },
    // a dish that ran out goes back on sale with a new count
    dishOff: (v) => { const x = itemById(S.menu, v); if (x.left !== 0) return flip('dish', v); openEdit('dish', { ...x, off: false }); const box = $('sheet').querySelector('[name=left]'); box.value = ''; box.focus(); }, extraOff: (v) => flip('extra', v), outOff: (v) => flip('out', v), sayOff: (v) => flip('say', v), editSay: (v) => openEdit('say', S.menu.says.find((x) => x.id === v)), newSay: () => openEdit('say', { id: newId(), icon: '', en: '', th: '', ja: '', off: false }, true), editOut: (v) => openEdit('out', S.menu.outs.find((x) => x.id === v)), newOut: () => openEdit('out', { id: newId(), icon: '', en: '', th: '', ja: '', off: false }, true),
    typeUp: (v) => change({ ...S.menu, cats: moveType(S.menu.cats, v, -1) }), typeDown: (v) => change({ ...S.menu, cats: moveType(S.menu.cats, v, 1) }),
    editType: (v) => openEdit('type', { ...S.menu.cats.find((c) => c.id === v), to: S.menu.cats.find((c) => c.id !== v)?.id }), newType: () => openEdit('type', { id: newId(), en: '', th: '', ja: '', off: false, quick: false }, true),
    opOpen: () => { openUp = !openUp; draw(); },
    opTick: (v) => { const ticks = ticksOf(loadOpening()); saveOpening({ day: shopDay(), ticks: ticks.includes(v) ? ticks.filter((x) => x !== v) : [...ticks, v] }); sound('tap'); draw(); },
    rollLen: (v) => { set({ roll: newRoll(Number(v)) }); lowPaper(); },
    newRoll: () => { set({ roll: newRoll(S.set.roll?.len || 0) }); lowPaper(); toast(w('saved')); },
    newDay: () => { const old = itemById(S.menu, TODAY); openEdit('dish', { ...newToday(S.menu.cats), ...(old && { cat: old.cat, num: old.num }) }, !old); },
    dayAgain: () => change({ ...S.menu, items: S.menu.items.map((i) => (i.id === TODAY ? { ...i, day: shopDay(), off: false, left: i.left === 0 ? null : i.left } : i)) }) || toast(w('full')),
    newKaedama: () => openEdit('dish', newKaedama(S.menu.cats), true),
    newSet: () => openEdit('dish', { id: newId(), en: '', th: '', ja: '', price: '', noodles: false, broth: false, spice: '', extras: false, star: false, off: false, left: null, pic: 'S31', photo: '', has: [], ...offers.newSet() }, true),
    newDeal: () => openEdit('deal', { id: newId(), ...offers.newDeal() }, true), editDeal: (v) => openEdit('deal', S.menu.deals.find((d) => d.id === v)), dealOff: (v) => flip('deal', v),
    ...Object.fromEntries(Object.entries({
      chip: (x, v, at) => offers.chip(x, v, at), chipAll: (x, v, at) => offers.chip(x, v, at, true),
      setMore: (x) => { x.set = [...x.set, []]; }, setLess: (x, v, at) => { x.set = x.set.filter((_, n) => n !== at); },
      dealDay: (x, v) => { const d = Number(v); x.days = x.days.includes(d) ? x.days.filter((y) => y !== d) : [...x.days, d]; },
      holds: (x, v) => { x.has = x.has.includes(v) ? x.has.filter((y) => y !== v) : [...x.has, v]; },
      sayOn: (x, v) => { x.says = x.says?.includes(v) ? x.says.filter((y) => y !== v) : [...(x.says || []), v]; },
      setIcon: (x, v) => { x.icon = v === 'none' ? '' : v; },
      outOn: (x, v) => { x.outs = x.outs?.includes(v) ? x.outs.filter((y) => y !== v) : [...(x.outs || []), v]; },
      setPic: (x, v) => Object.assign(x, { pic: v === 'none' ? '' : v, photo: '' }),
    }).map(([k, run]) => [k, (v, el) => { typed(); edit.note = ''; run(edit.x, v, Number(el.dataset.at)); redrawEdit(); }])),
    editDish: (v) => openEdit('dish', itemById(S.menu, v)), editExtra: (v) => openEdit('extra', S.menu.extras.find((e) => e.id === v)),
    newDish: () => openEdit('dish', { id: newId(), en: '', th: '', ja: '', price: '', cat: S.menu.cats[0].id, noodles: false, broth: false, spice: '', extras: false, star: false, off: false, left: null, pic: '', photo: '', has: [], outs: [], says: [] }, true),
    newExtra: () => openEdit('extra', { id: newId(), en: '', th: '', ja: '', price: '', off: false, pic: '', photo: '', has: [] }, true),
    unphoto: () => { typed(); edit.x.photo = ''; drawEdit(); },
    del: () => {
      typed();
      const key = listOf(edit.kind);
      if (['items', 'cats'].includes(key) && S.menu[key].length === 1) { edit.note = w(key === 'items' ? 'last' : 'lastType'); return drawEdit(); }
      if (sure !== 'del') { sure = 'del'; return drawEdit(); }
      change(key === 'cats' ? dropType(S.menu, edit.x.id, edit.x.to) : { ...S.menu, [key]: S.menu[key].filter((x) => x.id !== edit.x.id) });
      $('sheet').close();
    },
    reprint: async (v) => { const o = orderBy(v); if (away) { remote().ask('reprint', v); return toast(w('printing2')); } const { said, wrong } = await paper(o, o.prints > 0); draw(); if (!said) toast(w(wrong)); },
    gotMoney: (v) => { sound('ready'); act('gotMoney', v, S.who || ''); },
    whereTable: (v) => { $('ask').innerHTML = `${whereHtml({ map: S.set.map, table: v, w })}<button class="quiet" data-do="here">${w('close2')}</button>`; $('ask').classList.add('wheres', 'onmap'); $('ask').showModal(); sound('tap'); },
    voidIt: (v) => { if (sure !== `void${v}`) { sure = `void${v}`; return draw(); } sure = ''; act('voidIt', v); },
    makeReady: (v) => { sound('ready'); act('makeReady', v); },
    range: (v) => { range = Number(v); hour = -1; draw(); }, hour: (v) => { hour = Number(v); draw(); },
    newRoom: () => { if (S.set.room && sure !== 'room') { sure = 'room'; return draw(); } sure = ''; screens.fresh(); draw(); },
    wait: () => set({ wait: !S.set.wait }), ...Object.fromEntries(['late', 'prep', 'atOnce'].map((k) => [k, (v) => { set({ [k]: Number(v) }); screens.refresh(); }])),
    served: (v) => act('served', v, !orderBy(v)?.served),
    shut: () => { sound(S.set.shut ? 'ready' : 'tap'); set({ shut: !S.set.shut }); },
    auto: () => set({ auto: !S.set.auto }), sound: () => set({ sound: !S.set.sound }), slides: () => set({ slides: !S.set.slides }), colour: () => set({ colour: !S.set.colour }), camSide: (v) => set({ cam: v }), tables: (v, el) => set({ tables: cleanTables(S.set.tables + Number(el.dataset.by)) }), paperSize: (v) => set({ paper: v }),
    changePrinter: () => { pick = { brand: S.set.brand, way: S.set.brand ? S.set.way : '', host: S.set.host || '', busy: false, note: '' }; draw(); scrollTo(0, 0); },
    keepPrinter: () => { pick = null; draw(); },
    brand: (v) => { if (pick.busy) return; Object.assign(pick, { brand: v, way: v === S.set.brand ? S.set.way : bestWay(v), note: '' }); draw(); $('staff').querySelector('.routes').scrollIntoView({ block: 'nearest' }); },
    wayTo: (v) => { if (pick.busy) return; Object.assign(pick, { way: v, note: '' }); draw(); },
    install: () => install(),
    testPrint: async (v, el) => {
      el.disabled = true;
      el.textContent = w('testing');
      const { said, wrong } = await paper(testTicket());
      draw();
      toast(w(wrong || (said === 'yes' ? 'connectedNow' : 'sentWindow')));
    },
    // straight from this tap, or the browser refuses
    full: async () => {
      const on = !S.set.full;
      set({ full: on });
      if (!on) return leaveFull();
      if (!(await goFull())) { set({ full: false }); toast(w('fullNo')); }
    },
    saveCopy: () => {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify({ kind: 'mendowa-menu', ...S.menu })], { type: 'application/json' })), download: 'mendowa-menu.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    },
    ...admin.DO,
    ...team.DO,
    reset: () => { if (sure !== 'reset') { sure = 'reset'; return draw(); } sure = ''; change(sampleMenu()); },
  };
  // the staff buttons only work while the staff side is open; the code ones before that
  for (const [k, run] of Object.entries(DO)) if (!['forgot', 'codeBack', 'codeReset', 'codeDigit', 'codeErase', 'codeStar'].includes(k)) DO[k] = (...a) => (S.staff ? run(...a) : undefined);
  return { DO, draw, lang, run, called: (call) => { if (call) play('call', true); if (S.staff) draw(); }, sent: () => (S.staff && (away || ['orders', 'screens'].includes(tab)) ? draw() : admin.links()), open: () => (S.staff ? go('staff') : door('')), /** A member of staff opens a stopped screen with their own code, or the shared one. */
    unlock: (then) => askCode('ask', '', { then }), close: () => { tab = first; admin.leave(); team.leave(); sure = ''; pick = null; if ($('sheet').open) $('sheet').close(); } };
}

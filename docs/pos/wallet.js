// 👛 classcode.net/pos: coupons, points and "your usual". A coupon's own code is enough to use it. Points, a member's
// coupons and their usual order open only with a code that the CRM sends to that member's own LINE, because anyone
// can type anyone's phone number here. What is used is taken in the CRM before the ticket prints, for that order's
// number only, and goes back when the order doesn't happen (held below), also after this page was closed.
import { choices, itemById, nameOf, baht, cartTotal, esc } from './menu.js';
import { bill, couponOff, fromPicks } from './off.js';
import { ICONS } from './art.js';
import { pad } from './member.js';
import { link, more } from './link.js';
import { loadHeld, saveHeld } from './store.js';
import { camera, canScan, couponIn } from './scan.js';

const KEYS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const MADE_UP = { points: 120, pointBaht: 1, usual: [{ id: 'S01', qty: 1, pick: 'firm|normal|none|egg||' }, { id: 'S11', qty: 1, pick: '|||||' }], coupons: [{ code: 'VTEST1', kind: 'AMOUNT', value: 20, label: '฿20 OFF', title: 'Test coupon', expires: '' }] };

export function walletSide({ S, $, t, both, sound, toast, pretend, onUse, addAll }) {
  let w = null; // { phone, step: 'home' | 'code' | 'open', typed, pin, note, busy, token, points, pointBaht, coupons, usual, coupon, use }
  const can = (x) => pretend() || (S.pay.live && link.can.includes(x));
  const blank = () => ({ phone: S.member, step: 'home', typed: '', pin: '', note: '', busy: false, token: '', points: 0, pointBaht: 0, coupons: [], usual: [], coupon: null, use: 0 });
  const now = () => bill(S.shop, S.cart, w);
  let cam = null; // the camera, while a coupon's QR code is being read (scan.js)
  const camOff = () => { cam?.stop(); cam = null; };

  function draw() {
    const b = now();
    const head = `<button class="x" data-do="close" aria-label="${t('close')}">×</button><h2>${both({ open: 'mine', code: 'lineCode', scan: 'scan' }[w.step] || 'couponTitle')}</h2>`;
    const note = `<p class="bad" role="alert">${w.note ? t(w.note) : ''}</p>`;
    const couponCard = (c) => { const on = w.coupon?.code === c.code; return `<button class="ticketkey" data-do="useCoupon" data-v="${esc(c.code)}" aria-pressed="${on}"><b>${esc(c.label)}</b><span>${esc(c.title)}</span>${on ? `<i class="num">−${baht(b.coupon)}</i>` : ''}</button>`; };
    const home = () => `${canScan() ? `<button class="scankey" data-do="scan" ${w.busy ? 'disabled' : ''}>${ICONS.camera}${both('scan')}</button>` : ''}<div class="boxes num" role="status" aria-label="${t('couponCode')}">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${w.typed[i] ? 'on' : ''}">${esc(w.typed[i] || '')}</i>`).join('')}</div>${note}<p class="hint">${pretend() ? t('couponTry') : t('couponHow')}</p>
      <div class="letters">${KEYS.map((row) => `<div>${[...row].map((k) => `<button data-do="letter" data-v="${k}">${k}</button>`).join('')}${row.length < 9 ? `<button class="wide2" data-do="unletter">${t('erase')}</button>` : ''}</div>`).join('')}</div>
      <button class="issue" data-do="tryCoupon" ${w.typed.length === 6 && !w.busy ? '' : 'disabled'}>${both(w.busy ? 'memberBusy' : 'couponUse')}</button>${can('wallet') && !S.join ? `<div class="or"><p>${t(S.member ? 'mineHow' : 'mineFirst')}</p><button class="grey" data-do="${S.member ? 'askLine' : 'toMember'}" ${w.busy ? 'disabled' : ''}>${both(S.member ? 'sendCode' : 'points')}</button></div>` : ''}`;
    const code = () => `<p>${t('lineSent')}</p><div class="dots">${[0, 1, 2, 3].map((n) => `<i class="${n < w.pin.length ? 'on' : ''}"></i>`).join('')}</div>${note}${pretend() ? `<p class="hint">${t('lineTry')}</p>` : ''}${pad(t('erase'))}<button class="quiet" data-do="askLine">${t('sendAgain')}</button>`;
    const scan = () => `<div class="view${cam.mirror ? ' mirror' : ''}"><i class="frame"></i><p class="live${cam.on ? ' on' : ''}" role="status">${t(cam.on ? 'scanOn' : 'scanWait')}</p></div><p>${t('scanHow')}</p><p class="hint">${t('scanKeep')}</p>
      <div class="scankeys">${cam.many ? `<button class="grey" data-do="scanTurn">${both('scanTurn')}</button>` : ''}<button class="grey" data-do="scanOff">${both('scanType')}</button></div>`;
    const open = () => {
      const usual = fromPicks(S.shop, w.usual);
      const most = Math.min(w.points, Math.ceil((b.sum - b.coupon) / (w.pointBaht || 1)));
      return `${note}${usual.length ? `<div class="usual"><div><b>${t('usual')}</b>${usual.map((l) => `<span>${l.qty}× ${esc(nameOf(itemById(S.shop, l.id), S.lang))}<small>${esc(choices(S.shop, l, S.lang))}</small></span>`).join('')}</div><button class="issue" data-do="addUsual">${both('add')}<strong class="num">${baht(cartTotal(S.shop, usual))}</strong></button></div>` : ''}
        <h3>${t('myPoints')} <b class="num">${w.points.toLocaleString('en-US')}</b></h3>${w.pointBaht > 0 ? (S.cart.length ? `<div class="usepoints"><button data-do="lessPoints" aria-label="${t('less')}" ${w.use ? '' : 'disabled'}>−</button><output class="num">${b.points}<small>−${baht(b.pointsBaht)}</small></output><button data-do="morePoints" aria-label="${t('plus')}" ${b.points < most ? '' : 'disabled'}>+</button><button class="grey" data-do="allPoints" ${most ? '' : 'disabled'}>${t('useAll')}</button></div>` : `<p class="hint">${t('dishFirst')}</p>`) : `<p class="hint">${t('noPay')}</p>`}
        <h3>${t('myCoupons')}</h3>${w.coupons.length ? `<div class="coupons">${w.coupons.map(couponCard).join('')}</div>` : `<p class="hint">${t('noCoupons')}</p>`}<button class="issue" data-do="walletDone"><b>${t('done2')}</b><strong class="num">${baht(b.due)}</strong></button>`;
    };
    $('sheet').className = `sheet wallet w-${w.step}`;
    $('sheet').setAttribute('aria-label', t('couponTitle'));
    $('sheet').innerHTML = head + { home, code, scan, open }[w.step]();
    if (w.step === 'scan') { $('sheet').querySelector('.view').prepend(cam.video); if (cam.on) cam.video.play().catch(() => {}); } // moving it stops it
  }
  const show = () => { if ($('sheet').open && $('sheet').classList.contains('wallet')) draw(); };
  const say = (note) => { Object.assign(w, { note, busy: false }); if (note) sound('no'); show(); };
  const no = (r) => ({ used: 'cUsed', expired: 'cExpired', none: 'cNone', many: 'cMany', wrong: 'cWrong', old: 'cOld', line: 'cLine' })[r] || 'cAway';

  /** A coupon is on the order once it takes something off. */
  function put(c) {
    if (!couponOff(c, S.shop, S.cart)) return say(S.cart.length ? 'cFree' : 'dishFirst');
    w.coupon = c;
    w.note = '';
    sound('ready');
    onUse();
  }
  /** Looks for a coupon's QR code. What it says is used like a code that was typed. */
  function look(side) {
    const mine = w;
    camOff();
    Object.assign(w, { step: 'scan', note: '', side });
    const back = (note) => { if (w !== mine || w.step !== 'scan') return; cam = null; w.step = 'home'; say(note); };
    cam = camera({ side, changed: show, onEnd: (why) => back(why === 'no' ? 'scanNo' : 'scanNone'), onText: (text) => {
      const c = couponIn(text);
      if (!c.code) return back(c === 'card' ? 'scanCard' : 'scanOther');
      back('');
      w.typed = c.code;
      DO.tryCoupon();
    } });
    draw();
  }
  $('sheet').addEventListener('close', () => { camOff(); if (w?.step === 'scan') w.step = 'home'; });
  const DO = {
    scan: () => { if (w.busy) return; sound('tap'); look(S.set.cam); },
    scanTurn: () => look(w.side === 'user' ? 'environment' : 'user'),
    scanOff: () => { camOff(); w.step = 'home'; draw(); },
    wallet: () => { if (!w || w.phone !== S.member) w = { ...blank(), coupon: w?.coupon || null }; Object.assign(w, { note: '', busy: false }); if (w.step === 'code') w.step = 'home'; draw(); $('sheet').showModal(); sound('tap'); },
    letter: (v) => { if (w.busy || w.typed.length > 5) return; w.typed += v; w.note = ''; sound('tap'); draw(); },
    unletter: () => { if (w.busy) return; w.typed = w.typed.slice(0, -1); w.note = ''; draw(); },
    tryCoupon: async () => {
      const mine = w;
      Object.assign(w, { busy: true, note: '' });
      draw();
      const r = pretend() ? (w.typed === 'VTEST1' ? { ok: true, coupon: MADE_UP.coupons[0] } : { ok: false, reason: 'none' }) : await more('coupon', { code: w.typed });
      if (w !== mine) return;
      w.busy = false;
      if (!r.ok) return say(no(r.reason));
      put(r.coupon);
      if (w.coupon !== r.coupon) return;
      w.typed = '';
      $('sheet').close();
      toast(t('couponOn')(baht(now().coupon)));
    },
    askLine: async () => {
      const mine = w;
      if (w.busy) return;
      Object.assign(w, { busy: true, note: '', pin: '' });
      draw();
      const r = pretend() ? { ok: true } : await more('ask', { phone: S.member });
      if (w !== mine) return;
      if (!r.ok) return say(no(r.reason));
      Object.assign(w, { step: 'code', busy: false });
      show();
    },
    pinDigit: async (v) => {
      const mine = w;
      if (w.busy || w.pin.length > 3) return;
      w.pin += v;
      w.note = '';
      sound('tap');
      draw();
      if (w.pin.length < 4) return;
      w.busy = true;
      const r = pretend() ? { ok: true, token: '', ...MADE_UP } : await more('open', { phone: S.member, code: w.pin });
      if (w !== mine) return;
      w.pin = '';
      if (!r.ok) return say(no(r.reason));
      Object.assign(w, { step: 'open', busy: false, token: r.token, points: r.points, pointBaht: r.pointBaht, coupons: r.coupons, usual: r.usual });
      sound('ready');
      show();
    },
    pinErase: () => { w.pin = w.pin.slice(0, -1); draw(); },
    useCoupon: (v) => { if (w.coupon?.code === v) { w.coupon = null; sound('tap'); onUse(); } else put(w.coupons.find((c) => c.code === v)); draw(); },
    addUsual: () => { addAll(fromPicks(S.shop, w.usual)); $('sheet').close(); },
    morePoints: () => { w.use = Math.min(w.points, now().points + 10); sound('tap'); onUse(); draw(); },
    lessPoints: () => { w.use = Math.max(0, now().points - 10); sound('tap'); onUse(); draw(); },
    allPoints: () => { w.use = w.points; sound('add'); onUse(); draw(); },
    walletDone: () => $('sheet').close(),
    dropCoupon: () => { if (w) w.coupon = null; sound('tap'); onUse(); },
    dropPoints: () => { if (w) w.use = 0; sound('tap'); onUse(); },
  };

  // ---- taking it in the CRM, and giving it back ----
  let held = loadHeld(); // [{ id, code?, points? }]: used for an order that isn't in yet
  let sweeping = null; // while something is being given back
  const keep = () => saveHeld(held);
  /** Takes the coupon and the points for this order number. '' when all went well, else the words for why not. */
  async function hold(id) {
    const b = now();
    if (pretend() || !S.pay.live || (!b.coupon && !b.points)) return '';
    await sweeping; // the same coupon may be on its way back from the order before
    const parts = [...(b.coupon ? [{ id, code: w.coupon.code }] : []), ...(b.points ? [{ id, points: b.points }] : [])];
    for (const x of parts) {
      held.push(x); // written down first: if the answer gets lost it is given back
      keep();
      const r = await more('hold', { ...x, ...(x.points && { token: w.token }) });
      if (r.ok) continue;
      if (x.code) w.coupon = null; else w.use = 0;
      return r.reason ? (x.code ? 'cUsed' : no(r.reason)) : 'cAway';
    }
    return '';
  }
  /** Gives back what no order needs any more. `current` is the order being paid now. */
  const sweep = (current) => (sweeping ||= giveBack(current).finally(() => { sweeping = null; }));
  async function giveBack(current) {
    for (const x of [...held]) {
      const o = S.orders.find((y) => y.key === x.id);
      if (x.id === current || (o && !o.sent && o.state !== 'void')) continue; // still needed
      const r = o?.sent ? { ok: true } : await more('free', { id: x.id, ...(x.code && { code: x.code }) });
      if (r.ok || r.reason) { held = held.filter((y) => y !== x); keep(); } // no answer: again later
    }
  }
  return {
    DO, hold, sweep,
    bill: now,
    shown: () => can('coupon') || can('wallet'),
    get: () => w,
    /** For the next customer, or the next friend. */
    clear: () => { camOff(); w = null; },
    note: (k) => { if (w) w.note = k; },
  };
}

/** The lines over the total: what comes off, each with a way to take it away again. */
export const offLines = ({ b, w, t, locked }) => [b.coupon && [`${w.coupon.label}`, b.coupon, 'dropCoupon'], b.pointsBaht && [t('pointsUsed')(b.points), b.pointsBaht, 'dropPoints']].filter(Boolean)
  .map(([name, off, drop]) => `<p class="offline"><span>${ICONS.coupon}<b>${esc(name)}</b></span><b class="num">−${baht(off)}</b>${locked ? '' : `<button data-do="${drop}" aria-label="${t('erase')}: ${esc(name)}">×</button>`}</p>`).join('');

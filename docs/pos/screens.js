// 🖥 classcode.net/pos: the other screens, as the ticket machine sees them. The machine keeps the orders; a kitchen or
// an order-ready screen (board.js) only shows what the machine tells it, and tells the machine what staff tapped.
import { ICONS } from './art.js';
import { esc } from './menu.js';
import { qr } from './qr.js';
import { joinRoom } from './room.js';
import { newCode, isRoom } from './lock.js';
import { tagOf } from './map.js';
import { HOME, STAFF } from './page.js';

export const KINDS = ['staff', 'kitchen', 'ready'];
const BEAT = 15000;
const HOURS = 4;
/** The orders a screen needs: not collected, not cancelled, from the last hours. No phone number, no money. */
export function forScreens(orders, now = Date.now()) {
  return orders.filter((o) => !o.served && o.state !== 'void' && now - Date.parse(o.at) < HOURS * 3600000).slice(0, 60).reverse().map((o) => ({
    k: o.key || String(o.n), n: o.n, at: Date.parse(o.at), mode: o.mode, test: o.state === 'test', due: o.state === 'wait', ready: o.ready || 0,
    ...(o.table && { table: o.table }), ...(o.get && { get: o.get }), ...(o.note && { note: o.note }), ...(o.allergies && { al: o.allergies }),
    lines: o.lines.flatMap((l) => (l.parts || [l]).map((x, i) => ({ qty: l.qty, id: x.id, en: x.en, th: x.th, ...(x.num && { num: x.num, ...(x.own ? { own: true } : { pic: x.pic }) }), ...(x.signs ? { signs: x.signs } : { noteEn: x.noteEn, noteTh: x.noteTh }), ...(l.parts && { set: l.en }), ...(l.note && !i && { note: l.note }), ...(x.hit && { hit: x.hit }), ...(o.allergies?.some((a) => a.who === l.who) && l.who && { who: l.who }) }))),
  }));
}
/** What staff tapped on a screen, done to the order it belongs to. Says whether anything changed. */
export function mark(orders, k, to, now = Date.now()) {
  const o = orders.find((x) => (x.key || String(x.n)) === k);
  if (!o || o.state === 'void' || !['cook', 'ready', 'served'].includes(to)) return false;
  if (to === 'cook') { delete o.ready; o.served = false; } else o.ready ||= now;
  if (to === 'served') o.served = true;
  return true;
}

/** `desk` answers the staff page (desk.js). `quiet` is for a second page on the machine's own device: it only listens. */
export function machineRoom({ S, low, saveOrders, saveSettings, changed, coming, desk, quiet }) {
  let room = null;
  let joined = '';
  let call = null; // { id, at }: a customer asked for staff and nobody has answered yet
  let soon = 0;
  const seen = new Map(); // the screens that spoke lately: id -> { kind, at }
  const here = () => { for (const [id, x] of seen) if (Date.now() - x.at > 60000) seen.delete(id); return [...seen.values()]; };
  const tell = () => { if (!quiet) room?.send('state', { orders: forScreens(S.orders), call, late: S.set.late, map: tagOf(S.set.map), ...(low() && { paper: 'low' }), now: Date.now() }); };
  /** The staff page gets more than the kitchen: only when one is there. */
  const tellDesk = () => { if (!quiet && here().some((x) => x.kind === 'staff')) room?.send('desk', desk.state()); };
  /** Several changes close together are told once. */
  const push = () => { clearTimeout(soon); soon = setTimeout(() => { tell(); tellDesk(); }, 120); };
  function take(kind, x) {
    if (kind === 'open') return tell();
    if (kind === 'hello' && KINDS.includes(x?.kind) && typeof x.id === 'string') { const was = here().length; seen.set(x.id.slice(0, 20), { kind: x.kind, at: Date.now() }); if (x.first) { tell(); if (x.kind === 'staff') tellDesk(); } if (here().length !== was) changed(); }
    if (quiet) return;
    if (['days', 'photos', 'do'].includes(kind)) desk.take(kind, x, (k, body) => room?.send(k, body));
    if (kind === 'askmap') return room?.send('map', { map: S.set.map });
    if (kind === 'mark' && mark(S.orders, x?.k, x?.to)) { saveOrders(S.orders); changed(); }
    if (kind === 'coming' && call && x?.id === call.id) { call = null; tell(); coming(); }
  }
  async function join() {
    if (joined === S.set.room) return;
    room?.close();
    room = null;
    joined = S.set.room;
    seen.clear();
    if (!isRoom(joined)) return;
    const mine = joined;
    const r = await joinRoom(mine, take);
    if (joined !== mine) return r.close();
    room = r;
    tell();
  }
  join();
  setInterval(() => { if (room) { here(); tell(); } }, BEAT);
  addEventListener('pos-orders', push);
  addEventListener('online', () => room?.again());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) push(); });
  return {
    here,
    /** A new code: the screens that had the old one stop. */
    fresh: () => { S.set = { ...S.set, room: newCode() }; saveSettings(S.set); return join(); },
    refresh: push,
    /** Rings the other screens, and says why. false when there is none to hear it. */
    ring: (why) => { call = { id: `${Date.now()}`, at: Date.now(), why }; tell(); setTimeout(() => { if (call && Date.now() - call.at > 175000) { call = null; push(); } }, 180000); return here().some((x) => x.kind === 'kitchen'); },
    /** It's settled: the ringing stops everywhere. */
    hush: () => { if (call) { call = null; push(); } },
  };
}

const address = (kind, code) => (kind === 'staff' ? `${location.origin}${STAFF}#desk-${code}` : `${location.origin}${HOME}#${kind}-${code}`);
/** Staff, Screens: the two codes to scan, and the kitchen's times. */
export function screensHtml({ S, w, here, oneOf, onOff, sure }) {
  const { room, late, prep, atOnce, wait } = S.set;
  const count = (kind) => here().filter((x) => x.kind === kind).length;
  const card = (kind) => `<div class="panel screen"><h3>${w(`scr_${kind}`)}</h3><p class="hint">${w(`scr_${kind}2`)}</p>${isRoom(room) ? `<div class="scan"><div class="code-qr">${qr(address(kind, room))}</div><div><p>${count(kind) ? `<b class="good">${w('scrOn')(count(kind))}</b>` : `<span class="hint">${w('scrNone')}</span>`}</p><a class="plain" href="${esc(address(kind, room))}" target="_blank" rel="noopener">${w('scrHere')}</a></div></div>` : ''}</div>`;
  const steps = (k, list, unit) => oneOf(k, String(S.set[k]), list.map((n) => [String(n), unit(n)]));
  return `<div class="setup"><div>${KINDS.map(card).join('')}</div><div>
      <div class="panel">${isRoom(room) ? `<ol class="steps">${w('scrSteps').map((x) => `<li>${x}</li>`).join('')}</ol><button class="quiet bad" data-do="newRoom">${w(sure ? 'scrNew2' : 'scrNew')}</button>` : `<p>${w('scrStart')}</p><div class="inline"><button class="go small" data-do="newRoom">${ICONS.window}${w('scrGo')}</button></div>`}</div>
      <div class="panel"><h3>${w('lateHead')}</h3><p class="hint">${w('lateHint')}</p>${steps('late', [8, 12, 15, 20], w('min'))}</div>
      <div class="panel">${onOff('wait', wait, w('waitShow'))}<p class="hint">${w('waitHint')}</p>${wait ? `<div class="field"><span>${w('prepIs')}</span>${steps('prep', [4, 6, 8, 10, 15], w('min'))}</div><div class="field"><span>${w('onceIs')}</span>${steps('atOnce', [1, 2, 4, 6, 8], (n) => n)}</div>` : ''}</div></div></div>`;
}

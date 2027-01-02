// 🧾 classcode.net/pos/staff: the staff page on a device of its own, looking after the ticket machine on another one.
// The machine keeps the menu and the orders. It tells this page what it has, and does what staff tap here: money
// received, ready, served, cancel, print again, and changes to the menu. Both talk through the locked room of the other
// screens (room.js); the staff page joins it with the QR code under Staff, Screens. No phone number goes through it.
import { cleanMenu } from './menu.js';
import { isRoom } from './lock.js';
import { cleanMap } from './map.js';

const LISTS = ['items', 'extras', 'deals', 'outs', 'says'];
const PHOTOS = ['items', 'extras'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tag = (photo) => `${photo.length}${photo.slice(-24)}`;
const allPhotos = (menu) => PHOTOS.flatMap((k) => menu[k]).filter((x) => x.photo);

/** The menu without the shop's own photos, which go one by one, and only once. */
export const bare = (menu) => ({ menu: { ...menu, ...Object.fromEntries(PHOTOS.map((k) => [k, menu[k].map((x) => ({ ...x, photo: '' }))])) }, own: Object.fromEntries(allPhotos(menu).map((x) => [x.id, tag(x.photo)])) });
/** The orders the staff page shows: those of today and the ones still to be paid. Never a phone number. */
export const forDesk = (orders, today = new Date().toDateString()) => orders.filter((o) => o.day === today || o.state === 'wait').slice(0, 80).map(({ phone, join, cook, eta, colour, ...o }) => o);

/** What staff changed, so an order that comes in meanwhile keeps its own count of portions. */
export function menuDiff(was, now) {
  const out = {};
  if (!same(was.cats, now.cats)) out.cats = now.cats;
  for (const k of LISTS) {
    const old = new Map((was[k] || []).map((x) => [x.id, x]));
    const put = (now[k] || []).filter((x) => !same(old.get(x.id), x)).map((x) => {
      const o = old.get(x.id);
      const y = { ...x, keep: [o && o.left === x.left && 'left', o && o.photo === x.photo && 'photo'].filter(Boolean) };
      for (const f of y.keep) delete y[f];
      return y;
    });
    const del = [...old.keys()].filter((id) => !(now[k] || []).some((x) => x.id === id));
    if (put.length || del.length) out[k] = { put, del };
  }
  return out;
}
/** The machine's menu with those changes, or null when nothing sensible is left. */
export function menuPatch(menu, diff) {
  const next = { ...menu, ...(Array.isArray(diff?.cats) && { cats: diff.cats }) };
  for (const k of LISTS) {
    const { put = [], del = [] } = diff?.[k] || {};
    if (!Array.isArray(put) || !Array.isArray(del)) return null;
    const mine = (menu[k] || []).filter((x) => !del.includes(x.id));
    for (const { keep = [], ...x } of put) {
      const at = mine.findIndex((y) => y.id === x.id);
      if (at < 0) mine.push(x); else mine[at] = { ...x, ...(keep.includes('left') && { left: mine[at].left }), ...(keep.includes('photo') && { photo: mine[at].photo }) };
    }
    next[k] = mine;
  }
  return cleanMenu(next);
}

export const ACTS = ['gotMoney', 'voidIt', 'makeReady', 'served', 'reprint', 'menu'];
/** On the ticket machine: answers the staff page. `run(act, v, to)` does one thing and says what went wrong, or ''. */
export function deskMachine({ S, link, days, run }) {
  const done = new Map(); // what was asked before, so a repeat isn't done twice
  return {
    state: () => ({ ...bare(S.menu), orders: forDesk(S.orders), live: S.pay.live, late: S.set.late, map: S.set.map, links: { pos: link.pos, crm: link.crm }, now: Date.now() }),
    async take(kind, x, send) {
      if (kind === 'days') return send('desk-days', Object.fromEntries(Object.entries(days()).slice(-28)));
      if (kind === 'photos' && Array.isArray(x?.ids)) { for (const p of allPhotos(S.menu).filter((y) => x.ids.includes(y.id))) { await send('desk-photo', { id: p.id, photo: p.photo }); await new Promise((ok) => setTimeout(ok, 250)); } return; }
      if (kind !== 'do' || typeof x?.id !== 'string' || !ACTS.includes(x.act)) return;
      if (!done.has(x.id)) { done.set(x.id, Promise.resolve(run(x.act, x.v, x.to)).catch(() => 'eDesk')); if (done.size > 100) done.delete(done.keys().next().value); }
      send('did', { id: x.id, wrong: (await done.get(x.id)) || '' });
    },
  };
}

const QUIET = 50000;
/** On the staff page: what the machine told, and what staff tapped, asked again until the machine has done it. */
export async function deskStaff({ code, S, changed, failed, called }) {
  if (!isRoom(code)) return null;
  const { joinRoom } = await import('./room.js');
  const me = Math.random().toString(36).slice(2, 12);
  const photos = new Map(); // id -> { tag, photo }
  const asked = new Map(); // id -> { body, n, at }
  const desk = { heard: 0, call: null, live: false, links: {}, days: {}, off: 0, lost: () => Date.now() - desk.heard > QUIET };
  let own = {};
  const dressed = (menu) => ({ ...menu, ...Object.fromEntries(PHOTOS.map((k) => [k, menu[k].map((x) => (own[x.id] ? { ...x, photo: photos.get(x.id)?.photo || '' } : x))])) });
  const room = await joinRoom(code, (kind, x) => {
    if (kind === 'open') return hello(true);
    if (kind === 'state') { desk.heard = Date.now(); if (desk.call?.id !== x?.call?.id) { desk.call = x?.call || null; called(desk.call); } return; }
    if (kind === 'desk') {
      const menu = cleanMenu(x?.menu);
      if (!menu || !Array.isArray(x.orders)) return;
      desk.heard = Date.now();
      own = x.own || {};
      const missing = Object.entries(own).filter(([id, t]) => photos.get(id)?.tag !== t).map(([id]) => id);
      if (missing.length) room.send('photos', { ids: missing });
      Object.assign(desk, { live: x.live === true, links: x.links || {}, off: Date.now() - x.now });
      if (!asked.size) { S.menu = dressed(menu); S.orders = x.orders; }
      S.set = { ...S.set, late: x.late, map: cleanMap(x.map) };
      changed();
    }
    if (kind === 'desk-photo' && typeof x?.photo === 'string') { photos.set(x.id, { tag: tag(x.photo), photo: x.photo }); S.menu = dressed(S.menu); changed(); }
    if (kind === 'desk-days' && x) { desk.days = x; changed(); }
    if (kind === 'did' && asked.delete(x?.id)) { if (x.wrong) failed(x.wrong); hello(true); }
  });
  const hello = (first) => room.send('hello', { kind: 'staff', id: me, first });
  const say = (a, id) => { a.n += 1; a.at = Date.now(); room.send('do', { id, ...a.body }); };
  hello(true);
  const timers = [setInterval(() => hello(!desk.heard), 20000), setInterval(() => {
    for (const [id, a] of asked) { if (Date.now() - a.at < 4000) continue; if (a.n < 4) say(a, id); else { asked.delete(id); failed('eDesk'); hello(true); } }
    if (desk.heard && desk.lost()) { room.again(); hello(true); changed(); }
  }, 2000)];
  addEventListener('online', () => room.again());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) hello(true); });
  return Object.assign(desk, {
    ask: (act, v, to) => { const id = `${me}${Date.now().toString(36)}${asked.size}`; const a = { body: { act, v, to }, n: 0, at: 0 }; asked.set(id, a); say(a, id); },
    coming: () => { if (desk.call) room.send('coming', { id: desk.call.id }); desk.call = null; },
    wantDays: () => room.send('days', {}),
    close: () => { timers.forEach(clearInterval); room.close(); },
  });
}

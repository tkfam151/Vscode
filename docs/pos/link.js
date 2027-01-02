// 🔗 classcode.net/pos: orders go to Lumen POS, and points to the CRM, by themselves.
// This page holds no address and no key. It asks ClassCode's own server function (supabase/functions/mendowa-link),
// which checks that the person signed in is an owner and keeps the keys. Orders wait on this device until they
// arrive, and each has a number of its own, so sending one twice counts once.
import { backend } from '../js/backend.js';
import { noteOf } from './asks.js';
import { BRANCH } from './page.js';
import { wasLinked, saveLinked } from './store.js';

const EVERY = 30000;
export const link = { pos: 'checking', crm: 'checking', at: 0, can: [], join: '', name: '' }; // 'yes' · 'no' not set up · 'away' can't be reached · 'checking'

// Lumen POS and the CRM can't tell shops apart yet: a branch's orders would count as the first shop's. So a branch sends
// nothing, and its page says so.
const call = async (body) => {
  if (BRANCH) throw Object.assign(new Error('branch'), { missing: true });
  if (!backend.mendowaLink) throw Object.assign(new Error('missing'), { missing: true });
  const slow = new Promise((_, no) => setTimeout(no, 20000, new Error('slow')));
  return Promise.race([backend.mendowaLink(body), slow]);
};

/** Is it linked? A yes is kept for a minute, anything else for less, so waiting orders go soon after it's back. */
export async function checkLink(fresh) {
  if (BRANCH) return Object.assign(link, { pos: 'no', crm: 'no', at: Date.now() });
  if (!fresh && Date.now() - link.at < (link.pos === 'yes' ? 60000 : 25000)) return link;
  try {
    const r = await call({ action: 'status' });
    Object.assign(link, { pos: r.pos, crm: r.crm, can: r.can || [], at: Date.now() });
    if (r.pos === 'yes') saveLinked();
  } catch (e) {
    const state = e.missing && !wasLinked() ? 'no' : 'away';
    Object.assign(link, { pos: state, crm: state, at: Date.now() });
  }
  return link;
}

/** 'yes' · 'no' · 'away' */
export async function findMember(phone) {
  link.join = link.name = '';
  try {
    const r = await call({ action: 'member', phone });
    link.join = r.join || ''; // where someone who isn't a member yet can join
    link.name = r.found && typeof r.name === 'string' ? r.name : ''; // the first name, for the welcome only
    return r.found ? 'yes' : 'no';
  } catch { return 'away'; }
}
/** Coupons, points and the usual order (wallet.js). { ok: true, … } · { ok: false, reason } a no · { ok: false } no answer */
export async function more(action, body) {
  try { return await call({ action, ...body }); } catch { return { ok: false }; }
}

/** What Lumen POS is told about an order. */
export const forPos = (o) => ({
  id: o.key, number: o.n, test: o.state === 'test', orderType: o.mode, way: o.way, total: o.state === 'test' && !link.can.includes('coupon') ? o.sum ?? o.total : o.total, createdAt: o.at, phone: o.phone || '', // only a real order has one
 
  ...(o.off?.coupon && link.can.includes('coupon') && { coupon: { code: o.off.code, label: o.off.label, off: o.off.coupon } }), ...(o.off?.points && link.can.includes('coupon') && { points: { n: o.off.points, off: o.off.pointsBaht } }),
  items: o.lines.map((l, i) => ({ id: l.id, name: l.en, qty: l.qty, price: l.each, note: noteOf(o, l, i), ...(l.pick && { pick: l.pick }) })),
});
/** Orders that Lumen POS should have and hasn't yet: test ones at once, real ones when staff have confirmed the money. */
export const waiting = (orders) => orders.filter((o) => o.key && !o.sent && !o.refused && ['test', 'paid'].includes(o.state));

/** Sends what is waiting, oldest first, one at a time. `keep` saves the orders after each. */
export function sender({ orders, keep, changed }) {
  let busy = false;
  async function send() {
    if (BRANCH || busy || !waiting(orders()).length) return;
    busy = true;
    try {
      if ((await checkLink()).pos !== 'yes') return;
      for (const o of waiting(orders()).reverse()) {
        const r = await call({ action: 'order', order: forPos(o) });
        const now = orders().find((x) => x.key === o.key) || o; // another page on this device may have changed the list meanwhile
        if (r?.refused) now.refused = true; // it will never fit: staff see it, and the others still go
        else if (r?.ok) { now.sent = Date.now(); if (r.points) now.pts = r.points; } // how the points went: staff see it under Tickets
        else break;
        delete now.phone; // it has done its work
        keep();
      }
    } catch { link.at = 0; /* tried again in half a minute */ } finally { busy = false; changed(); }
  }
  setInterval(send, EVERY);
  addEventListener('online', () => { link.at = 0; send(); });
  return send;
}

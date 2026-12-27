// 🔗 classcode.net/pos: orders go to Lumen POS, and points to the CRM, by themselves.
// This page holds no address and no key. It asks ClassCode's own server function (supabase/functions/mendowa-link),
// which checks that the person signed in is an owner and keeps the keys. Orders wait on this device until they
// arrive, and each has a number of its own, so sending one twice counts once.
import { backend } from '../js/backend.js';
import { wasLinked, saveLinked } from './store.js';

const EVERY = 30000;
export const link = { pos: 'checking', crm: 'checking', at: 0 }; // 'yes' · 'no' not set up · 'away' can't be reached · 'checking'

const call = async (body) => {
  if (!backend.mendowaLink) throw Object.assign(new Error('missing'), { missing: true });
  const slow = new Promise((_, no) => setTimeout(no, 20000, new Error('slow')));
  return Promise.race([backend.mendowaLink(body), slow]);
};

/** Is it linked? A yes is kept for a minute, anything else for less, so waiting orders go soon after it's back. */
export async function checkLink(fresh) {
  if (!fresh && Date.now() - link.at < (link.pos === 'yes' ? 60000 : 25000)) return link;
  try {
    const r = await call({ action: 'status' });
    Object.assign(link, { pos: r.pos, crm: r.crm, at: Date.now() });
    if (r.pos === 'yes') saveLinked();
  } catch (e) {
    const state = e.missing && !wasLinked() ? 'no' : 'away';
    Object.assign(link, { pos: state, crm: state, at: Date.now() });
  }
  return link;
}

/** 'yes' · 'no' · 'away' */
export async function findMember(phone) {
  try { return (await call({ action: 'member', phone })).found ? 'yes' : 'no'; } catch { return 'away'; }
}

/** What Lumen POS is told about an order. */
export const forPos = (o) => ({
  id: o.key, number: o.n, test: o.state === 'test', orderType: o.mode, way: o.way, total: o.total, createdAt: o.at, phone: o.phone || '', // only a real order has one
 
  items: o.lines.map((l) => ({ id: l.id, name: l.en, qty: l.qty, price: l.each, note: [l.noteEn, l.was && `${l.deal.en}, usual price ${l.was}`].filter(Boolean).join(' · ').slice(0, 200) })),
});
/** Orders that Lumen POS should have and hasn't yet: test ones at once, real ones when staff have confirmed the money. */
export const waiting = (orders) => orders.filter((o) => o.key && !o.sent && !o.refused && ['test', 'paid'].includes(o.state));

/** Sends what is waiting, oldest first, one at a time. `keep` saves the orders after each. */
export function sender({ orders, keep, changed }) {
  let busy = false;
  async function send() {
    if (busy || !waiting(orders()).length) return;
    busy = true;
    try {
      if ((await checkLink()).pos !== 'yes') return;
      for (const o of waiting(orders()).reverse()) {
        const r = await call({ action: 'order', order: forPos(o) });
        if (r?.refused) o.refused = true; // it will never fit: staff see it, and the others still go
        else if (r?.ok) o.sent = Date.now();
        else break;
        delete o.phone; // it has done its work
        keep();
      }
    } catch { link.at = 0; /* tried again in half a minute */ } finally { busy = false; changed(); }
  }
  setInterval(send, EVERY);
  addEventListener('online', () => { link.at = 0; send(); });
  return send;
}

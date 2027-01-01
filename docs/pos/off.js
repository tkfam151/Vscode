// 🎟 classcode.net/pos: the sums for money off before paying: a CRM coupon, then a member's points on what is left.
// And the short code that keeps a dish's choices, so a member's usual order can come back the same.
import { asPicked, cartTotal, itemById, usable } from './menu.js';

const words = (s) => String(s || '').toLowerCase().replace(/^(free|ฟรี)\s+/, '').split(/[^a-z0-9\u0e00-\u0e7f]+/).filter((x) => x.length > 1);
/** For a "Free Gyoza" coupon: the price of the ordered dish that fits its name best, or 0 when none does. As the till works it out. */
export function freeDish(title, menu, cart) {
  const want = words(title);
  let best = { score: 0, price: 0 };
  for (const l of cart) {
    const i = itemById(menu, l.id);
    const have = words(`${i.en} ${i.th}`);
    const score = want.filter((x) => have.some((h) => h === x || h.startsWith(x) || x.startsWith(h))).length;
    const price = l.kid ? i.kids : Math.min(i.price, asPicked(i, l).price); // of a big one, the regular one is free and the rest is paid
    if (score > best.score || (score && score === best.score && price > best.price)) best = { score, price };
  }
  return best.price;
}
/** What a coupon takes off this order, in whole baht, never more than the order. */
export function couponOff(coupon, menu, cart) {
  if (!coupon || !cart.length) return 0;
  const total = cartTotal(menu, cart);
  const off = coupon.kind === 'AMOUNT' ? Number(coupon.value) : coupon.kind === 'PERCENT' ? (total * Math.min(100, Math.max(0, Number(coupon.value)))) / 100 : freeDish(coupon.title, menu, cart);
  return Math.max(0, Math.min(total, Math.round(off || 0)));
}
/** Points for what is left, in whole baht: how many are used and what they are worth. */
export function pointsOff(use, has, pointBaht, left) {
  if (!(pointBaht > 0) || !(use > 0)) return { n: 0, off: 0 };
  const off = Math.floor(Math.min(Math.min(use, has) * pointBaht, left) + 1e-9);
  return { n: Math.ceil(off / pointBaht - 1e-9), off };
}
/** Everything that comes off, and what is left to pay. `w` is the open wallet (wallet.js), or null. */
export function bill(menu, cart, w) {
  const sum = cartTotal(menu, cart);
  const coupon = couponOff(w?.coupon, menu, cart);
  const points = pointsOff(w?.use, w?.points, w?.pointBaht, sum - coupon);
  return { sum, coupon, points: points.n, pointsBaht: points.off, due: sum - coupon - points.off };
}

// ---- an order kept as short codes (pickCode in menu.js), read back ----
const read = ([noodles = '', broth = '', spice = '', extras = '']) => ({ noodles, broth, spice, extras: extras.split(',').filter(Boolean) });
/** The lines of an order kept as { id, qty, pick }, as far as this menu still has them. */
export function fromPicks(menu, items) {
  return usable(menu, (Array.isArray(items) ? items : []).map((x) => {
    const [a, b, c, d, kid, set] = String(x?.pick || '').split('|');
    const picks = (set || '').split(';').filter(Boolean).map((p) => { const [id, ...rest] = p.split(':'); return { id, ...read(rest) }; });
    return { id: x?.id, ...read([a, b, c, d]), qty: Math.max(1, Math.floor(Number(x?.qty)) || 1), ...(kid === 'k' && { kid: true }), ...(kid === 's' && { size: 'small' }), ...(kid === 'b' && { size: 'big' }), ...(picks.length && { picks }) };
  }).filter((l) => itemById(menu, l.id)));
}

// ⏱ classcode.net/pos: about how long an order takes, shown before paying. It counts the dishes the kitchen still has
// to make and the time staff say a dish takes (Staff, Screens). An order counts until the kitchen marks it ready, or
// until its own time has passed, so the number stays sensible when nobody marks anything.

/** How many dishes of a line have to be cooked: a set counts each of its dishes, drinks count none. */
export const toCook = (menu, lines) => lines.reduce((n, l) => n + l.qty * (l.picks || [l]).filter((x) => { const i = menu.items.find((y) => y.id === x.id); return i && !menu.cats.find((c) => c.id === i.cat)?.quick; }).length, 0);
export const inKitchen = (o, now) => ['test', 'paid', 'wait'].includes(o.state || 'test') && !o.ready && !o.served && o.cook > 0 && Date.parse(o.at) + (o.eta || 0) * 60000 > now;
/** Minutes until these dishes are ready, or 0 when there is nothing to cook. */
export function waitMinutes({ menu, cart, orders, set, now = Date.now() }) {
  const mine = toCook(menu, cart);
  if (!mine) return 0;
  const before = orders.filter((o) => inKitchen(o, now)).reduce((n, o) => n + o.cook, 0);
  return Math.min(90, set.prep * Math.ceil((before + mine) / set.atOnce));
}
/** How long ago it was ordered. */
export const minutesOld = (o, now = Date.now()) => Math.max(0, Math.floor((now - new Date(o.at)) / 60000));
/** Too long in the kitchen. One that is picked up later is late once that time has come. */
export const isLate = (o, late, now = Date.now()) => minutesOld(o, now) >= late && !(o.get > now);

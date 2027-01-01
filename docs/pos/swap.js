// 🔁 classcode.net/pos: a dish that is sold out. Tapping it, or when it sells out while it is in an order, shows up to
// three dishes of the same type that are left, the nearest in price first. Nothing is swapped unless the customer taps one.
import { ICONS, picture, names } from './art.js';
import { dishesAt, asPicked, baht, esc, gone, nameOf, startLine } from './menu.js';
import { hits } from './asks.js';

/** What could take its place: the same type, there now, and nothing in it that this person said they can't eat. */
export function instead(menu, item, { a, kid } = {}) {
  const cost = (i) => (kid ? i.kids : i.price);
  return dishesAt(menu, item.cat).filter((i) => i.id !== item.id && !i.set === !item.set && !gone(menu, i) && (!kid || i.kids !== null) && !hits(menu, startLine(menu, i, kid), a).length)
    .sort((x, y) => Math.abs(cost(x) - cost(item)) - Math.abs(cost(y) - cost(item)) || y.star - x.star).slice(0, 3);
}
/** What left an order because it ran out: each dish once. */
export const ranOut = (menu, before, after) => {
  const count = (cart, id) => cart.filter((l) => l.id === id).reduce((n, l) => n + l.qty, 0);
  return [...new Map(before.map((l) => [l.id, l])).values()].map((l) => ({ line: l, item: menu.items.find((i) => i.id === l.id) })).filter(({ line, item }) => item && count(after, line.id) < count(before, line.id));
};
/** `cut` when it has just been taken off the order. */
export function swapHtml({ menu, item, lang, t, both, a, kid, cut }) {
  const list = instead(menu, item, { a, kid });
  return `${ICONS.plate}<h2>${both('soldout')}</h2><p class="which">${esc(nameOf(item, lang))}</p><p>${cut ? `${t('soldCut')} ` : ''}${t(list.length ? 'soldTry' : 'soldNone')}</p>
    ${list.length ? `<div class="insteads">${list.map((i) => `<button class="tile" data-do="instead" data-v="${i.id}"${kid ? ' data-kid="1"' : ''}><span class="shot">${picture(i)}${i.num ? `<i class="nr num">${i.num}</i>` : ''}</span><span class="label"><span class="words">${names(i, lang)}</span><span class="yen num">${baht(asPicked(i, { kid }).price)}</span></span></button>`).join('')}</div>` : ''}<button class="quiet" data-do="here">${esc(t(list.length ? 'soldNo' : 'close'))}</button>`;
}

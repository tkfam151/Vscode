// 🧒 classcode.net/pos: the kids' menu, and friends who order together on one screen. A kids' menu is the dishes that
// staff gave a kids' price; one tap puts the small portion in the order. Friends each have dishes of their own, and pay
// together or one after another.
import { KAEDAMA, isOver, cartTotal, dishesOf, friends, gone, baht, esc, MAX_FRIENDS } from './menu.js';
import { picture, names, ICONS } from './art.js';
import { hasIt, holdNames } from './asks.js';

export const forKids = (menu) => menu.items.filter((i) => i.kids !== null && i.id !== KAEDAMA && !isOver(i) && !i.set && !menu.cats.find((c) => c.id === i.cat)?.off);
export const kidsHtml = ({ S, t, both, a }) => `<div class="kidshead"><h1>${both('kidsHello')}</h1><p>${t('kidsHello2')}</p><button class="grey" data-do="kids">${both('kidsDone')}</button></div>
  <div class="tiles kidtiles">${forKids(S.shop).map((i) => `<button class="tile" data-do="${gone(S.shop, i) ? 'soldOut' : 'kid'}" data-kid="1" data-v="${i.id}"${gone(S.shop, i) ? ' data-out' : ''}><span class="shot">${picture(i)}</span><span class="label"><span class="words">${names(i, S.lang)}</span><span class="yen num">${baht(i.kids)}</span></span>${gone(S.shop, i) ? `<em class="gone">${both('soldout')}</em>` : hasIt(i, a).length ? `<em class="gone cant-it">${esc(t('contains')(holdNames(hasIt(i, a), S.lang)))}</em>` : ''}</button>`).join('')}</div>`;

/** Whose dishes are being added, over the order. Not while friends pay one after another. */
export function groupBar({ S, t }) {
  if (S.bills || S.screen === 'pay') return '';
  if (!S.group) return `<button class="withfriends" data-do="group">${ICONS.people}${t('group')}</button>`;
  return `<div class="friends" role="radiogroup" aria-label="${t('group')}">${Array.from({ length: S.group }, (_, i) => i + 1).map((n) => `<button role="radio" data-do="friend" data-v="${n}" aria-checked="${n === S.who}" aria-label="${t('friend')(n)}">${n}</button>`).join('')}${S.group < MAX_FRIENDS ? `<button class="more" data-do="addFriend" aria-label="${t('addFriend')}">+</button>` : ''}<button class="x2" data-do="alone" aria-label="${t('alone')}">×</button></div>`;
}
/** Together or separately, with what each one pays. */
export const payHow = ({ S, t, both, total }) => `<h2>${both('payHow')}</h2><ul class="each">${friends(S.cart).map((n) => `<li><span>${t('friend')(n)}</span><b class="num">${baht(cartTotal(S.shop, dishesOf(S.cart, n)))}</b></li>`).join('')}</ul>
  <button class="issue" data-do="payAll">${both('together')}<strong class="num">${baht(total)}</strong></button><button class="grey" data-do="payApart">${both('apart')}</button><button class="quiet" data-do="here">${esc(t('back'))}</button>`;

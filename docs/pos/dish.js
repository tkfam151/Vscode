// 🍥 classcode.net/pos: the sheet for one dish or one set, where customers pick the noodles, the broth, the spice, the
// toppings and a set's dishes. It also says what a dish holds, as far as staff filled it in, and to ask staff.
import { ASKS, asPicked, sizesOf, sizeSign, choicesIn, holdsOf, itemById, outsFor, saysFor, roomFor, unitPrice, baht, esc } from './menu.js';
import { tile, holdWords } from './art.js';
import { signSvg } from './signs.js';
import { hasIt, hits, holdNames, noteHtml, tapsHtml, warnHtml } from './asks.js';

/** The choices of one dish. `at` is its place in a set, '' when it stands alone. */
function asksHtml({ menu, line, lang, t, both, at, a }) {
  const item = itemById(menu, line.id);
  const offered = item.extras ? menu.extras.filter((e) => !e.off) : [];
  const one = (k) => `<fieldset><legend>${both(k)}</legend><div class="picks k${ASKS[k].length}">${ASKS[k].map((c) => `<button data-do="${k}" data-v="${c.id}" data-at="${at}" aria-pressed="${line[k] === c.id}"><b lang="ja">${c.ja}</b>${lang === 'ja' ? '' : `<small>${c[lang]}</small>`}</button>`).join('')}</div></fieldset>`;
  return `${Object.keys(ASKS).filter((k) => item[k]).map(one).join('')}${offered.length ? `<fieldset><legend>${both('extras')}</legend><div class="tops">${offered.map((e) => `<button class="tile" data-do="extra" data-v="${e.id}" data-at="${at}" aria-pressed="${line.extras.includes(e.id)}">${tile(e, lang)}${warnHtml(hasIt(e, a), t, lang)}<i class="tickmark" aria-hidden="true">✓</i></button>`).join('')}</div></fieldset>` : ''}${tapsHtml({ list: outsFor(menu, item), line, lang, both, at })}${tapsHtml({ list: saysFor(menu, item), line, lang, both, at, what: 'say' })}`;
}
/** Small, regular or big, with what each costs. Only where staff set a price for another size. */
function sizeHtml({ item, line, lang, both }) {
  const all = line.kid ? [] : sizesOf(item);
  if (!all.length) return '';
  return `<fieldset><legend>${both('size')}</legend><div class="picks sizes k${all.length}">${all.map((x) => { const size = x.id === 'regular' ? '' : x.id; const p = asPicked(item, { size }); return `<button data-do="size" data-v="${size}" aria-pressed="${(line.size || '') === size}"><i class="sg">${signSvg(sizeSign(item, x.id))}</i><b lang="ja">${x.ja}</b>${lang === 'ja' ? '' : `<small>${x[lang]}</small>`}<span class="num">${p.was ? `<s>${baht(p.was)}</s> ` : ''}${baht(p.price)}</span></button>`; }).join('')}</div></fieldset>`;
}
/** A set: for each choice its dishes, and under the picked one what can be asked about it. */
const setHtml = ({ menu, item, line, lang, t, both, a }) => item.set.map((ids, at) => {
  const list = choicesIn(menu, ids);
  return `<fieldset class="part"><legend><i class="num">${at + 1}</i>${both(list.length > 1 ? 'pickOne' : 'included')}</legend><div class="tops opts">${list.map((i) => `<button class="tile" data-do="part" data-v="${i.id}" data-at="${at}" aria-pressed="${line.picks[at].id === i.id}">${tile(i, lang, true)}${warnHtml(hasIt(i, a), t, lang)}<i class="tickmark" aria-hidden="true">✓</i></button>`).join('')}</div>${asksHtml({ menu, line: line.picks[at], lang, t, both, at, a })}</fieldset>`;
}).join('');

/** `a` is what the person this is for can't eat (asks.js). `changing` when the dish is in the order already. */
export function sheetHtml({ menu, cart, item, line, lang, t, both, a, changing }) {
  const room = roomFor(menu, cart, line);
  const holds = holdsOf(menu, line).map((x) => x.id);
  const bad = hits(menu, line, a);
  return `<button class="x" data-do="close" aria-label="${t('close')}">×</button><div class="tile show">${tile(asPicked(item, line), lang, false, true)}</div>
    <div class="pickers">${bad.length ? `<p class="clash" role="alert"><b>${esc(t('contains')(holdNames(bad, lang)))}</b> ${t('clashDish')}</p>` : ''}${item.set ? setHtml({ menu, item, line, lang, t, both, a }) : sizeHtml({ item, line, lang, both }) + asksHtml({ menu, line, lang, t, both, at: '', a })}${noteHtml({ line, t, both })}
      ${holds.length ? `<fieldset><legend>${both('holds')}</legend><div class="helds">${holdWords(holds, lang)}</div></fieldset>` : ''}<p class="hint askfirst">${t('askHolds')}</p></div>
    <div class="foot"><div class="many"><button data-do="howmany" data-by="-1" aria-label="${t('less')}" ${line.qty > 1 ? '' : 'disabled'}>−</button><output class="num">${line.qty}</output><button data-do="howmany" data-by="1" aria-label="${t('plus')}" ${line.qty < room ? '' : 'disabled'}>+</button></div>
      <button class="issue" data-do="add" ${room > 0 ? '' : 'disabled'}><span>${both(changing ? 'save' : 'add')}</span><strong class="num">${baht(line.qty * unitPrice(menu, line))}</strong></button></div>`;
}
/** Under the tabs: what each sign on the tiles below stands for. */
export const legendHtml = (items, lang, t) => {
  const all = new Set(items.flatMap((i) => i.has));
  return all.size ? `<p class="legend"><b>${esc(t('signs'))}</b>${holdWords([...all], lang)}</p>` : '';
};
/** Opens at once, with nothing to choose. */
export const plainDish = (menu, item) => !item.set && !sizesOf(item).length && !outsFor(menu, item).length && !saysFor(menu, item).length && !Object.keys(ASKS).some((k) => item[k]) && !(item.extras && menu.extras.some((e) => !e.off));

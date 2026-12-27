// 🍥 classcode.net/pos: the sheet for one dish or one set, where customers pick the noodles, the broth, the spice, the
// toppings and a set's dishes. It also says what a dish holds, as far as staff filled it in, and to ask staff.
import { ASKS, choicesIn, holdsOf, itemById, roomFor, unitPrice, baht, esc } from './menu.js';
import { tile, holdWords } from './art.js';

/** The choices of one dish. `at` is its place in a set, '' when it stands alone. */
function asksHtml({ menu, line, lang, both, at }) {
  const item = itemById(menu, line.id);
  const offered = item.extras ? menu.extras.filter((e) => !e.off) : [];
  const one = (k) => `<fieldset><legend>${both(k)}</legend><div class="picks k${ASKS[k].length}">${ASKS[k].map((c) => `<button data-do="${k}" data-v="${c.id}" data-at="${at}" aria-pressed="${line[k] === c.id}"><b lang="ja">${c.ja}</b>${lang === 'ja' ? '' : `<small>${c[lang]}</small>`}</button>`).join('')}</div></fieldset>`;
  return `${Object.keys(ASKS).filter((k) => item[k]).map(one).join('')}${offered.length ? `<fieldset><legend>${both('extras')}</legend><div class="tops">${offered.map((e) => `<button class="tile" data-do="extra" data-v="${e.id}" data-at="${at}" aria-pressed="${line.extras.includes(e.id)}">${tile(e, lang)}<i class="tickmark" aria-hidden="true">✓</i></button>`).join('')}</div></fieldset>` : ''}`;
}
/** A set: for each choice its dishes, and under the picked one what can be asked about it. */
const setHtml = ({ menu, item, line, lang, t, both }) => item.set.map((ids, at) => {
  const list = choicesIn(menu, ids);
  return `<fieldset class="part"><legend><i class="num">${at + 1}</i>${both(list.length > 1 ? 'pickOne' : 'included')}</legend><div class="tops opts">${list.map((i) => `<button class="tile" data-do="part" data-v="${i.id}" data-at="${at}" aria-pressed="${line.picks[at].id === i.id}">${tile(i, lang, true)}<i class="tickmark" aria-hidden="true">✓</i></button>`).join('')}</div>${asksHtml({ menu, line: line.picks[at], lang, both, at })}</fieldset>`;
}).join('');

export function sheetHtml({ menu, cart, item, line, lang, t, both }) {
  const room = roomFor(menu, cart, line);
  const holds = holdsOf(menu, line).map((x) => x.id);
  return `<button class="x" data-do="close" aria-label="${t('close')}">×</button><div class="tile show">${tile(item, lang)}</div>
    <div class="pickers">${item.set ? setHtml({ menu, item, line, lang, t, both }) : asksHtml({ menu, line, lang, both, at: '' })}
      ${holds.length ? `<fieldset><legend>${both('holds')}</legend><div class="helds">${holdWords(holds, lang)}</div></fieldset>` : ''}<p class="hint askfirst">${t('askHolds')}</p></div>
    <div class="foot"><div class="many"><button data-do="howmany" data-by="-1" aria-label="${t('less')}" ${line.qty > 1 ? '' : 'disabled'}>−</button><output class="num">${line.qty}</output><button data-do="howmany" data-by="1" aria-label="${t('plus')}" ${line.qty < room ? '' : 'disabled'}>+</button></div>
      <button class="issue" data-do="add" ${room > 0 ? '' : 'disabled'}><span>${both('add')}</span><strong class="num">${baht(line.qty * unitPrice(menu, line))}</strong></button></div>`;
}
/** Under the tabs: what each sign on the tiles below stands for. */
export const legendHtml = (items, lang, t) => {
  const all = new Set(items.flatMap((i) => i.has));
  return all.size ? `<p class="legend"><b>${esc(t('signs'))}</b>${holdWords([...all], lang)}</p>` : '';
};
/** Opens at once, with nothing to choose. */
export const plainDish = (menu, item) => !item.set && !Object.keys(ASKS).some((k) => item[k]) && !(item.extras && menu.extras.some((e) => !e.off));

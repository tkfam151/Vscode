// 👀 classcode.net/pos: an order on the kitchen screen and the staff page, in pictures first (signs.js), with the words
// small under them: the dish's own photo with its number, the signs of what to do, and allergies.
import { HOLDS, esc, isUsual, signWords } from './menu.js';
import { holdSvg } from './art.js';
import { signSvg } from './signs.js';

export const mark = (k) => `<i class="sg">${signSvg({ k })}</i>`;
/** A dish's photo with its number. `photo(id)` gives the shop's own one, when it has arrived here. */
export const shot = (l, photo) => { const src = l.own ? photo(l.id) : l.pic ? `food/${l.pic}.jpg` : ''; return l.num ? `<span class="shotof">${src ? `<img src="${esc(src)}" alt="">` : ''}<b class="nr num">${l.num}</b></span>` : ''; };
const cell = (svg, words, more = '') => `<span class="sgn${more}"><i class="sg">${svg}</i><small>${esc(words)}</small></span>`;
export const signCells = (l, lang) => (l.signs?.length ? `<span class="sgns">${l.signs.map((x) => cell(signSvg(x), signWords(x)[lang], isUsual(x) ? ' us' : ` s-${x.k}`)).join('')}</span>` : '');
/** An allergy: the warning triangle, a picture of each food, and typed words with the sign to ask someone who can read them. */
export const allergyCells = (a, lang, title) => `<p class="allergy">${mark('warn')}<span><b>${title}</b><span class="sgns">${a.ids.map((id) => cell(holdSvg(id), HOLDS.find((x) => x.id === id)[lang])).join('')}${a.other ? typedCell(a.other) : ''}</span></span></p>`;
export const typedCell = (x) => `<span class="sgn typed">${mark('ask')}<small>${esc(x)}</small></span>`;
/** The dish holds what this person can't eat. */
export const hitCells = (ids, words) => `<span class="sgns hitrow">${mark('warn')}${ids.map((id) => `<i class="sg">${holdSvg(id)}</i>`).join('')}${mark('has')}<small>${esc(words)}</small></span>`;

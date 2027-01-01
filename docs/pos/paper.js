// 🧻 classcode.net/pos: how much paper is left. Some Epson printers on the network say themselves when the roll is nearly out. For any other
// printer the page adds up what it printed since staff tapped "new roll", against the length they picked. Nothing is
// guessed before that first tap.
import { signSvg } from './signs.js';

export const ROLLS = [30, 50, 80]; // metres
const ENOUGH = 0.88; // warned from here on
export const cleanRoll = (x) => (x && typeof x === 'object' && (ROLLS.includes(x.len) || x.near === true) ? { len: ROLLS.includes(x.len) ? x.len : 0, used: Math.max(0, Math.round(Number(x.used)) || 0), near: x.near === true } : null);
export const newRoll = (len) => cleanRoll({ len, used: 0 });
/** The roll after printing `mm` more. `near` is what the printer said: true, false, or null when it can't tell. */
export const printed = (roll, { mm = 0, near = null } = {}) => cleanRoll({ len: roll?.len || 0, used: (roll?.used || 0) + mm, near: near === null ? roll?.near === true : near });
export const leftOf = (roll) => (roll?.len ? Math.max(0, Math.round(100 - roll.used / (roll.len * 10))) : null);
export const isLow = (roll) => !!roll && (roll.near || (roll.len > 0 && roll.used >= roll.len * 1000 * ENOUGH));

export const lowBar = (w, button) => `<p class="callbar roll" role="alert"><i class="sg">${signSvg({ k: 'roll' })}</i><span>${w('rollLow')}</span>${button ? `<button data-do="newRoll">${w('rollNew')}</button>` : ''}</p>`;
/** In the Printer tab. */
export const rollHtml = ({ roll, w, oneOf }) => `<div class="panel"><h3>${w('rollHead')}</h3><p class="hint">${w('rollHint')}</p>${oneOf('rollLen', String(roll?.len || 0), [['0', w('rollOff')], ...ROLLS.map((n) => [String(n), w('metres')(n)])])}${roll?.len ? `<div class="inline"><button class="plain" data-do="newRoll">${w('rollNew')}</button><span class="${isLow(roll) ? 'bad' : 'hint'}">${w('rollLeft')(leftOf(roll))}</span></div>` : ''}</div>`;
